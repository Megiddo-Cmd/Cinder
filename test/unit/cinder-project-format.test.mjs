import test from 'node:test';
import assert from 'node:assert/strict';
import {
    CB1_FORMAT,
    CB1_VERSION,
    serializeCb1Project,
    parseAndValidateCb1,
    uint8ArrayToBase64,
    base64ToUint8Array
} from '../../src/lib/cinder-project-format.js';

test('serializeCb1Project and parseAndValidateCb1 round-trip project and customHeaders', () => {
    const vm = {
        toJSON: () => JSON.stringify({targets: [], meta: {semver: '3.0.0'}}),
        editingTarget: {
            blocks: {
                getScripts: () => ['main'],
                getBlock: id => (id === 'main' ? {id: 'main', opcode: 'c_main', inputs: {}, fields: {}, next: null} : null)
            }
        },
        extensionManager: {
            isExtensionLoaded: id => id === 'stdio'
        }
    };
    const raw = serializeCb1Project({
        vm,
        language: 'ko',
        customHeaders: [
            {filename: 'math_ext.h', content: '#define ANSWER 42\n'}
        ],
        sb3Base64: uint8ArrayToBase64(new Uint8Array([1, 2, 3, 4]))
    });
    const parsed = parseAndValidateCb1(raw);
    assert.equal(parsed.format, CB1_FORMAT);
    assert.equal(parsed.cinderVersion, CB1_VERSION);
    assert.equal(parsed.language, 'ko');
    assert.equal(parsed.customHeaders.length, 1);
    assert.deepEqual(parsed.customHeaders[0], {filename: 'math_ext.h', content: '#define ANSWER 42\n'});
    assert.match(parsed.generatedCode, /#include <stdio\.h>/);
    assert.match(parsed.generatedCode, /int main\(void\)/);
    assert.deepEqual(Array.from(base64ToUint8Array(parsed.workspace.sb3Base64)), [1, 2, 3, 4]);
});

test('parseAndValidateCb1 normalizes dictionary-form customHeaders', () => {
    const raw = JSON.stringify({
        format: 'cb1',
        cinderVersion: '1.0.0',
        language: 'en',
        workspace: {xml: ''},
        customHeaders: {
            'helper.h': '#define LIMIT 10\n',
            'utils.h': {filename: 'utils.h', content: 'void ping(void);\n'}
        },
        generatedCode: 'int main(void) { return 0; }\n'
    });
    const parsed = parseAndValidateCb1(raw);
    assert.equal(parsed.customHeaders.length, 2);
    assert.deepEqual(parsed.customHeaders[0], {filename: 'helper.h', content: '#define LIMIT 10\n'});
    assert.deepEqual(parsed.customHeaders[1], {filename: 'utils.h', content: 'void ping(void);\n'});
});

test('parseAndValidateCb1 rejects malformed JSON and invalid formats', () => {
    assert.throws(() => parseAndValidateCb1('{bad json'), /malformed JSON/);
    assert.throws(() => parseAndValidateCb1(JSON.stringify({format: 'sb3', cinderVersion: '1.0.0', workspace: {}})), /Unsupported project format/);
    assert.throws(() => parseAndValidateCb1(JSON.stringify({format: 'cb1', cinderVersion: 'bad', workspace: {}})), /cinderVersion/);
    assert.throws(() => parseAndValidateCb1(JSON.stringify({format: 'cb1', cinderVersion: '1.0.0'})), /workspace/);
});
