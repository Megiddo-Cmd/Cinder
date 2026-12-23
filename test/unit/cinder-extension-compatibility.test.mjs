import assert from 'node:assert/strict';
import test from 'node:test';
import {
    filterExtensionsByLanguage,
    filterExtensionCategoriesByLanguage
} from '../../src/lib/cinder-extension-compatibility.js';

const extensions = [
    {extensionId: 'cindergl', supportedXcodeLanguages: ['c', 'cpp', 'objc', 'swift']},
    {extensionId: 'sdl', supportedXcodeLanguages: ['c', 'cpp']},
    {extensionId: 'raylib', supportedXcodeLanguages: ['c', 'cpp']},
    {extensionId: 'stdio', supportedXcodeLanguages: ['c', 'cpp', 'objc', 'swift']},
    {extensionId: 'stdlib', supportedXcodeLanguages: ['c', 'cpp', 'objc', 'swift']},
    'scratch-extension'
];

test('extension library filters Cinder headers by source-language compatibility and preserves generic entries', () => {
    assert.deepEqual(filterExtensionsByLanguage(extensions, 'c').map(item => item.extensionId || item), [
        'cindergl', 'sdl', 'raylib', 'stdio', 'stdlib', 'scratch-extension'
    ]);
    assert.deepEqual(filterExtensionsByLanguage(extensions, 'swift').map(item => item.extensionId || item), [
        'cindergl', 'stdio', 'stdlib', 'scratch-extension'
    ]);
    assert.deepEqual(filterExtensionsByLanguage(extensions, 'objc').map(item => item.extensionId || item), [
        'cindergl', 'stdio', 'stdlib', 'scratch-extension'
    ]);
    assert.deepEqual(filterExtensionsByLanguage(extensions, 'swift').map(item => item.extensionId || item), [
        'cindergl', 'stdio', 'stdlib', 'scratch-extension'
    ]);
});

test('unknown language safely falls back to the C extension set', () => {
    assert.deepEqual(
        filterExtensionsByLanguage(extensions, 'rust'),
        filterExtensionsByLanguage(extensions, 'c')
    );
});

test('loaded extension toolbox categories follow the selected source language', () => {
    const categories = [
        {id: 'cindergl', xml: '<category id="cindergl"/>'},
        {id: 'sdl', xml: '<category id="sdl"/>'},
        {id: 'scratch_generic', xml: '<category id="scratch_generic"/>'}
    ];
    assert.deepEqual(filterExtensionCategoriesByLanguage(categories, extensions, 'swift'), [
        categories[0], categories[2]
    ]);
    assert.deepEqual(filterExtensionCategoriesByLanguage(categories, extensions, 'cpp'), categories);
    assert.deepEqual(filterExtensionCategoriesByLanguage(categories, extensions, 'objc'), [categories[0], categories[2]]);
});
