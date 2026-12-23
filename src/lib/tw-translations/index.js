import twTranslations from './generated-translations.json';
import {brandUiMessages} from '../cinder-branding.js';

const cinderTranslations = {
    en: {
        'cinder.contact': 'Contact us',
        'tw.guiDefaultTitle': 'Block-Based IDE',
        'tw.home.description': '{APP_NAME} is a browser-based block-based IDE for visual programming, C/C++ source and Xcode project export, and CinderGL graphics. Run supported C programs in your browser with the embedded WebAssembly toolchain.',
        'cinder.console.header': '>_ Standard console mode',
        'cinder.console.dockedHeader': '>_ Console log',
        'cinder.console.clear': 'Clear',
        'cinder.console.tabHeader': '>_ Console',
        'cinder.menuBar.downloadC': 'Download C source (.c)',
        'cinder.menuBar.downloadCShort': 'Download .c',
        'cinder.menuBar.downloadWasm': 'Download WebAssembly (.wasm)',
        'cinder.menuBar.headers': 'Headers (.h)',
        'cinder.menuBar.export': 'Export',
        'cinder.menuBar.projectSettings': 'Project settings',
        'cinder.export.title': 'Export',
        'cinder.export.settingsTitle': 'Project settings',
        'cinder.export.projectType': 'Project type',
        'cinder.export.consoleType': 'Console CLI',
        'cinder.export.desktopType': 'Desktop App',
        'cinder.export.xcodeType': 'Xcode Project',
        'cinder.export.targetMacosCli': 'macOS Command-line Tool',
        'cinder.export.targetIosApp': 'iOS App',
        'cinder.export.targetIosLibrary': 'iOS Static Library',
        'cinder.export.targetMacosFramework': 'macOS Framework',
        'cinder.export.minimumIos': 'Minimum iOS',
        'cinder.export.appDetails': 'App details',
        'cinder.export.productName': 'Product name',
        'cinder.export.version': 'Version',
        'cinder.export.company': 'Company',
        'cinder.export.description': 'Description',
        'cinder.export.copyright': 'Copyright',
        'cinder.export.appIcon': 'App icon',
        'cinder.export.defaultIcon': 'Cinder ember icon',
        'cinder.export.chooseIcon': 'Choose image (.png, .svg, .ico)',
        'cinder.export.resetIcon': 'Use default icon',
        'cinder.export.installer': 'Setup installer',
        'cinder.export.singleExe': 'Single executable only',
        'cinder.export.setupExe': 'Create Setup.exe installer',
        'cinder.export.desktopShortcut': 'Create desktop shortcut',
        'cinder.export.startMenu': 'Add Start Menu program group',
        'cinder.export.customInstallDir': 'Allow custom installation directory',
        'cinder.export.licenseText': 'License / setup notes (optional)',
        'cinder.export.codeTargets': 'Project and code',
        'cinder.export.desktopBuilds': 'Desktop builds',
        'cinder.export.hideConsole': 'Hide console window (-mwindows)',
        'cinder.export.consoleEnabled': 'Console window enabled for CLI projects.',
        'cinder.export.cb1Target': 'Cinder project (.cb1)',
        'cinder.export.cTarget': 'C source (.c)',
        'cinder.export.buildingWindows': 'Building Windows (.exe)...',
        'cinder.export.windowsTarget': 'Windows (.exe)',
        'cinder.export.macosComingSoon': 'macOS (.dmg / .pkg) · Coming Soon',
        'cinder.export.linuxComingSoon': 'Linux (.AppImage) · Coming Soon',
        'cinder.headers.upload': 'Upload .h',
        'cinder.headers.create': 'New .h',
        'cinder.headers.empty': 'No custom headers',
        'cinder.headers.apply': 'Save & Apply (-I/workspace)',
        'cinder.footer.editor': 'Editor',
        'cinder.footer.licenses': 'Open Source Licenses'
    },
    ko: {
        'cinder.contact': '문의하기',
        'tw.guiDefaultTitle': '블록형 IDE',
        'tw.home.description': '{APP_NAME}는 블록으로 프로그램을 만드는 브라우저 기반 IDE입니다. C/C++ 소스와 Xcode 프로젝트로 내보내고 CinderGL 그래픽을 사용할 수 있으며, 지원되는 C 프로그램은 내장 WebAssembly 도구로 브라우저에서 실행할 수 있습니다.',
        'cinder.console.header': '>_ 표준 콘솔 모드',
        'cinder.console.dockedHeader': '>_ 콘솔 로그',
        'cinder.console.clear': '지우기',
        'cinder.console.tabHeader': '>_ 콘솔',
        'cinder.menuBar.downloadC': 'C 소스 다운로드 (.c)',
        'cinder.menuBar.downloadCShort': 'C 다운로드 (.c)',
        'cinder.menuBar.downloadWasm': 'WebAssembly 다운로드 (.wasm)',
        'cinder.menuBar.headers': '헤더 관리 (.h)',
        'cinder.menuBar.export': '내보내기',
        'cinder.menuBar.projectSettings': '프로젝트 설정',
        'cinder.export.title': '내보내기',
        'cinder.export.settingsTitle': '프로젝트 설정',
        'cinder.export.projectType': '프로젝트 유형',
        'cinder.export.consoleType': '콘솔 앱 (CLI)',
        'cinder.export.desktopType': '데스크톱 앱',
        'cinder.export.xcodeType': 'Xcode 프로젝트',
        'cinder.export.targetMacosCli': 'macOS 명령줄 도구',
        'cinder.export.targetIosApp': 'iOS 앱',
        'cinder.export.targetIosLibrary': 'iOS 정적 라이브러리',
        'cinder.export.targetMacosFramework': 'macOS 프레임워크',
        'cinder.export.minimumIos': '최소 iOS 버전',
        'cinder.export.appDetails': '앱 세부정보',
        'cinder.export.productName': '앱 표시 이름',
        'cinder.export.version': '버전',
        'cinder.export.company': '개발자 / 조직명',
        'cinder.export.description': '앱 설명',
        'cinder.export.copyright': '저작권',
        'cinder.export.appIcon': '앱 아이콘',
        'cinder.export.defaultIcon': 'Cinder 불씨 아이콘',
        'cinder.export.chooseIcon': '이미지 선택 (.png, .svg, .ico)',
        'cinder.export.resetIcon': '기본 아이콘 사용',
        'cinder.export.installer': '설치 파일 제작',
        'cinder.export.singleExe': '단일 실행 파일만 생성',
        'cinder.export.setupExe': 'Setup.exe 설치 파일 생성',
        'cinder.export.desktopShortcut': '바탕화면 바로가기 생성',
        'cinder.export.startMenu': '시작 메뉴 프로그램 그룹 등록',
        'cinder.export.customInstallDir': '설치 경로 사용자 지정 허용',
        'cinder.export.licenseText': '라이선스 / 안내 문구 (선택 사항)',
        'cinder.export.codeTargets': '프로젝트 및 코드',
        'cinder.export.desktopBuilds': '데스크톱 빌드',
        'cinder.export.hideConsole': '콘솔 창 숨기기 (-mwindows)',
        'cinder.export.consoleEnabled': 'CLI 프로젝트는 콘솔 창을 표시합니다.',
        'cinder.export.cb1Target': 'Cinder 프로젝트 (.cb1)',
        'cinder.export.cTarget': 'C 소스 코드 (.c)',
        'cinder.export.buildingWindows': 'Windows (.exe) 빌드 중...',
        'cinder.export.windowsTarget': 'Windows (.exe)',
        'cinder.export.macosComingSoon': 'macOS (.dmg / .pkg) · 준비 중',
        'cinder.export.linuxComingSoon': 'Linux (.AppImage) · 준비 중',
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
        brandUiMessages(editorMessages[locale]);
    }

    // We reuse our `es` translations for `es-419` instead of maintaining separate translations.
    Object.assign(editorMessages['es-419'], twTranslations.es, cinderTranslations.en);
    brandUiMessages(editorMessages['es-419']);
};

export default addAdditionalTranslations;
