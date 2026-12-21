import {
    collectVarTypesFromVMBlocks,
    formatSpecifierForCType,
    needsAddressOfInScanf,
    needsDereferenceInPrintf,
    resolveVarCType
} from './cinder-type-inference';

const INDENT = '    ';
let activeCtx = {};

const getInputValue = (blocks, block, inputName, fallback = '', ctx = activeCtx) => {
    const input = block && block.inputs && block.inputs[inputName];
    if (!input) return fallback;
    const childId = input.block || input.shadow;
    if (!childId) return fallback;
    return exprFromBlock(blocks, childId, fallback, ctx);
};

const getFieldValue = (block, fieldName, fallback = '') => {
    const field = block && block.fields && block.fields[fieldName];
    return field && field.value !== undefined ? String(field.value) : fallback;
};

const cStringLiteral = raw => {
    const text = String(raw ?? '');
    if (text.startsWith('"') && text.endsWith('"') && text.length >= 2) {
        return text;
    }
    return `"${text.replace(/(?<!\\)"/g, '\\"')}"`;
};

const cStringLiteralFromText = raw => {
    const text = String(raw ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"')
        .replace(/\r/g, '\\r').replace(/\n/g, '\\n').replace(/\t/g, '\\t');
    return `"${text}"`;
};

const collectJoinedArgs = (blocks, blockId, fallback = '0', ctx = {}) => {
    const block = blocks.getBlock(blockId);
    if (!block) return [fallback];
    if (block.opcode === 'stdio_joinText' || block.opcode === 'operator_join') {
        const leftId = block.inputs && (block.inputs.A || block.inputs.STRING1);
        const rightId = block.inputs && (block.inputs.B || block.inputs.STRING2);
        const left = leftId && (leftId.block || leftId.shadow) ?
            collectJoinedArgs(blocks, leftId.block || leftId.shadow, '', ctx) : [];
        const right = rightId && (rightId.block || rightId.shadow) ?
            collectJoinedArgs(blocks, rightId.block || rightId.shadow, '', ctx) : [];
        return [...left, ...right].filter(Boolean);
    }
    return [exprFromBlock(blocks, blockId, fallback, ctx)];
};

const resolveCustomHeaderSymbol = (block, ctx = {}) => {
    const map = ctx && ctx.customHeaderSymbols;
    if (map && map[block.opcode]) {
        return map[block.opcode];
    }
    return null;
};

const exprFromBlock = (blocks, blockId, fallback = '0', ctx = {}) => {
    const block = blocks.getBlock(blockId);
    if (!block) return fallback;

    const customSym = resolveCustomHeaderSymbol(block, ctx);
    if (customSym) {
        if (customSym.kind === 'token') return customSym.value;
        if (customSym.kind === 'define') return customSym.name;
        if (customSym.kind === 'function') {
            return `${customSym.name}(${getInputValue(blocks, block, 'ARGS', '', ctx)})`;
        }
    }

    switch (block.opcode) {
    case 'text':
        return getFieldValue(block, 'TEXT', fallback);
    case 'math_number':
    case 'math_integer':
    case 'math_whole_number':
    case 'math_positive_number':
        return getFieldValue(block, 'NUM', fallback);
    case 'data_variable': {
        const varName = getFieldValue(block, 'VARIABLE', 'num');
        return varName.replace(/[^a-zA-Z0-9_]/g, '_') || 'num';
    }
    case 'c_header_token':
        return getFieldValue(block, 'HEADER', 'stdio.h');
    case 'c_arithmetic': {
        const left = getInputValue(blocks, block, 'LEFT', '0');
        const op = getFieldValue(block, 'OP', '+');
        const right = getInputValue(blocks, block, 'RIGHT', '0');
        return `(${left} ${op} ${right})`;
    }
    case 'c_compare': {
        const left = getInputValue(blocks, block, 'LEFT', '0');
        const op = getFieldValue(block, 'OP', '==');
        const right = getInputValue(blocks, block, 'RIGHT', '0');
        return `(${left} ${op} ${right})`;
    }
    case 'c_logic': {
        const left = getInputValue(blocks, block, 'LEFT', '0');
        const op = getFieldValue(block, 'OP', '&&');
        const right = getInputValue(blocks, block, 'RIGHT', '0');
        return `(${left} ${op} ${right})`;
    }
    case 'c_not':
        return `(!(${getInputValue(blocks, block, 'VALUE', '0')}))`;
    case 'c_cast':
        return `((${getFieldValue(block, 'TYPE', 'int')})(${getInputValue(blocks, block, 'VALUE', '0')}))`;
    case 'c_sizeof':
        return `sizeof(${getInputValue(blocks, block, 'VALUE', 'int')})`;
    case 'c_element':
        return `${getInputValue(blocks, block, 'ARRAY', 'arr')}[${getInputValue(blocks, block, 'INDEX', '0')}]`;
    case 'c_address':
        return `(&${getInputValue(blocks, block, 'VALUE', 'num')})`;
    case 'c_deref':
        return `(*${getInputValue(blocks, block, 'VALUE', 'ptr')})`;
    case 'c_member':
        return `${getInputValue(blocks, block, 'OBJECT', 's1')}.${getInputValue(blocks, block, 'MEMBER', 'field')}`;
    case 'c_pointer_member':
        return `${getInputValue(blocks, block, 'OBJECT', 'p')}->${getInputValue(blocks, block, 'MEMBER', 'field')}`;
    case 'c_call_value':
        return `${getInputValue(blocks, block, 'NAME', 'fn')}(${getInputValue(blocks, block, 'ARGS', '')})`;
    case 'c_pow':
        return `pow(${getInputValue(blocks, block, 'BASE', '2')}, ${getInputValue(blocks, block, 'EXP', '3')})`;
    case 'c_sqrt':
        return `sqrt(${getInputValue(blocks, block, 'VALUE', '16')})`;
    case 'c_strlen':
        return `strlen(${getInputValue(blocks, block, 'VALUE', 'str')})`;
    case 'c_malloc':
    case 'stdlib_malloc':
        return `malloc(${getInputValue(blocks, block, 'SIZE', '64')})`;
    case 'stdio_menu_formatMenu':
        return getFieldValue(block, 'formatMenu', '%d');
    case 'stdio_menu_escapeMenu':
        return getFieldValue(block, 'escapeMenu', '\\n');
    case 'c_escape_sequence':
        return getFieldValue(block, 'ESC', '\\n');
    case 'c_string_literal':
        return cStringLiteralFromText(getInputValue(blocks, block, 'TEXT', '', ctx));
    case 'stdio_formatSpecifier':
        return getInputValue(blocks, block, 'FMT', '%d', ctx);
    case 'stdio_escapeSequence':
        return getInputValue(blocks, block, 'ESC', '\\n', ctx);
    case 'stdio_joinText':
        return `${getInputValue(blocks, block, 'A', '', ctx)}${getInputValue(blocks, block, 'B', '', ctx)}`;
    case 'operator_join':
        return `${getInputValue(blocks, block, 'STRING1', '', ctx)}${getInputValue(blocks, block, 'STRING2', '', ctx)}`;
    case 'stdio_sprintf':
        return `/* sprintf(${cStringLiteral(getInputValue(blocks, block, 'FORMAT', '%d'))}, ${getInputValue(blocks, block, 'VALUE', '0')}) */ 0`;
    case 'stdio_fopen':
        return `fopen(${cStringLiteral(getInputValue(blocks, block, 'PATH', 'data.txt'))}, ${cStringLiteral(getInputValue(blocks, block, 'MODE', 'r'))})`;
    case 'stdlib_atoi':
        return `atoi(${cStringLiteral(getInputValue(blocks, block, 'STR', '0'))})`;
    case 'stdlib_atof':
        return `atof(${cStringLiteral(getInputValue(blocks, block, 'STR', '0'))})`;
    case 'stdlib_rand':
        return 'rand()';
    case 'stdlib_abs':
        return `abs(${getInputValue(blocks, block, 'NUM', '0')})`;
    case 'raylib_windowShouldClose':
        return ctx.wasm ? 'cinder_should_close()' : 'WindowShouldClose()';
    default:
        return fallback;
    }
};

const statementFromBlock = (blocks, block, depth = 1, ctx = {}) => {
    const pad = INDENT.repeat(depth);
    const customSym = resolveCustomHeaderSymbol(block, ctx);
    if (customSym) {
        if (customSym.kind === 'struct') {
            return `${pad}struct ${customSym.name} ${getInputValue(blocks, block, 'VAR', 'item', ctx)};`;
        }
        if (customSym.kind === 'function') {
            return `${pad}${customSym.name}(${getInputValue(blocks, block, 'ARGS', '', ctx)});`;
        }
    }
    switch (block.opcode) {
    case 'c_var': {
        const type = getFieldValue(block, 'TYPE', 'int');
        const name = getInputValue(blocks, block, 'NAME', 'num');
        const value = getInputValue(blocks, block, 'VALUE', '0');
        return `${pad}${type} ${name} = ${value};`;
    }
    case 'c_assign':
        return `${pad}${getInputValue(blocks, block, 'NAME', 'num')} = ${getInputValue(blocks, block, 'VALUE', '0')};`;
    case 'c_array':
        return `${pad}${getFieldValue(block, 'TYPE', 'int')} ${getInputValue(blocks, block, 'NAME', 'arr')}[${getInputValue(blocks, block, 'SIZE', '5')}];`;
    case 'c_pointer':
        return `${pad}${getFieldValue(block, 'TYPE', 'int')}* ${getInputValue(blocks, block, 'NAME', 'ptr')};`;
    case 'c_struct': {
        const name = getInputValue(blocks, block, 'NAME', 'Student');
        const body = collectStatements(blocks, block, 'BODY', depth + 1);
        return `${pad}struct ${name} {\n${body}\n${pad}};`;
    }
    case 'c_struct_var':
        return `${pad}struct ${getInputValue(blocks, block, 'TYPE', 'Student')} ${getInputValue(blocks, block, 'NAME', 's1')};`;
    case 'c_if': {
        const cond = getInputValue(blocks, block, 'CONDITION', '1');
        const body = collectStatements(blocks, block, 'BODY', depth + 1);
        return `${pad}if (${cond}) {\n${body}\n${pad}}`;
    }
    case 'c_if_else': {
        const cond = getInputValue(blocks, block, 'CONDITION', '1');
        const thenBody = collectStatements(blocks, block, 'THEN', depth + 1);
        const elseBody = collectStatements(blocks, block, 'ELSE', depth + 1);
        return `${pad}if (${cond}) {\n${thenBody}\n${pad}} else {\n${elseBody}\n${pad}}`;
    }
    case 'c_switch': {
        const val = getInputValue(blocks, block, 'VALUE', 'num');
        const body = collectStatements(blocks, block, 'BODY', depth + 1);
        return `${pad}switch (${val}) {\n${body}\n${pad}}`;
    }
    case 'c_case': {
        const val = getInputValue(blocks, block, 'VALUE', '1');
        const body = collectStatements(blocks, block, 'BODY', depth + 1);
        return `${pad}case ${val}:\n${body}`;
    }
    case 'c_default': {
        const body = collectStatements(blocks, block, 'BODY', depth + 1);
        return `${pad}default:\n${body}`;
    }
    case 'c_for': {
        const cond = getInputValue(blocks, block, 'CONDITION', 'i < 10');
        const step = getFieldValue(block, 'STEP', '++');
        const body = collectStatements(blocks, block, 'BODY', depth + 1);
        return `${pad}for (; ${cond}; i${step}) {\n${body}\n${pad}}`;
    }
    case 'c_for_init': {
        const name = getInputValue(blocks, block, 'NAME', 'i');
        const start = getInputValue(blocks, block, 'START', '0');
        const cond = getInputValue(blocks, block, 'CONDITION', 'i < 10');
        const step = getFieldValue(block, 'STEP', '++');
        const body = collectStatements(blocks, block, 'BODY', depth + 1);
        return `${pad}for (int ${name} = ${start}; ${cond}; ${name}${step}) {\n${body}\n${pad}}`;
    }
    case 'c_while': {
        const cond = getInputValue(blocks, block, 'CONDITION', '1');
        const body = collectStatements(blocks, block, 'BODY', depth + 1);
        return `${pad}while (${cond}) {\n${body}\n${pad}}`;
    }
    case 'c_do_while': {
        const cond = getInputValue(blocks, block, 'CONDITION', '0');
        const body = collectStatements(blocks, block, 'BODY', depth + 1);
        return `${pad}do {\n${body}\n${pad}} while (${cond});`;
    }
    case 'c_break':
        return `${pad}break;`;
    case 'c_continue':
        return `${pad}continue;`;
    case 'c_call':
        return `${pad}${getInputValue(blocks, block, 'NAME', 'fn')}(${getInputValue(blocks, block, 'ARGS', '')});`;
    case 'c_return':
        return `${pad}return ${getInputValue(blocks, block, 'VALUE', '0')};`;
    case 'c_printf':
    case 'stdio_printf': {
        const valInput = block.inputs && block.inputs.VALUE;
        const valId = valInput && (valInput.block || valInput.shadow);
        const vals = valId ? collectJoinedArgs(blocks, valId, '0', ctx) : ['0'];
        let rawFmt = getInputValue(blocks, block, 'FORMAT', '%d', ctx);
        const fmtInput = block.inputs && block.inputs.FORMAT;
        const isShadowOnly = fmtInput && !fmtInput.block && fmtInput.shadow;
        if (vals.length === 1 && (isShadowOnly || rawFmt === '%d')) {
            const typeInfo = resolveVarCType(ctx.varTypes, vals[0]);
            if (typeInfo && rawFmt === '%d') {
                rawFmt = formatSpecifierForCType(typeInfo, false);
            }
        }
        const fmtSpecs = rawFmt.match(/%l?[dfscxp]/g) || [rawFmt];
        const finalVals = vals.map((item, idx) => {
            const raw = item.trim();
            const itemFmt = fmtSpecs[idx] || fmtSpecs[0] || '%d';
            const typeInfo = resolveVarCType(ctx.varTypes, raw);
            return needsDereferenceInPrintf(typeInfo, raw, itemFmt) ? `*${raw}` : raw;
        });
        return `${pad}printf(${cStringLiteral(rawFmt)}, ${finalVals.join(', ')});`;
    }
    case 'c_scanf':
    case 'stdio_scanf': {
        const targetInput = block.inputs && block.inputs.TARGET;
        const targetId = targetInput && (targetInput.block || targetInput.shadow);
        const rawTargets = targetId ? collectJoinedArgs(blocks, targetId, 'num', ctx) : ['&num'];
        let fmt = getInputValue(blocks, block, 'FORMAT', '%d', ctx);
        const fmtInput = block.inputs && block.inputs.FORMAT;
        const isShadowOnly = fmtInput && !fmtInput.block && fmtInput.shadow;
        if (rawTargets.length === 1 && (isShadowOnly || fmt === '%d')) {
            const typeInfo = resolveVarCType(ctx.varTypes, rawTargets[0]);
            if (typeInfo && fmt === '%d') {
                fmt = formatSpecifierForCType(typeInfo, true);
            }
        }
        const formats = fmt.match(/%l?[dfscx]/g) || [fmt];
        const formattedTargets = rawTargets.map((item, idx) => {
            const raw = item.trim();
            const itemFmt = formats[idx] || formats[0] || '%d';
            const typeInfo = resolveVarCType(ctx.varTypes, raw);
            return needsAddressOfInScanf(typeInfo, raw, itemFmt) ? `&${raw}` : raw;
        });
        return `${pad}scanf(${cStringLiteral(fmt)}, ${formattedTargets.join(', ')});`;
    }
    case 'c_puts':
    case 'stdio_puts':
        return `${pad}puts(${cStringLiteral(getInputValue(blocks, block, 'TEXT', ''))});`;
    case 'stdio_putchar':
        return `${pad}putchar('${getInputValue(blocks, block, 'CH', 'A').charAt(0) || 'A'}');`;
    case 'c_gets':
        return `${pad}fgets(${getInputValue(blocks, block, 'TARGET', 'str')}, sizeof(${getInputValue(blocks, block, 'TARGET', 'str')}), stdin);`;
    case 'c_fopen':
        return `${pad}FILE* ${getInputValue(blocks, block, 'HANDLE', 'fp')} = fopen(${cStringLiteral(getInputValue(blocks, block, 'PATH', 'data.txt'))}, ${cStringLiteral(getFieldValue(block, 'MODE', 'r'))});`;
    case 'c_fclose':
    case 'stdio_fclose':
        return `${pad}fclose(${getInputValue(blocks, block, 'HANDLE', getInputValue(blocks, block, 'FILE', 'fp'))});`;
    case 'stdio_fprintf':
        return `${pad}fprintf(${getInputValue(blocks, block, 'FILE', 'fp')}, ${cStringLiteral(getInputValue(blocks, block, 'FORMAT', '%s\\n'))}, ${getInputValue(blocks, block, 'VALUE', '""')});`;
    case 'c_strcpy':
        return `${pad}strcpy(${getInputValue(blocks, block, 'DEST', 'dst')}, ${cStringLiteral(getInputValue(blocks, block, 'SRC', 'src'))});`;
    case 'c_free':
    case 'stdlib_free':
        return `${pad}free(${getInputValue(blocks, block, 'PTR', 'ptr')});`;
    case 'stdlib_srand':
        return `${pad}srand(${getInputValue(blocks, block, 'SEED', '1')});`;
    case 'stdlib_exit':
        return `${pad}exit(${getInputValue(blocks, block, 'CODE', '0')});`;
    case 'sdl_init':
        return ctx.wasm ? `${pad}cinder_graphics(1, 1, 0, 0, 0, 0, 0, 0);` : `${pad}SDL_Init(${getInputValue(blocks, block, 'FLAGS', 'SDL_INIT_VIDEO')});`;
    case 'sdl_createWindow':
        return ctx.wasm ? `${pad}cinder_graphics(1, 2, ${getInputValue(blocks, block, 'WIDTH', '480')}, ${getInputValue(blocks, block, 'HEIGHT', '360')}, 0, 0, 0, 0);` : `${pad}SDL_Window* window = SDL_CreateWindow(${cStringLiteral(getInputValue(blocks, block, 'TITLE', 'Cinder SDL'))}, SDL_WINDOWPOS_CENTERED, SDL_WINDOWPOS_CENTERED, ${getInputValue(blocks, block, 'WIDTH', '480')}, ${getInputValue(blocks, block, 'HEIGHT', '360')}, 0);`;
    case 'sdl_setRenderDrawColor':
        return ctx.wasm ? `${pad}cinder_graphics(1, 3, ${getInputValue(blocks, block, 'R', '0')}, ${getInputValue(blocks, block, 'G', '0')}, ${getInputValue(blocks, block, 'B', '0')}, ${getInputValue(blocks, block, 'A', '255')}, 0, 0);` : `${pad}SDL_SetRenderDrawColor(renderer, ${getInputValue(blocks, block, 'R', '0')}, ${getInputValue(blocks, block, 'G', '0')}, ${getInputValue(blocks, block, 'B', '0')}, ${getInputValue(blocks, block, 'A', '255')});`;
    case 'sdl_renderClear':
        return ctx.wasm ? `${pad}cinder_graphics(1, 4, 0, 0, 0, 0, 0, 0);` : `${pad}SDL_RenderClear(renderer);`;
    case 'sdl_renderFillRect':
        return ctx.wasm ? `${pad}cinder_graphics(1, 5, ${getInputValue(blocks, block, 'X', '0')}, ${getInputValue(blocks, block, 'Y', '0')}, ${getInputValue(blocks, block, 'W', '100')}, ${getInputValue(blocks, block, 'H', '100')}, 0, 0);` : `${pad}{ SDL_Rect r = {${getInputValue(blocks, block, 'X', '0')}, ${getInputValue(blocks, block, 'Y', '0')}, ${getInputValue(blocks, block, 'W', '100')}, ${getInputValue(blocks, block, 'H', '100')}}; SDL_RenderFillRect(renderer, &r); }`;
    case 'sdl_renderDrawLine':
        return ctx.wasm ? `${pad}cinder_graphics(1, 6, ${getInputValue(blocks, block, 'X1', '0')}, ${getInputValue(blocks, block, 'Y1', '0')}, ${getInputValue(blocks, block, 'X2', '240')}, ${getInputValue(blocks, block, 'Y2', '180')}, 0, 0);` : `${pad}SDL_RenderDrawLine(renderer, ${getInputValue(blocks, block, 'X1', '0')}, ${getInputValue(blocks, block, 'Y1', '0')}, ${getInputValue(blocks, block, 'X2', '240')}, ${getInputValue(blocks, block, 'Y2', '180')});`;
    case 'sdl_renderPresent':
        return ctx.wasm ? `${pad}cinder_graphics(1, 7, 0, 0, 0, 0, 0, 0);` : `${pad}SDL_RenderPresent(renderer);`;
    case 'sdl_delay':
        return ctx.wasm ? `${pad}cinder_graphics(1, 8, ${getInputValue(blocks, block, 'MS', '16')}, 0, 0, 0, 0, 0);` : `${pad}SDL_Delay(${getInputValue(blocks, block, 'MS', '16')});`;
    case 'sdl_quit':
        return ctx.wasm ? `${pad}cinder_graphics(1, 9, 0, 0, 0, 0, 0, 0);` : `${pad}SDL_Quit();`;
    case 'raylib_initWindow':
        return ctx.wasm ? `${pad}cinder_graphics(2, 1, ${getInputValue(blocks, block, 'WIDTH', '480')}, ${getInputValue(blocks, block, 'HEIGHT', '360')}, 0, 0, 0, 0);` : `${pad}InitWindow(${getInputValue(blocks, block, 'WIDTH', '480')}, ${getInputValue(blocks, block, 'HEIGHT', '360')}, ${cStringLiteral(getInputValue(blocks, block, 'TITLE', 'Cinder raylib'))});`;
    case 'raylib_beginDrawing':
        return ctx.wasm ? `${pad}cinder_graphics(2, 2, 0, 0, 0, 0, 0, 0);` : `${pad}BeginDrawing();`;
    case 'raylib_clearBackground':
        return ctx.wasm ? `${pad}cinder_graphics(2, 3, ${getInputValue(blocks, block, 'COLOR', '16119285')}, 0, 0, 0, 0, 0);` : `${pad}ClearBackground(${getInputValue(blocks, block, 'COLOR', 'RAYWHITE')});`;
    case 'raylib_drawRectangle':
        return ctx.wasm ? `${pad}cinder_graphics(2, 4, ${getInputValue(blocks, block, 'X', '50')}, ${getInputValue(blocks, block, 'Y', '50')}, ${getInputValue(blocks, block, 'W', '120')}, ${getInputValue(blocks, block, 'H', '80')}, ${getInputValue(blocks, block, 'COLOR', '15149367')}, 0);` : `${pad}DrawRectangle(${getInputValue(blocks, block, 'X', '50')}, ${getInputValue(blocks, block, 'Y', '50')}, ${getInputValue(blocks, block, 'W', '120')}, ${getInputValue(blocks, block, 'H', '80')}, ${getInputValue(blocks, block, 'COLOR', 'RED')});`;
    case 'raylib_drawCircle':
        return ctx.wasm ? `${pad}cinder_graphics(2, 5, ${getInputValue(blocks, block, 'X', '240')}, ${getInputValue(blocks, block, 'Y', '180')}, ${getInputValue(blocks, block, 'RADIUS', '40')}, ${getInputValue(blocks, block, 'COLOR', '31217')}, 0, 0);` : `${pad}DrawCircle(${getInputValue(blocks, block, 'X', '240')}, ${getInputValue(blocks, block, 'Y', '180')}, ${getInputValue(blocks, block, 'RADIUS', '40')}, ${getInputValue(blocks, block, 'COLOR', 'BLUE')});`;
    case 'raylib_drawLine':
        return ctx.wasm ? `${pad}cinder_graphics(2, 6, ${getInputValue(blocks, block, 'X1', '0')}, ${getInputValue(blocks, block, 'Y1', '0')}, ${getInputValue(blocks, block, 'X2', '480')}, ${getInputValue(blocks, block, 'Y2', '360')}, ${getInputValue(blocks, block, 'COLOR', '58416')}, 0);` : `${pad}DrawLine(${getInputValue(blocks, block, 'X1', '0')}, ${getInputValue(blocks, block, 'Y1', '0')}, ${getInputValue(blocks, block, 'X2', '480')}, ${getInputValue(blocks, block, 'Y2', '360')}, ${getInputValue(blocks, block, 'COLOR', 'GREEN')});`;
    case 'raylib_drawText':
        return ctx.wasm ? `${pad}cinder_graphics(2, 7, ${cStringLiteral(getInputValue(blocks, block, 'TEXT', 'Hello raylib!'))}, ${getInputValue(blocks, block, 'X', '20')}, ${getInputValue(blocks, block, 'Y', '20')}, ${getInputValue(blocks, block, 'SIZE', '20')}, ${getInputValue(blocks, block, 'COLOR', '5263440')}, 0);` : `${pad}DrawText(${cStringLiteral(getInputValue(blocks, block, 'TEXT', 'Hello raylib!'))}, ${getInputValue(blocks, block, 'X', '20')}, ${getInputValue(blocks, block, 'Y', '20')}, ${getInputValue(blocks, block, 'SIZE', '20')}, ${getInputValue(blocks, block, 'COLOR', 'DARKGRAY')});`;
    case 'raylib_endDrawing':
        return ctx.wasm ? `${pad}cinder_graphics(2, 8, 0, 0, 0, 0, 0, 0);` : `${pad}EndDrawing();`;
    case 'raylib_closeWindow':
        return ctx.wasm ? `${pad}cinder_graphics(2, 9, 0, 0, 0, 0, 0, 0);` : `${pad}CloseWindow();`;
    case 'cinder_gl_init':
        return ctx.wasm ? `${pad}cinder_graphics(3, 1, 0, 0, 0, 0, 0, 0);` : `${pad}CinderGL_Init();`;
    case 'cinder_gl_drawSprite':
        return ctx.wasm ? `${pad}cinder_graphics(3, 2, ${cStringLiteral(getInputValue(blocks, block, 'SPRITE', 'Sprite1'))}, ${getInputValue(blocks, block, 'X', '0')}, ${getInputValue(blocks, block, 'Y', '0')}, ${getInputValue(blocks, block, 'SIZE', '100')}, 0, 0);` : `${pad}CinderGL_DrawSprite(${cStringLiteral(getInputValue(blocks, block, 'SPRITE', 'Sprite1'))}, ${getInputValue(blocks, block, 'X', '0')}, ${getInputValue(blocks, block, 'Y', '0')}, ${getInputValue(blocks, block, 'SIZE', '100')});`;
    case 'cinder_gl_setSpriteCostume':
        return ctx.wasm ? `${pad}cinder_graphics(3, 3, ${cStringLiteral(getInputValue(blocks, block, 'SPRITE', 'Sprite1'))}, ${getInputValue(blocks, block, 'COSTUME', '1')}, 0, 0, 0, 0);` : `${pad}CinderGL_SetSpriteCostume(${cStringLiteral(getInputValue(blocks, block, 'SPRITE', 'Sprite1'))}, ${getInputValue(blocks, block, 'COSTUME', '1')});`;
    case 'cinder_gl_setSpriteVisible':
        return ctx.wasm ? `${pad}cinder_graphics(3, 4, ${cStringLiteral(getInputValue(blocks, block, 'SPRITE', 'Sprite1'))}, ${getFieldValue(block, 'VISIBLE', '1')}, 0, 0, 0, 0);` : `${pad}CinderGL_SetSpriteVisible(${cStringLiteral(getInputValue(blocks, block, 'SPRITE', 'Sprite1'))}, ${getFieldValue(block, 'VISIBLE', '1')});`;
    case 'cinder_gl_setSpriteEffect': {
        const effects = {color: 0, ghost: 1, brightness: 2};
        const effect = effects[getFieldValue(block, 'EFFECT', 'ghost')] ?? 1;
        return ctx.wasm ? `${pad}cinder_graphics(3, 5, ${cStringLiteral(getInputValue(blocks, block, 'SPRITE', 'Sprite1'))}, ${effect}, ${getInputValue(blocks, block, 'VALUE', '0')}, 0, 0, 0);` : `${pad}CinderGL_SetSpriteEffect(${cStringLiteral(getInputValue(blocks, block, 'SPRITE', 'Sprite1'))}, ${effect}, ${getInputValue(blocks, block, 'VALUE', '0')});`;
    }
    case 'cinder_gl_setBackdrop':
        return ctx.wasm ? `${pad}cinder_graphics(3, 6, ${getInputValue(blocks, block, 'BACKDROP', '1')}, 0, 0, 0, 0, 0);` : `${pad}CinderGL_SetBackdrop(${getInputValue(blocks, block, 'BACKDROP', '1')});`;
    case 'cinder_gl_setBackdropByName':
        return ctx.wasm ? `${pad}cinder_graphics(3, 7, ${cStringLiteral(getInputValue(blocks, block, 'BACKDROP', 'backdrop1'))}, 0, 0, 0, 0, 0);` : `${pad}CinderGL_SetBackdropByName(${cStringLiteral(getInputValue(blocks, block, 'BACKDROP', 'backdrop1'))});`;
    default:
        return `${pad}/* ${block.opcode} */`;
    }
};

const collectStatements = (blocks, parentBlock, inputName, depth, ctx = activeCtx) => {
    const input = parentBlock && parentBlock.inputs && parentBlock.inputs[inputName];
    if (!input || !input.block) return '';
    const lines = [];
    let currentId = input.block;
    while (currentId) {
        const block = blocks.getBlock(currentId);
        if (!block) break;
        lines.push(statementFromBlock(blocks, block, depth, ctx));
        currentId = block.next;
    }
    return lines.join('\n');
};

export const generateCSourceFromVM = (vm, options = {}) => {
    const target = vm && (vm.editingTarget || (vm.runtime && vm.runtime.getTargetForStage()));
    const blocks = target && target.blocks;
    const ctx = {
        varTypes: collectVarTypesFromVMBlocks(blocks),
        customHeaderSymbols: (vm && vm.runtime && vm.runtime.cinderCustomHeaderSymbols) || null,
        wasm: Boolean(options.wasm)
    };
    const prevCtx = activeCtx;
    activeCtx = ctx;
    try {

    const includes = new Set();
    const preprocessorLines = [];
    const functions = [];
    let mainBody = '';
    const looseStatements = [];

    if (vm && vm.extensionManager && !ctx.wasm) {
        if (vm.extensionManager.isExtensionLoaded('stdio')) includes.add('<stdio.h>');
        if (vm.extensionManager.isExtensionLoaded('stdlib')) includes.add('<stdlib.h>');
        if (vm.extensionManager.isExtensionLoaded('sdl')) includes.add('<SDL2/SDL.h>');
        if (vm.extensionManager.isExtensionLoaded('raylib')) includes.add('"raylib.h"');
    }

    if (blocks) {
        for (const topId of blocks.getScripts()) {
            const top = blocks.getBlock(topId);
            if (!top) continue;
            if (top.opcode === 'c_include') {
                const header = getInputValue(blocks, top, 'HEADER', 'stdio.h', ctx).trim();
                const formatted = header.startsWith('<') || header.startsWith('"') ? header : `<${header}>`;
                includes.add(formatted);
            } else if (top.opcode === 'c_include_local') {
                const header = getInputValue(blocks, top, 'HEADER', '"my.h"', ctx).trim();
                const formatted = header.startsWith('"') ? header : `"${header.replace(/^"|"$/g, '')}"`;
                includes.add(formatted);
            } else if (top.opcode === 'c_define') {
                preprocessorLines.push(`#define ${getInputValue(blocks, top, 'NAME', 'PI', ctx)} ${getInputValue(blocks, top, 'VALUE', '3.14', ctx)}`);
            } else if (top.opcode === 'c_define_macro') {
                preprocessorLines.push(`#define ${getInputValue(blocks, top, 'NAME', 'ADD(a,b)', ctx)} ${getInputValue(blocks, top, 'VALUE', '(a)+(b)', ctx)}`);
            } else if (top.opcode === 'c_pragma_once') {
                preprocessorLines.unshift('#pragma once');
            } else if (top.opcode === 'c_undef') {
                preprocessorLines.push(`#undef ${getInputValue(blocks, top, 'NAME', 'PI', ctx)}`);
            } else if (top.opcode === 'c_main') {
                mainBody = collectStatements(blocks, top, 'BODY', 1, ctx);
            } else if (top.opcode === 'c_function') {
                const ret = getFieldValue(top, 'TYPE', 'void');
                const name = getInputValue(blocks, top, 'NAME', 'fn', ctx);
                const params = getInputValue(blocks, top, 'PARAMS', 'void', ctx) || 'void';
                const body = collectStatements(blocks, top, 'BODY', 1, ctx);
                functions.push(`${ret} ${name}(${params}) {\n${body}\n}`);
            } else {
                let currentId = topId;
                while (currentId) {
                    const block = blocks.getBlock(currentId);
                    if (!block) break;
                    looseStatements.push(statementFromBlock(blocks, block, 1, ctx));
                    currentId = block.next;
                }
            }
        }
    }

    const headerSection = Array.from(includes).map(inc => `#include ${inc}`).join('\n');
    const ppSection = preprocessorLines.join('\n');
    const fnSection = functions.join('\n\n');
    const finalMainBody = [mainBody, looseStatements.join('\n')].filter(Boolean).join('\n');
    const mainSection = `int main(void) {\n${finalMainBody}${finalMainBody ? '\n' : ''}${INDENT}return 0;\n}`;

        return [headerSection, ppSection, fnSection, mainSection]
            .filter(Boolean)
            .join('\n\n') + '\n';
    } finally {
        activeCtx = prevCtx;
    }
};

export const downloadFile = (filename, content, mimeType = 'text/plain;charset=utf-8') => {
    const blob = content instanceof Uint8Array ?
        new Blob([content], {type: mimeType}) :
        new Blob([String(content)], {type: mimeType});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
};
