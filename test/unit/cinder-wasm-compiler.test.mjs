import test from 'node:test';
import assert from 'node:assert/strict';
import {compileCToWasm, runWasmBytes} from '../../src/lib/cinder-wasm-compiler.js';
import {generateCSourceFromVM} from '../../src/lib/cinder-c-generator.js';

test('generateCSourceFromVM resolves data_variable and auto-adds & in c_scanf', () => {
    const blockMap = {
        main: {id: 'main', opcode: 'c_main', inputs: {BODY: {block: 'scan1'}}, fields: {}, next: null},
        scan1: {
            id: 'scan1',
            opcode: 'c_scanf',
            inputs: {FORMAT: {shadow: 'fmt1'}, TARGET: {block: 'var1'}},
            fields: {},
            next: 'print1'
        },
        fmt1: {id: 'fmt1', opcode: 'text', inputs: {}, fields: {TEXT: {value: '%d'}}, next: null},
        var1: {id: 'var1', opcode: 'data_variable', inputs: {}, fields: {VARIABLE: {value: 'score'}}, next: null},
        print1: {
            id: 'print1',
            opcode: 'c_printf',
            inputs: {FORMAT: {shadow: 'fmt2'}, VALUE: {block: 'var1'}},
            fields: {},
            next: null
        },
        fmt2: {id: 'fmt2', opcode: 'text', inputs: {}, fields: {TEXT: {value: '%d'}}, next: null}
    };
    const vm = {
        editingTarget: {
            blocks: {
                getScripts: () => ['main'],
                getBlock: id => blockMap[id] || null
            }
        },
        extensionManager: {
            isExtensionLoaded: id => id === 'stdio'
        }
    };
    const source = generateCSourceFromVM(vm);
    assert.match(source, /scanf\("%d", &score\);/);
    assert.match(source, /printf\("%d", score\);/);
});

test('generateCSourceFromVM joins format specifiers, escapes, and multi-arguments', () => {
    const blockMap = {
        main: {id: 'main', opcode: 'c_main', inputs: {BODY: {block: 'scan1'}}, fields: {}, next: null},
        scan1: {
            id: 'scan1',
            opcode: 'stdio_scanf',
            inputs: {FORMAT: {block: 'joinFmt'}, TARGET: {block: 'joinTargets'}},
            fields: {},
            next: 'print1'
        },
        joinFmt: {
            id: 'joinFmt',
            opcode: 'stdio_joinText',
            inputs: {A: {block: 'fmtD'}, B: {block: 'fmtS'}},
            fields: {},
            next: null
        },
        fmtD: {id: 'fmtD', opcode: 'stdio_formatSpecifier', inputs: {FMT: {shadow: 'menuD'}}, fields: {}, next: null},
        menuD: {id: 'menuD', opcode: 'stdio_menu_formatMenu', inputs: {}, fields: {formatMenu: {value: '%d'}}, next: null},
        fmtS: {id: 'fmtS', opcode: 'stdio_formatSpecifier', inputs: {FMT: {shadow: 'menuS'}}, fields: {}, next: null},
        menuS: {id: 'menuS', opcode: 'stdio_menu_formatMenu', inputs: {}, fields: {formatMenu: {value: '%s'}}, next: null},
        joinTargets: {
            id: 'joinTargets',
            opcode: 'stdio_joinText',
            inputs: {A: {block: 'varAge'}, B: {block: 'varName'}},
            fields: {},
            next: null
        },
        varAge: {id: 'varAge', opcode: 'data_variable', inputs: {}, fields: {VARIABLE: {value: 'age'}}, next: null},
        varName: {id: 'varName', opcode: 'data_variable', inputs: {}, fields: {VARIABLE: {value: 'name'}}, next: null},
        print1: {
            id: 'print1',
            opcode: 'stdio_printf',
            inputs: {FORMAT: {block: 'joinPrintFmt'}, VALUE: {block: 'joinTargets'}},
            fields: {},
            next: null
        },
        joinPrintFmt: {
            id: 'joinPrintFmt',
            opcode: 'stdio_joinText',
            inputs: {A: {block: 'joinFmt'}, B: {block: 'escN'}},
            fields: {},
            next: null
        },
        escN: {id: 'escN', opcode: 'stdio_escapeSequence', inputs: {ESC: {shadow: 'menuN'}}, fields: {}, next: null},
        menuN: {id: 'menuN', opcode: 'stdio_menu_escapeMenu', inputs: {}, fields: {escapeMenu: {value: '\\n'}}, next: null}
    };
    const vm = {
        editingTarget: {
            blocks: {
                getScripts: () => ['main'],
                getBlock: id => blockMap[id] || null
            }
        },
        extensionManager: {
            isExtensionLoaded: id => id === 'stdio'
        }
    };
    const source = generateCSourceFromVM(vm);
    assert.match(source, /scanf\("%d%s", &age, name\);/);
    assert.match(source, /printf\("%d%s\\n", age, name\);/);
});

test('compileCToWasm compiles C loops, conditionals, and printf into valid WebAssembly', async () => {
    const cSource = `
        #include <stdio.h>
        int main(void) {
            int sum = 0;
            for (int i = 1; i <= 5; i++) {
                sum = sum + i;
            }
            if (sum == 15) {
                printf("sum=%d\\n", sum);
            } else {
                puts("fail");
            }
            return sum;
        }
    `;
    const wasmBytes = compileCToWasm(cSource);
    assert.equal(wasmBytes[0], 0x00);
    assert.equal(wasmBytes[1], 0x61);
    assert.equal(wasmBytes[2], 0x73);
    assert.equal(wasmBytes[3], 0x6d);

    const {exitCode, output} = await runWasmBytes(wasmBytes);
    assert.equal(output, 'sum=15\n');
    assert.equal(exitCode, 15);
});

test('compileCToWasm forwards SDL/raylib graphics calls to the host import', async () => {
    const wasmBytes = compileCToWasm('int main(void) { cinder_graphics(1, 5, 12, 34, 56, 78, 0, 0); return 0; }');
    const calls = [];
    await runWasmBytes(wasmBytes, null, call => calls.push(call));
    assert.equal(calls.length, 1);
    assert.equal(calls[0].extension, 1);
    assert.equal(calls[0].op, 5);
    assert.deepEqual(calls[0].args.slice(0, 4), [12, 34, 56, 78]);
});

test('compileAndRunC lets SDL initialize a surface before its context exists', async () => {
    const {compileAndRunC} = await import('../../src/lib/cinder-wasm-compiler.js');
    const calls = [];
    const surface = {ctx: null};
    const extension = {
        surface,
        init: () => calls.push('init')
    };
    const vm = {
        runtime: {
            cinderGraphicsSurfaces: {sdl: surface},
            _cinderSDLExtension: extension,
            writeCinderConsole: () => {}
        }
    };
    await compileAndRunC('int main(void) { cinder_graphics(1, 1, 0, 0, 0, 0, 0, 0); return 0; }', vm);
    assert.deepEqual(calls, ['init']);
});

test('CinderGL sprite calls update the Scratch target through the active graphics surface', async () => {
    const {compileAndRunC} = await import('../../src/lib/cinder-wasm-compiler.js');
    const calls = [];
    const target = {
        name: 'Sprite1',
        isStage: false,
        setXY: (...args) => calls.push(['xy', ...args]),
        setSize: value => calls.push(['size', value]),
        setVisible: value => calls.push(['visible', value])
    };
    const surface = {ctx: null};
    await compileAndRunC(
        'int main(void) { cinder_graphics(3, 2, "Sprite1", 12, 34, 80, 0, 0); return 0; }',
        {runtime: {
            cinderGraphicsSurfaces: {sdl: surface},
            targets: [target],
            writeCinderConsole: () => {}
        }}
    );
    assert.deepEqual(calls, [['xy', 12, 34], ['size', 80], ['visible', true]]);
});

test('CinderGL sprite calls work without SDL/raylib and resolve RenderedTarget names', async () => {
    const {compileAndRunC} = await import('../../src/lib/cinder-wasm-compiler.js');
    const calls = [];
    const target = {
        isStage: false,
        getName: () => 'Sprite1',
        setXY: (...args) => calls.push(['xy', ...args]),
        setSize: value => calls.push(['size', value]),
        setVisible: value => calls.push(['visible', value])
    };
    await compileAndRunC(
        'int main(void) { cinder_graphics(3, 2, "Sprite1", -20, 30, 120, 0, 0); return 0; }',
        {runtime: {targets: [target], writeCinderConsole: () => {}}}
    );
    assert.deepEqual(calls, [['xy', -20, 30], ['size', 120], ['visible', true]]);
});

test('raylib WindowShouldClose returns the current host window state', async () => {
    const wasmBytes = compileCToWasm('int main(void) { if (cinder_should_close()) return 1; return 0; }');
    const host = () => {};
    host.shouldClose = () => 1;
    const {exitCode} = await runWasmBytes(wasmBytes, null, host);
    assert.equal(exitCode, 1);
});

test('WASM C generation replaces SDL_Rect and raylib drawing with stage graphics calls', async () => {
    const blockMap = {
        main: {id: 'main', opcode: 'c_main', inputs: {BODY: {block: 'fill'}}, fields: {}, next: null},
        fill: {id: 'fill', opcode: 'sdl_renderFillRect', inputs: {}, fields: {}, next: 'text'},
        text: {id: 'text', opcode: 'raylib_drawText', inputs: {}, fields: {}, next: null}
    };
    const vm = {
        editingTarget: {blocks: {getScripts: () => ['main'], getBlock: id => blockMap[id] || null}},
        extensionManager: {isExtensionLoaded: id => id === 'sdl' || id === 'raylib'}
    };
    const source = generateCSourceFromVM(vm, {wasm: true});
    assert.match(source, /cinder_graphics\(1, 5,/);
    assert.match(source, /cinder_graphics\(2, 7,/);
    assert.doesNotMatch(source, /SDL_Rect/);
    const calls = [];
    await runWasmBytes(compileCToWasm(source), null, call => calls.push(call));
    assert.deepEqual(calls.map(call => [call.extension, call.op]), [[1, 5], [2, 7]]);
    assert.equal(calls[1].decodeCString(calls[1].args[0]), 'Hello raylib!');
});
