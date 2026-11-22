import { describe, expect, it, vi, beforeEach } from 'vitest'

const state = vi.hoisted(() => ({
    character: {
        type: 'character',
        chaId: 'char-1',
        customscript: [] as any[],
        triggerscript: [] as any[],
        emotionImages: [] as any[],
    },
    modules: [] as any[],
    runTrigger: vi.fn(async (_char: any, _mode: any, arg: any) => ({ displayData: arg?.displayData })),
}))

vi.mock(import('../parser/parser.svelte'), () => ({
    assetRegex: /{{(raw|img|image|video|audio|bg|emotion|asset|video-img|source|inlay|inlayed|inlayeddata)::(.+?)}}/g,
    risuChatParser: vi.fn((v: string) => v),
}) as unknown as typeof import('../parser/parser.svelte'))

vi.mock(import('../storage/database.svelte'), () => ({
    getDatabase: () => ({ presetRegex: [], characters: [state.character], dynamicAssets: false }),
    getCurrentCharacter: () => state.character,
    getCurrentChat: () => ({ message: [] }),
}) as unknown as typeof import('../storage/database.svelte'))

vi.mock(import('../stores.svelte'), async () => {
    const { writable } = await import('svelte/store')
    return {
        CharEmotion: writable({}),
        selectedCharID: writable(0),
    } as unknown as typeof import('../stores.svelte')
})

vi.mock(import('../globalApi.svelte'), () => ({
    downloadFile: async () => {},
}) as unknown as typeof import('../globalApi.svelte'))

vi.mock(import('../alert'), () => ({
    alertError: () => {},
    alertNormal: () => {},
}) as unknown as typeof import('../alert'))

vi.mock(import('src/lang'), () => ({
    language: { successExport: '' },
}) as unknown as typeof import('src/lang'))

vi.mock(import('../util'), () => ({
    selectSingleFile: async () => ({ data: null }),
}) as unknown as typeof import('../util'))

vi.mock(import('./modules'), () => ({
    getModuleAssets: () => [],
    getModuleRegexScripts: () => [],
    getModules: () => state.modules,
}) as unknown as typeof import('./modules'))

vi.mock(import('./memory/hypamemory'), () => ({
    HypaProcesser: class {
        async addText() {}
        async similaritySearch() { return [] }
    },
}) as unknown as typeof import('./memory/hypamemory'))

vi.mock(import('./scriptings'), () => ({
    runLuaEditTrigger: async (_char: unknown, _mode: unknown, data: unknown) => data,
}) as unknown as typeof import('./scriptings'))

vi.mock(import('../plugins/plugins.svelte'), () => ({
    pluginV2: {
        editinput: new Set(),
        editoutput: new Set(),
        editprocess: new Set(),
        editdisplay: new Set(),
    },
}) as unknown as typeof import('../plugins/plugins.svelte'))

vi.mock(import('./triggers'), () => ({
    runTrigger: state.runTrigger,
}) as unknown as typeof import('./triggers'))

import { processScriptFull, resetScriptCache } from './scripts'

describe('processScriptFull display trigger gating', () => {
    beforeEach(() => {
        resetScriptCache()
        state.character = {
            type: 'character',
            chaId: 'char-1',
            customscript: [],
            triggerscript: [],
            emotionImages: [],
        }
        state.modules = []
        state.runTrigger.mockClear()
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
})
