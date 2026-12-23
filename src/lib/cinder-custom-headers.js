const CUSTOM_EXT_ID = 'cindercustomheaders';

const sanitizeId = text => String(text || '').replace(/[^a-zA-Z0-9_]/g, '_');

const stripComments = source => String(source || '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\r\n]*/g, '');

export const parseCustomHeaderSafe = (filename, content) => {
    const result = {
        filename: String(filename || 'custom.h').trim(),
        content: String(content || ''),
        defines: [],
        functions: [],
        structs: [],
        error: null
    };
    if (!/\.(h|hpp)$/i.test(result.filename)) return result;
    try {
        const cleaned = stripComments(result.content);
        const typedefStructRegex = /typedef\s+struct(?:\s+[A-Za-z_][A-Za-z0-9_]*)?\s*\{[\s\S]*?\}\s*([A-Za-z_][A-Za-z0-9_]*)\s*;/g;
        const seenStructs = new Set();
        let tdMatch;
        while ((tdMatch = typedefStructRegex.exec(cleaned)) !== null) {
            seenStructs.add(tdMatch[1]);
            result.structs.push({name: tdMatch[1]});
        }

        const lines = cleaned.split(/\r?\n/);
        for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line) continue;

            // Object-like #define (skip function-like macros or header guards safely)
            const fnMacroMatch = line.match(/^#define\s+([A-Za-z_][A-Za-z0-9_]*)\([^)]*\)\s*(.+)$/);
            if (fnMacroMatch) {
                continue;
            }
            const defMatch = line.match(/^#define\s+([A-Za-z_][A-Za-z0-9_]*)\s+(.+)$/);
            if (defMatch) {
                result.defines.push({name: defMatch[1], value: defMatch[2].trim()});
                continue;
            }

            const structMatch = line.match(/^(?:typedef\s+)?struct\s+([A-Za-z_][A-Za-z0-9_]*)\b/);
            if (structMatch && !seenStructs.has(structMatch[1])) {
                seenStructs.add(structMatch[1]);
                result.structs.push({name: structMatch[1]});
                continue;
            }

            const fnMatch = line.match(
                /^(?:extern\s+)?([A-Za-z_][A-Za-z0-9_*\s]+?)\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]*)\)\s*;/
            );
            if (fnMatch) {
                const retType = fnMatch[1].trim();
                if (!retType.startsWith('return') && !retType.startsWith('typedef')) {
                    result.functions.push({
                        returnType: retType,
                        name: fnMatch[2].trim(),
                        params: fnMatch[3].trim()
                    });
                }
            }
        }
    } catch (err) {
        result.error = err && err.message ? err.message : String(err);
    }
    return result;
};

const localizedLabel = (locale, koText, enText) => (
    (locale || 'en').toLowerCase().startsWith('ko') ? koText : enText
);

export const buildMemFSFromHeaders = (headers = []) => {
    const memFS = Object.create(null);
    for (const h of headers) {
        if (!h || !h.filename) continue;
        const cleanName = String(h.filename).replace(/^[/\\]+/, '').replace(/\\/g, '/').split('/').pop();
        if (!cleanName || !/\.(h|hpp)$/i.test(cleanName)) continue;
        memFS[`/workspace/${cleanName}`] = String(h.content || '');
        memFS[cleanName] = String(h.content || '');
    }
    return memFS;
};

export const syncCustomHeadersToVM = (vm, headers = [], locale = 'en') => {
    if (!vm || !vm.runtime || !vm.extensionManager) return;

    const normalized = Array.isArray(headers) ?
        headers.map(h => ({
            filename: String(h.filename || 'custom.h').trim(),
            content: String(h.content || '')
        })).filter(h => h.filename) : [];

    vm.runtime.cinderCustomHeaders = normalized;
    vm.runtime.cinderMemFS = buildMemFSFromHeaders(normalized);
    vm.runtime.cinderCustomHeaderSymbols = Object.create(null);

    if (typeof vm.extensionManager.unloadExtension === 'function') {
        vm.extensionManager.unloadExtension(CUSTOM_EXT_ID);
    }

    const headerFiles = normalized.filter(h => /\.(h|hpp)$/i.test(h.filename));
    if (headerFiles.length === 0) {
        return;
    }

    const parsedHeaders = headerFiles.map(h => parseCustomHeaderSafe(h.filename, h.content));
    const symbolMap = vm.runtime.cinderCustomHeaderSymbols;

    class CinderCustomHeadersExtension {
        getInfo () {
            const blocks = [];
            for (const header of parsedHeaders) {
                const tokenOp = `token_${sanitizeId(header.filename)}`;
                symbolMap[`${CUSTOM_EXT_ID}_${tokenOp}`] = {kind: 'token', value: header.filename};
                blocks.push({
                    opcode: tokenOp,
                    blockType: 'reporter',
                    text: header.filename
                });
                this[tokenOp] = () => header.filename;

                for (const def of header.defines) {
                    const defOp = `def_${sanitizeId(header.filename)}_${sanitizeId(def.name)}`;
                    symbolMap[`${CUSTOM_EXT_ID}_${defOp}`] = {
                        kind: 'define',
                        name: def.name,
                        value: def.value
                    };
                    blocks.push({
                        opcode: defOp,
                        blockType: 'reporter',
                        text: localizedLabel(
                            locale,
                            `${header.filename}: 상수 ${def.name}`,
                            `${header.filename}: const ${def.name}`
                        )
                    });
                    this[defOp] = () => {
                        const num = Number(def.value);
                        return Number.isNaN(num) ? def.value : num;
                    };
                }

                for (const st of header.structs) {
                    const stOp = `struct_${sanitizeId(header.filename)}_${sanitizeId(st.name)}`;
                    symbolMap[`${CUSTOM_EXT_ID}_${stOp}`] = {
                        kind: 'struct',
                        name: st.name
                    };
                    blocks.push({
                        opcode: stOp,
                        blockType: 'command',
                        text: localizedLabel(
                            locale,
                            `${header.filename}: 구조체 ${st.name} [VAR]`,
                            `${header.filename}: struct ${st.name} [VAR]`
                        ),
                        arguments: {
                            VAR: {type: 'string', defaultValue: 'item'}
                        }
                    });
                    this[stOp] = () => {};
                }

                for (const fn of header.functions) {
                    const fnOp = `fn_${sanitizeId(header.filename)}_${sanitizeId(fn.name)}`;
                    const isVoid = fn.returnType === 'void';
                    symbolMap[`${CUSTOM_EXT_ID}_${fnOp}`] = {
                        kind: 'function',
                        name: fn.name,
                        returnType: fn.returnType
                    };
                    blocks.push({
                        opcode: fnOp,
                        blockType: isVoid ? 'command' : 'reporter',
                        text: localizedLabel(
                            locale,
                            `${header.filename}: ${fn.name} 호출 ([ARGS])`,
                            `${header.filename}: call ${fn.name}([ARGS])`
                        ),
                        arguments: {
                            ARGS: {type: 'string', defaultValue: fn.params === 'void' ? '' : fn.params}
                        }
                    });
                    this[fnOp] = () => (isVoid ? undefined : 0);
                }
            }

            return {
                id: CUSTOM_EXT_ID,
                name: localizedLabel(locale, '사용자 헤더 (.h)', 'Custom Headers (.h)'),
                color1: '#0f766e',
                color2: '#115e59',
                color3: '#134e4a',
                blocks
            };
        }
    }

    vm.extensionManager.addBuiltinExtension(CUSTOM_EXT_ID, CinderCustomHeadersExtension);
    vm.extensionManager.loadExtensionIdSync(CUSTOM_EXT_ID);
};
