import twTranslations from './generated-translations.json';

const cinderTranslations = {
    en: {
        'tw.guiDefaultTitle': 'Block-based C Compiler',
        'cinder.console.header': 'Console',
        'cinder.console.clear': 'Clear',
        'cinder.console.tabHeader': '>_ Console',
        'cinder.menuBar.downloadC': 'Download C source (.c)',
        'cinder.menuBar.downloadCShort': 'Download .c',
        'cinder.menuBar.downloadWasm': 'Download WebAssembly (.wasm)',
        'cinder.menuBar.headers': 'Headers (.h)',
        'cinder.headers.upload': 'Upload .h',
        'cinder.headers.create': 'New .h',
        'cinder.headers.empty': 'No custom headers',
        'cinder.headers.apply': 'Save & Apply (-I/workspace)',
        'cinder.footer.editor': 'Editor',
        'cinder.footer.licenses': 'Open Source Licenses'
    },
    ko: {
        'tw.guiDefaultTitle': '블록형 C 컴파일러',
        'cinder.console.header': '콘솔',
        'cinder.console.clear': '지우기',
        'cinder.console.tabHeader': '>_ 콘솔',
        'cinder.menuBar.downloadC': 'C 소스 다운로드 (.c)',
        'cinder.menuBar.downloadCShort': 'C 다운로드 (.c)',
        'cinder.menuBar.downloadWasm': 'WebAssembly 다운로드 (.wasm)',
        'cinder.menuBar.headers': '헤더 관리 (.h)',
        'cinder.headers.upload': '.h 업로드',
        'cinder.headers.create': '새 .h 생성',
        'cinder.headers.empty': '등록된 사용자 헤더가 없습니다',
        'cinder.headers.apply': '저장 및 적용 (-I/workspace)',
        'cinder.footer.editor': '에디터',
        'cinder.footer.licenses': '오픈소스 라이선스'
    }
};

const addAdditionalTranslations = editorMessages => {
    for (const locale of Object.keys(editorMessages)) {
        const toMixIn = twTranslations[locale.toLowerCase()];
        if (toMixIn) {
            Object.assign(editorMessages[locale], toMixIn);
        }
        const cinderMixIn = cinderTranslations[locale.toLowerCase()] || cinderTranslations.en;
        Object.assign(editorMessages[locale], cinderMixIn);
    }

    // We reuse our `es` translations for `es-419` instead of maintaining separate translations.
    Object.assign(editorMessages['es-419'], twTranslations.es, cinderTranslations.en);
};

export default addAdditionalTranslations;
