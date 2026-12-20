const BlockType = require('../../extension-support/block-type');
const ArgumentType = require('../../extension-support/argument-type');
const CinderStageCanvas = require('../cinder_canvas_helper');
const {cinderMsg} = require('../cinder_l10n');

class CinderSDLExtension {
    constructor (runtime) {
        this.runtime = runtime;
        this.surface = new CinderStageCanvas(runtime, 480, 360, 'sdl');
        runtime._cinderSDLExtension = this;
        this.drawColor = 'rgba(0, 0, 0, 1)';
    }

    getInfo () {
        return {
            id: 'sdl',
            name: 'SDL.h',
            color1: '#1b4f72',
            color2: '#154360',
            color3: '#0e2f44',
            blocks: [
                {
                    opcode: 'init',
                    blockType: BlockType.COMMAND,
                    text: cinderMsg({
                        ko: 'SDL 초기화 [FLAGS]',
                        en: 'initialize SDL [FLAGS]',
                        ja: 'SDLを初期化 [FLAGS]',
                        zh: '初始化 SDL [FLAGS]'
                    }),
                    arguments: {
                        FLAGS: {
                            type: ArgumentType.STRING,
                            defaultValue: 'SDL_INIT_VIDEO'
                        }
                    }
                },
                {
                    opcode: 'createWindow',
                    blockType: BlockType.COMMAND,
                    text: cinderMsg({
                        ko: '창 만들기 제목 [TITLE] 너비 [WIDTH] 높이 [HEIGHT]',
                        en: 'create window title [TITLE] width [WIDTH] height [HEIGHT]',
                        ja: 'ウィンドウ作成 タイトル [TITLE] 幅 [WIDTH] 高さ [HEIGHT]',
                        zh: '创建窗口 标题 [TITLE] 宽 [WIDTH] 高 [HEIGHT]'
                    }),
                    arguments: {
                        TITLE: {
                            type: ArgumentType.STRING,
                            defaultValue: 'Cinder SDL'
                        },
                        WIDTH: {
                            type: ArgumentType.NUMBER,
                            defaultValue: 480
                        },
                        HEIGHT: {
                            type: ArgumentType.NUMBER,
                            defaultValue: 360
                        }
                    }
                },
                {
                    opcode: 'setRenderDrawColor',
                    blockType: BlockType.COMMAND,
                    text: cinderMsg({
                        ko: '그리기 색상 R [R] G [G] B [B] A [A]',
                        en: 'set draw color R [R] G [G] B [B] A [A]',
                        ja: '描画色を設定 R [R] G [G] B [B] A [A]',
                        zh: '设置绘图颜色 R [R] G [G] B [B] A [A]'
                    }),
                    arguments: {
                        R: {type: ArgumentType.NUMBER, defaultValue: 0},
                        G: {type: ArgumentType.NUMBER, defaultValue: 0},
                        B: {type: ArgumentType.NUMBER, defaultValue: 0},
                        A: {type: ArgumentType.NUMBER, defaultValue: 255}
                    }
                },
                {
                    opcode: 'renderClear',
                    blockType: BlockType.COMMAND,
                    text: cinderMsg({
                        ko: '화면 지우기',
                        en: 'clear screen',
                        ja: '画面をクリア',
                        zh: '清除屏幕'
                    })
                },
                {
                    opcode: 'renderFillRect',
                    blockType: BlockType.COMMAND,
                    text: cinderMsg({
                        ko: '채운 사각형 그리기 x [X] y [Y] 너비 [W] 높이 [H]',
                        en: 'draw filled rectangle x [X] y [Y] w [W] h [H]',
                        ja: '塗りつぶし矩形を描画 x [X] y [Y] 幅 [W] 高さ [H]',
                        zh: '绘制填充矩形 x [X] y [Y] 宽 [W] 高 [H]'
                    }),
                    arguments: {
                        X: {type: ArgumentType.NUMBER, defaultValue: 40},
                        Y: {type: ArgumentType.NUMBER, defaultValue: 40},
                        W: {type: ArgumentType.NUMBER, defaultValue: 120},
                        H: {type: ArgumentType.NUMBER, defaultValue: 90}
                    }
                },
                {
                    opcode: 'renderDrawLine',
                    blockType: BlockType.COMMAND,
                    text: cinderMsg({
                        ko: '선 그리기 x1 [X1] y1 [Y1] x2 [X2] y2 [Y2]',
                        en: 'draw line x1 [X1] y1 [Y1] x2 [X2] y2 [Y2]',
                        ja: '線を描画 x1 [X1] y1 [Y1] x2 [X2] y2 [Y2]',
                        zh: '画线 x1 [X1] y1 [Y1] x2 [X2] y2 [Y2]'
                    }),
                    arguments: {
                        X1: {type: ArgumentType.NUMBER, defaultValue: 0},
                        Y1: {type: ArgumentType.NUMBER, defaultValue: 0},
                        X2: {type: ArgumentType.NUMBER, defaultValue: 240},
                        Y2: {type: ArgumentType.NUMBER, defaultValue: 180}
                    }
                },
                {
                    opcode: 'renderPresent',
                    blockType: BlockType.COMMAND,
                    text: cinderMsg({
                        ko: '화면 표시 (렌더)',
                        en: 'present screen',
                        ja: '画面を更新',
                        zh: '刷新显示'
                    })
                },
                {
                    opcode: 'delay',
                    blockType: BlockType.COMMAND,
                    text: cinderMsg({
                        ko: '[MS] 밀리초 기다리기',
                        en: 'delay [MS] ms',
                        ja: '[MS] ミリ秒待つ',
                        zh: '延时 [MS] 毫秒'
                    }),
                    arguments: {
                        MS: {type: ArgumentType.NUMBER, defaultValue: 16}
                    }
                },
                {
                    opcode: 'quit',
                    blockType: BlockType.COMMAND,
                    text: cinderMsg({
                        ko: 'SDL 종료',
                        en: 'quit SDL',
                        ja: 'SDLを終了',
                        zh: '退出 SDL'
                    })
                }
            ]
        };
    }

    init () {
        this.surface.ensureCanvas();
    }

    createWindow (args) {
        const ctx = this.surface.ensureCanvas(args.WIDTH, args.HEIGHT);
        if (ctx) {
            ctx.clearRect(0, 0, this.surface.width, this.surface.height);
            this.surface.present();
        }
    }

    setRenderDrawColor (args) {
        const clamp = v => Math.max(0, Math.min(255, Math.trunc(Number(v) || 0)));
        const r = clamp(args.R);
        const g = clamp(args.G);
        const b = clamp(args.B);
        const a = clamp(args.A) / 255;
        this.drawColor = `rgba(${r}, ${g}, ${b}, ${a})`;
    }

    renderClear () {
        const ctx = this.surface.ensureCanvas();
        if (!ctx) return;
        ctx.save();
        ctx.fillStyle = this.drawColor;
        ctx.fillRect(0, 0, this.surface.width, this.surface.height);
        ctx.restore();
    }

    renderFillRect (args) {
        const ctx = this.surface.ensureCanvas();
        if (!ctx) return;
        ctx.save();
        ctx.fillStyle = this.drawColor;
        ctx.fillRect(
            Number(args.X) || 0,
            Number(args.Y) || 0,
            Number(args.W) || 0,
            Number(args.H) || 0
        );
        ctx.restore();
    }

    renderDrawLine (args) {
        const ctx = this.surface.ensureCanvas();
        if (!ctx) return;
        ctx.save();
        ctx.strokeStyle = this.drawColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(Number(args.X1) || 0, Number(args.Y1) || 0);
        ctx.lineTo(Number(args.X2) || 0, Number(args.Y2) || 0);
        ctx.stroke();
        ctx.restore();
    }

    renderPresent () {
        this.surface.present();
    }

    delay (args) {
        const ms = Math.max(0, Number(args.MS) || 0);
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    quit () {
        this.surface.dispose();
    }
}

module.exports = CinderSDLExtension;
