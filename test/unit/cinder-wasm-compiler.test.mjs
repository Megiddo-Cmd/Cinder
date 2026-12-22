import test from 'node:test';
import assert from 'node:assert/strict';
import {compileCToWasm, hasCinderBlocks, runWasmBytes} from '../../src/lib/cinder-wasm-compiler.js';
import {generateCSourceFromVM} from '../../src/lib/cinder-c-generator.js';
import CinderGLExtension from '../../vm/src/extensions/cinder_cindergl/index.js';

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

test('C string literal reporter quotes and escapes plain text', () => {
    const blockMap = {
        main: {id: 'main', opcode: 'c_main', inputs: {BODY: {block: 'call'}}, fields: {}, next: null},
        call: {
            id: 'call', opcode: 'c_call', inputs: {NAME: {shadow: 'name'}, ARGS: {block: 'quoted'}}, fields: {}, next: null
        },
        name: {id: 'name', opcode: 'text', inputs: {}, fields: {TEXT: {value: 'consume_text'}}, next: null},
        quoted: {id: 'quoted', opcode: 'c_string_literal', inputs: {TEXT: {shadow: 'rawText'}}, fields: {}, next: null},
        rawText: {id: 'rawText', opcode: 'text', inputs: {}, fields: {TEXT: {value: 'Hello "C"\nworld'}}, next: null}
    };
    const vm = {
        editingTarget: {blocks: {getScripts: () => ['main'], getBlock: id => blockMap[id] || null}}
    };
    const source = generateCSourceFromVM(vm);
    assert.ok(source.includes('consume_text("Hello \\"C\\"\\nworld");'));
});

test('C function definition emits the selected return type and typed parameter declarations', () => {
    const blockMap = {
        function: {
            id: 'function', opcode: 'c_function', inputs: {NAME: {shadow: 'name'}, PARAMS: {shadow: 'params'}},
            fields: {TYPE: {value: 'int'}}, next: null
        },
        name: {id: 'name', opcode: 'text', inputs: {}, fields: {TEXT: {value: 'combine'}}, next: null},
        params: {id: 'params', opcode: 'text', inputs: {}, fields: {TEXT: {value: 'int left, float right'}}, next: null}
    };
    const vm = {
        editingTarget: {blocks: {getScripts: () => ['function'], getBlock: id => blockMap[id] || null}}
    };
    const source = generateCSourceFromVM(vm);
    assert.match(source, /int combine\(int left, float right\) \{/);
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

test('compileCToWasm includes compiler line and column in syntax diagnostics', () => {
    const cSource = 'int main(void) {\n    int value = 1\n    return value;\n}';
    assert.throws(
        () => compileCToWasm(cSource),
        /Expected ;, got IDENT\(return\) \(compiler line 3, column 5\)/
    );
});

test('compileCToWasm locates a missing main function at end of input', () => {
    assert.throws(
        () => compileCToWasm('int value = 1;'),
        /Could not find int main\(void\) \{ \.\.\. \} \(compiler line 1, column 15\)/
    );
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

test('CinderGL calls require the extension to be loaded from the Extensions tab', async () => {
    const {compileAndRunC} = await import('../../src/lib/cinder-wasm-compiler.js');
    await assert.rejects(
        compileAndRunC('int main(void) { cinder_graphics(3, 1, 0, 0, 0, 0, 0, 0); return 0; }',
            {runtime: {writeCinderConsole: () => {}}}),
        /Load CinderGL from the Extensions tab/
    );
});

test('CinderGL renders from a copied sprite snapshot without mutating Scratch targets', async () => {
    const {compileAndRunC} = await import('../../src/lib/cinder-wasm-compiler.js');
    const target = {
        isStage: false,
        getName: () => 'Sprite1',
        x: 3,
        y: -4,
        size: 75,
        direction: 45,
        visible: false,
        currentCostume: 0,
        effects: {ghost: 15},
        rotationStyle: 'all around',
        getLayerOrder: () => 2,
        getCostumes: () => [{
            name: 'walk', bitmapResolution: 2, rotationCenterX: 8, rotationCenterY: 9
        }]
    };
    const runtime = {
        targets: [target],
        on: () => {},
        emit: () => {},
        removeListener: () => {},
        writeCinderConsole: () => {}
    };
    const extension = new CinderGLExtension(runtime);
    const renderedFrames = [];
    extension.render = () => renderedFrames.push(extension.sprites.get('Sprite1').x);

    await compileAndRunC(
        'int main(void) { cinder_graphics(3, 2, "Sprite1", -20, 30, 120, 0, 0); return 0; }',
        {runtime}
    );

    const renderedSprite = extension.sprites.get('Sprite1');
    assert.equal(renderedSprite.x, -20);
    assert.equal(renderedSprite.y, 30);
    assert.equal(renderedSprite.size, 120);
    assert.equal(renderedSprite.visible, true);
    assert.equal(renderedSprite.costumes[0].name, 'walk');
    assert.equal(renderedSprite.costumes[0].rotationCenterX, 8);
    assert.deepEqual(renderedFrames, [-20]);
    assert.deepEqual([target.x, target.y, target.size, target.visible, target.currentCostume], [3, -4, 75, false, 0]);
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

test('CinderGL backdrop calls change only the independent renderer scene', async () => {
    const {compileAndRunC} = await import('../../src/lib/cinder-wasm-compiler.js');
    const blockMap = {
        main: {id: 'main', opcode: 'c_main', inputs: {BODY: {block: 'byIndex'}}, fields: {}, next: null},
        byIndex: {
            id: 'byIndex', opcode: 'cinder_gl_setBackdrop', inputs: {BACKDROP: {block: 'index'}},
            fields: {}, next: 'byName'
        },
        index: {id: 'index', opcode: 'math_number', inputs: {}, fields: {NUM: {value: '2'}}, next: null},
        byName: {
            id: 'byName', opcode: 'cinder_gl_setBackdropByName', inputs: {BACKDROP: {block: 'name'}},
            fields: {}, next: null
        },
        name: {id: 'name', opcode: 'text', inputs: {}, fields: {TEXT: {value: 'day'}}, next: null}
    };
    const stage = {
        isStage: true,
        x: 0,
        y: 0,
        size: 100,
        direction: 90,
        currentCostume: 0,
        getName: () => 'Stage',
        getCostumes: () => [{name: 'day'}, {name: 'night'}]
    };
    const runtime = {
        targets: [stage],
        on: () => {},
        emit: () => {},
        removeListener: () => {},
        writeCinderConsole: () => {}
    };
    const extension = new CinderGLExtension(runtime);
    const selected = [];
    extension.render = () => selected.push(extension.stage.costumeIndex);
    const vm = {
        editingTarget: {blocks: {getScripts: () => ['main'], getBlock: id => blockMap[id] || null}},
        runtime
    };
    const source = generateCSourceFromVM(vm, {wasm: true});
    assert.match(source, /cinder_graphics\(3, 6, 2\);/);
    assert.match(source, /cinder_graphics\(3, 7, "day"\);/);
    await compileAndRunC(source, vm);
    assert.deepEqual(selected, [1, 0]);
    assert.equal(stage.currentCostume, 0);
});

test('CinderGL-only scripts are recognized as runnable Cinder code', () => {
    const block = {id: 'bridge', opcode: 'cinder_gl_setBackdrop', inputs: {}, fields: {}, next: null};
    const vm = {
        editingTarget: {blocks: {getScripts: () => ['bridge'], getBlock: () => block}}
    };
    assert.equal(hasCinderBlocks(vm), true);
});

test('native generation keeps SDL/raylib header APIs and generic calls available', () => {
    const blockMap = {
        main: {id: 'main', opcode: 'c_main', inputs: {BODY: {block: 'clear'}}, fields: {}, next: null},
        clear: {id: 'clear', opcode: 'sdl_renderClear', inputs: {}, fields: {}, next: 'draw'},
        draw: {
            id: 'draw', opcode: 'raylib_drawText',
            inputs: {
                TEXT: {block: 'text'}, X: {block: 'x'}, Y: {block: 'y'},
                SIZE: {block: 'size'}, COLOR: {block: 'color'}
            },
            fields: {}, next: 'nativeCall'
        },
        text: {id: 'text', opcode: 'text', inputs: {}, fields: {TEXT: {value: 'native API'}}, next: null},
        x: {id: 'x', opcode: 'math_number', inputs: {}, fields: {NUM: {value: '10'}}, next: null},
        y: {id: 'y', opcode: 'math_number', inputs: {}, fields: {NUM: {value: '20'}}, next: null},
        size: {id: 'size', opcode: 'math_number', inputs: {}, fields: {NUM: {value: '18'}}, next: null},
        color: {id: 'color', opcode: 'text', inputs: {}, fields: {TEXT: {value: 'RED'}}, next: null},
        nativeCall: {
            id: 'nativeCall', opcode: 'c_call',
            inputs: {NAME: {block: 'function'}, ARGS: {block: 'args'}}, fields: {}, next: null
        },
        function: {id: 'function', opcode: 'text', inputs: {}, fields: {TEXT: {value: 'DrawFPS'}}, next: null},
        args: {id: 'args', opcode: 'text', inputs: {}, fields: {TEXT: {value: '10, 10'}}, next: null}
    };
    const vm = {
        editingTarget: {blocks: {getScripts: () => ['main'], getBlock: id => blockMap[id] || null}},
        extensionManager: {isExtensionLoaded: id => id === 'sdl' || id === 'raylib'}
    };
    const source = generateCSourceFromVM(vm);
    assert.match(source, /#include <SDL2\/SDL\.h>/);
    assert.match(source, /#include "raylib\.h"/);
    assert.match(source, /SDL_RenderClear\(renderer\);/);
    assert.match(source, /DrawText\("native API", 10, 20, 18, RED\);/);
    assert.match(source, /DrawFPS\(10, 10\);/);
});


test('CinderGL backend block emits an explicit backend call', () => {
    const blockMap = {
        main: {id: 'main', opcode: 'c_main', inputs: {BODY: {block: 'backend'}}, fields: {}, next: null},
        backend: {id: 'backend', opcode: 'cinder_gl_setBackend', inputs: {}, fields: {BACKEND: {value: '2'}}, next: null}
    };
    const vm = {
        editingTarget: {blocks: {getScripts: () => ['main'], getBlock: id => blockMap[id] || null}},
        extensionManager: {isExtensionLoaded: id => id === 'cindergl'}
    };
    const source = generateCSourceFromVM(vm);
    assert.match(source, /#include "CinderGL\.h"/);
    assert.match(source, /CinderGL_SetBackend\(2\);/);
    const wasmSource = generateCSourceFromVM(vm, {wasm: true});
    assert.match(wasmSource, /cinder_graphics\(3, 26, 2\)/);
});

test('CinderGL preview renders an isolated project snapshot without loading the extension', async () => {
    const previousDocument = globalThis.document;
    const previousImage = globalThis.Image;
    let drawCalls = 0;
    let disposed = false;
    const context = {
        clearRect: () => {},
        save: () => {},
        restore: () => {},
        fillRect: () => {},
        translate: () => {},
        rotate: () => {},
        scale: () => {},
        drawImage: () => { drawCalls++; }
    };
    globalThis.document = {
        createElement: () => ({
            width: 0,
            height: 0,
            getContext: () => context,
            remove: () => { disposed = true; }
        })
    };
    globalThis.Image = class MockImage {
        set src (value) {
            this.naturalWidth = 20;
            this.naturalHeight = 20;
            this.onload();
        }
    };

    try {
        const costume = name => ({
            name,
            bitmapResolution: 1,
            rotationCenterX: 10,
            rotationCenterY: 10,
            asset: {encodeDataURI: () => 'data:image/png;base64,AA=='}
        });
        const stage = {
            isStage: true,
            getCostumes: () => [costume('Backdrop')],
            currentCostume: 0
        };
        const sprite = {
            name: 'Sprite1',
            x: 12,
            y: -4,
            size: 100,
            direction: 90,
            visible: true,
            currentCostume: 0,
            getCostumes: () => [costume('Costume1')],
            getLayerOrder: () => 1,
            effects: {}
        };
        const registeredExtension = {loadedByUser: true};
        const runtime = {
            targets: [stage, sprite],
            _cinderGLExtension: registeredExtension
        };
        const preview = CinderGLExtension.createPreview(runtime);

        assert.equal(preview.previewOnly, true);
        assert.equal(runtime._cinderGLExtension, registeredExtension);
        await preview.renderProject();

        assert.equal(drawCalls, 2, 'the backdrop and sprite costume are drawn');
        assert.equal(sprite.x, 12, 'preview rendering does not mutate VM sprite position');
        assert.equal(sprite.y, -4);
        assert.ok(preview.surface.canvas, 'preview owns a separate canvas');
        preview.disposePreview();
        assert.equal(preview.surface.canvas, null);
        assert.equal(disposed, true);
    } finally {
        globalThis.document = previousDocument;
        globalThis.Image = previousImage;
    }
});


test('explicit import blocks emit language syntax and strict export rejects missing or unused extension imports', () => {
    const makeVM = (opcode, inputName, value, bodyOpcode = null) => {
        const blocks = {
            import: {id: 'import', opcode: 'c_import', inputs: {[inputName]: {block: 'module'}}, fields: {}, next: null},
            module: {id: 'module', opcode: 'text', inputs: {}, fields: {TEXT: {value}}, next: null}
        };
        if (bodyOpcode) {
            blocks.main = {id: 'main', opcode: 'c_main', inputs: {BODY: {block: 'api'}}, fields: {}, next: null};
            blocks.api = {id: 'api', opcode: bodyOpcode, inputs: {}, fields: {}, next: null};
        }
        return {editingTarget: {blocks: {getScripts: () => ['import', ...(bodyOpcode ? ['main'] : [])], getBlock: id => blocks[id] || null}}, extensionManager: {isExtensionLoaded: () => true}};
    };
    assert.match(generateCSourceFromVM(makeVM('c_import', 'MODULE', 'stdio.h'), {language: 'objc'}), /#import <stdio\.h>/);
    const swift = generateCSourceFromVM(makeVM('c_import', 'MODULE', 'MapKit'), {language: 'swift'});
    assert.match(swift, /CINDER_SWIFT_IMPORT:MapKit/);
    const missingImportVM = makeVM('c_import', 'MODULE', 'stdio.h', 'c_printf');
    missingImportVM.editingTarget.blocks.getScripts = () => ['main'];
    assert.throws(() => generateCSourceFromVM(missingImportVM, {requireExplicitImports: true}), /require a matching/);
    assert.doesNotMatch(generateCSourceFromVM(makeVM('c_import', 'MODULE', 'stdio.h'), {requireExplicitImports: true}), /#include <stdio\.h>/);
    assert.match(generateCSourceFromVM(makeVM('c_import', 'MODULE', 'stdio.h', 'c_printf'), {requireExplicitImports: true}), /#include <stdio\.h>/);
});

test('generated source deduplicates the same header across include spellings and extension defaults', () => {
    const blocks = {
        system: {id: 'system', opcode: 'c_import', inputs: {MODULE: {block: 'system-name'}}, fields: {}, next: null},
        'system-name': {id: 'system-name', opcode: 'text', inputs: {}, fields: {TEXT: {value: 'stdio.h'}}, next: null},
        local: {id: 'local', opcode: 'c_include_local', inputs: {HEADER: {block: 'local-name'}}, fields: {}, next: null},
        'local-name': {id: 'local-name', opcode: 'text', inputs: {}, fields: {TEXT: {value: 'stdio.h'}}, next: null}
    };
    const vm = {
        editingTarget: {blocks: {getScripts: () => ['system', 'local'], getBlock: id => blocks[id] || null}},
        extensionManager: {isExtensionLoaded: name => name === 'stdio'}
    };
    const source = generateCSourceFromVM(vm);
    assert.equal((source.match(/^#include .*stdio\.h[>"]$/gm) || []).length, 1);
});
