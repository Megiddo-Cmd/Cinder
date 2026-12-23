import test from 'node:test';
import assert from 'node:assert/strict';
import {
    parseCustomHeaderSafe,
    buildMemFSFromHeaders
} from '../../src/lib/cinder-custom-headers.js';
import {compileCToWasm, runWasmBytes} from '../../src/lib/cinder-wasm-compiler.js';

test('parseCustomHeaderSafe strips comments and parses defines, typedef structs, and prototypes', () => {
    const content = `
        #ifndef DEMO_H
        #define DEMO_H
        /* #define IGNORED 999 */
        #define MAX_SCORE 100 // inline comment
        #define SQUARE(x) ((x) * (x))
        typedef struct {
            int x;
            int y;
        } Point;
        struct Node { int v; };
        int add_points(int a, int b);
        void reset_all(void);
        #endif
    `;
    const parsed = parseCustomHeaderSafe('demo.h', content);
    assert.equal(parsed.error, null);
    assert.deepEqual(parsed.defines, [{name: 'MAX_SCORE', value: '100'}]);
    assert.deepEqual(parsed.structs.map(s => s.name), ['Point', 'Node']);
    assert.equal(parsed.functions.length, 2);
    assert.equal(parsed.functions[0].name, 'add_points');
    assert.equal(parsed.functions[1].returnType, 'void');
});

test('Objective-C implementation files are excluded from header parsing and the WASM header filesystem', () => {
    const source = parseCustomHeaderSafe('Helpers.m', '#define SHOULD_NOT_APPEAR 1\nint helper(void);\n');
    assert.deepEqual(source.defines, []);
    assert.deepEqual(source.functions, []);
    assert.deepEqual(source.structs, []);
    const memFS = buildMemFSFromHeaders([
        {filename: 'Helpers.m', content: '#import <Foundation/Foundation.h>\n'},
        {filename: 'api.hpp', content: 'int helper(void);\n'}
    ]);
    assert.deepEqual(Object.keys(memFS).sort(), ['/workspace/api.hpp', 'api.hpp']);
});

test('buildMemFSFromHeaders mounts headers under /workspace and compiles #include in WASM', async () => {
    const headers = [
        {filename: 'consts.h', content: '#define BONUS 7\n'}
    ];
    const memFS = buildMemFSFromHeaders(headers);
    assert.equal(memFS['/workspace/consts.h'], '#define BONUS 7\n');

    const cSource = `
        #include <stdio.h>
        #include "consts.h"
        int main(void) {
            printf("bonus=%d\\n", BONUS);
            return BONUS;
        }
    `;
    const wasmBytes = compileCToWasm(cSource, memFS);
    const {exitCode, output} = await runWasmBytes(wasmBytes);
    assert.equal(output, 'bonus=7\n');
    assert.equal(exitCode, 7);
});

test('local includes accept workspace-qualified and nested paths and report missing headers', async () => {
    const memFS = buildMemFSFromHeaders([
        {filename: 'constants.h', content: '#define VALUE 11\n'}
    ]);
    const source = '#include "/workspace/nested/constants.h"\nint main(void) { return VALUE; }\n';
    const {exitCode} = await runWasmBytes(compileCToWasm(source, memFS));
    assert.equal(exitCode, 11);
    assert.throws(
        () => compileCToWasm('#include "missing.h"\nint main(void) { return 0; }\n', memFS),
        /Could not find C header "missing\.h"/
    );
    assert.doesNotThrow(() => compileCToWasm('#include "raylib.h"\nint main(void) { return 0; }\n'));
});
