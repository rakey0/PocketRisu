<script lang="ts">
    import { onDestroy, untrack } from "svelte";
    import { ParseMarkdown, risuChatParser } from "src/ts/parser/parser.svelte";
    import { type character } from "src/ts/storage/database.svelte";
    import { DBState, moduleBackgroundEmbedding, ReloadGUIPointer, selIdState } from "src/ts/stores.svelte";

    let backgroundHTML = $derived(DBState.db?.characters?.[selIdState.selId]?.backgroundHTML)
    let currentChar:character = $derived(DBState.db?.characters?.[selIdState.selId])

    let renderedBg = $state('')
    let bgBusy = false
    let bgPending: { raw: string; ch: character; charId: string; isPlaceholder: boolean; key: string } | null = null
    let bgTimer: ReturnType<typeof setTimeout> | null = null
    let bgLastKey: string | null = null
    let activeCharId: string | null = null
    let destroyed = false

    const clearBgTimer = () => {
        if (bgTimer !== null) {
            clearTimeout(bgTimer)
            bgTimer = null
        }
    }

    const pumpBg = async () => {
        if (bgBusy || !bgPending || destroyed) return
        bgBusy = true
        try {
            while (bgPending && !destroyed) {
                const job = bgPending
                bgPending = null
                bgLastKey = job.key
                const result = await ParseMarkdown(
                    risuChatParser(job.raw, { chara: job.ch }),
                    job.ch,
                    'back'
                )
                if (destroyed || job.charId !== activeCharId) continue
                if (typeof result === 'string' && (result.trim().length > 0 || !job.isPlaceholder || !job.raw.trim().length)) {
                    renderedBg = result
                }
            }
        } catch (err) {
            console.error(err)
        } finally {
            bgBusy = false
            if (bgPending && !destroyed) {
                void pumpBg()
            }
        }
    }

    $effect(() => {
        const selId = selIdState.selId
        const ch = currentChar
        const bgHtml = backgroundHTML || ''
        const modBg = $moduleBackgroundEmbedding || ''
        const ptr = $ReloadGUIPointer
        const nextCharId = (selId <= -1 || (!bgHtml && !modBg) || !ch)
            ? null
            : (ch.chaId ?? String(selId))

        if (nextCharId !== activeCharId) {
            clearBgTimer()
            bgPending = null
            bgLastKey = null
            activeCharId = nextCharId
            renderedBg = ''
        }
        if (nextCharId === null) return

        const raw = `${bgHtml}\n${modBg}`
        const currentChat = ch.chats?.[ch.chatPage]
        const isPlaceholder = !!currentChat?._placeholder
        const key = `${nextCharId}|${currentChat?.id ?? ''}|${isPlaceholder ? 1 : 0}|${ptr}|${raw}`

        if (key === (bgPending ? bgPending.key : bgLastKey)) return
        bgPending = { raw, ch, charId: nextCharId, isPlaceholder, key }
        if (bgBusy) return

        // On initial render or while empty, run immediately; on GUI reloads,
        // yield 25ms so ChatBody gets priority on the Lua execution mutex.
        if (bgLastKey === null || untrack(() => !renderedBg)) {
            clearBgTimer()
            void pumpBg()
        } else if (bgTimer === null) {
            bgTimer = setTimeout(() => {
                bgTimer = null
                void pumpBg()
            }, 25)
        }
    })

    onDestroy(() => {
        destroyed = true
        clearBgTimer()
        bgPending = null
    })
</script>


{#if backgroundHTML || $moduleBackgroundEmbedding}
    {#if selIdState.selId > -1}
        <div class="absolute top-0 left-0 w-full h-full">
            {@html renderedBg}
        </div>
    {/if}
{/if}