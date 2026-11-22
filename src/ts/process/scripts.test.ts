import { writable } from 'svelte/store'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  character: {
    type: 'character',
    chaId: 'char-1',
    customscript: [] as any[],
    triggerscript: [] as any[],
    emotionImages: [] as any[],
  },
  chat: { message: [] as any[] },
  moduleRegex: [] as any[],
  modules: [] as any[],
  risuChatParser: vi.fn((s: string) => s),
  runTrigger: vi.fn(async (_char: any, _mode: any, arg: any) => ({ displayData: arg?.displayData })),
  runLuaEditTrigger: vi.fn(async (_char: any, _mode: any, data: string) => data),
}))

vi.mock('../stores.svelte', () => ({
  CharEmotion: writable({}),
  selectedCharID: writable(0),
}))

vi.mock('../storage/database.svelte', () => ({
  getDatabase: () => ({ presetRegex: [], characters: [state.character] }),
  getCurrentCharacter: () => state.character,
  getCurrentChat: () => state.chat,
}))

vi.mock('../globalApi.svelte', () => ({
  downloadFile: vi.fn(),
  loadAssetManifestItems: vi.fn(async () => []),
}))

vi.mock('../alert', () => ({
  alertConfirm: vi.fn(),
  alertError: vi.fn(),
  notifySuccess: vi.fn(),
}))

vi.mock('src/lang', () => ({
  language: { successExport: 'ok' },
}))

vi.mock('../util', () => ({
  selectSingleFile: vi.fn(),
}))

vi.mock('../parser/parser.svelte', () => ({
  assetRegex: /\{\{(?:img|image|video|audio|bgm|asset)::(.+?)\}\}/g,
  risuChatParser: state.risuChatParser,
}))

vi.mock('../parser/assetListHydration', () => ({
  hydrateAssetListsForCbs: vi.fn(async () => {}),
}))

vi.mock('./modules', () => ({
  getModuleAssets: () => [],
  getModuleRegexScripts: () => state.moduleRegex,
  getModules: () => state.modules,
}))

vi.mock('./memory/hypamemory', () => ({
  HypaProcesser: vi.fn(),
}))

vi.mock('./scriptings', () => ({
  runLuaEditTrigger: state.runLuaEditTrigger,
}))

vi.mock('../plugins/plugins.svelte', () => ({
  pluginV2: {
    editinput: new Set(),
    editoutput: new Set(),
    editprocess: new Set(),
    editdisplay: new Set(),
  },
}))

vi.mock('./triggers', () => ({
  runTrigger: state.runTrigger,
}))

import { processScriptFull, resetScriptCache } from './scripts'

describe('processScriptFull optimizations', () => {
  beforeEach(() => {
    resetScriptCache()
    state.character = {
      type: 'character',
      chaId: 'char-1',
      customscript: [],
      triggerscript: [],
      emotionImages: [],
    }
    state.moduleRegex = []
    state.modules = []
    state.risuChatParser.mockClear()
    state.risuChatParser.mockImplementation((s: string) => s)
    state.runTrigger.mockClear()
    state.runLuaEditTrigger.mockClear()
  })

  it('skips runTrigger on editdisplay unless character or modules have a display trigger', async () => {
    await processScriptFull(state.character as never, 'hello', 'editdisplay', 0)
    expect(state.runTrigger).not.toHaveBeenCalled()

    resetScriptCache()
    state.character.triggerscript = [{ comment: 'd', type: 'display', conditions: [], effect: [] }]
    await processScriptFull(state.character as never, 'hello', 'editdisplay', 0)
    expect(state.runTrigger).toHaveBeenCalledTimes(1)

    resetScriptCache()
    state.character.triggerscript = []
    state.modules = [{ trigger: [{ comment: 'md', type: 'display', conditions: [], effect: [] }] }]
    await processScriptFull(state.character as never, 'hello', 'editdisplay', 0)
    expect(state.runTrigger).toHaveBeenCalledTimes(2)
  })

  it('skips redundant risuChatParser calls when normal regexes make no replacement', async () => {
    state.character.customscript = [
      {
        comment: 'no-match',
        in: 'NEVER_MATCH_TOKEN',
        out: 'REPLACED',
        type: 'editdisplay',
        ableFlag: false,
      },
    ]

    const nonMatch = await processScriptFull(state.character as never, 'plain text', 'editdisplay', 0)
    expect(nonMatch.data).toBe('plain text')
    // Only the initial pre-script risuChatParser pass runs
    expect(state.risuChatParser).toHaveBeenCalledTimes(1)

    state.risuChatParser.mockClear()
    resetScriptCache()
    state.character.customscript = [
      {
        comment: 'match',
        in: 'plain',
        out: 'styled',
        type: 'editdisplay',
        ableFlag: false,
      },
    ]

    const matched = await processScriptFull(state.character as never, 'plain text', 'editdisplay', 0)
    expect(matched.data).toBe('styled text')
    // Initial pass + post-replacement pass
    expect(state.risuChatParser).toHaveBeenCalledTimes(2)
  })
})
