import test from 'node:test';
import assert from 'node:assert/strict';
import reducer, {setCinderLiveSyntaxError, twInitialState} from '../../src/reducers/tw.js';
import {getCinderLiveSyntaxDiagnostic} from '../../src/lib/cinder-live-syntax.js';

const makeVM = malformed => {
    const blocks = {
        main: {id: 'main', opcode: 'c_main', inputs: {BODY: {block: 'statement'}}, fields: {}, next: null},
        statement: malformed ?
            {id: 'statement', opcode: 'c_assign', inputs: {NAME: {block: 'name'}, VALUE: {block: 'value'}}, fields: {}, next: null} :
            {id: 'statement', opcode: 'c_var', inputs: {NAME: {block: 'name'}, VALUE: {block: 'value'}}, fields: {TYPE: {value: 'int'}}, next: null},
        name: {id: 'name', opcode: 'text', inputs: {}, fields: {TEXT: {value: malformed ? 'count =' : 'count'}}, next: null},
        value: {id: 'value', opcode: 'math_number', inputs: {}, fields: {NUM: {value: '7'}}, next: null}
    };
    return {
        editingTarget: {
            getName: () => 'Sprite1',
            blocks: {getScripts: () => ['main'], getBlock: id => blocks[id] || null}
        },
        runtime: {cinderCustomHeaders: [], cinderMemFS: {}}
    };
};

test('live syntax checker reports malformed generated C and clears after correction', () => {
    const error = getCinderLiveSyntaxDiagnostic(makeVM(true));
    assert.match(error, /Unexpected token|Expected/);
    assert.match(error, /compiler line \d+, column \d+/);
    assert.equal(getCinderLiveSyntaxDiagnostic(makeVM(false)), null);
});

test('live syntax diagnostics replace only their own error menu entry', () => {
    const unrelated = {id: 12, sprite: 'Sprite2', error: 'another compile failure'};
    const withOtherError = {...twInitialState, compileErrors: [unrelated]};
    const withDiagnostic = reducer(withOtherError, setCinderLiveSyntaxError({sprite: 'Sprite1', error: 'syntax'}));
    assert.equal(withDiagnostic.compileErrors.length, 2);
    assert.equal(withDiagnostic.compileErrors[0].id, 'cinder-live-syntax');
    const cleared = reducer(withDiagnostic, setCinderLiveSyntaxError(null));
    assert.deepEqual(cleared.compileErrors, [unrelated]);
});
