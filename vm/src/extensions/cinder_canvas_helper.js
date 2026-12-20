const StageLayering = require('../engine/stage-layering');

class CinderStageCanvas {
    constructor (runtime, width = 480, height = 360, extensionId = null) {
        this.runtime = runtime;
        this.extensionId = extensionId;
        this.width = width;
        this.height = height;
        this.canvas = null;
        this.ctx = null;
        this.skinId = -1;
        this.drawableId = -1;
        this._rafId = null;

        this.stop = this.stop.bind(this);
        this.dispose = this.dispose.bind(this);
        this._handleExtensionUnloaded = this._handleExtensionUnloaded.bind(this);
        if (runtime && typeof runtime.on === 'function') {
            runtime.on('PROJECT_STOP_ALL', this.stop);
            runtime.on('RUNTIME_DISPOSED', this.dispose);
            runtime.on('CINDER_EXTENSION_UNLOADED', this._handleExtensionUnloaded);
        }
    }

    _handleExtensionUnloaded (unloadedId) {
        if (!this.extensionId || unloadedId === this.extensionId) {
            this.dispose();
        }
    }

    _resetContext (releaseContext = false) {
        if (this.ctx) {
            if (typeof this.ctx.clearRect === 'function' && this.canvas) {
                this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
            } else if (releaseContext && typeof this.ctx.getExtension === 'function') {
                const loseContext = this.ctx.getExtension('WEBGL_lose_context');
                if (loseContext && typeof loseContext.loseContext === 'function') {
                    loseContext.loseContext();
                }
            }
        }
        if (releaseContext && this.canvas) {
            this.canvas.width = 0;
            this.canvas.height = 0;
        }
    }

    stop () {
        if (this._rafId !== null && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(this._rafId);
            this._rafId = null;
        }
        this._resetContext(false);
    }

    scheduleFrame (callback) {
        this.stop();
        if (typeof requestAnimationFrame === 'function') {
            this._rafId = requestAnimationFrame(ts => {
                this._rafId = null;
                callback(ts);
            });
        }
    }

    ensureCanvas (width, height) {
        const nextWidth = Math.max(1, Math.trunc(Number(width) || this.width || 480));
        const nextHeight = Math.max(1, Math.trunc(Number(height) || this.height || 360));
        if (!this.canvas && typeof document !== 'undefined') {
            this.canvas = document.createElement('canvas');
            this.canvas.width = nextWidth;
            this.canvas.height = nextHeight;
            this.ctx = this.canvas.getContext('2d');
        } else if (this.canvas && (this.canvas.width !== nextWidth || this.canvas.height !== nextHeight)) {
            this.canvas.width = nextWidth;
            this.canvas.height = nextHeight;
        }
        this.width = nextWidth;
        this.height = nextHeight;
        return this.ctx;
    }

    present () {
        const renderer = this.runtime && this.runtime.renderer;
        if (!renderer || !this.canvas) return;

        if (this.skinId === -1) {
            this.skinId = renderer.createBitmapSkin(this.canvas, 1);
            this.drawableId = renderer.createDrawable(StageLayering.PEN_LAYER);
            renderer.updateDrawableSkinId(this.drawableId, this.skinId);
        } else {
            renderer.updateBitmapSkin(this.skinId, this.canvas, 1);
        }
        this.runtime.requestRedraw();
    }

    dispose () {
        this.stop();
        this._resetContext(true);
        const renderer = this.runtime && this.runtime.renderer;
        if (renderer) {
            if (this.drawableId !== -1) {
                renderer.destroyDrawable(this.drawableId, StageLayering.PEN_LAYER);
            }
            if (this.skinId !== -1) {
                renderer.destroySkin(this.skinId);
            }
        }
        if (this.runtime && typeof this.runtime.removeListener === 'function') {
            this.runtime.removeListener('PROJECT_STOP_ALL', this.stop);
            this.runtime.removeListener('RUNTIME_DISPOSED', this.dispose);
            this.runtime.removeListener('CINDER_EXTENSION_UNLOADED', this._handleExtensionUnloaded);
        }
        this.drawableId = -1;
        this.skinId = -1;
        this.canvas = null;
        this.ctx = null;
    }
}

module.exports = CinderStageCanvas;
