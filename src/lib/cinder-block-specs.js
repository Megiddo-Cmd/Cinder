// UI definitions for Cinder's C blocks. Input names are also used in saved projects.
const value = (name, initial = '0', type = 'math_number') => ({name, initial, type});
const word = (name, initial) => value(name, initial, 'text');
const menu = (name, options) => ({name, options});
const types = [['정수 int', 'int'], ['실수 float', 'float'], ['배정밀도 double', 'double'], ['문자 char', 'char'], ['문자열 char*', 'char*']];
const escapeOptionsKo = [
    ['줄바꿈 (\\n)', '\\n'],
    ['탭 간격 (\\t)', '\\t'],
    ['큰따옴표 (\\")', '\\"'],
    ["작은따옴표 (\\')", "\\'"],
    ['역슬래시 (\\\\)', '\\\\'],
    ['널 문자 (\\0)', '\\0']
];
const escapeOptionsEn = [
    ['newline (\\n)', '\\n'],
    ['tab (\\t)', '\\t'],
    ['double quote (\\")', '\\"'],
    ["single quote (\\')", "\\'"],
    ['backslash (\\\\)', '\\\\'],
    ['null char (\\0)', '\\0']
];
const booleanInputs = new Set([
    'c_if:CONDITION', 'c_if_else:CONDITION', 'c_while:CONDITION', 'c_do_while:CONDITION',
    'c_for:CONDITION', 'c_for_init:CONDITION',
    'c_logic:LEFT', 'c_logic:RIGHT', 'c_not:VALUE'
]);
const isBooleanInput = (spec, arg) => booleanInputs.has(`${spec.id}:${arg.name}`);

export const cinderCategories = [
    {name: '전처리기', en: 'Preprocessor', color: '#e44884', blocks: [
        {id: 'c_import', label: '불러오기 %1', args: [word('MODULE', 'stdio.h')], top: true},
        {id: 'c_include', label: '표준 헤더 %1 불러오기', args: [word('HEADER', 'stdio.h')], top: true},
        {id: 'c_header_token', label: '%1', args: [menu('HEADER',
            [['stdio.h', 'stdio.h'], ['stdlib.h', 'stdlib.h'], ['SDL.h', 'SDL.h'], ['raylib.h', 'raylib.h'], ['CinderGL.h', 'CinderGL.h'], ['math.h', 'math.h'], ['string.h', 'string.h']])],
        output: 'CINDER_HEADER'},
        {id: 'c_include_local', label: '내 헤더 파일 %1 불러오기', args: [word('HEADER', '"my.h"')], top: true},
        {id: 'c_define', label: '기호 상수 %1 를 %2 로 정의', args: [word('NAME', 'PI'), value('VALUE', '3.14')], top: true},
        {id: 'c_ifdef', label: '만약 %1 가 정의되어 있다면', args: [word('NAME', 'DEBUG')],
            bodies: ['BODY'], top: true},
        {id: 'c_ifndef', label: '만약 %1 가 정의되어 있지 않다면', args: [word('NAME', 'DEBUG')],
            bodies: ['BODY'], top: true},
        {id: 'c_define_macro', label: '매크로 %1 를 %2 로 정의',
            args: [word('NAME', 'ADD(a,b)'), word('VALUE', '(a)+(b)')], top: true},
        {id: 'c_pragma_once', label: '이 헤더 파일 한 번만 포함하기', top: true},
        {id: 'c_undef', label: '%1 정의 해제하기', args: [word('NAME', 'PI')], top: true}
    ]},
    {name: '입출력 (I/O)', en: 'I/O', color: '#9966ff', blocks: [
        {id: 'c_printf', label: '서식 출력 %1 값 %2', args: [word('FORMAT', '%d'), word('VALUE', 'num')]},
        {id: 'c_scanf', label: '서식 입력 %1 저장할 주소 %2', args: [word('FORMAT', '%d'), word('TARGET', '&num')]},
        {id: 'c_puts', label: '문자열 한 줄 출력 %1', args: [word('TEXT', 'str')]},
        {id: 'c_gets', label: '문자열 입력 %1', args: [word('TARGET', 'str')]},
        {id: 'c_fopen', label: '파일 %1 모드 %2 로 열기 저장 %3',
            args: [word('PATH', 'data.txt'), menu('MODE', [['읽기 r', 'r'], ['쓰기 w', 'w'], ['추가 a', 'a']]),
                word('HANDLE', 'fp')]},
        {id: 'c_fclose', label: '파일 %1 닫기', args: [word('HANDLE', 'fp')]}
    ]},
    {name: '변수·자료형', en: 'Variables and types', color: '#ff8c1a', blocks: [
        {id: 'c_var', label: '%1 변수 %2 만들고 %3 넣기',
            args: [menu('TYPE', types), word('NAME', 'num'), value('VALUE')]},
        {id: 'c_assign', label: '%1 에 %2 대입하기', args: [word('NAME', 'num'), value('VALUE', '10')]},
        {id: 'c_array', label: '%1 배열 %2 크기 %3 만들기',
            args: [menu('TYPE', types), word('NAME', 'arr'), value('SIZE', '5')]},
        {id: 'c_element', label: '%1 의 %2 번째 칸', args: [word('ARRAY', 'arr'), value('INDEX')], reporter: true},
        {id: 'c_pointer', label: '%1 포인터 %2 만들기', args: [menu('TYPE', types), word('NAME', 'ptr')]},
        {id: 'c_address', label: '%1 의 메모리 주소 &', args: [word('VALUE', 'num')], reporter: true},
        {id: 'c_deref', label: '포인터 %1 가 가리키는 값 *', args: [word('VALUE', 'ptr')], reporter: true},
        {id: 'c_struct', label: '구조체 %1 정의하기', args: [word('NAME', 'Student')], bodies: ['BODY']},
        {id: 'c_struct_var', label: '구조체 %1 변수 %2 만들기',
            args: [word('TYPE', 'Student'), word('NAME', 's1')]},
        {id: 'c_member', label: '%1 의 멤버 %2', args: [word('OBJECT', 's1'), word('MEMBER', 'score')],
            reporter: true},
        {id: 'c_pointer_member', label: '%1 -> %2', args: [word('OBJECT', 'p'), word('MEMBER', 'score')],
            reporter: true},
        {id: 'c_malloc', label: '메모리 %1 바이트 동적 할당 malloc', args: [value('SIZE', '40')], reporter: true},
        {id: 'c_free', label: '동적 메모리 %1 해제하기 (free)', args: [word('PTR', 'ptr')]}
    ]},
    {name: '제어', en: 'Control', color: '#ffab19', blocks: [
        {id: 'c_if', label: '만약 %1 이라면', args: [value('CONDITION')], bodies: ['BODY']},
        {id: 'c_if_else', label: '만약 %1 이라면', args: [value('CONDITION')], bodies: ['THEN', 'ELSE'],
            bodyLabels: ['아니면']},
        {id: 'c_switch', label: '값 %1 에 따라 분기하기', args: [word('VALUE', 'num')], bodies: ['BODY']},
        {id: 'c_case', label: '경우 %1 일 때:', args: [value('VALUE', '1')], bodies: ['BODY']},
        {id: 'c_default', label: '그 외 모든 경우:', bodies: ['BODY']}
    ]},
    {name: '반복', en: 'Loops', color: '#ffab19', blocks: [
        {id: 'c_for', label: '반복 %1 동안 %2', args: [word('CONDITION', 'i < 10'),
            menu('STEP', [['1씩 증가', '++'], ['1씩 감소', '--']])], bodies: ['BODY']},
        {id: 'c_for_init', label: '반복 %1 시작 %2 조건 %3 %4',
            args: [word('NAME', 'i'), value('START'), word('CONDITION', 'i < 10'),
                menu('STEP', [['1씩 증가', '++'], ['1씩 감소', '--']])], bodies: ['BODY']},
        {id: 'c_while', label: '%1 인 동안 반복하기', args: [word('CONDITION', 'cond')], bodies: ['BODY']},
        {id: 'c_do_while', label: '먼저 실행하고 %1 인 동안 반복', args: [word('CONDITION', 'cond')],
            bodies: ['BODY']},
        {id: 'c_break', label: '반복/분기 탈출 (break)'},
        {id: 'c_continue', label: '건너뛰기 (continue)'}
    ]},
    {name: '연산자', en: 'Operators', color: '#59c059', blocks: [
        {id: 'c_arithmetic', label: '%1 %2 %3', args: [value('LEFT', '1'),
            menu('OP', [['+', '+'], ['-', '-'], ['*', '*'], ['/', '/'], ['%', '%']]), value('RIGHT', '2')],
        reporter: true},
        {id: 'c_compare', label: '%1 %2 %3', args: [value('LEFT'),
            menu('OP', [['==', '=='], ['!=', '!='], ['>', '>'], ['<', '<'], ['>=', '>='], ['<=', '<=']]),
            value('RIGHT')], boolean: true},
        {id: 'c_logic', label: '%1 %2 %3', args: [word('LEFT', '조건1'),
            menu('OP', [['그리고 &&', '&&'], ['또는 ||', '||']]), word('RIGHT', '조건2')], boolean: true},
        {id: 'c_not', label: '%1 이 아니다 !', args: [word('VALUE', '조건')], boolean: true},
        {id: 'c_cast', label: '%1 로 변환 %2', args: [menu('TYPE', types), word('VALUE', 'val')], reporter: true},
        {id: 'c_sizeof', label: '%1 크기 sizeof', args: [word('VALUE', 'val')], reporter: true},
        {id: 'c_pow', label: '거듭제곱 %1 의 %2 승', args: [value('BASE', '2'), value('EXP', '3')], reporter: true},
        {id: 'c_sqrt', label: '제곱근 %1', args: [value('VALUE', '16')], reporter: true},
        {id: 'c_strlen', label: '문자열 길이 %1', args: [word('VALUE', 'str')], reporter: true},
        {id: 'c_string_literal', label: '문자열 “ %1 ”', args: [word('TEXT', '텍스트')], output: 'String'},
        {id: 'c_strcpy', label: '문자열 복사 %1 에 %2', args: [word('DEST', 'dst'), word('SRC', 'src')]},
        {id: 'c_escape_sequence', label: '이스케이프 %1', args: [menu('ESC', escapeOptionsKo)],
            englishOptions: {ESC: escapeOptionsEn}, reporter: true}
    ]},
    {name: '함수', en: 'Functions', color: '#ff7a1a', blocks: [
        {id: 'c_main', label: '프로그램 시작할 때 (main)', bodies: ['BODY'], top: true},
        {id: 'c_function', label: 'C 함수 정의 반환형 %1 이름 %2 매개변수 선언 %3',
            args: [menu('TYPE', [['void', 'void'], ...types]), word('NAME', 'add'), word('PARAMS', 'int a, float b')],
            bodies: ['BODY'], top: true},
        {id: 'c_call', label: '함수 %1 실행 %2', args: [word('NAME', 'add'), word('ARGS', '3, 5')]},
        {id: 'c_call_value', label: '함수 %1 실행 %2', args: [word('NAME', 'add'), word('ARGS', '3, 5')],
            reporter: true},
        {id: 'c_return', label: '값 %1 반환하고 함수 종료 (return)', args: [value('VALUE')]}
    ]},
    {name: 'CinderGL 스프라이트', en: 'CinderGL Sprites', color: '#5b8def', blocks: [
        {id: 'cinder_gl_init', label: 'CinderGL 초기화', top: true},
        {id: 'cinder_gl_setBackend', label: '렌더링 backend를 %1 로 설정하기',
            args: [menu('BACKEND', [['Canvas 2D 호환', '0'], ['OpenGL (WebGL2)', '1'], ['Vulkan 호환 (WebGPU)', '2']])]},
        {id: 'cinder_gl_drawSprite', label: '스프라이트 %1 를 x %2 y %3 크기 %4 로 표시',
            args: [word('SPRITE', 'Sprite1'), value('X', '0'), value('Y', '0'), value('SIZE', '100')]},
        {id: 'cinder_gl_moveSprite', label: '스프라이트 %1 를 %2 만큼 이동하기',
            args: [word('SPRITE', 'Sprite1'), value('STEPS', '10')]},
        {id: 'cinder_gl_setSpritePosition', label: '스프라이트 %1 를 x %2 y %3 위치로 이동하기',
            args: [word('SPRITE', 'Sprite1'), value('X', '0'), value('Y', '0')]},
        {id: 'cinder_gl_setSpriteX', label: '스프라이트 %1 의 x 를 %2 로 정하기',
            args: [word('SPRITE', 'Sprite1'), value('X', '0')]},
        {id: 'cinder_gl_setSpriteY', label: '스프라이트 %1 의 y 를 %2 로 정하기',
            args: [word('SPRITE', 'Sprite1'), value('Y', '0')]},
        {id: 'cinder_gl_changeSpriteX', label: '스프라이트 %1 의 x 를 %2 만큼 바꾸기',
            args: [word('SPRITE', 'Sprite1'), value('DELTA', '10')]},
        {id: 'cinder_gl_changeSpriteY', label: '스프라이트 %1 의 y 를 %2 만큼 바꾸기',
            args: [word('SPRITE', 'Sprite1'), value('DELTA', '10')]},
        {id: 'cinder_gl_setSpriteDirection', label: '스프라이트 %1 방향을 %2 도로 정하기',
            args: [word('SPRITE', 'Sprite1'), value('DIRECTION', '90')]},
        {id: 'cinder_gl_turnSprite', label: '스프라이트 %1 를 %2 도 회전하기',
            args: [word('SPRITE', 'Sprite1'), value('DEGREES', '15')]},
        {id: 'cinder_gl_setSpriteSize', label: '스프라이트 %1 크기를 %2 %로 정하기',
            args: [word('SPRITE', 'Sprite1'), value('SIZE', '100')]},
        {id: 'cinder_gl_changeSpriteSize', label: '스프라이트 %1 크기를 %2 만큼 바꾸기',
            args: [word('SPRITE', 'Sprite1'), value('DELTA', '10')]},
        {id: 'cinder_gl_setSpriteCostume', label: '스프라이트 %1 모양 %2 로 바꾸기',
            args: [word('SPRITE', 'Sprite1'), value('COSTUME', '1')]},
        {id: 'cinder_gl_nextSpriteCostume', label: '스프라이트 %1 다음 모양으로 바꾸기',
            args: [word('SPRITE', 'Sprite1')]},
        {id: 'cinder_gl_previousSpriteCostume', label: '스프라이트 %1 이전 모양으로 바꾸기',
            args: [word('SPRITE', 'Sprite1')]},
        {id: 'cinder_gl_setSpriteVisible', label: '스프라이트 %1 보이기 %2',
            args: [word('SPRITE', 'Sprite1'), menu('VISIBLE', [['보이기', '1'], ['숨기기', '0']])]},
        {id: 'cinder_gl_setSpriteEffect', label: '스프라이트 %1 효과 %2 를 %3 으로 설정',
            args: [word('SPRITE', 'Sprite1'), menu('EFFECT', [['색깔', 'color'], ['유령', 'ghost'], ['밝기', 'brightness']]), value('VALUE', '0')]},
        {id: 'cinder_gl_clearSpriteEffects', label: '스프라이트 %1 효과 지우기',
            args: [word('SPRITE', 'Sprite1')]},
        {id: 'cinder_gl_bringSpriteToFront', label: '스프라이트 %1 를 맨 앞으로 가져오기',
            args: [word('SPRITE', 'Sprite1')]},
        {id: 'cinder_gl_sendSpriteToBack', label: '스프라이트 %1 를 맨 뒤로 보내기',
            args: [word('SPRITE', 'Sprite1')]},
        {id: 'cinder_gl_setSpriteRotationStyle', label: '스프라이트 %1 회전 방식을 %2 로 정하기',
            args: [word('SPRITE', 'Sprite1'), menu('STYLE', [['자유 회전', '0'], ['좌우만', '1'], ['회전 안 함', '2']])]},
        {id: 'cinder_gl_setBackdrop', label: '무대 배경을 %1 번째로 바꾸기', args: [value('BACKDROP', '1')]},
        {id: 'cinder_gl_setBackdropByName', label: '무대 배경을 이름 %1 로 바꾸기', args: [word('BACKDROP', 'backdrop1')]},
        {id: 'cinder_gl_nextBackdrop', label: '다음 무대 배경으로 바꾸기'},
        {id: 'cinder_gl_previousBackdrop', label: '이전 무대 배경으로 바꾸기'}
    ]}
];

const englishLabels = {
    c_import: 'import module %1',
    c_include: 'import standard header %1',
    c_include_local: 'import my header file %1',
    c_define: 'define constant %1 as %2',
    c_ifdef: 'if %1 is defined',
    c_ifndef: 'if %1 is not defined',
    c_define_macro: 'define macro %1 as %2',
    c_pragma_once: 'include this header only once',
    c_undef: 'undefine %1',
    c_printf: 'formatted output %1 value %2',
    c_scanf: 'formatted input %1 destination %2',
    c_puts: 'print line %1',
    c_gets: 'read string %1',
    c_var: 'create %1 variable %2 with %3',
    c_assign: 'assign %2 to %1',
    c_array: 'create %1 array %2 of size %3',
    c_element: '%1 element %2',
    c_pointer: 'create %1 pointer %2',
    c_address: 'address of %1',
    c_deref: 'value pointed to by %1',
    c_struct: 'define struct %1',
    c_struct_var: 'create struct %1 variable %2',
    c_member: '%1 member %2',
    c_pointer_member: '%1 -> %2',
    c_if: 'if %1',
    c_if_else: 'if %1',
    c_switch: 'switch on %1',
    c_case: 'case %1:',
    c_default: 'default:',
    c_for: 'repeat while %1 %2',
    c_for_init: 'repeat %1 starting at %2 condition %3 %4',
    c_while: 'while %1',
    c_do_while: 'do while %1',
    c_break: 'break',
    c_continue: 'continue',
    c_arithmetic: '%1 %2 %3',
    c_compare: '%1 %2 %3',
    c_logic: '%1 %2 %3',
    c_not: 'not %1',
    c_cast: 'cast to %1 %2',
    c_sizeof: 'sizeof %1',
    c_main: 'when program starts (main)',
    c_function: 'define C function return type %1 name %2 parameters (type name) %3',
    c_call: 'call %1 with %2',
    c_call_value: 'call %1 with %2',
    c_return: 'return %1',
    c_header_token: '%1',
    c_pow: 'power %1 to %2',
    c_sqrt: 'square root %1',
    c_strlen: 'string length %1',
    c_string_literal: 'string “ %1 ”',
    c_strcpy: 'copy %2 into %1',
    c_escape_sequence: 'escape %1',
    c_malloc: 'allocate %1 bytes (malloc)',
    c_free: 'free %1',
    c_fopen: 'open file %1 mode %2 as %3',
    c_fclose: 'close file %1',
    cinder_gl_init: 'initialize CinderGL',
    cinder_gl_setBackend: 'set rendering backend to %1',
    cinder_gl_drawSprite: 'show sprite %1 at x %2 y %3 size %4',
    cinder_gl_setSpriteCostume: 'set sprite %1 costume to %2',
    cinder_gl_setSpriteVisible: 'set sprite %1 visible %2',
    cinder_gl_setSpriteEffect: 'set sprite %1 effect %2 to %3',
    cinder_gl_moveSprite: 'move sprite %1 by %2 steps',
    cinder_gl_setSpritePosition: 'move sprite %1 to x %2 y %3',
    cinder_gl_setSpriteX: 'set sprite %1 x to %2',
    cinder_gl_setSpriteY: 'set sprite %1 y to %2',
    cinder_gl_changeSpriteX: 'change sprite %1 x by %2',
    cinder_gl_changeSpriteY: 'change sprite %1 y by %2',
    cinder_gl_setSpriteDirection: 'point sprite %1 in direction %2 degrees',
    cinder_gl_turnSprite: 'turn sprite %1 by %2 degrees',
    cinder_gl_setSpriteSize: 'set sprite %1 size to %2 %',
    cinder_gl_changeSpriteSize: 'change sprite %1 size by %2',
    cinder_gl_nextSpriteCostume: 'switch sprite %1 to next costume',
    cinder_gl_previousSpriteCostume: 'switch sprite %1 to previous costume',
    cinder_gl_clearSpriteEffects: 'clear effects on sprite %1',
    cinder_gl_bringSpriteToFront: 'bring sprite %1 to front layer',
    cinder_gl_sendSpriteToBack: 'send sprite %1 to back layer',
    cinder_gl_setSpriteRotationStyle: 'set sprite %1 rotation style to %2',
    cinder_gl_setBackdrop: 'set stage backdrop to number %1',
    cinder_gl_setBackdropByName: 'set stage backdrop to name %1',
    cinder_gl_nextBackdrop: 'switch to next stage backdrop',
    cinder_gl_previousBackdrop: 'switch to previous stage backdrop'
};

export const registerCinderBlocks = ScratchBlocks => {
    for (const category of cinderCategories) {
        for (const spec of category.blocks) {
            ScratchBlocks.Blocks[spec.id] = {
                init: function () {
                    const args = spec.args || [];
                    const isKorean = (ScratchBlocks.cinderLocale || 'en').toLowerCase().startsWith('ko');
                    const definition = {
                        message0: isKorean ? spec.label : englishLabels[spec.id] || spec.label,
                        args0: args.map(arg => {
                            if (arg.options) {
                                const localizedOpts = (!isKorean && spec.englishOptions && spec.englishOptions[arg.name]) || arg.options;
                                return {type: 'field_dropdown', name: arg.name, options: localizedOpts};
                            }
                            const input = {type: 'input_value', name: arg.name};
                            if (isBooleanInput(spec, arg)) input.check = 'Boolean';
                            return input;
                        }),
                        colour: category.color,
                        inputsInline: true
                    };
                    if (spec.boolean) {
                        definition.extensions = ['output_boolean'];
                    } else if (spec.reporter) {
                        definition.extensions = ['output_number'];
                    } else if (spec.output) {
                        definition.output = spec.output;
                        definition.outputShape = ScratchBlocks.OUTPUT_SHAPE_ROUND;
                    } else {
                        if (!spec.top) definition.previousStatement = null;
                        if (!spec.top || (spec.bodies && spec.bodies.length)) definition.nextStatement = null;
                        if (spec.id === 'c_main' || spec.id === 'c_function') {
                            definition.extensions = ['shape_hat'];
                        }
                    }
                    (spec.bodies || []).forEach((name, index) => {
                        const row = index + 1;
                        const korean = (ScratchBlocks.cinderLocale || 'en').toLowerCase().startsWith('ko');
                        definition[`message${row}`] = index ? `${korean ? spec.bodyLabels[index - 1] : 'else'} %1` : '%1';
                        definition[`args${row}`] = [{type: 'input_statement', name}];
                    });
                    this.jsonInit(definition);
                }
            };
        }
    }
};

const escapeXml = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const blockXml = spec => `<block type="${spec.id}">
    ${(spec.args || []).filter(arg => !arg.options && !isBooleanInput(spec, arg)).map(arg => `
        <value name="${arg.name}"><shadow type="${arg.type}">
            <field name="${arg.type === 'text' ? 'TEXT' : 'NUM'}">${escapeXml(arg.initial)}</field>
        </shadow></value>`).join('')}
</block>`;

export const installCinderCategories = (workspace, vm) => {
    const install = (key, originalKey, getSpecs, includeOriginal = true) => {
        const original = workspace.getToolboxCategoryCallback(originalKey);
        workspace.registerToolboxCategoryCallback(key, target => {
            const builtins = includeOriginal && original ? original(target) : [];
            const specs = typeof getSpecs === 'function' ? getSpecs() : getSpecs;
            const xml = `<xml>${specs.map(blockXml).join('')}</xml>`;
            const dom = window.ScratchBlocks.Xml.textToDom(xml);
            return builtins.concat(Array.from(dom.childNodes).filter(node => node.nodeType === 1));
        });
    };
    const varSpecs = cinderCategories[2].blocks.filter(spec => !['c_var', 'c_assign'].includes(spec.id));
    install('CINDER_VARIABLES', 'VARIABLE', () => {
        const hasStdlib = vm && vm.extensionManager && vm.extensionManager.isExtensionLoaded('stdlib');
        return hasStdlib ? varSpecs : varSpecs.filter(spec => !['c_malloc', 'c_free'].includes(spec.id));
    });
    const functionSpecs = cinderCategories[6].blocks.filter(spec => ['c_main', 'c_function'].includes(spec.id));
    install('CINDER_FUNCTIONS', 'PROCEDURE', functionSpecs, false);
};

export const makeCinderToolbox = (locale, categoriesXML = [], {cinderGLLoaded = false} = {}) => {
    const korean = (locale || 'en').toLowerCase().startsWith('ko');

    const baseCategories = cinderCategories
        .map((category, index) => ({category, index}))
        .filter(({category}) => category.en !== 'CinderGL Sprites' || cinderGLLoaded)
        .filter(({category}) => category.en !== 'I/O')
        .map(({category, index}) => `
        <category name="${korean ? category.name : category.en}" id="cinder_${index}"
            colour="${category.color}" secondaryColour="${category.color}"
            ${index === 2 ? 'custom="CINDER_VARIABLES"' : index === 6 ? 'custom="CINDER_FUNCTIONS"' : ''}>
            ${index === 2 || index === 6 ? '' : category.blocks.map(blockXml).join('')}
        </category>`);
    const extensionCategories = (categoriesXML || [])
        .map(categoryInfo => categoryInfo && categoryInfo.xml)
        .filter(Boolean);
    return `<xml style="display: none">${baseCategories.concat(extensionCategories).join('<sep gap="36"/>')}</xml>`;
};
