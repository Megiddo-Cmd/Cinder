import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
    canReorderSprites,
    getManagedSprites,
    getSafeSpriteDrop,
    normalizeSpriteQuery
} from '../src/lib/cinder-sprite-management.js';
import {
    DEFAULT_STAGE_DISPLAY,
    getCoordinateGrid,
    getStageImageRendering,
    getSurfaceFit
} from '../src/lib/cinder-stage-management.js';

const sample = {
    a: {id: 'a', name: 'Sprite 10', order: 2, visible: true},
    b: {id: 'b', name: 'apple', order: 0, visible: false},
    c: {id: 'c', name: 'Sprite 2', order: 1, visible: true}
};

test('sprite search normalizes Unicode and filters case-insensitively', () => {
    assert.equal(normalizeSpriteQuery('  ＡPpLe  '), 'apple');
    assert.deepEqual(getManagedSprites(sample, {query: 'SPRITE'}).map(sprite => sprite.id), ['c', 'a']);
    assert.deepEqual(getManagedSprites(sample, {query: '   '}).map(sprite => sprite.id), ['b', 'c', 'a']);
});

test('sprite name sorting is natural, stable, and visibility filtering counts only matches', () => {
    assert.deepEqual(getManagedSprites(sample, {sort: 'name'}).map(sprite => sprite.name), [
        'apple', 'Sprite 2', 'Sprite 10'
    ]);
    assert.deepEqual(getManagedSprites(sample, {sort: 'name-desc'}).map(sprite => sprite.name), [
        'Sprite 10', 'Sprite 2', 'apple'
    ]);
    assert.deepEqual(getManagedSprites(sample, {visibility: 'visible'}).map(sprite => sprite.id), ['c', 'a']);
    assert.deepEqual(getManagedSprites(sample, {visibility: 'hidden'}).map(sprite => sprite.id), ['b']);
});

test('sprite reordering only accepts unfiltered project order and valid, stable VM indices', () => {
    assert.equal(canReorderSprites(), true);
    assert.equal(canReorderSprites({query: 'cat'}), false);
    assert.equal(canReorderSprites({sort: 'name'}), false);
    assert.equal(canReorderSprites({visibility: 'hidden'}), false);
    const original = {dragType: 'SPRITE', index: 0, newIndex: 2, payload: 'b'};
    assert.deepEqual(getSafeSpriteDrop(original, sample), {...original, newIndex: 2});
    assert.equal(getSafeSpriteDrop(original, sample, {sort: 'name'}), null);
    assert.equal(getSafeSpriteDrop({...original, payload: 'c'}, sample), null);
    assert.equal(getSafeSpriteDrop({...original, index: 12}, sample), null);
    const assetDrop = {dragType: 'COSTUME', index: 12, newIndex: 5};
    assert.equal(getSafeSpriteDrop(assetDrop, sample, {query: 'cat'}), assetDrop);
});

test('stage defaults are smooth and coordinate grid is bounded and centered', () => {
    assert.deepEqual(DEFAULT_STAGE_DISPLAY, {rendering: 'smooth', grid: false});
    assert.equal(getStageImageRendering('pixelated'), 'pixelated');
    assert.equal(getStageImageRendering('smooth'), 'auto');
    const grid = getCoordinateGrid(480, 360);
    assert.equal(grid.step, 50);
    assert.ok(grid.vertical.some(line => line.axis && line.position === 240));
    assert.ok(grid.horizontal.some(line => line.axis && line.position === 180));
    assert.ok(grid.vertical.every(line => line.position >= 0 && line.position < 480));
    assert.ok(grid.horizontal.every(line => line.position >= 0 && line.position < 360));
    assert.ok(getCoordinateGrid(1_000_000, 1_000_000).vertical.length <= 1001);
    assert.deepEqual(getCoordinateGrid(0, 360), {vertical: [], horizontal: [], step: 50});
});

test('C graphics fit preserves aspect ratio and centers a letterboxed canvas', () => {
    assert.deepEqual(getSurfaceFit({width: 640, height: 480}, {width: 480, height: 360}), {
        x: 0, y: 0, width: 480, height: 360, scale: 0.75
    });
    const fit = getSurfaceFit({width: 100, height: 50}, {width: 480, height: 360});
    assert.deepEqual(fit, {x: 0, y: 60, width: 480, height: 240, scale: 4.8});
});
