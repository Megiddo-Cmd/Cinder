const BlockType = require('../../extension-support/block-type');
const ArgumentType = require('../../extension-support/argument-type');
const {cinderMsg} = require('../cinder_l10n');

class CinderStdlibExtension {
    constructor (runtime) {
        this.runtime = runtime;
        if (!runtime.cinderHeap) {
            runtime.cinderHeap = {
                nextId: 1,
                blocks: Object.create(null)
            };
        }
        this._seed = Date.now() & 0x7fffffff;
    }

    getInfo () {
        return {
            id: 'stdlib',
            name: 'stdlib.h',
            color1: '#117864',
            color2: '#0e6251',
            color3: '#0b5345',
            blocks: [
                {
                    opcode: 'malloc',
                    blockType: BlockType.REPORTER,
                    text: cinderMsg({
                        ko: '동적 메모리 할당 [SIZE] 바이트',
                        en: 'allocate [SIZE] bytes',
                        ja: '動的メモリ確保 [SIZE] バイト',
                        zh: '动态分配内存 [SIZE] 字节'
                    }),
                    arguments: {
                        SIZE: {type: ArgumentType.NUMBER, defaultValue: 64}
                    }
                },
                {
                    opcode: 'free',
                    blockType: BlockType.COMMAND,
                    text: cinderMsg({
                        ko: '동적 메모리 해제 [PTR]',
                        en: 'free memory [PTR]',
                        ja: '動的メモリ解放 [PTR]',
                        zh: '释放内存 [PTR]'
                    }),
                    arguments: {
                        PTR: {type: ArgumentType.STRING, defaultValue: '0x1'}
                    }
                },
                {
                    opcode: 'atoi',
                    blockType: BlockType.REPORTER,
                    text: cinderMsg({
                        ko: '문자열을 정수로 [STR]',
                        en: 'string to int [STR]',
                        ja: '文字列を整数に [STR]',
                        zh: '字符串转整数 [STR]'
                    }),
                    arguments: {
                        STR: {type: ArgumentType.STRING, defaultValue: '42'}
                    }
                },
                {
                    opcode: 'atof',
                    blockType: BlockType.REPORTER,
                    text: cinderMsg({
                        ko: '문자열을 실수로 [STR]',
                        en: 'string to float [STR]',
                        ja: '文字列を実数に [STR]',
                        zh: '字符串转浮点数 [STR]'
                    }),
                    arguments: {
                        STR: {type: ArgumentType.STRING, defaultValue: '3.14'}
                    }
                },
                {
                    opcode: 'srand',
                    blockType: BlockType.COMMAND,
                    text: cinderMsg({
                        ko: '난수 시드 설정 [SEED]',
                        en: 'set random seed [SEED]',
                        ja: '乱数シード設定 [SEED]',
                        zh: '设置随机种子 [SEED]'
                    }),
                    arguments: {
                        SEED: {type: ArgumentType.NUMBER, defaultValue: 1}
                    }
                },
                {
                    opcode: 'rand',
                    blockType: BlockType.REPORTER,
                    text: cinderMsg({
                        ko: '난수 뽑기',
                        en: 'random integer',
                        ja: '乱数を取得',
                        zh: '随机整数'
                    })
                },
                {
                    opcode: 'abs',
                    blockType: BlockType.REPORTER,
                    text: cinderMsg({
                        ko: '절댓값 [NUM]',
                        en: 'absolute value [NUM]',
                        ja: '絶対値 [NUM]',
                        zh: '绝对值 [NUM]'
                    }),
                    arguments: {
                        NUM: {type: ArgumentType.NUMBER, defaultValue: -10}
                    }
                },
                {
                    opcode: 'exit',
                    blockType: BlockType.COMMAND,
                    text: cinderMsg({
                        ko: '프로그램 종료 코드 [CODE]',
                        en: 'exit program with code [CODE]',
                        ja: 'プログラム終了 コード [CODE]',
                        zh: '退出程序 代码 [CODE]'
                    }),
                    arguments: {
                        CODE: {type: ArgumentType.NUMBER, defaultValue: 0}
                    },
                    isTerminal: true
                }
            ]
        };
    }

    malloc (args) {
        const size = Math.max(0, Math.trunc(Number(args.SIZE) || 0));
        const ptr = `0x${(this.runtime.cinderHeap.nextId++).toString(16)}`;
        this.runtime.cinderHeap.blocks[ptr] = new Uint8Array(size);
        return ptr;
    }

    free (args) {
        const ptr = String(args.PTR || '');
        delete this.runtime.cinderHeap.blocks[ptr];
    }

    atoi (args) {
        return parseInt(String(args.STR || '0'), 10) || 0;
    }

    atof (args) {
        return parseFloat(String(args.STR || '0')) || 0;
    }

    srand (args) {
        this._seed = (Math.trunc(Number(args.SEED) || 1) >>> 0) || 1;
    }

    rand () {
        this._seed = (Math.imul(this._seed, 1103515245) + 12345) & 0x7fffffff;
        return this._seed % 32768;
    }

    abs (args) {
        return Math.abs(Math.trunc(Number(args.NUM) || 0));
    }

    exit () {
        this.runtime.stopAll();
    }
}

module.exports = CinderStdlibExtension;
