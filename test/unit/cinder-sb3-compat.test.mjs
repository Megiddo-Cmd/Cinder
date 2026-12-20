import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import VM from 'scratch-vm';

test('legacy SB3 projects continue to load in the project virtual machine', async () => {
    const vm = new VM();
    const fixturePath = fileURLToPath(new URL('../../vm/test/fixtures/default.sb3', import.meta.url));
    try {
        await vm.loadProject(new Uint8Array(fs.readFileSync(fixturePath)));
        assert.equal(vm.runtime.targets.filter(target => target.isStage).length, 1);
        assert.ok(vm.runtime.targets.length > 1);
    } finally {
        vm.quit();
    }
});
