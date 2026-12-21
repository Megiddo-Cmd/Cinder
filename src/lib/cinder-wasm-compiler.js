// Self-contained C-to-WebAssembly (.wasm) compiler and runner for Cinder.
import {generateCSourceFromVM} from './cinder-c-generator';
const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

const encodeULEB = value => {
    const out = [];
    let v = value >>> 0;
    do {
        let byte = v & 0x7f;
        v >>>= 7;
        if (v !== 0) byte |= 0x80;
        out.push(byte);
    } while (v !== 0);
    return out;
};

const encodeSLEB = value => {
    const out = [];
    let v = value | 0;
    let more = true;
    while (more) {
        let byte = v & 0x7f;
        v >>= 7;
        const signBit = (byte & 0x40) !== 0;
        if ((v === 0 && !signBit) || (v === -1 && signBit)) {
            more = false;
        } else {
            byte |= 0x80;
        }
        out.push(byte);
    }
    return out;
};

const encodeStr = str => {
    const bytes = Array.from(textEncoder.encode(str));
    return [...encodeULEB(bytes.length), ...bytes];
};

const section = (id, payload) => [id, ...encodeULEB(payload.length), ...payload];

const tokenizeC = source => {
    const tokens = [];
    let i = 0;
    while (i < source.length) {
        const ch = source[i];
        if (/\s/.test(ch)) {
            i++;
            continue;
        }
        if (ch === '#') {
            while (i < source.length && source[i] !== '\n') i++;
            continue;
        }
        if (ch === '/' && source[i + 1] === '/') {
            while (i < source.length && source[i] !== '\n') i++;
            continue;
        }
        if (ch === '/' && source[i + 1] === '*') {
            i += 2;
            while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) i++;
            i += 2;
            continue;
        }
        if (ch === '"' || ch === "'") {
            const quote = ch;
            let str = '';
            i++;
            while (i < source.length && source[i] !== quote) {
                if (source[i] === '\\' && i + 1 < source.length) {
                    const esc = source[i + 1];
                    str += esc === 'n' ? '\n' :
                        esc === 't' ? '\t' :
                            esc === 'r' ? '\r' :
                                esc === '0' ? '\0' :
                                    esc;
                    i += 2;
                } else {
                    str += source[i++];
                }
            }
            i++;
            tokens.push({type: quote === '"' ? 'STRING' : 'CHAR', value: str});
            continue;
        }
        if (/[0-9]/.test(ch)) {
            let num = '';
            while (i < source.length && /[0-9.]/.test(source[i])) num += source[i++];
            tokens.push({type: 'NUMBER', value: Math.trunc(Number(num))});
            continue;
        }
        if (/[a-zA-Z_]/.test(ch)) {
            let id = '';
            while (i < source.length && /[a-zA-Z0-9_]/.test(source[i])) id += source[i++];
            tokens.push({type: 'IDENT', value: id});
            continue;
        }
        const two = source.slice(i, i + 2);
        if (['==', '!=', '<=', '>=', '&&', '||', '++', '--', '+=', '-='].includes(two)) {
            tokens.push({type: 'OP', value: two});
            i += 2;
            continue;
        }
        tokens.push({type: 'OP', value: ch});
        i++;
    }
    return tokens;
};

// WASM Opcodes
const OP = {
    UNREACHABLE: 0x00,
    BLOCK: 0x02,
    LOOP: 0x03,
    IF: 0x04,
    ELSE: 0x05,
    END: 0x0b,
    BR: 0x0c,
    BR_IF: 0x0d,
    RETURN: 0x0f,
    CALL: 0x10,
    DROP: 0x1a,
    LOCAL_GET: 0x20,
    LOCAL_SET: 0x21,
    I32_CONST: 0x41,
    I32_EQZ: 0x45,
    I32_EQ: 0x46,
    I32_NE: 0x47,
    I32_LT_S: 0x48,
    I32_GT_S: 0x4a,
    I32_LE_S: 0x4c,
    I32_GE_S: 0x4e,
    I32_ADD: 0x6a,
    I32_SUB: 0x6b,
    I32_MUL: 0x6c,
    I32_DIV_S: 0x6d,
    I32_REM_S: 0x6f
};

const TYPE_I32 = 0x7f;
const TYPE_VOID = 0x40;
const BUILTIN_HEADERS = new Set([
    'math.h',
    'raylib.h',
    'SDL.h',
    'CinderGL.h',
    'CinderGL.hpp',
    'stdio.h',
    'stdlib.h',
    'string.h'
]);

const preprocessCWithMemFS = (source, memFS = {}, depth = 0, defines = Object.create(null)) => {
    if (depth > 8) {
        throw new Error('C header include nesting exceeds the supported limit of 8.');
    }
    const lines = String(source || '').split(/\r?\n/);
    const out = [];
    for (const line of lines) {
        const incMatch = line.match(/^\s*#include\s+"([^"]+)"/);
        if (incMatch) {
            const filename = incMatch[1].replace(/\\/g, '/').replace(/^\/workspace\//, '').replace(/^\/+/, '');
            const basename = filename.split('/').pop();
            const paths = [`/workspace/${filename}`, filename, `/workspace/${basename}`, basename];
            const path = paths.find(candidate => Object.prototype.hasOwnProperty.call(memFS, candidate));
            if (path && typeof memFS[path] === 'string') {
                out.push(preprocessCWithMemFS(memFS[path], memFS, depth + 1, defines));
                continue;
            }
            if (BUILTIN_HEADERS.has(basename)) continue;
            throw new Error(`Could not find C header "${incMatch[1]}" in /workspace.`);
        }
        const defMatch = line.match(/^\s*#define\s+([A-Za-z_][A-Za-z0-9_]*)\s+(.+)$/);
        if (defMatch) {
            defines[defMatch[1]] = defMatch[2].trim();
            continue;
        }
        let expanded = line;
        for (const [name, val] of Object.entries(defines)) {
            expanded = expanded.replace(new RegExp(`\\b${name}\\b`, 'g'), val);
        }
        out.push(expanded);
    }
    return out.join('\n');
};

export const compileCToWasm = (cSource, memFS = {}) => {
    const preprocessed = preprocessCWithMemFS(cSource, memFS);
    const tokens = tokenizeC(preprocessed);
    let pos = 0;

    const peek = () => tokens[pos] || null;
    const consume = () => tokens[pos++] || null;
    const match = (type, value) => {
        const t = peek();
        if (t && t.type === type && (value === undefined || t.value === value)) {
            pos++;
            return t;
        }
        return null;
    };
    const expect = (type, value) => {
        const t = match(type, value);
        if (!t) {
            const got = peek() ? `${peek().type}(${peek().value})` : 'EOF';
            throw new Error(`Expected ${value || type}, got ${got}`);
        }
        return t;
    };

    const stringSegments = [];
    let dataOffset = 1024;
    const internString = str => {
        const bytes = Array.from(textEncoder.encode(str));
        const ptr = dataOffset;
        stringSegments.push({offset: ptr, bytes});
        dataOffset += bytes.length + 1;
        return {ptr, len: bytes.length};
    };

    const locals = new Map();
    const getOrAddLocal = name => {
        if (!locals.has(name)) {
            locals.set(name, locals.size);
        }
        return locals.get(name);
    };

    // Host imports indices:
    // 0: env.print_str(ptr, len) -> void
    // 1: env.print_i32(val) -> void
    // 2: env.putchar(ch) -> void
    // 3: env.rand() -> i32
    const code = [];
    const emit = (...bytes) => code.push(...bytes);

    const parseGraphicsCall = () => {
        let count = 0;
        if (!match('OP', ')')) {
            do { parseExpr(); count++; } while (match('OP', ','));
            expect('OP', ')');
        }
        while (count++ < 8) emit(OP.I32_CONST, ...encodeSLEB(0));
        emit(OP.CALL, ...encodeULEB(4));
    };
    const COLOR_CONSTANTS = {LIGHTGRAY: 13158600, GRAY: 8553090, DARKGRAY: 5263440, YELLOW: 16644352, GOLD: 16763904, ORANGE: 16752896, PINK: 16739778, RED: 15083831, MAROON: 12460343, GREEN: 58416, LIME: 40495, DARKGREEN: 29996, SKYBLUE: 6733823, BLUE: 31217, DARKBLUE: 21164, PURPLE: 13138687, VIOLET: 8862910, DARKPURPLE: 7348094, BEIGE: 13873283, BROWN: 8350287, DARKBROWN: 4996911, WHITE: 16777215, BLACK: 0, MAGENTA: 16711935, RAYWHITE: 16119285, color1: 11549230, color2: 9579297, color3: 7874591, SDL_INIT_VIDEO: 32, SDL_WINDOWPOS_CENTERED: 0};

    const parsePrimary = () => {
        const t = peek();
        if (!t) throw new Error('Unexpected end of expression');
        if (t.type === 'NUMBER') {
            consume();
            emit(OP.I32_CONST, ...encodeSLEB(t.value));
            return;
        }
        if (t.type === 'CHAR') {
            consume();
            emit(OP.I32_CONST, ...encodeSLEB(t.value.charCodeAt(0) || 0));
            return;
        }
        if (t.type === 'STRING') {
            consume();
            const {ptr} = internString(t.value);
            emit(OP.I32_CONST, ...encodeSLEB(ptr));
            return;
        }
        if (match('OP', '(')) {
            parseExpr();
            expect('OP', ')');
            return;
        }
        if (t.type === 'IDENT') {
            consume();
            if (Object.prototype.hasOwnProperty.call(COLOR_CONSTANTS, t.value)) {
                emit(OP.I32_CONST, ...encodeSLEB(COLOR_CONSTANTS[t.value]));
                return;
            }
            if (match('OP', '(')) {
                if (t.value === 'cinder_graphics') { parseGraphicsCall(); return; }
                if (t.value === 'cinder_should_close') { expect('OP', ')'); emit(OP.CALL, ...encodeULEB(5)); return; }
                if (t.value === 'rand') {
                    expect('OP', ')');
                    emit(OP.CALL, ...encodeULEB(3));
                    return;
                }
                if (t.value === 'abs') {
                    parseExpr();
                    expect('OP', ')');
                    // abs(x): if (x < 0) -x else x -> store in __tmp
                    const tmp = getOrAddLocal('__abs_tmp');
                    emit(OP.LOCAL_SET, ...encodeULEB(tmp));
                    emit(OP.LOCAL_GET, ...encodeULEB(tmp));
                    emit(OP.I32_CONST, ...encodeSLEB(0));
                    emit(OP.I32_LT_S);
                    emit(OP.IF, TYPE_I32);
                    emit(OP.I32_CONST, ...encodeSLEB(0));
                    emit(OP.LOCAL_GET, ...encodeULEB(tmp));
                    emit(OP.I32_SUB);
                    emit(OP.ELSE);
                    emit(OP.LOCAL_GET, ...encodeULEB(tmp));
                    emit(OP.END);
                    return;
                }
                while (peek() && !match('OP', ')')) {
                    parseExpr();
                    emit(OP.DROP);
                    match('OP', ',');
                }
                emit(OP.I32_CONST, ...encodeSLEB(0));
                return;
            }
            const idx = getOrAddLocal(t.value);
            emit(OP.LOCAL_GET, ...encodeULEB(idx));
            return;
        }
        throw new Error(`Unexpected token in expression: ${t.value}`);
    };

    const parseUnary = () => {
        if (match('OP', '-')) {
            emit(OP.I32_CONST, ...encodeSLEB(0));
            parseUnary();
            emit(OP.I32_SUB);
            return;
        }
        if (match('OP', '!')) {
            parseUnary();
            emit(OP.I32_EQZ);
            return;
        }
        parsePrimary();
    };

    const parseMul = () => {
        parseUnary();
        while (peek() && peek().type === 'OP' && ['*', '/', '%'].includes(peek().value)) {
            const op = consume().value;
            parseUnary();
            emit(op === '*' ? OP.I32_MUL : op === '/' ? OP.I32_DIV_S : OP.I32_REM_S);
        }
    };

    const parseAdd = () => {
        parseMul();
        while (peek() && peek().type === 'OP' && ['+', '-'].includes(peek().value)) {
            const op = consume().value;
            parseMul();
            emit(op === '+' ? OP.I32_ADD : OP.I32_SUB);
        }
    };

    const parseCmp = () => {
        parseAdd();
        while (peek() && peek().type === 'OP' && ['==', '!=', '<', '>', '<=', '>='].includes(peek().value)) {
            const op = consume().value;
            parseAdd();
            const map = {
                '==': OP.I32_EQ,
                '!=': OP.I32_NE,
                '<': OP.I32_LT_S,
                '>': OP.I32_GT_S,
                '<=': OP.I32_LE_S,
                '>=': OP.I32_GE_S
            };
            emit(map[op]);
        }
    };

    const parseLogic = () => {
        parseCmp();
        while (peek() && peek().type === 'OP' && ['&&', '||'].includes(peek().value)) {
            const op = consume().value;
            parseCmp();
            if (op === '&&') {
                emit(OP.I32_MUL);
                emit(OP.I32_CONST, ...encodeSLEB(0));
                emit(OP.I32_NE);
            } else {
                emit(OP.I32_ADD);
                emit(OP.I32_CONST, ...encodeSLEB(0));
                emit(OP.I32_NE);
            }
        }
    };

    const parseExpr = () => parseLogic();

    const isTypeKeyword = val => ['int', 'float', 'double', 'char', 'long', 'short', 'void'].includes(val);

    const parseStatement = () => {
        const t = peek();
        if (!t) return;
        if (match('OP', '{')) {
            while (peek() && !match('OP', '}')) {
                parseStatement();
            }
            return;
        }
        if (match('OP', ';')) return;

        if (t.type === 'IDENT' && isTypeKeyword(t.value)) {
            consume();
            while (match('OP', '*')) { /* pointer */ }
            const name = expect('IDENT').value;
            const idx = getOrAddLocal(name);
            if (match('OP', '[')) {
                while (peek() && !match('OP', ']')) consume();
                expect('OP', ';');
                return;
            }
            if (match('OP', '=')) {
                parseExpr();
                emit(OP.LOCAL_SET, ...encodeULEB(idx));
            } else {
                emit(OP.I32_CONST, ...encodeSLEB(0));
                emit(OP.LOCAL_SET, ...encodeULEB(idx));
            }
            expect('OP', ';');
            return;
        }

        if (match('IDENT', 'if')) {
            expect('OP', '(');
            parseExpr();
            expect('OP', ')');
            emit(OP.IF, TYPE_VOID);
            parseStatement();
            if (match('IDENT', 'else')) {
                emit(OP.ELSE);
                parseStatement();
            }
            emit(OP.END);
            return;
        }

        if (match('IDENT', 'while')) {
            expect('OP', '(');
            emit(OP.BLOCK, TYPE_VOID);
            emit(OP.LOOP, TYPE_VOID);
            parseExpr();
            expect('OP', ')');
            emit(OP.I32_EQZ);
            emit(OP.BR_IF, ...encodeULEB(1));
            parseStatement();
            emit(OP.BR, ...encodeULEB(0));
            emit(OP.END);
            emit(OP.END);
            return;
        }

        if (match('IDENT', 'for')) {
            expect('OP', '(');
            if (!match('OP', ';')) {
                parseStatement();
            }
            emit(OP.BLOCK, TYPE_VOID);
            emit(OP.LOOP, TYPE_VOID);
            if (!match('OP', ';')) {
                parseExpr();
                expect('OP', ';');
                emit(OP.I32_EQZ);
                emit(OP.BR_IF, ...encodeULEB(1));
            }
            // Capture step tokens until ')'
            const stepTokens = [];
            let depth = 0;
            while (peek()) {
                if (peek().type === 'OP' && peek().value === '(') depth++;
                if (peek().type === 'OP' && peek().value === ')') {
                    if (depth === 0) break;
                    depth--;
                }
                stepTokens.push(consume());
            }
            expect('OP', ')');
            parseStatement();
            if (stepTokens.length > 0) {
                const savedTokens = tokens.splice(pos, 0, ...stepTokens, {type: 'OP', value: ';'});
                void savedTokens;
                parseStatement();
            }
            emit(OP.BR, ...encodeULEB(0));
            emit(OP.END);
            emit(OP.END);
            return;
        }

        if (match('IDENT', 'return')) {
            if (!match('OP', ';')) {
                parseExpr();
                expect('OP', ';');
            } else {
                emit(OP.I32_CONST, ...encodeSLEB(0));
            }
            emit(OP.RETURN);
            return;
        }

        if (match('IDENT', 'puts')) {
            expect('OP', '(');
            const strTok = expect('STRING');
            expect('OP', ')');
            expect('OP', ';');
            const {ptr, len} = internString(`${strTok.value}\n`);
            emit(OP.I32_CONST, ...encodeSLEB(ptr));
            emit(OP.I32_CONST, ...encodeSLEB(len));
            emit(OP.CALL, ...encodeULEB(0));
            return;
        }

        if (match('IDENT', 'putchar')) {
            expect('OP', '(');
            parseExpr();
            expect('OP', ')');
            expect('OP', ';');
            emit(OP.CALL, ...encodeULEB(2));
            return;
        }

        if (match('IDENT', 'printf')) {
            expect('OP', '(');
            const fmtTok = expect('STRING');
            const fmt = fmtTok.value;
            if (match('OP', ',')) {
                const specMatch = fmt.match(/%l?[dfscx]/);
                if (!specMatch) {
                    parseExpr();
                    emit(OP.DROP);
                    const {ptr, len} = internString(fmt);
                    emit(OP.I32_CONST, ...encodeSLEB(ptr));
                    emit(OP.I32_CONST, ...encodeULEB(len));
                    emit(OP.CALL, ...encodeULEB(0));
                } else {
                    const before = fmt.slice(0, specMatch.index);
                    const after = fmt.slice(specMatch.index + specMatch[0].length);
                    if (before) {
                        const seg = internString(before);
                        emit(OP.I32_CONST, ...encodeSLEB(seg.ptr));
                        emit(OP.I32_CONST, ...encodeSLEB(seg.len));
                        emit(OP.CALL, ...encodeULEB(0));
                    }
                    if (specMatch[0] === '%s' && peek() && peek().type === 'STRING') {
                        const s = consume().value;
                        const seg = internString(s);
                        emit(OP.I32_CONST, ...encodeSLEB(seg.ptr));
                        emit(OP.I32_CONST, ...encodeSLEB(seg.len));
                        emit(OP.CALL, ...encodeULEB(0));
                    } else if (specMatch[0] === '%c') {
                        parseExpr();
                        emit(OP.CALL, ...encodeULEB(2));
                    } else {
                        parseExpr();
                        emit(OP.CALL, ...encodeULEB(1));
                    }
                    if (after) {
                        const seg = internString(after);
                        emit(OP.I32_CONST, ...encodeSLEB(seg.ptr));
                        emit(OP.I32_CONST, ...encodeSLEB(seg.len));
                        emit(OP.CALL, ...encodeULEB(0));
                    }
                }
            } else {
                const {ptr, len} = internString(fmt);
                emit(OP.I32_CONST, ...encodeSLEB(ptr));
                emit(OP.I32_CONST, ...encodeSLEB(len));
                emit(OP.CALL, ...encodeULEB(0));
            }
            expect('OP', ')');
            expect('OP', ';');
            return;
        }

        if (t.type === 'IDENT') {
            const name = consume().value;
            if (match('OP', '=')) {
                const idx = getOrAddLocal(name);
                parseExpr();
                emit(OP.LOCAL_SET, ...encodeULEB(idx));
                expect('OP', ';');
                return;
            }
            if (match('OP', '++') || match('OP', '--')) {
                const op = tokens[pos - 1].value;
                const idx = getOrAddLocal(name);
                emit(OP.LOCAL_GET, ...encodeULEB(idx));
                emit(OP.I32_CONST, ...encodeSLEB(1));
                emit(op === '++' ? OP.I32_ADD : OP.I32_SUB);
                emit(OP.LOCAL_SET, ...encodeULEB(idx));
                match('OP', ';');
                return;
            }
            if (match('OP', '(')) {
                if (name === 'cinder_graphics') {
                    parseGraphicsCall();
                    expect('OP', ';');
                    return;
                }
                while (peek() && !match('OP', ')')) {
                    if (peek().type === 'STRING') {
                        consume();
                    } else {
                        parseExpr();
                        emit(OP.DROP);
                    }
                    match('OP', ',');
                }
                expect('OP', ';');
                return;
            }
        }

        // Skip unsupported statement gracefully
        while (peek() && !match('OP', ';') && !match('OP', '}')) {
            consume();
        }
    };

    // Find main(...) { ... }
    let foundMain = false;
    while (peek()) {
        if (peek().type === 'IDENT' && peek().value === 'main') {
            consume();
            expect('OP', '(');
            while (peek() && !match('OP', ')')) consume();
            if (peek() && peek().type === 'OP' && peek().value === '{') {
                foundMain = true;
                parseStatement();
                break;
            }
        } else {
            consume();
        }
    }

    if (!foundMain) {
        throw new Error('Could not find int main(void) { ... }');
    }

    emit(OP.I32_CONST, ...encodeSLEB(0));
    emit(OP.END);

    // Build WASM module sections
    // Types:
    // 0: (i32, i32) -> void
    // 1: (i32) -> void
    // 2: () -> i32
    const typeSection = section(1, [
        ...encodeULEB(5),
        0x60, 2, TYPE_I32, TYPE_I32, 0,
        0x60, 1, TYPE_I32, 0,
        0x60, 0, 1, TYPE_I32,
        0x60, 8, TYPE_I32, TYPE_I32, TYPE_I32, TYPE_I32, TYPE_I32, TYPE_I32, TYPE_I32, TYPE_I32, 0,
        0x60, 0, 1, TYPE_I32
    ]);

    const importEntry = (name, typeIdx) => [
        ...encodeStr('env'),
        ...encodeStr(name),
        0x00,
        ...encodeULEB(typeIdx)
    ];

    const importSection = section(2, [
        ...encodeULEB(6),
        ...importEntry('print_str', 0),
        ...importEntry('print_i32', 1),
        ...importEntry('putchar', 1),
        ...importEntry('rand', 2),
        ...importEntry('cinder_graphics', 3),
        ...importEntry('cinder_should_close', 4)
    ]);

    // Function 6 is main (type 2: () -> i32)
    const funcSection = section(3, [
        ...encodeULEB(1),
        ...encodeULEB(2)
    ]);

    const memorySection = section(5, [
        ...encodeULEB(1),
        0x00,
        ...encodeULEB(1)
    ]);

    const exportSection = section(7, [
        ...encodeULEB(2),
        ...encodeStr('memory'), 0x02, ...encodeULEB(0),
        ...encodeStr('main'), 0x00, ...encodeULEB(6)
    ]);

    const localDecls = locals.size > 0 ?
        [...encodeULEB(1), ...encodeULEB(locals.size), TYPE_I32] :
        [...encodeULEB(0)];
    const bodyBytes = [...localDecls, ...code];
    const codeSection = section(10, [
        ...encodeULEB(1),
        ...encodeULEB(bodyBytes.length),
        ...bodyBytes
    ]);

    const dataSection = section(11, [
        ...encodeULEB(stringSegments.length),
        ...stringSegments.flatMap(seg => [
            0x00,
            OP.I32_CONST, ...encodeSLEB(seg.offset), OP.END,
            ...encodeULEB(seg.bytes.length),
            ...seg.bytes
        ])
    ]);

    return new Uint8Array([
        0x00, 0x61, 0x73, 0x6d, // \0asm
        0x01, 0x00, 0x00, 0x00, // version 1
        ...typeSection,
        ...importSection,
        ...funcSection,
        ...memorySection,
        ...exportSection,
        ...codeSection,
        ...dataSection
    ]);
};

export const runWasmBytes = async (wasmBytes, onWrite, graphicsHost = null) => {
    let memory = null;
    let output = '';
    const append = text => {
        output += text;
        if (onWrite) onWrite(text);
    };

    const imports = {
        env: {
            print_str: (ptr, len) => {
                if (!memory) return;
                const view = new Uint8Array(memory.buffer, ptr, len);
                append(textDecoder.decode(view));
            },
            print_i32: val => {
                append(String(val | 0));
            },
            putchar: ch => {
                append(String.fromCharCode(ch & 0xff));
            },
            rand: () => Math.floor(Math.random() * 32768),
            cinder_should_close: () => graphicsHost && graphicsHost.shouldClose ? graphicsHost.shouldClose() | 0 : 0,
            cinder_graphics: (extension, op, a, b, c, d, e, f) => {
                if (!graphicsHost) return;
                const decodeCString = ptr => {
                    if (!memory || ptr <= 0 || ptr >= memory.buffer.byteLength) return '';
                    const bytes = new Uint8Array(memory.buffer);
                    let end = ptr;
                    while (end < bytes.length && bytes[end] !== 0) end++;
                    return textDecoder.decode(bytes.subarray(ptr, end));
                };
                graphicsHost({extension: extension | 0, op: op | 0, args: [a | 0, b | 0, c | 0, d | 0, e | 0, f | 0], decodeCString});
            }
        }
    };

    const {instance} = await WebAssembly.instantiate(wasmBytes, imports);
    memory = instance.exports.memory;
    const exitCode = instance.exports.main();
    return {exitCode, output};
};

export const compileAndRunC = async (cSource, vm) => {
    const write = text => {
        if (vm && vm.runtime && typeof vm.runtime.writeCinderConsole === 'function') {
            vm.runtime.writeCinderConsole(text);
        }
    };
    const memFS = (vm && vm.runtime && vm.runtime.cinderMemFS) || {};
    const headerCount = (vm && vm.runtime && vm.runtime.cinderCustomHeaders && vm.runtime.cinderCustomHeaders.length) || 0;
    const wasmBytes = compileCToWasm(cSource, memFS);
    write(`[WASM] Compiled ${wasmBytes.length} bytes${headerCount ? ` (-I/workspace, ${headerCount} header(s))` : ''}.\n`);
    const runtime = vm && vm.runtime;
    const surfaces = runtime && runtime.cinderGraphicsSurfaces;
    const graphicsHost = runtime ? ({extension, op, args, decodeCString}) => {
        const surface = extension === 1 ? surfaces && surfaces.sdl :
            extension === 2 ? surfaces && surfaces.raylib :
                surfaces && (surfaces.sdl || surfaces.raylib);
        const [a, b, c, d, e] = args;
        if (extension === 3) {
            if (op === 1) return;
            if (op === 6 || op === 7) {
                const stage = (runtime.targets || []).find(candidate => candidate.isStage);
                if (!stage || typeof stage.setCostume !== 'function') return;
                if (op === 6) {
                    stage.setCostume(a - 1);
                } else {
                    const backdropName = decodeCString(a);
                    const index = typeof stage.getCostumeIndexByName === 'function' ?
                        stage.getCostumeIndexByName(backdropName) :
                        (stage.getCostumes && stage.getCostumes().findIndex(costume => costume.name === backdropName));
                    if (Number.isInteger(index) && index >= 0) stage.setCostume(index);
                }
                return;
            }
            const name = decodeCString(a);
            const target = (runtime.targets || []).find(candidate =>
                !candidate.isStage &&
                String(typeof candidate.getName === 'function' ? candidate.getName() :
                    candidate.sprite && candidate.sprite.name || candidate.name || '') === name
            );
            if (!target) return;
            if (op === 2) {
                target.setXY(b, c);
                target.setSize(d);
                target.setVisible(true);
            } else if (op === 3) {
                target.setCostume(b - 1);
            } else if (op === 4) {
                target.setVisible(Boolean(b));
            } else if (op === 5) {
                const effects = ['color', 'ghost', 'brightness'];
                target.setEffect(effects[b] || 'ghost', c);
            }
            return;
        }
        // Do not require ctx here: init/createWindow are responsible for
        // creating the canvas, and rejecting them makes every WASM graphics
        // program a silent no-op on its first call.
        if (!surface) return;
        const ext = extension === 1 ? runtime._cinderSDLExtension : runtime._cinderRaylibExtension;
        if (!ext) return;
        if (extension === 1) {
            const calls = {1: () => ext.init(), 2: () => ext.createWindow({WIDTH: a, HEIGHT: b}), 3: () => ext.setRenderDrawColor({R: a, G: b, B: c, A: d}), 4: () => ext.renderClear(), 5: () => ext.renderFillRect({X: a, Y: b, W: c, H: d}), 6: () => ext.renderDrawLine({X1: a, Y1: b, X2: c, Y2: d}), 7: () => ext.renderPresent(), 8: () => ext.delay({MS: a}), 9: () => ext.quit()};
            if (calls[op]) calls[op]();
        } else {
            const color = n => `#${(n >>> 0).toString(16).padStart(6, '0').slice(-6)}`;
            const calls = {1: () => ext.initWindow({WIDTH: a, HEIGHT: b}), 2: () => ext.beginDrawing(), 3: () => ext.clearBackground({COLOR: color(a)}), 4: () => ext.drawRectangle({X: a, Y: b, W: c, H: d, COLOR: color(e)}), 5: () => ext.drawCircle({X: a, Y: b, RADIUS: c, COLOR: color(d)}), 6: () => ext.drawLine({X1: a, Y1: b, X2: c, Y2: d, COLOR: color(e)}), 7: () => ext.drawText({TEXT: decodeCString(a), X: b, Y: c, SIZE: d, COLOR: color(e)}), 8: () => ext.endDrawing(), 9: () => ext.closeWindow()};
            if (calls[op]) calls[op]();
        }
    } : null;
    if (graphicsHost) graphicsHost.shouldClose = () => runtime._cinderRaylibExtension && runtime._cinderRaylibExtension.windowShouldClose() ? 1 : 0;
    const result = await runWasmBytes(wasmBytes, write, graphicsHost);
    write(`\n[WASM] Process exited with code ${result.exitCode}.\n`);
    return {wasmBytes, ...result};
};

export const hasCinderBlocks = vm => {
    const target = vm && (vm.editingTarget || (vm.runtime && vm.runtime.getTargetForStage()));
    const blocks = target && target.blocks;
    if (!blocks || typeof blocks.getScripts !== 'function') return false;
    return blocks.getScripts().some(id => {
        const block = blocks.getBlock(id);
        return block && typeof block.opcode === 'string' &&
            (block.opcode.startsWith('c_') || block.opcode.startsWith('cinder_gl_'));
    });
};

export const runCinderWasmFromVM = async vm => {
    if (!vm || !hasCinderBlocks(vm)) return null;
  const cSource = generateCSourceFromVM(vm, {wasm: true});
  if (cSource.includes('cinder_graphics(3,')) {
  vm.runtime.cinderGraphicsEnabled = true;
  vm.runtime.emit('CINDER_EXTENSIONS_CHANGED');
  }
  try {
        return await compileAndRunC(cSource, vm);
    } catch (err) {
        if (vm.runtime && typeof vm.runtime.writeCinderConsole === 'function') {
            vm.runtime.writeCinderConsole(`[WASM Error] ${err.message}\n`);
        }
        return null;
    }
};
