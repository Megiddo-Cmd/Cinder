import test from 'node:test';
import assert from 'node:assert/strict';
import {
    isIOSAppProjectConfig,
    mountIOSStagePreview
} from '../../src/lib/cinder-ios-stage-preview.js';

const makeHost = () => ({
    children: [],
    get firstChild () {
        return this.children[0] || null;
    },
    appendChild (child) {
        this.children.push(child);
        return child;
    },
    removeChild (child) {
        this.children.splice(this.children.indexOf(child), 1);
        return child;
    }
});

test('only Xcode iOS app configurations select the simulator stage', () => {
    assert.equal(isIOSAppProjectConfig({type: 'xcode', xcodeTargetType: 'ios-app'}), true);
    assert.equal(isIOSAppProjectConfig({type: 'xcode', xcodeTargetType: 'ios-library'}), false);
    assert.equal(isIOSAppProjectConfig({type: 'xcode', xcodeTargetType: 'macos-cli'}), false);
    assert.equal(isIOSAppProjectConfig({type: 'desktop', xcodeTargetType: 'ios-app'}), false);
    assert.equal(isIOSAppProjectConfig(null), false);
});

test('preview renderer attaches its canvas and is disposed with the host canvas removed', async () => {
    const runtime = {};
    const host = makeHost();
    const canvas = {};
    const calls = [];
    const renderer = {
        surface: {canvas},
        renderProject: () => {
            calls.push('render');
            return Promise.resolve();
        },
        disposePreview: () => calls.push('dispose')
    };
    const unmount = mountIOSStagePreview(runtime, host, suppliedRuntime => {
        calls.push(suppliedRuntime === runtime ? 'create' : 'wrong-runtime');
        return renderer;
    });

    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(calls, ['create', 'render']);
    assert.deepEqual(host.children, [canvas]);

    unmount();
    assert.deepEqual(calls, ['create', 'render', 'dispose']);
    assert.deepEqual(host.children, []);
});

test('unmount before asynchronous rendering completes prevents late canvas attachment', async () => {
    const host = makeHost();
    const canvas = {};
    let finishRendering;
    let disposed = false;
    const renderer = {
        surface: {canvas},
        renderProject: () => new Promise(resolve => {
            finishRendering = resolve;
        }),
        disposePreview: () => {
            disposed = true;
        }
    };
    const unmount = mountIOSStagePreview({}, host, () => renderer);
    await new Promise(resolve => setImmediate(resolve));
    unmount();
    finishRendering();
    await new Promise(resolve => setImmediate(resolve));

    assert.equal(disposed, true);
    assert.deepEqual(host.children, []);
});
