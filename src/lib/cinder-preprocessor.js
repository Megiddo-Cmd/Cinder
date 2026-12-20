export const PREPROCESSOR_COLOR = '#e44884';

const names = {
    en: 'Preprocessor',
    ko: '전처리기',
    ja: 'プリプロセッサ',
    zh: '预处理器',
    'zh-tw': '前置處理器',
    es: 'Preprocesador',
    fr: 'Préprocesseur',
    de: 'Präprozessor',
    pt: 'Pré-processador',
    ru: 'Препроцессор',
    it: 'Preprocessore',
    tr: 'Ön işlemci',
    ar: 'المعالج المسبق',
    hi: 'प्रीप्रोसेसर'
};

export const preprocessorName = locale => {
    const normalized = (locale || 'en').toLowerCase();
    return names[normalized] || names[normalized.split('-')[0]] || names.en;
};

const blockMessages = {
    ko: {
        c_include: '표준 헤더 %1 가져오기',
        c_include_local: '내 헤더 파일 %1 가져오기',
        c_define: '이름 %1 를 값 %2 로 정의하기',
        c_define_macro: '매크로 %1 를 %2 로 정의',
        c_ifdef: '만약 %1 가 정의되어 있다면',
        c_pragma_once: '이 헤더 파일 한 번만 포함하기',
        c_undef: '%1 정의 해제하기',
        c_printf: '서식 출력 %1 값 %2',
        c_scanf: '서식 입력 %1 대상 %2'
    },
    en: {
        c_include: 'import standard header %1',
        c_include_local: 'import my header file %1',
        c_define: 'define name %1 as value %2',
        c_define_macro: 'define macro %1 as %2',
        c_ifdef: 'if %1 is defined',
        c_pragma_once: 'include this header only once',
        c_undef: 'undefine %1',
        c_printf: 'formatted output %1 value %2',
        c_scanf: 'formatted input %1 destination %2'
    }
};

export const cinderBlockMessage = (locale, opcode) => {
    const language = (locale || 'en').toLowerCase().split('-')[0];
    return (blockMessages[language] || blockMessages.en)[opcode];
};
