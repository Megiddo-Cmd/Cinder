import test from 'node:test';
import assert from 'node:assert/strict';
import {installCinderCategories, makeCinderToolbox} from '../../src/lib/cinder-block-specs.js';

test('C function toolbox exposes C main and typed function blocks instead of Scratch My Blocks', () => {
    const callbacks = new Map();
    const workspace = {
        getToolboxCategoryCallback: key => (key === 'PROCEDURE' ? () => [{type: 'scratch-procedure'}] : null),
        registerToolboxCategoryCallback: (key, callback) => callbacks.set(key, callback)
    };
    const originalWindow = globalThis.window;
    globalThis.window = {
        ScratchBlocks: {
            Xml: {
                textToDom: xml => ({
                    childNodes: Array.from(xml.matchAll(/<block type="([^"]+)"/g), match => ({
                        nodeType: 1,
                        type: match[1]
                    }))
                })
            }
        }
    };
    try {
        installCinderCategories(workspace, {});
        const blocks = callbacks.get('CINDER_FUNCTIONS')();
        assert.deepEqual(blocks.map(block => block.type), ['c_main', 'c_function']);
    } finally {
        if (typeof originalWindow === 'undefined') {
            delete globalThis.window;
        } else {
            globalThis.window = originalWindow;
        }
    }
});

test('CinderGL toolbox blocks appear only when CinderGL is loaded', () => {
    const unloaded = makeCinderToolbox('en', [], {cinderGLLoaded: false});
    const loaded = makeCinderToolbox('en', [], {cinderGLLoaded: true});

    assert.doesNotMatch(unloaded, /CinderGL Sprites|cinder_gl_init/);
    assert.match(loaded, /CinderGL Sprites/);
    assert.match(loaded, /cinder_gl_init/);
});

test('Cinder toolbox exposes a top-level import block for module declarations', () => {
    assert.match(makeCinderToolbox('en'), /<block type=\"c_import\"/);
    assert.match(makeCinderToolbox('ko'), /type=\"c_import\"/);
});
