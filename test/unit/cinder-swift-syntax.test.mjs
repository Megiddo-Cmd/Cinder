import assert from 'node:assert/strict';
import test from 'node:test';
import {
    generateSwiftValueExpression,
    parseSwiftValueExpression,
    translateFunctionName
} from '../../src/lib/cinder-swift-syntax.js';

test('Swift value parser accepts scalar literals and dotted property paths without evaluating them', () => {
    for (const source of ['12', '-0.25', '1e3', 'true', 'false', 'nil', '"hello \\\"Cinder\\\""', 'Color.red', 'Font.headline', 'Date.now', 'UIColor.systemBlue']) {
        const parsed = parseSwiftValueExpression(source);
        assert.equal(parsed.valid, true, `${source}: ${parsed.error}`);
        assert.equal(generateSwiftValueExpression(parsed.ast), source === '1e3' ? '1000' : source);
    }
});

test('Swift value parser rejects calls, operators, injection, malformed paths, and oversized values', () => {
    for (const source of ['fatalError()', 'Color.red.opacity(0.5)', 'Color.unknown', 'System.privateAPI', '1 + 2', 'Color..red', 'x; import Foundation', '']) {
        assert.equal(parseSwiftValueExpression(source).valid, false, source);
    }
    assert.equal(parseSwiftValueExpression('x'.repeat(257)).valid, false);
});

test('function labels are localized for display while source identifiers remain valid', () => {
    assert.equal(translateFunctionName('found_item', 'ko-KR'), '항목 검색');
    assert.equal(translateFunctionName('found_item', 'en-US'), 'Find item');
    assert.equal(translateFunctionName('found_item', 'zh-CN'), '查找项目');
    assert.equal(translateFunctionName('found_item', 'hi-IN'), 'आइटम खोजें');
    assert.equal(translateFunctionName('found_item', 'es-ES'), 'Buscar elemento');
    assert.equal(translateFunctionName('found_item', 'fr-FR'), 'Rechercher un élément');
    assert.equal(translateFunctionName('found_item', 'de-DE'), 'Element suchen');
    assert.equal(translateFunctionName('found_item', 'ja-JP'), '項目を検索');
    assert.equal(translateFunctionName('set_sprite', 'ko'), '설정 스프라이트');
    assert.equal(translateFunctionName('set_sprite', 'en'), 'Set sprite');
    assert.equal(translateFunctionName('custom_unknown_name', 'fr'), 'custom unknown name');
    assert.equal(translateFunctionName('not valid()', 'ko'), 'not valid()');
});
