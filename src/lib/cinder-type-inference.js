// C type metadata inference and auto-format specifier mapping for Cinder (M4).

const sanitizeVarName = name => String(name || '').replace(/[^a-zA-Z0-9_]/g, '_') || 'num';

export const normalizeCType = (rawType, {isPointer = false, isArray = false} = {}) => {
    const cleaned = String(rawType || 'int').trim().replace(/\s+/g, ' ');
    const hasStar = isPointer || cleaned.includes('*');
    const baseType = cleaned.replace(/\*+/g, '').replace(/\b(const|unsigned|signed|volatile)\b/g, '').trim() || 'int';
    return {
        raw: hasStar ? `${baseType}*` : (isArray ? `${baseType}[]` : baseType),
        baseType,
        isPointer: hasStar,
        isArray: Boolean(isArray)
    };
};

export const formatSpecifierForCType = (typeInfo, isScanf = false) => {
    if (!typeInfo) return '%d';
    const {baseType, isPointer, isArray} = typeInfo;
    if (baseType === 'char' && (isPointer || isArray)) return '%s';
    if (baseType === 'char') return '%c';
    if (baseType === 'double') return isScanf ? '%lf' : '%f';
    if (baseType === 'float') return '%f';
    if (baseType === 'string') return '%s';
    return '%d';
};

export const needsAddressOfInScanf = (typeInfo, rawExpr, formatSpec = '%d') => {
    const expr = String(rawExpr || '').trim();
    if (!expr || expr.startsWith('&') || !/^[a-zA-Z_]/.test(expr)) return false;
    if (String(formatSpec || '').includes('%s')) return false;
    if (typeInfo && (typeInfo.isPointer || typeInfo.isArray)) return false;
    return true;
};

export const needsDereferenceInPrintf = (typeInfo, rawExpr, formatSpec = '%d') => {
    const expr = String(rawExpr || '').trim();
    if (!expr || expr.startsWith('*') || expr.startsWith('&') || !/^[a-zA-Z_]/.test(expr)) return false;
    if (!typeInfo || !typeInfo.isPointer) return false;
    if (typeInfo.baseType === 'char') return false; // char* is a string
    if (String(formatSpec || '').includes('%p') || String(formatSpec || '').includes('%s')) return false;
    return true;
};

const parseParamsIntoMap = (paramsStr, map) => {
    if (!paramsStr || paramsStr.trim() === 'void') return;
    for (const part of paramsStr.split(',')) {
        const trimmed = part.trim();
        if (!trimmed) continue;
        const m = trimmed.match(/^([A-Za-z_][A-Za-z0-9_*\s]*?)\s+([A-Za-z_][A-Za-z0-9_]*)(\s*\[[^\]]*\])?$/);
        if (m) {
            const typeRaw = m[1].trim();
            const name = sanitizeVarName(m[2]);
            const isArray = Boolean(m[3]);
            map.set(name, normalizeCType(typeRaw, {isArray}));
        }
    }
};

const getVMInputText = (blocks, block, inputName, fallback = '') => {
    const input = block && block.inputs && block.inputs[inputName];
    if (!input) return fallback;
    const childId = input.block || input.shadow;
    const child = childId && blocks.getBlock(childId);
    if (!child) return fallback;
    if (child.opcode === 'data_variable') {
        const field = child.fields && child.fields.VARIABLE;
        return field && field.value !== undefined ? sanitizeVarName(field.value) : fallback;
    }
    if (child.opcode === 'text') {
        const field = child.fields && child.fields.TEXT;
        return field && field.value !== undefined ? String(field.value) : fallback;
    }
    return fallback;
};

const getVMField = (block, name, fallback = '') => {
    const field = block && block.fields && block.fields[name];
    return field && field.value !== undefined ? String(field.value) : fallback;
};

export const collectVarTypesFromVMBlocks = blocks => {
    const map = new Map();
    if (!blocks || typeof blocks.getScripts !== 'function') return map;

    const visited = new Set();
    const visit = blockId => {
        let currentId = blockId;
        while (currentId && !visited.has(currentId)) {
            visited.add(currentId);
            const block = blocks.getBlock(currentId);
            if (!block) break;

            if (block.opcode === 'c_var') {
                const name = sanitizeVarName(getVMInputText(blocks, block, 'NAME', 'num'));
                map.set(name, normalizeCType(getVMField(block, 'TYPE', 'int')));
            } else if (block.opcode === 'c_array') {
                const name = sanitizeVarName(getVMInputText(blocks, block, 'NAME', 'arr'));
                map.set(name, normalizeCType(getVMField(block, 'TYPE', 'int'), {isArray: true}));
            } else if (block.opcode === 'c_pointer') {
                const name = sanitizeVarName(getVMInputText(blocks, block, 'NAME', 'ptr'));
                map.set(name, normalizeCType(getVMField(block, 'TYPE', 'int'), {isPointer: true}));
            } else if (block.opcode === 'c_struct_var') {
                const name = sanitizeVarName(getVMInputText(blocks, block, 'NAME', 's1'));
                const stType = getVMInputText(blocks, block, 'TYPE', 'Student');
                map.set(name, normalizeCType(`struct ${stType}`));
            } else if (block.opcode === 'c_function') {
                const params = getVMInputText(blocks, block, 'PARAMS', '');
                parseParamsIntoMap(params, map);
            }

            if (block.inputs) {
                for (const key of Object.keys(block.inputs)) {
                    const sub = block.inputs[key];
                    if (sub && sub.block && ['BODY', 'THEN', 'ELSE'].includes(key)) {
                        visit(sub.block);
                    }
                }
            }

            currentId = block.next;
        }
    };

    for (const topId of blocks.getScripts()) {
        visit(topId);
    }
    return map;
};

const getWSInputText = (block, inputName, fallback = '') => {
    const input = typeof block.getInput === 'function' ? block.getInput(inputName) : null;
    const target = input && input.connection && input.connection.targetBlock();
    if (!target) return fallback;
    if (typeof target.getFieldValue === 'function') {
        if (target.type === 'data_variable') {
            const v = target.getField('VARIABLE');
            return sanitizeVarName((v && typeof v.getText === 'function' ? v.getText() : target.getFieldValue('VARIABLE')) || fallback);
        }
        return target.getFieldValue('TEXT') || target.getFieldValue('NUM') || fallback;
    }
    return fallback;
};

export const collectVarTypesFromWorkspace = workspace => {
    const map = new Map();
    if (!workspace || typeof workspace.getAllBlocks !== 'function') return map;
    for (const block of workspace.getAllBlocks(false)) {
        if (!block) continue;
        if (block.type === 'c_var') {
            const name = sanitizeVarName(getWSInputText(block, 'NAME', 'num'));
            map.set(name, normalizeCType(block.getFieldValue('TYPE') || 'int'));
        } else if (block.type === 'c_array') {
            const name = sanitizeVarName(getWSInputText(block, 'NAME', 'arr'));
            map.set(name, normalizeCType(block.getFieldValue('TYPE') || 'int', {isArray: true}));
        } else if (block.type === 'c_pointer') {
            const name = sanitizeVarName(getWSInputText(block, 'NAME', 'ptr'));
            map.set(name, normalizeCType(block.getFieldValue('TYPE') || 'int', {isPointer: true}));
        } else if (block.type === 'c_struct_var') {
            const name = sanitizeVarName(getWSInputText(block, 'NAME', 's1'));
            const stType = getWSInputText(block, 'TYPE', 'Student');
            map.set(name, normalizeCType(`struct ${stType}`));
        } else if (block.type === 'c_function') {
            parseParamsIntoMap(getWSInputText(block, 'PARAMS', ''), map);
        }
    }
    return map;
};

export const resolveVarCType = (varTypes, rawName) => {
    if (!varTypes || typeof varTypes.get !== 'function') return null;
    const key = sanitizeVarName(rawName);
    return varTypes.get(key) || null;
};

export const sanitizeCVarName = sanitizeVarName;
