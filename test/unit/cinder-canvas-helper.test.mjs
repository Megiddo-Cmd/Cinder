import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {createRequire} from 'node:module';

const require = createRequire(import.meta.url);
const CinderStageCanvas = require('../../vm/src/extensions/cinder_canvas_helper.js');

test('stopping a Cinder canvas cancels and invalidates queued frames', () => {
    const previousGlobals = {
        document: globalThis.document,
        requestAnimationFrame: globalThis.requestAnimationFrame,
        cancelAnimationFrame: globalThis.cancelAnimationFrame
    };
    let frameCallback;
    let cancelledFrame;
    let cleared = false;
    let redrawn = false;
    let opaqueBackgroundDraws = 0;
    const displayedImages = [];
    let surface;
    try {
        globalThis.document = {
            createElement: () => ({
                width: 0,
                height: 0,
                getContext: () => ({
                    fillRect: () => {
                        opaqueBackgroundDraws++;
                    },
                    drawImage: (...args) => displayedImages.push(args),
                    clearRect: () => {
                        cleared = true;
                    }
                })
            })
        };
        globalThis.requestAnimationFrame = callback => {
            frameCallback = callback;
            return 12;
        };
        globalThis.cancelAnimationFrame = id => {
            cancelledFrame = id;
        };

        const runtime = new EventEmitter();
        runtime.renderer = {
            createBitmapSkin: () => 1,
            createDrawable: () => 2,
            updateDrawableSkinId: () => {},
            updateBitmapSkin: () => {
                redrawn = true;
            },
            destroyDrawable: () => {},
            destroySkin: () => {}
        };
        runtime.requestRedraw = () => {};
        surface = new CinderStageCanvas(runtime, 10, 10);
        surface.ensureCanvas();
        const sourceCanvas = surface.canvas;
        sourceCanvas.width = 800;
        sourceCanvas.height = 450;
        surface.present();
        assert.equal(runtime.cinderGraphicsHasFrame, true);
        assert.equal(opaqueBackgroundDraws, 0);
        assert.equal(displayedImages[0][3], 480);
        assert.equal(displayedImages[0][4], 270);
        let framesRun = 0;
        surface.scheduleFrame(() => {
            framesRun++;
        });

        runtime.emit('PROJECT_STOP_ALL');
        frameCallback(1);

        assert.equal(cancelledFrame, 12);
        assert.equal(cleared, true);
        assert.equal(redrawn, true);
        assert.equal(runtime.cinderGraphicsHasFrame, false);
        assert.equal(framesRun, 0);
    } finally {
        if (surface) surface.dispose();
        globalThis.document = previousGlobals.document;
        globalThis.requestAnimationFrame = previousGlobals.requestAnimationFrame;
        globalThis.cancelAnimationFrame = previousGlobals.cancelAnimationFrame;
    }
});
