'use strict';

const { decodePointerSegment } = require('./patch-hash-cache.cjs');

const POINTER_FIELDS = ['path', 'from'];
const SAFE_ARRAY_OPS = new Set(['replace', 'add', 'remove', 'test']);
const SAFE_ARRAY_INDEX_RE = /^(0|[1-9]\d*)$/;

function collectPatchTopLevelKeys(patch) {
    const keys = new Set();
    let touchesRoot = false;

    for (const op of Array.isArray(patch) ? patch : []) {
        for (const field of POINTER_FIELDS) {
            const pointer = op?.[field];
            if (typeof pointer !== 'string') continue;
            if (pointer === '') {
                touchesRoot = true;
                continue;
            }
            if (!pointer.startsWith('/')) {
                touchesRoot = true;
                continue;
            }
            const nextSlash = pointer.indexOf('/', 1);
            const rawSegment = nextSlash === -1
                ? pointer.slice(1)
                : pointer.slice(1, nextSlash);
            keys.add(decodePointerSegment(rawSegment));
        }
    }

    return { keys, touchesRoot };
}

function isPlainPatchRoot(database) {
    return database !== null && typeof database === 'object' && !Array.isArray(database);
}

function collectSafeArrayIndices(patch, targetKey, arrLength) {
    const indices = new Set();
    for (const op of Array.isArray(patch) ? patch : []) {
        const opType = op?.op;
        for (const field of POINTER_FIELDS) {
            const pointer = op?.[field];
            if (typeof pointer !== 'string' || !pointer.startsWith('/')) continue;
            const secondSlash = pointer.indexOf('/', 1);
            const topKey = decodePointerSegment(
                secondSlash === -1 ? pointer.slice(1) : pointer.slice(1, secondSlash)
            );
            if (topKey !== targetKey) continue;
            if (!SAFE_ARRAY_OPS.has(opType) || secondSlash === -1) return null;
            const thirdSlash = pointer.indexOf('/', secondSlash + 1);
            const hasNestedPath = thirdSlash !== -1;
            if (!hasNestedPath && (opType === 'add' || opType === 'remove')) return null;
            const idxStr = decodePointerSegment(
                hasNestedPath ? pointer.slice(secondSlash + 1, thirdSlash) : pointer.slice(secondSlash + 1)
            );
            if (!SAFE_ARRAY_INDEX_RE.test(idxStr)) return null;
            const idx = Number(idxStr);
            if (idx >= arrLength) return null;
            indices.add(idx);
        }
    }
    return indices;
}

function clonePatchSnapshot(database, patch) {
    if (!isPlainPatchRoot(database)) {
        return structuredClone(database);
    }

    const { keys, touchesRoot } = collectPatchTopLevelKeys(patch);
    if (touchesRoot) {
        return structuredClone(database);
    }

    // The root itself must be independent so top-level add/remove/replace ops
    // cannot mutate the live cache. Untouched nested branches stay shared;
    // every top-level branch that a patch can mutate is cloned below.
    // For safe in-place element ops on array branches (e.g., updating one
    // character in `characters`), shallow-copy the array and clone only the
    // addressed elements so untouched elements stay shared.
    const snapshot = { ...database };
    for (const key of keys) {
        if (Object.prototype.hasOwnProperty.call(database, key)) {
            const original = database[key];
            const safeIndices = Array.isArray(original)
                ? collectSafeArrayIndices(patch, key, original.length)
                : null;
            let cloned;
            if (safeIndices !== null) {
                cloned = original.slice();
                for (const idx of safeIndices) {
                    cloned[idx] = structuredClone(original[idx]);
                }
            } else {
                cloned = structuredClone(original);
            }
            Object.defineProperty(snapshot, key, {
                value: cloned,
                enumerable: true,
                configurable: true,
                writable: true,
            });
        }
    }
    return snapshot;
}

module.exports = {
    clonePatchSnapshot,
    collectPatchTopLevelKeys,
};
