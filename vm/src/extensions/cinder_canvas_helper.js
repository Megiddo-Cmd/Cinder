const StageLayering = require('../engine/stage-layering');
const STAGE_WIDTH = 480;
const STAGE_HEIGHT = 360;

class CinderStageCanvas {
    constructor (runtime, width = 480, height = 360, extensionId = null) {
        this.runtime = runtime;
        this.extensionId = extensionId;
        this.width = width;
        this.height = height;
        this.canvas = null;
        this.ctx = null;
        this.contextType = null;
        this.displayCanvas = null;
        this.displayCtx = null;
        this.skinId = -1;
        this.drawableId = -1;
        this._rafId = null;
        this._frameGeneration = 0;

        if (runtime) {
            runtime.cinderGraphicsSurfaces = runtime.cinderGraphicsSurfaces || Object.create(null);
            if (extensionId) runtime.cinderGraphicsSurfaces[extensionId] = this;
        }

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
        if (releaseContext && this.displayCanvas) {
            this.displayCanvas.width = 0;
            this.displayCanvas.height = 0;
        }
    }

    _setFrameVisible (visible) {
        if (!this.runtime || this.runtime.cinderGraphicsHasFrame === visible) return;
        this.runtime.cinderGraphicsHasFrame = visible;
        this.runtime.emit('CINDER_GRAPHICS_FRAME', visible);
    }

    stop () {
        this._frameGeneration++;
        if (this._rafId !== null) {
            if (typeof cancelAnimationFrame === 'function') {
                cancelAnimationFrame(this._rafId);
            }
            this._rafId = null;
        }
        this._resetContext(false);
        this.present(false);
    }

    scheduleFrame (callback) {
        this.stop();
        if (typeof requestAnimationFrame === 'function') {
            const generation = this._frameGeneration;
            this._rafId = requestAnimationFrame(ts => {
                if (generation !== this._frameGeneration) return;
                this._rafId = null;
                callback(ts);
            });
        }
    }

    ensureCanvas (width, height, contextType = '2d') {
        const nextWidth = Math.max(1, Math.trunc(Number(width) || this.width || 480));
        const nextHeight = Math.max(1, Math.trunc(Number(height) || this.height || 360));
        if (this.canvas && this.contextType !== contextType) {
            this.canvas = null;
            this.ctx = null;
        }
        if (!this.canvas && typeof document !== 'undefined') {
            this.canvas = document.createElement('canvas');
            this.canvas.width = nextWidth;
            this.canvas.height = nextHeight;
            this.ctx = this.canvas.getContext(contextType);
            this.contextType = contextType;
        } else if (this.canvas && (this.canvas.width !== nextWidth || this.canvas.height !== nextHeight)) {
            this.canvas.width = nextWidth;
            this.canvas.height = nextHeight;
        }
        this.width = nextWidth;
        this.height = nextHeight;
        return this.ctx;
    }

    present (visible = true) {
        const renderer = this.runtime && this.runtime.renderer;
        if (!renderer || !this.canvas) return;

        if (!this.displayCanvas && typeof document !== 'undefined') {
            this.displayCanvas = document.createElement('canvas');
            this.displayCtx = this.displayCanvas.getContext('2d');
        }
        if (!this.displayCanvas || !this.displayCtx) return;
        this.displayCanvas.width = STAGE_WIDTH;
        this.displayCanvas.height = STAGE_HEIGHT;
        this.displayCtx.clearRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
        if (visible && this.canvas.width && this.canvas.height) {
            const scale = Math.min(STAGE_WIDTH / this.canvas.width, STAGE_HEIGHT / this.canvas.height);
            const width = this.canvas.width * scale;
            const height = this.canvas.height * scale;
            this.displayCtx.drawImage(
                this.canvas,
                (STAGE_WIDTH - width) / 2,
                (STAGE_HEIGHT - height) / 2,
                width,
                height
            );
        }

        if (this.skinId === -1) {
            this.skinId = renderer.createBitmapSkin(this.displayCanvas, 1);
            this.drawableId = renderer.createDrawable(StageLayering.PEN_LAYER);
            renderer.updateDrawableSkinId(this.drawableId, this.skinId);
        } else {
            renderer.updateBitmapSkin(this.skinId, this.displayCanvas, 1);
        }
        this.runtime.requestRedraw();
        this._setFrameVisible(visible);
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
        if (this.runtime && this.extensionId && this.runtime.cinderGraphicsSurfaces &&
            this.runtime.cinderGraphicsSurfaces[this.extensionId] === this) {
            delete this.runtime.cinderGraphicsSurfaces[this.extensionId];
        }
        if (this.runtime) {
            if (this.extensionId === 'sdl' && this.runtime._cinderSDLExtension &&
                this.runtime._cinderSDLExtension.surface === this) {
                this.runtime._cinderSDLExtension = null;
            }
            if (this.extensionId === 'raylib' && this.runtime._cinderRaylibExtension &&
                this.runtime._cinderRaylibExtension.surface === this) {
                this.runtime._cinderRaylibExtension = null;
            }
            if (this.extensionId === 'cindergl' && this.runtime._cinderGLExtension &&
                this.runtime._cinderGLExtension.surface === this) {
                this.runtime._cinderGLExtension = null;
            }
        }
        this.drawableId = -1;
        this.skinId = -1;
        this.canvas = null;
        this.ctx = null;
        this.contextType = null;
        this.displayCanvas = null;
        this.displayCtx = null;
        this._setFrameVisible(false);
    }
}

module.exports = CinderStageCanvas;
