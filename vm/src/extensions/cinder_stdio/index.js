const BlockType = require('../../extension-support/block-type');
const ArgumentType = require('../../extension-support/argument-type');
const {cinderMsg} = require('../cinder_l10n');

const unescapeC = str => String(str || '')
    .replace(/\\n/g, '\n')
    .replace(/\\t/g, '\t')
    .replace(/\\r/g, '\r')
    .replace(/\\0/g, '\0')
    .replace(/\\\\/g, '\\')
    .replace(/\\"/g, '"')
    .replace(/\\'/g, "'");

const formatCString = (rawFormat, rawValue) => {
    const format = unescapeC(rawFormat);
    const values = String(rawValue ?? '').split(',').map(v => v.trim());
    let index = 0;
    return format.replace(/%%|%l?[dfscx]/g, token => {
        if (token === '%%') return '%';
        const val = index < values.length ? values[index++] : '';
        if (token === '%d') return String(Math.trunc(Number(val) || 0));
        if (token === '%x') return (Math.trunc(Number(val) || 0) >>> 0).toString(16);
        if (token === '%f' || token === '%lf') return (Number(val) || 0).toFixed(6);
        if (token === '%c') return String(val || '').charAt(0);
        return String(val ?? '');
    });
};

class CinderStdioExtension {
    constructor (runtime) {
        this.runtime = runtime;
        if (!runtime.cinderVirtualFiles) {
            runtime.cinderVirtualFiles = Object.create(null);
        }
    }

    getInfo () {
        return {
            id: 'stdio',
            name: cinderMsg({
                ko: '입출력 (stdio.h)',
                en: 'I/O (stdio.h)',
                ja: '入出力 (stdio.h)',
                zh: '输入输出 (stdio.h)'
            }),
            color1: '#7d3c98',
            color2: '#6c3483',
            color3: '#5b2c6f',
            blocks: [
                {
                    opcode: 'formatSpecifier',
                    blockType: BlockType.REPORTER,
                    text: cinderMsg({
                        ko: '서식 지정자 [FMT]',
                        en: 'format [FMT]',
                        ja: '書式指定子 [FMT]',
                        zh: '格式说明符 [FMT]'
                    }),
                    arguments: {
                        FMT: {
                            type: ArgumentType.STRING,
                            menu: 'formatMenu',
                            defaultValue: '%d'
                        }
                    }
                },
                {
                    opcode: 'escapeSequence',
                    blockType: BlockType.REPORTER,
                    text: cinderMsg({
                        ko: '이스케이프 [ESC]',
                        en: 'escape [ESC]',
                        ja: 'エスケープ [ESC]',
                        zh: '转义字符 [ESC]'
                    }),
                    arguments: {
                        ESC: {
                            type: ArgumentType.STRING,
                            menu: 'escapeMenu',
                            defaultValue: '\\n'
                        }
                    }
                },
                {
                    opcode: 'joinText',
                    blockType: BlockType.REPORTER,
                    text: cinderMsg({
                        ko: '[A] 와 [B] 합치기',
                        en: 'join [A] [B]',
                        ja: '[A] と [B] を結合',
                        zh: '连接 [A] 和 [B]'
                    }),
                    arguments: {
                        A: {type: ArgumentType.STRING, defaultValue: '%d'},
                        B: {type: ArgumentType.STRING, defaultValue: '\\n'}
                    }
                },
                {
                    opcode: 'printf',
                    blockType: BlockType.COMMAND,
                    text: cinderMsg({
                        ko: '서식 출력 [FORMAT] 값 [VALUE]',
                        en: 'print formatted [FORMAT] value [VALUE]',
                        ja: '書式出力 [FORMAT] 値 [VALUE]',
                        zh: '格式化输出 [FORMAT] 值 [VALUE]'
                    }),
                    arguments: {
                        FORMAT: {
                            type: ArgumentType.STRING,
                            menu: 'formatMenu',
                            defaultValue: '%d'
                        },
                        VALUE: {type: ArgumentType.STRING, defaultValue: '0'}
                    }
                },
                {
                    opcode: 'scanf',
                    blockType: BlockType.COMMAND,
                    text: cinderMsg({
                        ko: '서식 입력 [FORMAT] 저장할 변수 [TARGET]',
                        en: 'read formatted [FORMAT] into [TARGET]',
                        ja: '書式入力 [FORMAT] 変数 [TARGET]',
                        zh: '格式化输入 [FORMAT] 存入 [TARGET]'
                    }),
                    arguments: {
                        FORMAT: {
                            type: ArgumentType.STRING,
                            menu: 'formatMenu',
                            defaultValue: '%d'
                        },
                        TARGET: {type: ArgumentType.STRING, defaultValue: 'num'}
                    }
                },
                {
                    opcode: 'sprintf',
                    blockType: BlockType.REPORTER,
                    text: cinderMsg({
                        ko: '서식 문자열 만들기 [FORMAT] 값 [VALUE]',
                        en: 'format string [FORMAT] value [VALUE]',
                        ja: '書式文字列を作成 [FORMAT] 値 [VALUE]',
                        zh: '格式化字符串 [FORMAT] 值 [VALUE]'
                    }),
                    arguments: {
                        FORMAT: {
                            type: ArgumentType.STRING,
                            menu: 'formatMenu',
                            defaultValue: '%d'
                        },
                        VALUE: {type: ArgumentType.NUMBER, defaultValue: 42}
                    }
                },
                {
                    opcode: 'puts',
                    blockType: BlockType.COMMAND,
                    text: cinderMsg({
                        ko: '한 줄 출력 [TEXT]',
                        en: 'print line [TEXT]',
                        ja: '1行出力 [TEXT]',
                        zh: '输出一行 [TEXT]'
                    }),
                    arguments: {
                        TEXT: {type: ArgumentType.STRING, defaultValue: 'Hello, world!'}
                    }
                },
                {
                    opcode: 'putchar',
                    blockType: BlockType.COMMAND,
                    text: cinderMsg({
                        ko: '문자 하나 출력 [CH]',
                        en: 'print char [CH]',
                        ja: '1文字出力 [CH]',
                        zh: '输出字符 [CH]'
                    }),
                    arguments: {
                        CH: {type: ArgumentType.STRING, defaultValue: 'A'}
                    }
                },
                {
                    opcode: 'fopen',
                    blockType: BlockType.REPORTER,
                    text: cinderMsg({
                        ko: '파일 열기 [PATH] 모드 [MODE]',
                        en: 'open file [PATH] mode [MODE]',
                        ja: 'ファイルを開く [PATH] モード [MODE]',
                        zh: '打开文件 [PATH] 模式 [MODE]'
                    }),
                    arguments: {
                        PATH: {type: ArgumentType.STRING, defaultValue: 'data.txt'},
                        MODE: {type: ArgumentType.STRING, defaultValue: 'w'}
                    }
                },
                {
                    opcode: 'fprintf',
                    blockType: BlockType.COMMAND,
                    text: cinderMsg({
                        ko: '파일에 서식 쓰기 [FILE] 형식 [FORMAT] 값 [VALUE]',
                        en: 'write to file [FILE] format [FORMAT] value [VALUE]',
                        ja: 'ファイルに書き込み [FILE] 書式 [FORMAT] 値 [VALUE]',
                        zh: '写入文件 [FILE] 格式 [FORMAT] 值 [VALUE]'
                    }),
                    arguments: {
                        FILE: {type: ArgumentType.STRING, defaultValue: 'data.txt'},
                        FORMAT: {
                            type: ArgumentType.STRING,
                            menu: 'formatMenu',
                            defaultValue: '%s'
                        },
                        VALUE: {type: ArgumentType.STRING, defaultValue: 'line'}
                    }
                },
                {
                    opcode: 'freadText',
                    blockType: BlockType.REPORTER,
                    text: cinderMsg({
                        ko: '파일 내용 읽기 [FILE]',
                        en: 'read file [FILE]',
                        ja: 'ファイルを読み込む [FILE]',
                        zh: '读取文件 [FILE]'
                    }),
                    arguments: {
                        FILE: {type: ArgumentType.STRING, defaultValue: 'data.txt'}
                    }
                },
                {
                    opcode: 'fclose',
                    blockType: BlockType.COMMAND,
                    text: cinderMsg({
                        ko: '파일 닫기 [FILE]',
                        en: 'close file [FILE]',
                        ja: 'ファイルを閉じる [FILE]',
                        zh: '关闭文件 [FILE]'
                    }),
                    arguments: {
                        FILE: {type: ArgumentType.STRING, defaultValue: 'data.txt'}
                    }
                }
            ],
            menus: {
                formatMenu: {
                    acceptReporters: true,
                    items: [
                        {text: cinderMsg({ko: '%d (정수 int)', en: '%d (int)', ja: '%d (整数 int)', zh: '%d (整数 int)'}), value: '%d'},
                        {text: cinderMsg({ko: '%f (실수 float)', en: '%f (float)', ja: '%f (実数 float)', zh: '%f (浮点 float)'}), value: '%f'},
                        {text: cinderMsg({ko: '%lf (배정밀도 double)', en: '%lf (double)', ja: '%lf (倍精度 double)', zh: '%lf (双精度 double)'}), value: '%lf'},
                        {text: cinderMsg({ko: '%c (문자 char)', en: '%c (char)', ja: '%c (文字 char)', zh: '%c (字符 char)'}), value: '%c'},
                        {text: cinderMsg({ko: '%s (문자열 string)', en: '%s (string)', ja: '%s (文字列 string)', zh: '%s (字符串 string)'}), value: '%s'},
                        {text: cinderMsg({ko: '%x (16진수 hex)', en: '%x (hex)', ja: '%x (16進数 hex)', zh: '%x (十六进制 hex)'}), value: '%x'},
                        {text: cinderMsg({ko: '%% (% 기호)', en: '%% (% sign)', ja: '%% (% 記号)', zh: '%% (% 符号)'}), value: '%%'}
                    ]
                },
                escapeMenu: {
                    acceptReporters: true,
                    items: [
                        {text: cinderMsg({ko: '\\n (줄바꿈)', en: '\\n (newline)', ja: '\\n (改行)', zh: '\\n (换行)'}), value: '\\n'},
                        {text: cinderMsg({ko: '\\t (탭)', en: '\\t (tab)', ja: '\\t (タブ)', zh: '\\t (制表符)'}), value: '\\t'},
                        {text: cinderMsg({ko: '\\\\ (백슬래시)', en: '\\\\ (backslash)', ja: '\\\\ (バックスラッシュ)', zh: '\\\\ (反斜杠)'}), value: '\\\\'},
                        {text: cinderMsg({ko: '\\" (큰따옴표)', en: '\\" (double quote)', ja: '\\" (二重引用符)', zh: '\\" (双引号)'}), value: '\\"'},
                        {text: cinderMsg({ko: "\\' (작은따옴표)", en: "\\' (single quote)", ja: "\\' (一重引用符)", zh: "\\' (单引号)"}), value: "\\'"},
                        {text: cinderMsg({ko: '\\0 (널 문자)', en: '\\0 (null)', ja: '\\0 (ヌル文字)', zh: '\\0 (空字符)'}), value: '\\0'},
                        {text: cinderMsg({ko: '\\r (캐리지 리턴)', en: '\\r (carriage return)', ja: '\\r (復帰)', zh: '\\r (回车)'}), value: '\\r'}
                    ]
                }
            }
        };
    }

    formatSpecifier (args) {
        return String(args.FMT ?? '%d');
    }

    escapeSequence (args) {
        return String(args.ESC ?? '\\n');
    }

    joinText (args) {
        return `${args.A ?? ''}${args.B ?? ''}`;
    }

    printf (args) {
        this.runtime.writeCinderConsole(formatCString(args.FORMAT, args.VALUE));
    }

    async scanf (args, util) {
        const targets = String(args.TARGET || '').split(',').map(t => t.trim().replace(/^&/, '')).filter(Boolean);
        if (!targets.length) return;
        const formats = (String(args.FORMAT || '%d').match(/%l?[dfscx]/g) || ['%d']);
        const target = util && util.target;
        for (let idx = 0; idx < targets.length; idx++) {
            const rawTarget = targets[idx];
            const fmt = formats[idx] || formats[0] || '%d';
            const input = typeof this.runtime.requestCinderInput === 'function' ?
                await this.runtime.requestCinderInput(`scanf (${fmt}) -> ${rawTarget}`) :
                (typeof prompt === 'function' ? prompt(`scanf (${fmt}) -> ${rawTarget}`) : null);
            if (input === null || input === undefined) continue;
            if (target && typeof target.lookupVariableByNameAndType === 'function') {
                const variable = target.lookupVariableByNameAndType(rawTarget, '');
                if (variable) {
                    variable.value = fmt.includes('%s') ? String(input) :
                        fmt.includes('%c') ? String(input).charAt(0) :
                            (Number(input) || 0);
                }
            }
        }
    }

    sprintf (args) {
        return formatCString(args.FORMAT, args.VALUE);
    }

    puts (args) {
        this.runtime.writeCinderConsole(`${unescapeC(args.TEXT ?? '')}\n`);
    }

    putchar (args) {
        const ch = unescapeC(args.CH ?? '').charAt(0);
        if (ch) {
            this.runtime.writeCinderConsole(ch);
        }
    }

    fopen (args) {
        const path = String(args.PATH || 'data.txt');
        const mode = String(args.MODE || 'r');
        const files = this.runtime.cinderVirtualFiles;
        if (mode.startsWith('w')) {
            files[path] = '';
        } else if (!(path in files)) {
            files[path] = '';
        }
        return path;
    }

    fprintf (args) {
        const path = String(args.FILE || 'data.txt');
        const files = this.runtime.cinderVirtualFiles;
        files[path] = (files[path] || '') + formatCString(args.FORMAT, args.VALUE);
    }

    freadText (args) {
        const path = String(args.FILE || 'data.txt');
        return this.runtime.cinderVirtualFiles[path] || '';
    }

    fclose () {}
}

module.exports = CinderStdioExtension;
