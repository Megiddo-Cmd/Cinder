import {generateCSourceFromVM} from './cinder-c-generator';
import {IOS_DEPLOYMENT_TARGETS, IOS_UI_FRAMEWORKS, XCODE_ARCHITECTURES, XCODE_DEPLOYMENT_TARGETS} from './cinder-xcode-export';

export const CB1_FORMAT = 'cb1';
export const CB1_VERSION = '1.0.0';

export const DEFAULT_PROJECT_CONFIG = Object.freeze({
    type: 'console',
    xcodeTargetType: 'macos-cli',
    sourceLanguage: 'c',
    xcodeSettings: {
        productName: '',
        deploymentTarget: '13.0',
        iosDeploymentTarget: '16.0',
        architecture: 'universal',
        iosUIFramework: 'swiftui'
    },
    metadata: {
        appName: 'My Cinder App',
        version: '1.0.0.0',
        company: '',
        description: '',
        copyright: ''
    },
    icon: {
        mode: 'default',
        customIconBase64: null
    },
    installer: {
        enabled: true,
        createDesktopShortcut: true,
        createStartMenu: true,
        allowCustomDir: true,
        licenseText: ''
    },
    hideConsole: false
});

export const normalizeProjectConfig = config => {
    const source = config && typeof config === 'object' ? config : {};
    const metadata = source.metadata && typeof source.metadata === 'object' ? source.metadata : {};
    const icon = source.icon && typeof source.icon === 'object' ? source.icon : {};
    const installer = source.installer && typeof source.installer === 'object' ? source.installer : {};
    const xcodeSettings = source.xcodeSettings && typeof source.xcodeSettings === 'object' ? source.xcodeSettings : {};
    const version = typeof metadata.version === 'string' ? metadata.version : DEFAULT_PROJECT_CONFIG.metadata.version;
    if (!/^\d+\.\d+\.\d+\.\d+$/.test(version)) {
        throw new Error('Invalid project configuration: version must use four numeric components.');
    }
    const customIconBase64 = typeof icon.customIconBase64 === 'string' ? icon.customIconBase64 : null;
    if (customIconBase64 && customIconBase64.length > 7 * 1024 * 1024) {
        throw new Error('Invalid project configuration: custom icon exceeds the 5 MB limit.');
    }
    return {
        type: ['desktop', 'xcode'].includes(source.type) ? source.type : 'console',
        xcodeTargetType: ['macos-cli', 'ios-app', 'ios-library', 'macos-framework', 'ios-app-clip', 'ios-widget', 'ios-messages', 'ios-game', 'ios-ar', 'ios-document', 'ios-unit-tests', 'macos-unit-tests'].includes(source.xcodeTargetType) ?
            source.xcodeTargetType : DEFAULT_PROJECT_CONFIG.xcodeTargetType,
        sourceLanguage: ['c', 'cpp', 'objc', 'swift'].includes(source.sourceLanguage) ?
            source.sourceLanguage : DEFAULT_PROJECT_CONFIG.sourceLanguage,
        xcodeSettings: {
            productName: String(xcodeSettings.productName || '').slice(0, 70),
            deploymentTarget: XCODE_DEPLOYMENT_TARGETS.includes(xcodeSettings.deploymentTarget) ? xcodeSettings.deploymentTarget : DEFAULT_PROJECT_CONFIG.xcodeSettings.deploymentTarget,
            iosDeploymentTarget: IOS_DEPLOYMENT_TARGETS.includes(xcodeSettings.iosDeploymentTarget) ? xcodeSettings.iosDeploymentTarget : DEFAULT_PROJECT_CONFIG.xcodeSettings.iosDeploymentTarget,
            architecture: Object.prototype.hasOwnProperty.call(XCODE_ARCHITECTURES, xcodeSettings.architecture) ? xcodeSettings.architecture : DEFAULT_PROJECT_CONFIG.xcodeSettings.architecture,
            iosUIFramework: IOS_UI_FRAMEWORKS.includes(xcodeSettings.iosUIFramework) ? xcodeSettings.iosUIFramework : DEFAULT_PROJECT_CONFIG.xcodeSettings.iosUIFramework
        },
        metadata: {
            appName: String(metadata.appName || DEFAULT_PROJECT_CONFIG.metadata.appName).slice(0, 120),
            version,
            company: String(metadata.company || '').slice(0, 256),
            description: String(metadata.description || '').slice(0, 512),
            copyright: String(metadata.copyright || '').slice(0, 256)
        },
        icon: {
            mode: icon.mode === 'custom' && customIconBase64 ? 'custom' : 'default',
            customIconBase64
        },
        installer: {
            enabled: installer.enabled === undefined ? true : Boolean(installer.enabled),
            createDesktopShortcut: installer.createDesktopShortcut === undefined ?
                true : Boolean(installer.createDesktopShortcut),
            createStartMenu: installer.createStartMenu === undefined ? true : Boolean(installer.createStartMenu),
            allowCustomDir: installer.allowCustomDir === undefined ? true : Boolean(installer.allowCustomDir),
            licenseText: String(installer.licenseText || '').slice(0, 20000)
        },
        hideConsole: Boolean(source.hideConsole)
    };
};

export const normalizeCustomHeaders = customHeaders => {
    if (customHeaders === undefined || customHeaders === null) {
        return [];
    }
    if (Array.isArray(customHeaders)) {
        return customHeaders.map(h => {
            if (!h || typeof h !== 'object' || typeof h.filename !== 'string' || !h.filename.trim()) {
                throw new Error('Invalid .cb1 file: each customHeaders entry must have a filename string.');
            }
            return {
                filename: h.filename.trim(),
                content: typeof h.content === 'string' ? h.content : String(h.content ?? '')
            };
        });
    }
    if (typeof customHeaders === 'object') {
        return Object.entries(customHeaders).map(([key, value]) => {
            if (value && typeof value === 'object' && typeof value.content === 'string') {
                const filename = (typeof value.filename === 'string' && value.filename.trim()) ?
                    value.filename.trim() : String(key).trim();
                if (!filename) {
                    throw new Error('Invalid .cb1 file: customHeaders entry has an empty filename.');
                }
                return {filename, content: value.content};
            }
            const filename = String(key).trim();
            if (!filename) {
                throw new Error('Invalid .cb1 file: customHeaders entry has an empty filename.');
            }
            return {
                filename,
                content: typeof value === 'string' ? value : String(value ?? '')
            };
        });
    }
    throw new Error('Invalid .cb1 file: customHeaders must be an array or object.');
};

export const serializeCb1Project = ({
    vm,
    workspace = null,
    language = 'en',
    customHeaders = [],
    sb3Base64 = null,
    projectConfig = vm && vm.runtime && vm.runtime.cinderProjectConfig
}) => {
    const ScratchBlocks = typeof window !== 'undefined' ? window.ScratchBlocks : null;
    let workspaceXml = '';
    if (workspace && ScratchBlocks && ScratchBlocks.Xml) {
        workspaceXml = ScratchBlocks.Xml.domToText(ScratchBlocks.Xml.workspaceToDom(workspace));
    }

    const headers = normalizeCustomHeaders(customHeaders);

    return JSON.stringify({
        format: CB1_FORMAT,
        cinderVersion: CB1_VERSION,
        language: String(language || 'en'),
        workspace: {
            xml: workspaceXml,
            projectJson: vm ? vm.toJSON() : null,
            sb3Base64: sb3Base64 || null
        },
        customHeaders: headers,
        projectConfig: normalizeProjectConfig(projectConfig),
        generatedCode: vm ? generateCSourceFromVM(vm) : ''
    }, null, 2);
};

export const parseAndValidateCb1 = rawText => {
    let parsed;
    try {
        parsed = JSON.parse(rawText);
    } catch {
        throw new Error('Invalid .cb1 file: malformed JSON.');
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Invalid .cb1 file: root must be a JSON object.');
    }
    if (parsed.format !== CB1_FORMAT) {
        throw new Error(`Unsupported project format "${parsed.format}". Expected "${CB1_FORMAT}".`);
    }
    if (typeof parsed.cinderVersion !== 'string' || !/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(parsed.cinderVersion.trim())) {
        throw new Error('Invalid .cb1 file: missing or invalid cinderVersion.');
    }
    if (parsed.cinderVersion.trim() !== CB1_VERSION) {
        throw new Error(`Unsupported Cinder version "${parsed.cinderVersion.trim()}". Expected "${CB1_VERSION}".`);
    }
    if (!parsed.workspace || typeof parsed.workspace !== 'object') {
        throw new Error('Invalid .cb1 file: missing workspace state.');
    }

    const normalizedHeaders = normalizeCustomHeaders(parsed.customHeaders);
    const projectConfig = normalizeProjectConfig(parsed.projectConfig);

    return {
        ...parsed,
        format: CB1_FORMAT,
        cinderVersion: parsed.cinderVersion.trim(),
        language: typeof parsed.language === 'string' && parsed.language ? parsed.language : 'en',
        customHeaders: normalizedHeaders,
        projectConfig,
        generatedCode: typeof parsed.generatedCode === 'string' ? parsed.generatedCode : ''
    };
};

export const uint8ArrayToBase64 = bytes => {
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
};

export const base64ToUint8Array = base64 => {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
};
