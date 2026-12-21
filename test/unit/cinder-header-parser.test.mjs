import test from 'node:test';
import assert from 'node:assert/strict';
import {
    parseCinderHeaderExtensionId,
    extractHeaderFromIncludeBlock
} from '../../src/lib/cinder-header-parser.js';

test('parseCinderHeaderExtensionId parses standard and graphics headers', () => {
    assert.equal(parseCinderHeaderExtensionId('SDL.h'), 'sdl');
    assert.equal(parseCinderHeaderExtensionId('<SDL2/SDL.h>'), 'sdl');
    assert.equal(parseCinderHeaderExtensionId('"raylib.h"'), 'raylib');
    assert.equal(parseCinderHeaderExtensionId('stdio.h'), 'stdio');
    assert.equal(parseCinderHeaderExtensionId('<stdlib.h>'), 'stdlib');
    assert.equal(parseCinderHeaderExtensionId('CinderGL.h'), null);
    assert.equal(parseCinderHeaderExtensionId('unknown.h'), null);
    assert.equal(parseCinderHeaderExtensionId(''), null);
});

test('extractHeaderFromIncludeBlock reads connected shadow or dropdown fields', () => {
    const shadowBlock = {
        getFieldValue: () => null,
        getInput: name => (name === 'HEADER' ? {
            connection: {
                targetBlock: () => ({
                    getFieldValue: field => (field === 'TEXT' ? 'raylib.h' : null)
                })
            }
        } : null)
    };
    assert.equal(extractHeaderFromIncludeBlock(shadowBlock), 'raylib.h');

    const tokenBlock = {
        getFieldValue: () => null,
        getInput: name => (name === 'HEADER' ? {
            connection: {
                targetBlock: () => ({
                    getFieldValue: field => (field === 'HEADER' ? 'SDL.h' : null)
                })
            }
        } : null)
    };
    assert.equal(extractHeaderFromIncludeBlock(tokenBlock), 'SDL.h');
});
