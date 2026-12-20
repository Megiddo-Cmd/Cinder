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
