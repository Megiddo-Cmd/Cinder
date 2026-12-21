const BlockType = require('../../extension-support/block-type');
const CinderStageCanvas = require('../cinder_canvas_helper');
const {cinderMsg} = require('../cinder_l10n');
const {renderWebGL2, renderWebGPU} = require('./renderers');

const STAGE_WIDTH = 480;
const STAGE_HEIGHT = 360;
const EFFECT_NAMES = ['color', 'ghost', 'brightness'];
const ROTATION_STYLES = ['all around', 'left-right', "don't rotate"];

const clamp = (value, min, max) => Math.max(min, Math.min(max, Number(value) || 0));
const wrapIndex = (value, length) => {
    if (!length) return 0;
    return ((Math.trunc(Number(value) || 0) % length) + length) % length;
};
const targetName = target => String(
    typeof target.getName === 'function' ? target.getName() :
        target.sprite && target.sprite.name || target.name || ''
);

class CinderGLPreviewSurface {
    constructor () {
        this.canvas = null;
        this.ctx = null;
        this.contextType = null;
    }

    ensureCanvas (width, height, contextType = '2d') {
        if (typeof document === 'undefined') return null;
        if (!this.canvas || this.contextType !== contextType) {
            this.dispose();
            this.canvas = document.createElement('canvas');
            this.canvas.width = width;
            this.canvas.height = height;
            this.ctx = this.canvas.getContext(contextType);
            this.contextType = contextType;
        } else if (this.canvas.width !== width || this.canvas.height !== height) {
            this.canvas.width = width;
            this.canvas.height = height;
        }
        return this.ctx;
    }

    present () {}

    dispose () {
        if (!this.canvas) return;
        if (this.contextType === 'webgl2' && this.ctx && typeof this.ctx.getExtension === 'function') {
            const loseContext = this.ctx.getExtension('WEBGL_lose_context');
            if (loseContext && typeof loseContext.loseContext === 'function') loseContext.loseContext();
        }
        this.canvas.width = 0;
        this.canvas.height = 0;
        if (typeof this.canvas.remove === 'function') this.canvas.remove();
        this.canvas = null;
        this.ctx = null;
        this.contextType = null;
    }
}

class CinderGLExtension {
    constructor (runtime, {previewOnly = false} = {}) {
        this.runtime = runtime;
        this.previewOnly = previewOnly;
        this.surface = previewOnly ? new CinderGLPreviewSurface() :
            new CinderStageCanvas(runtime, STAGE_WIDTH, STAGE_HEIGHT, 'cindergl');
        this.sprites = new Map();
        this.stage = null;
        this._nextLayerOrder = 1;
        this._prepared = false;
        this.backend = 0;
        this._renderGeneration = 0;
        this._backendWarning = false;
        this._disposed = false;
        if (!previewOnly) runtime._cinderGLExtension = this;
    }

    static createPreview (runtime) {
        return new CinderGLExtension(runtime, {previewOnly: true});
    }

    _present (visible = true) {
        if (!this.previewOnly) this.surface.present(visible);
    }

    disposePreview () {
        if (!this.previewOnly) return;
        this._disposed = true;
        this._renderGeneration++;
        this.surface.dispose();
        this.stage = null;
        this.sprites.clear();
        this._prepared = false;
    }

    getInfo () {
        return {
            id: 'cindergl',
            name: 'CinderGL.h',
            color1: '#5b8def',
            color2: '#4778d0',
            color3: '#315ba5',
            blocks: [{
                opcode: 'renderProject',
                blockType: BlockType.COMMAND,
                text: cinderMsg({
                    ko: '프로젝트 스프라이트로 CinderGL 화면 갱신',
                    en: 'refresh CinderGL scene from project sprites',
                    ja: 'プロジェクトのスプライトで CinderGL 画面を更新',
                    zh: '使用项目精灵刷新 CinderGL 场景'
                })
            }]
        };
    }

    async _loadCostume (costume) {
        const asset = costume && costume.asset;
        const record = {
            name: String(costume && costume.name || ''),
            bitmapResolution: Number(costume && costume.bitmapResolution) || 1,
            rotationCenterX: costume && Number.isFinite(Number(costume.rotationCenterX)) ?
                Number(costume.rotationCenterX) : null,
            rotationCenterY: costume && Number.isFinite(Number(costume.rotationCenterY)) ?
                Number(costume.rotationCenterY) : null,
            image: null
        };
        if (!asset || typeof asset.encodeDataURI !== 'function' || typeof Image === 'undefined') return record;
        const source = asset.encodeDataURI();
        if (!source) return record;
        record.image = await new Promise(resolve => {
            const image = new Image();
            image.onload = () => resolve(image);
            image.onerror = () => resolve(null);
            image.src = source;
        });
        return record;
    }

    async _snapshotTarget (target, index) {
        const costumes = typeof target.getCostumes === 'function' ? target.getCostumes() : [];
        const loadedCostumes = await Promise.all(costumes.map(costume => this._loadCostume(costume)));
        return {
            name: targetName(target),
            x: Number(target.x) || 0,
            y: Number(target.y) || 0,
            size: Number(target.size) || 100,
            direction: Number(target.direction) || 90,
            visible: target.isStage ? true : target.visible !== false,
            costumeIndex: Math.max(0, Math.trunc(Number(target.currentCostume) || 0)),
            costumes: loadedCostumes,
            effects: {...(target.effects || {})},
            rotationStyle: String(target.rotationStyle || ROTATION_STYLES[0]),
            layerOrder: typeof target.getLayerOrder === 'function' ?
                Number(target.getLayerOrder()) || index : index
        };
    }

    async prepareAssets () {
        const targets = this.runtime && Array.isArray(this.runtime.targets) ? this.runtime.targets : [];
        const stageTarget = targets.find(target => target.isStage);
        this.stage = stageTarget ? await this._snapshotTarget(stageTarget, 0) : null;
        this.sprites = new Map();
        let layer = 1;
        for (const target of targets) {
            if (!target || target.isStage) continue;
            const sprite = await this._snapshotTarget(target, layer++);
            if (sprite.name && !this.sprites.has(sprite.name)) this.sprites.set(sprite.name, sprite);
        }
        const orders = Array.from(this.sprites.values()).map(sprite => sprite.layerOrder);
        this._nextLayerOrder = (orders.length ? Math.max(...orders) : 0) + 1;
        this._prepared = true;
    }

    _sprite (name) {
        if (!this._prepared) return null;
        return this.sprites.get(String(name)) || null;
    }

    _backdropIndex (name) {
        if (!this.stage) return -1;
        return this.stage.costumes.findIndex(costume => costume.name === String(name));
    }

    handleGraphics (op, args, decodeCString) {
        const [a, b, c] = args;
        const readName = ptr => decodeCString(ptr);
        if (op === 26) {
            if (a >= 0 && a <= 2) {
                this.backend = a;
                this._renderGeneration++;
                this.render();
            }
            return;
        }
        if (op === 1) {
            this.surface.ensureCanvas(STAGE_WIDTH, STAGE_HEIGHT);
            this.render();
            return;
        }
        if (op === 6 || op === 7 || op === 24 || op === 25) {
            if (!this.stage || !this.stage.costumes.length) return;
            if (op === 6) this.stage.costumeIndex = wrapIndex(a - 1, this.stage.costumes.length);
            if (op === 7) {
                const index = this._backdropIndex(readName(a));
                if (index >= 0) this.stage.costumeIndex = index;
            }
            if (op === 24) this.stage.costumeIndex = wrapIndex(this.stage.costumeIndex + 1, this.stage.costumes.length);
            if (op === 25) this.stage.costumeIndex = wrapIndex(this.stage.costumeIndex - 1, this.stage.costumes.length);
            this.render();
            return;
        }

        const sprite = this._sprite(readName(a));
        if (!sprite) return;
        switch (op) {
        case 2:
        case 8:
            sprite.x = b;
            sprite.y = c;
            if (op === 2) {
                sprite.size = args[3];
                sprite.visible = true;
            }
            break;
        case 3:
            sprite.costumeIndex = wrapIndex(b - 1, sprite.costumes.length);
            break;
        case 4:
            sprite.visible = Boolean(b);
            break;
        case 5: {
            const effect = EFFECT_NAMES[b] || EFFECT_NAMES[1];
            sprite.effects[effect] = c;
            break;
        }
        case 9: {
            const radians = sprite.direction * Math.PI / 180;
            sprite.x += Math.round(Math.sin(radians) * b);
            sprite.y += Math.round(Math.cos(radians) * b);
            break;
        }
        case 10:
            sprite.x = b;
            break;
        case 11:
            sprite.y = b;
            break;
        case 12:
            sprite.x += b;
            break;
        case 13:
            sprite.y += b;
            break;
        case 14:
            sprite.size = b;
            break;
        case 15:
            sprite.size += b;
            break;
        case 16:
            sprite.direction = b;
            break;
        case 17:
            sprite.direction += b;
            break;
        case 18:
            sprite.costumeIndex = wrapIndex(sprite.costumeIndex + 1, sprite.costumes.length);
            break;
        case 19:
            sprite.costumeIndex = wrapIndex(sprite.costumeIndex - 1, sprite.costumes.length);
            break;
        case 20:
            sprite.layerOrder = this._nextLayerOrder++;
            break;
        case 21:
            sprite.layerOrder = --this._nextLayerOrder - this.sprites.size - 1;
            break;
        case 22:
            Object.keys(sprite.effects).forEach(name => { sprite.effects[name] = 0; });
            break;
        case 23:
            sprite.rotationStyle = ROTATION_STYLES[wrapIndex(b, ROTATION_STYLES.length)];
            break;
        default:
            return;
        }
        this.render();
    }

    renderProject () {
        if (this._disposed) return Promise.resolve();
        return this.prepareAssets().then(() => {
            if (!this._disposed) this.render();
        });
    }

    render () {
        if (this._disposed) return;
        const generation = ++this._renderGeneration;
        if (this.backend === 1) {
            if (renderWebGL2(this.surface, this.stage, this.sprites)) {
                this._present(true);
                return;
            }
            return this._fallbackToCanvas2D('WebGL2/OpenGL');
        }
        if (this.backend === 2) {
            renderWebGPU(this.surface, this.stage, this.sprites).then(rendered => {
                if (generation !== this._renderGeneration) return;
                if (rendered) {
                    this._present(true);
                } else {
                    this._fallbackToCanvas2D('WebGPU (Vulkan-compatible path)');
                }
            });
            return;
        }
        return this._renderCanvas2D();
    }

    _fallbackToCanvas2D (backendName) {
        this.backend = 0;
        if (!this.previewOnly && !this._backendWarning && this.runtime && typeof this.runtime.writeCinderConsole === 'function') {
            this.runtime.writeCinderConsole(`[CinderGL] ${backendName} is unavailable; using Canvas 2D fallback.\n`);
            this._backendWarning = true;
        }
        this._renderGeneration++;
        this._renderCanvas2D();
    }

    _renderCanvas2D () {
        const context = this.surface.ensureCanvas(STAGE_WIDTH, STAGE_HEIGHT);
        if (!context) return;
        context.clearRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
        context.save();
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
        const backdrop = this.stage && this.stage.costumes[this.stage.costumeIndex];
        if (backdrop && backdrop.image) {
            context.drawImage(backdrop.image, 0, 0, STAGE_WIDTH, STAGE_HEIGHT);
        }
        context.restore();

        const sprites = Array.from(this.sprites.values()).sort((left, right) => left.layerOrder - right.layerOrder);
        sprites.forEach(sprite => this._drawSprite(context, sprite));
        this._present(true);
    }

    _drawSprite (context, sprite) {
        if (!sprite.visible) return;
        const costume = sprite.costumes[sprite.costumeIndex];
        if (!costume || !costume.image) return;
        const image = costume.image;
        const resolution = costume.bitmapResolution || 1;
        const size = Math.max(0, Number(sprite.size) || 0) / 100;
        const width = image.naturalWidth / resolution * size;
        const height = image.naturalHeight / resolution * size;
        if (!width || !height) return;
        const centerX = costume.rotationCenterX === null ? image.naturalWidth / (2 * resolution) :
            costume.rotationCenterX;
        const centerY = costume.rotationCenterY === null ? image.naturalHeight / (2 * resolution) :
            costume.rotationCenterY;

        const ghost = clamp(sprite.effects.ghost, 0, 100);
        const hue = Number(sprite.effects.color) || 0;
        const brightness = Number(sprite.effects.brightness) || 0;
        const rotationStyle = sprite.rotationStyle;
        const angle = rotationStyle === "don't rotate" ? 0 : (Number(sprite.direction) - 90) * Math.PI / 180;
        context.save();
        context.translate(STAGE_WIDTH / 2 + sprite.x, STAGE_HEIGHT / 2 - sprite.y);
        context.rotate(angle);
        if (rotationStyle === 'left-right' && sprite.direction < 0) context.scale(-1, 1);
        context.globalAlpha = 1 - ghost / 100;
        context.filter = `hue-rotate(${hue * 1.8}deg) brightness(${Math.max(0, 1 + brightness / 100)})`;
        context.drawImage(image, -centerX * size, -centerY * size, width, height);
        context.restore();
    }
}

module.exports = CinderGLExtension;
