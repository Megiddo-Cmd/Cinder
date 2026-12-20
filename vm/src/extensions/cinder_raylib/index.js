const BlockType = require('../../extension-support/block-type');
const ArgumentType = require('../../extension-support/argument-type');
const CinderStageCanvas = require('../cinder_canvas_helper');
const {cinderMsg} = require('../cinder_l10n');

const RAYLIB_COLORS = {
    LIGHTGRAY: '#c8c8c8',
    GRAY: '#828282',
    DARKGRAY: '#505050',
    YELLOW: '#fdf900',
    GOLD: '#ffcc00',
    ORANGE: '#ffa100',
    PINK: '#ff6dc2',
    RED: '#e62937',
    MAROON: '#be2137',
    GREEN: '#00e430',
    LIME: '#009e2f',
    DARKGREEN: '#00752c',
    SKYBLUE: '#66bfff',
    BLUE: '#0079f1',
    DARKBLUE: '#0052ac',
    PURPLE: '#c87aff',
    VIOLET: '#873cbe',
    DARKPURPLE: '#701f7e',
    BEIGE: '#d3b083',
    BROWN: '#7f6a4f',
    DARKBROWN: '#4c3f2f',
    WHITE: '#ffffff',
    BLACK: '#000000',
    MAGENTA: '#ff00ff',
    RAYWHITE: '#f5f5f5'
};

const resolveRaylibColor = value => {
    const raw = String(value || 'BLACK').trim();
    return RAYLIB_COLORS[raw.toUpperCase()] || raw;
};

class CinderRaylibExtension {
    constructor (runtime) {
        this.runtime = runtime;
        this.surface = new CinderStageCanvas(runtime, 480, 360, 'raylib');
        runtime._cinderRaylibExtension = this;
        this.shouldClose = false;
    }

    getInfo () {
        return {
            id: 'raylib',
            name: 'raylib.h',
            color1: '#b03a2e',
            color2: '#922b21',
            color3: '#78281f',
            blocks: [
                {
                    opcode: 'initWindow',
                    blockType: BlockType.COMMAND,
                    text: cinderMsg({
                        ko: '창 열기 너비 [WIDTH] 높이 [HEIGHT] 제목 [TITLE]',
                        en: 'open window width [WIDTH] height [HEIGHT] title [TITLE]',
                        ja: 'ウィンドウを開く 幅 [WIDTH] 高さ [HEIGHT] タイトル [TITLE]',
                        zh: '打开窗口 宽 [WIDTH] 高 [HEIGHT] 标题 [TITLE]'
                    }),
                    arguments: {
                        WIDTH: {type: ArgumentType.NUMBER, defaultValue: 480},
                        HEIGHT: {type: ArgumentType.NUMBER, defaultValue: 360},
                        TITLE: {type: ArgumentType.STRING, defaultValue: 'Cinder raylib'}
                    }
                },
                {
                    opcode: 'windowShouldClose',
                    blockType: BlockType.BOOLEAN,
                    text: cinderMsg({
                        ko: '창 닫기 요청되었는가?',
                        en: 'should window close?',
                        ja: 'ウィンドウを閉じるべきか？',
                        zh: '窗口应该关闭吗？'
                    })
                },
                {
                    opcode: 'beginDrawing',
                    blockType: BlockType.COMMAND,
                    text: cinderMsg({
                        ko: '그리기 시작',
                        en: 'begin drawing',
                        ja: '描画開始',
                        zh: '开始绘图'
                    })
                },
                {
                    opcode: 'clearBackground',
                    blockType: BlockType.COMMAND,
                    text: cinderMsg({
                        ko: '배경 지우기 색상 [COLOR]',
                        en: 'clear background [COLOR]',
                        ja: '背景をクリア 色 [COLOR]',
                        zh: '清除背景 [COLOR]'
                    }),
                    arguments: {
                        COLOR: {type: ArgumentType.STRING, defaultValue: 'RAYWHITE'}
                    }
                },
                {
                    opcode: 'drawRectangle',
                    blockType: BlockType.COMMAND,
                    text: cinderMsg({
                        ko: '사각형 그리기 x [X] y [Y] 너비 [W] 높이 [H] 색상 [COLOR]',
                        en: 'draw rectangle x [X] y [Y] w [W] h [H] color [COLOR]',
                        ja: '矩形を描画 x [X] y [Y] 幅 [W] 高さ [H] 色 [COLOR]',
                        zh: '绘制矩形 x [X] y [Y] 宽 [W] 高 [H] 颜色 [COLOR]'
                    }),
                    arguments: {
                        X: {type: ArgumentType.NUMBER, defaultValue: 50},
                        Y: {type: ArgumentType.NUMBER, defaultValue: 50},
                        W: {type: ArgumentType.NUMBER, defaultValue: 120},
                        H: {type: ArgumentType.NUMBER, defaultValue: 80},
                        COLOR: {type: ArgumentType.STRING, defaultValue: 'RED'}
                    }
                },
                {
                    opcode: 'drawCircle',
                    blockType: BlockType.COMMAND,
                    text: cinderMsg({
                        ko: '원 그리기 x [X] y [Y] 반지름 [RADIUS] 색상 [COLOR]',
                        en: 'draw circle x [X] y [Y] radius [RADIUS] color [COLOR]',
                        ja: '円を描画 x [X] y [Y] 半径 [RADIUS] 色 [COLOR]',
                        zh: '绘制圆形 x [X] y [Y] 半径 [RADIUS] 颜色 [COLOR]'
                    }),
                    arguments: {
                        X: {type: ArgumentType.NUMBER, defaultValue: 240},
                        Y: {type: ArgumentType.NUMBER, defaultValue: 180},
                        RADIUS: {type: ArgumentType.NUMBER, defaultValue: 40},
                        COLOR: {type: ArgumentType.STRING, defaultValue: 'BLUE'}
                    }
                },
                {
                    opcode: 'drawLine',
                    blockType: BlockType.COMMAND,
                    text: cinderMsg({
                        ko: '선 그리기 x1 [X1] y1 [Y1] x2 [X2] y2 [Y2] 색상 [COLOR]',
                        en: 'draw line x1 [X1] y1 [Y1] x2 [X2] y2 [Y2] color [COLOR]',
                        ja: '線を描画 x1 [X1] y1 [Y1] x2 [X2] y2 [Y2] 色 [COLOR]',
                        zh: '画线 x1 [X1] y1 [Y1] x2 [X2] y2 [Y2] 颜色 [COLOR]'
                    }),
                    arguments: {
                        X1: {type: ArgumentType.NUMBER, defaultValue: 0},
                        Y1: {type: ArgumentType.NUMBER, defaultValue: 0},
                        X2: {type: ArgumentType.NUMBER, defaultValue: 480},
                        Y2: {type: ArgumentType.NUMBER, defaultValue: 360},
                        COLOR: {type: ArgumentType.STRING, defaultValue: 'GREEN'}
                    }
                },
                {
                    opcode: 'drawText',
                    blockType: BlockType.COMMAND,
                    text: cinderMsg({
                        ko: '글자 그리기 [TEXT] x [X] y [Y] 크기 [SIZE] 색상 [COLOR]',
                        en: 'draw text [TEXT] x [X] y [Y] size [SIZE] color [COLOR]',
                        ja: '文字を描画 [TEXT] x [X] y [Y] サイズ [SIZE] 色 [COLOR]',
                        zh: '绘制文字 [TEXT] x [X] y [Y] 大小 [SIZE] 颜色 [COLOR]'
                    }),
                    arguments: {
                        TEXT: {type: ArgumentType.STRING, defaultValue: 'Hello raylib!'},
                        X: {type: ArgumentType.NUMBER, defaultValue: 20},
                        Y: {type: ArgumentType.NUMBER, defaultValue: 20},
                        SIZE: {type: ArgumentType.NUMBER, defaultValue: 20},
                        COLOR: {type: ArgumentType.STRING, defaultValue: 'DARKGRAY'}
                    }
                },
                {
                    opcode: 'endDrawing',
                    blockType: BlockType.COMMAND,
                    text: cinderMsg({
                        ko: '그리기 끝',
                        en: 'end drawing',
                        ja: '描画終了',
                        zh: '结束绘图'
                    })
                },
                {
                    opcode: 'closeWindow',
                    blockType: BlockType.COMMAND,
                    text: cinderMsg({
                        ko: '창 닫기',
                        en: 'close window',
                        ja: 'ウィンドウを閉じる',
                        zh: '关闭窗口'
                    })
                }
            ]
        };
    }

    initWindow (args) {
        this.shouldClose = false;
        const ctx = this.surface.ensureCanvas(args.WIDTH, args.HEIGHT);
        if (ctx) {
            ctx.fillStyle = RAYLIB_COLORS.RAYWHITE;
            ctx.fillRect(0, 0, this.surface.width, this.surface.height);
            this.surface.present();
        }
    }

    windowShouldClose () {
        return this.shouldClose;
    }

    beginDrawing () {
        this.surface.ensureCanvas();
    }

    clearBackground (args) {
        const ctx = this.surface.ensureCanvas();
        if (!ctx) return;
        ctx.save();
        ctx.fillStyle = resolveRaylibColor(args.COLOR);
        ctx.fillRect(0, 0, this.surface.width, this.surface.height);
        ctx.restore();
    }

    drawRectangle (args) {
        const ctx = this.surface.ensureCanvas();
        if (!ctx) return;
        ctx.save();
        ctx.fillStyle = resolveRaylibColor(args.COLOR);
        ctx.fillRect(
            Number(args.X) || 0,
            Number(args.Y) || 0,
            Number(args.W) || 0,
            Number(args.H) || 0
        );
        ctx.restore();
    }

    drawCircle (args) {
        const ctx = this.surface.ensureCanvas();
        if (!ctx) return;
        ctx.save();
        ctx.fillStyle = resolveRaylibColor(args.COLOR);
        ctx.beginPath();
        ctx.arc(
            Number(args.X) || 0,
            Number(args.Y) || 0,
            Math.max(0, Number(args.RADIUS) || 0),
            0,
            Math.PI * 2
        );
        ctx.fill();
        ctx.restore();
    }

    drawLine (args) {
        const ctx = this.surface.ensureCanvas();
        if (!ctx) return;
        ctx.save();
        ctx.strokeStyle = resolveRaylibColor(args.COLOR);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(Number(args.X1) || 0, Number(args.Y1) || 0);
        ctx.lineTo(Number(args.X2) || 0, Number(args.Y2) || 0);
        ctx.stroke();
        ctx.restore();
    }

    drawText (args) {
        const ctx = this.surface.ensureCanvas();
        if (!ctx) return;
        const size = Math.max(6, Number(args.SIZE) || 20);
        ctx.save();
        ctx.fillStyle = resolveRaylibColor(args.COLOR);
        ctx.font = `${size}px sans-serif`;
        ctx.textBaseline = 'top';
        ctx.fillText(String(args.TEXT ?? ''), Number(args.X) || 0, Number(args.Y) || 0);
        ctx.restore();
    }

    endDrawing () {
        this.surface.present();
    }

    closeWindow () {
        this.shouldClose = true;
        this.surface.dispose();
    }
}

module.exports = CinderRaylibExtension;
