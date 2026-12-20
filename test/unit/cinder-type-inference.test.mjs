import test from 'node:test';
import assert from 'node:assert/strict';
import {generateCSourceFromVM} from '../../src/lib/cinder-c-generator.js';
import {
    normalizeCType,
    formatSpecifierForCType,
    needsAddressOfInScanf,
    needsDereferenceInPrintf
} from '../../src/lib/cinder-type-inference.js';
import {compileCToWasm, runWasmBytes} from '../../src/lib/cinder-wasm-compiler.js';

test('formatSpecifierForCType and address/deref helpers map C types accurately', () => {
    assert.equal(formatSpecifierForCType(normalizeCType('int')), '%d');
    assert.equal(formatSpecifierForCType(normalizeCType('float')), '%f');
    assert.equal(formatSpecifierForCType(normalizeCType('double'), false), '%f');
    assert.equal(formatSpecifierForCType(normalizeCType('double'), true), '%lf');
    assert.equal(formatSpecifierForCType(normalizeCType('char')), '%c');
    assert.equal(formatSpecifierForCType(normalizeCType('char*')), '%s');
    assert.equal(formatSpecifierForCType(normalizeCType('char', {isArray: true})), '%s');

    assert.equal(needsAddressOfInScanf(normalizeCType('int'), 'n', '%d'), true);
    assert.equal(needsAddressOfInScanf(normalizeCType('char*'), 's', '%s'), false);
    assert.equal(needsAddressOfInScanf(normalizeCType('int*'), 'p', '%d'), false);
    assert.equal(needsDereferenceInPrintf(normalizeCType('int*'), 'p', '%d'), true);
    assert.equal(needsDereferenceInPrintf(normalizeCType('char*'), 's', '%s'), false);
});

test('generateCSourceFromVM infers float/double/char*/int* types and resolves custom header symbols', () => {
    const blockMap = {
        inc1: {id: 'inc1', opcode: 'c_include_local', inputs: {HEADER: {block: 'tok1'}}, fields: {}, next: null},
        tok1: {id: 'tok1', opcode: 'cindercustomheaders_token_my_h', inputs: {}, fields: {}, next: null},
        main: {id: 'main', opcode: 'c_main', inputs: {BODY: {block: 'v1'}}, fields: {}, next: null},
        v1: {id: 'v1', opcode: 'c_var', inputs: {NAME: {shadow: 'n1'}, VALUE: {shadow: 'val1'}}, fields: {TYPE: {value: 'float'}}, next: 'v2'},
        n1: {id: 'n1', opcode: 'text', inputs: {}, fields: {TEXT: {value: 'pi'}}, next: null},
        val1: {id: 'val1', opcode: 'math_number', inputs: {}, fields: {NUM: {value: '3.14'}}, next: null},
        v2: {id: 'v2', opcode: 'c_var', inputs: {NAME: {shadow: 'n2'}, VALUE: {shadow: 'val2'}}, fields: {TYPE: {value: 'double'}}, next: 'v3'},
        n2: {id: 'n2', opcode: 'text', inputs: {}, fields: {TEXT: {value: 'rate'}}, next: null},
        val2: {id: 'val2', opcode: 'math_number', inputs: {}, fields: {NUM: {value: '2.5'}}, next: null},
        v3: {id: 'v3', opcode: 'c_pointer', inputs: {NAME: {shadow: 'n3'}}, fields: {TYPE: {value: 'int'}}, next: 'p1'},
        n3: {id: 'n3', opcode: 'text', inputs: {}, fields: {TEXT: {value: 'ptr'}}, next: null},
        p1: {id: 'p1', opcode: 'c_printf', inputs: {FORMAT: {shadow: 'fmt1'}, VALUE: {block: 'varPi'}}, fields: {}, next: 's1'},
        fmt1: {id: 'fmt1', opcode: 'text', inputs: {}, fields: {TEXT: {value: '%d'}}, next: null},
        varPi: {id: 'varPi', opcode: 'data_variable', inputs: {}, fields: {VARIABLE: {value: 'pi'}}, next: null},
        s1: {id: 's1', opcode: 'c_scanf', inputs: {FORMAT: {shadow: 'fmt2'}, TARGET: {block: 'varRate'}}, fields: {}, next: 'p2'},
        fmt2: {id: 'fmt2', opcode: 'text', inputs: {}, fields: {TEXT: {value: '%d'}}, next: null},
        varRate: {id: 'varRate', opcode: 'data_variable', inputs: {}, fields: {VARIABLE: {value: 'rate'}}, next: null},
        p2: {id: 'p2', opcode: 'c_printf', inputs: {FORMAT: {shadow: 'fmt3'}, VALUE: {block: 'varPtr'}}, fields: {}, next: 'defUse'},
        fmt3: {id: 'fmt3', opcode: 'text', inputs: {}, fields: {TEXT: {value: '%d'}}, next: null},
        varPtr: {id: 'varPtr', opcode: 'data_variable', inputs: {}, fields: {VARIABLE: {value: 'ptr'}}, next: null},
        defUse: {id: 'defUse', opcode: 'c_printf', inputs: {FORMAT: {block: 'fmtJoin'}, VALUE: {block: 'defTok'}}, fields: {}, next: null},
        fmtJoin: {id: 'fmtJoin', opcode: 'operator_join', inputs: {STRING1: {shadow: 'fd'}, STRING2: {block: 'esc1'}}, fields: {}, next: null},
        fd: {id: 'fd', opcode: 'text', inputs: {}, fields: {TEXT: {value: 'v=%d'}}, next: null},
        esc1: {id: 'esc1', opcode: 'c_escape_sequence', inputs: {}, fields: {ESC: {value: '\\n'}}, next: null},
        defTok: {id: 'defTok', opcode: 'cindercustomheaders_def_my_h_ANSWER', inputs: {}, fields: {}, next: null}
    };
    const vm = {
        runtime: {
            cinderCustomHeaderSymbols: {
                cindercustomheaders_token_my_h: {kind: 'token', value: 'my.h'},
                cindercustomheaders_def_my_h_ANSWER: {kind: 'define', name: 'ANSWER', value: '42'}
            }
        },
        editingTarget: {
            blocks: {
                getScripts: () => ['inc1', 'main'],
                getBlock: id => blockMap[id] || null
            }
        },
        extensionManager: {
            isExtensionLoaded: id => id === 'stdio'
        }
    };
    const source = generateCSourceFromVM(vm);
    assert.match(source, /#include "my\.h"/);
    assert.match(source, /printf\("%f", pi\);/);
    assert.match(source, /scanf\("%lf", &rate\);/);
    assert.match(source, /printf\("%d", \*ptr\);/);
    assert.match(source, /printf\("v=%d\\n", ANSWER\);/);
});

test('compileCToWasm decodes escape sequences including newline and tab', async () => {
    const cSource = `
        #include <stdio.h>
        int main(void) {
            printf("A\\tB\\n");
            return 0;
        }
    `;
    const wasmBytes = compileCToWasm(cSource);
    const {output} = await runWasmBytes(wasmBytes);
    assert.equal(output, 'A\tB\n');
});
