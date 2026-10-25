import { describe, expect, it } from 'vitest'
import { detectPluginPermissions } from './pluginPermissionUsage'

describe('detectPluginPermissions', () => {
    it('maps each API call to the permission it asks for', () => {
        const script = `
            const db = await risuai.getDatabase(['personas'])
            await risuai.setDatabase(db)
            const doc = await risuai.getRootDocument()
            await risuai.addRisuReplacer('beforeRequest', fn)
            risuai.addProvider('my-model', handler)
            await risuai.sendChat('hello')
            const logs = await risuai.getFetchLogs()
            const scores = await risuai.similaritySearchScored('q', ['doc'])
            const img = await risuai.readInlay(id)
        `
        expect(detectPluginPermissions(script)).toEqual(['fetchLogs', 'db', 'dbWrite', 'mainDom', 'replacer', 'provider', 'sendChat', 'embedding', 'inlay'])
    })

    it('counts every API that asks for dbWrite, replacer, embedding, or inlay permissions', () => {
        expect(detectPluginPermissions('await risuai.setDatabaseLite(db)')).toEqual(['dbWrite'])
        expect(detectPluginPermissions('await risuai.patchDatabase([])')).toEqual(['dbWrite'])
        expect(detectPluginPermissions('await risuai.setChar(c)')).toEqual(['dbWrite'])
        expect(detectPluginPermissions('await risuai.setCharacter(c)')).toEqual(['dbWrite'])
        expect(detectPluginPermissions('await risuai.setCharacterToIndex(0, c)')).toEqual(['dbWrite'])
        expect(detectPluginPermissions('await risuai.setChatToIndex(0, 0, chat)')).toEqual(['dbWrite'])
        expect(detectPluginPermissions('risuai.addRisuChatListener("output", f)')).toEqual(['replacer'])
        expect(detectPluginPermissions('await risuai.registerBodyIntercepter(cb)')).toEqual(['replacer'])
        expect(detectPluginPermissions('await risuai.similaritySearchScored("q", ["d"])')).toEqual(['embedding'])
        expect(detectPluginPermissions('await risuai.createEmbeddingIndex()')).toEqual(['embedding'])
        expect(detectPluginPermissions('await risuai.createInlay(bytes)')).toEqual(['inlay'])
    })

    it('reads a literal requestPluginPermission name and ignores unknown ones', () => {
        expect(detectPluginPermissions(`await risuai.requestPluginPermission('inlay')`)).toEqual(['inlay'])
        expect(detectPluginPermissions(`await risuai.requestPluginPermission('dbWrite')`)).toEqual(['dbWrite'])
        expect(detectPluginPermissions('risuai.requestPluginPermission( "mainDom" )')).toEqual(['mainDom'])
        expect(detectPluginPermissions(`risuai.requestPluginPermission('everything')`)).toEqual([])
    })

    it('does not match an API name inside a longer identifier', () => {
        expect(detectPluginPermissions('const getDatabaseSize = 1; mySendChatButton()')).toEqual([])
    })

    it('returns nothing for a plugin that uses no gated API', () => {
        expect(detectPluginPermissions('risuai.log("hi"); await risuai.getChar()')).toEqual([])
    })
})
