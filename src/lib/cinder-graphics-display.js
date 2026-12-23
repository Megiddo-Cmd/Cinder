import {getSurfaceFit} from './cinder-stage-management';

/**
 * C surfaces composite a private 2D canvas into a Scratch bitmap skin. Canvas
 * width resets its context state on every present(), so set smoothing at the
 * actual drawImage call, not just once when the preference changes.
 * Scoped adapters are restored when the stage unmounts; no VM source edits.
 */
export const attachCinderGraphicsDisplay = (runtime, getMode, onPresent = () => {}) => {
    const attached = new Map();
    const refresh = () => {
        const surfaces = runtime.cinderGraphicsSurfaces || {};
        Object.keys(surfaces).forEach(id => {
            const surface = surfaces[id];
            if (!surface || attached.has(surface) || typeof surface.present !== 'function') return;
            const original = surface.present;
            const wrapped = function (visible = true) {
                const ctx = this.displayCtx;
                const drawImage = ctx && ctx.drawImage;
                if (drawImage) {
                    ctx.drawImage = function (...args) {
                        const previous = this.imageSmoothingEnabled;
                        this.imageSmoothingEnabled = getMode() !== 'pixelated';
                        try {
                            return drawImage.apply(this, args);
                        } finally {
                            this.imageSmoothingEnabled = previous;
                        }
                    };
                }
                try {
                    const result = original.apply(this, arguments);
                    // The first present creates displayCtx inside the original method.
                    if (!ctx && getMode() === 'pixelated' && visible && this.displayCtx && this.canvas) {
                        const target = this.displayCanvas;
                        const fit = getSurfaceFit(this.canvas, target);
                        const previous = this.displayCtx.imageSmoothingEnabled;
                        this.displayCtx.imageSmoothingEnabled = false;
                        try {
                            this.displayCtx.clearRect(0, 0, target.width, target.height);
                            this.displayCtx.drawImage(this.canvas, fit.x, fit.y, fit.width, fit.height);
                            if (runtime.renderer && this.skinId !== -1) {
                                runtime.renderer.updateBitmapSkin(this.skinId, target, 1);
                                runtime.requestRedraw();
                            }
                        } finally {
                            this.displayCtx.imageSmoothingEnabled = previous;
                        }
                    }
                    onPresent(visible && this.canvas ? {width: this.canvas.width, height: this.canvas.height} : null);
                    return result;
                } finally {
                    if (ctx && drawImage) ctx.drawImage = drawImage;
                }
            };
            surface.present = wrapped;
            attached.set(surface, {original, wrapped});
        });
    };
    refresh();
    runtime.on('CINDER_EXTENSIONS_CHANGED', refresh);
    return {
        refresh,
        redraw () {
            refresh();
            if (!runtime.cinderGraphicsHasFrame) return;
            attached.forEach((_, surface) => {
                if (surface.canvas && surface.canvas.width && surface.canvas.height) surface.present(true);
            });
        },
        dispose () {
            runtime.removeListener('CINDER_EXTENSIONS_CHANGED', refresh);
            attached.forEach(({original, wrapped}, surface) => {
                if (surface.present === wrapped) surface.present = original;
            });
            attached.clear();
        }
    };
};
