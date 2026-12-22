import React, {useCallback, useEffect, useState} from 'react';
import PropTypes from 'prop-types';
import {defineMessages, FormattedMessage, injectIntl, intlShape} from 'react-intl';
import Modal from '../../containers/modal.jsx';
import {generateCSourceFromVM} from '../../lib/cinder-c-generator';
import downloadBlob from '../../lib/download-blob';
import {
    base64ToUint8Array,
    normalizeProjectConfig,
    serializeCb1Project,
    uint8ArrayToBase64
} from '../../lib/cinder-project-format';
import {
    generateWindowsBuildPayload,
    makeOfflineSourceArchive,
    sanitizeAppName,
    toIco
} from '../../lib/cinder-export';
import {
    createXcodeProjectArchive,
    XCODE_ARCHITECTURES,
    XCODE_DEPLOYMENT_TARGETS,
    XCODE_LANGUAGE_MODES,
    XCODE_SPECIAL_TARGET_TYPES,
    XCODE_TARGET_TYPES,
    IOS_DEPLOYMENT_TARGETS
} from '../../lib/cinder-xcode-export';
import emberMascot from '../../lib/default-project/cinder-ember.svg';
import CinderGLExtension from '../../../vm/src/extensions/cinder_cindergl/index.js';
import styles from './cinder-export-modal.css';

const installerOptionMessages = defineMessages({
    createDesktopShortcut: {
        defaultMessage: 'Create desktop shortcut',
        description: 'Setup installer desktop shortcut option',
        id: 'cinder.export.desktopShortcut'
    },
    createStartMenu: {
        defaultMessage: 'Add Start Menu program group',
        description: 'Setup installer Start Menu option',
        id: 'cinder.export.startMenu'
    },
    allowCustomDir: {
        defaultMessage: 'Allow custom installation directory',
        description: 'Allow choosing an installation directory',
        id: 'cinder.export.customInstallDir'
    }
});

const xcodeTargetTypeMessages = defineMessages({
    'macos-cli': {
        defaultMessage: 'macOS Command-line Tool',
        description: 'Xcode macOS command-line target type',
        id: 'cinder.export.targetMacosCli'
    },
    'ios-app': {
        defaultMessage: 'iOS App',
        description: 'Xcode iOS application target type',
        id: 'cinder.export.targetIosApp'
    },
    'ios-library': {
        defaultMessage: 'iOS Static Library',
        description: 'Xcode iOS static library target type',
        id: 'cinder.export.targetIosLibrary'
    },
    'macos-framework': {
        defaultMessage: 'macOS Framework',
        description: 'Xcode macOS framework target type',
        id: 'cinder.export.targetMacosFramework'
    },
    'ios-app-clip': {defaultMessage: 'iOS App Clip (host app + clip)', description: 'Xcode App Clip multi-target template', id: 'cinder.export.targetAppClip'},
    'ios-widget': {defaultMessage: 'iOS Widget (host app + extension)', description: 'Xcode Widget extension template', id: 'cinder.export.targetWidget'},
    'ios-messages': {defaultMessage: 'iOS Messages (host app + extension)', description: 'Xcode Messages extension template', id: 'cinder.export.targetMessages'},
    'ios-game': {defaultMessage: 'iOS Game App', description: 'Xcode SpriteKit game starter', id: 'cinder.export.targetGame'},
    'ios-ar': {defaultMessage: 'iOS AR App', description: 'Xcode ARKit and RealityKit starter', id: 'cinder.export.targetAR'},
    'ios-document': {defaultMessage: 'iOS Document App', description: 'Xcode document-based app starter', id: 'cinder.export.targetDocument'},
    'ios-unit-tests': {defaultMessage: 'iOS App + Unit Tests', description: 'Xcode iOS host app and unit-test target', id: 'cinder.export.targetIosTests'},
    'macos-unit-tests': {defaultMessage: 'macOS App + Unit Tests', description: 'Xcode macOS host app and unit-test target', id: 'cinder.export.targetMacosTests'}
});

const IOS_XCODE_TARGET_TYPES = new Set([
    'ios-app', 'ios-library', 'ios-app-clip', 'ios-widget', 'ios-messages', 'ios-game', 'ios-ar', 'ios-document', 'ios-unit-tests'
]);
const isIOSXcodeTargetType = targetType => IOS_XCODE_TARGET_TYPES.has(targetType);

const dialogMessages = defineMessages({
    exportTitle: {
        defaultMessage: 'Cinder Export',
        description: 'Cinder export dialog title',
        id: 'cinder.export.title'
    },
    settingsTitle: {
        defaultMessage: 'Project settings',
        description: 'Project settings dialog title',
        id: 'cinder.export.settingsTitle'
    }
});

const encodeImageAsIco = async source => {
    const image = new Image();
    image.src = source;
    if (typeof image.decode === 'function') {
        await image.decode();
    } else {
        if (!image.complete) {
            await new Promise((resolve, reject) => {
                image.onload = resolve;
                image.onerror = reject;
            });
        }
    }
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('The selected icon image could not be decoded.');
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Unable to prepare the Windows icon.');
    context.clearRect(0, 0, canvas.width, canvas.height);
    const scale = Math.min(canvas.width / image.width, canvas.height / image.height);
    const width = image.width * scale;
    const height = image.height * scale;
    context.drawImage(image, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
    const png = await new Promise((resolve, reject) => {
        canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Unable to encode the Windows icon.')), 'image/png');
    });
    return new Uint8Array(await png.arrayBuffer());
};

const getProjectAssets = vm => {
    const assets = [];
    const targets = vm && vm.runtime && vm.runtime.targets ? vm.runtime.targets : [];
    for (const target of targets) {
        const sprite = target.sprite;
        const costumes = sprite && sprite.costumes ? sprite.costumes : [];
        for (const costume of costumes) {
            const data = costume.asset && costume.asset.data;
            let bytes = null;
            if (data instanceof Uint8Array) bytes = data;
            else if (data instanceof ArrayBuffer) bytes = new Uint8Array(data);
            if (!bytes) continue;
            const stem = `${sanitizeAppName(sprite.name || 'sprite')}_${sanitizeAppName(costume.name || 'costume')}`;
            const extension = String(costume.dataFormat || 'bin').replace(/[^a-z0-9]/gi, '').toLowerCase() || 'bin';
            assets.push({
                filename: `assets/${stem}.${extension}`,
                contentBase64: uint8ArrayToBase64(bytes)
            });
        }
    }
    return assets;
};

const requestExecutable = (endpoint, payload, onProgress) => new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', endpoint);
    request.responseType = 'blob';
    request.timeout = 120000;
    request.setRequestHeader('Content-Type', 'application/json');
    request.upload.onprogress = event => {
        if (event.lengthComputable) {
            onProgress(0.1 + (event.loaded / event.total) * 0.55, 'Sending build sources...');
        }
    };
    request.upload.onload = () => {
        onProgress(0.68, 'Cross-compiling with zig cc...');
    };
    request.onprogress = event => {
        if (event.lengthComputable) {
            onProgress(0.7 + (event.loaded / event.total) * 0.25, 'Downloading the Windows executable...');
        }
    };
    request.onload = () => {
        if (request.status >= 200 && request.status < 300 && request.response && request.response.size > 0) {
            onProgress(0.98, 'Packaging the Windows executable...');
            resolve(request.response);
            return;
        }
        const error = new Error(`Build service returned HTTP ${request.status}.`);
        error.useOfflinePackage = [404, 502, 503, 504].includes(request.status);
        reject(error);
    };
    request.onerror = () => {
        const error = new Error('The Windows build service could not be reached.');
        error.useOfflinePackage = true;
        reject(error);
    };
    request.ontimeout = () => {
        const error = new Error('The Windows build service timed out.');
        error.useOfflinePackage = true;
        reject(error);
    };
    request.send(JSON.stringify(payload));
});

const CinderExportModal = ({intl, locale, onClose, projectTitle, settingsOnly, vm}) => {
    const [config, setConfig] = useState(() => {
        const current = normalizeProjectConfig(vm.runtime.cinderProjectConfig);
        return vm.runtime.cinderGraphicsEnabled && current.type !== 'desktop' ? {
            ...current,
            type: 'desktop',
            hideConsole: true
        } : current;
    });
    const [versionDraft, setVersionDraft] = useState(() => normalizeProjectConfig(
        vm.runtime.cinderProjectConfig
    ).metadata.version);
    const [customIconPreview, setCustomIconPreview] = useState(null);
    const [busy, setBusy] = useState(false);
    const [progress, setProgress] = useState(0);
    const [status, setStatus] = useState('');
    const [error, setError] = useState('');
    const [xcodeLanguage, setXcodeLanguage] = useState(() =>
        normalizeProjectConfig(vm.runtime.cinderProjectConfig).sourceLanguage || 'c'
    );
    const [xcodeDeploymentTarget, setXcodeDeploymentTarget] = useState('13.0');
    const [xcodeIOSDeploymentTarget, setXcodeIOSDeploymentTarget] = useState('16.0');
    const [xcodeArchitecture, setXcodeArchitecture] = useState('universal');
    const [xcodeProductName, setXcodeProductName] = useState(() => sanitizeAppName(config.metadata.appName || projectTitle || 'CinderApp'));
    const [previewDevice, setPreviewDevice] = useState('iphone');
    const [previewGlassRendering, setPreviewGlassRendering] = useState(false);
    const [previewCinderGLReady, setPreviewCinderGLReady] = useState(false);
    const [previewRefreshKey, setPreviewRefreshKey] = useState(0);
    const [previewCanvasHostElement, setPreviewCanvasHostElement] = useState(null);
    const previewCanvasHostRef = useCallback(node => {
        setPreviewCanvasHostElement(current => current === node ? current : node);
    }, []);
    useEffect(() => {
        const recommendDesktop = () => {
            if (!vm.runtime.cinderGraphicsEnabled) return;
            const current = normalizeProjectConfig(vm.runtime.cinderProjectConfig);
            if (current.type === 'desktop') return;
            const recommended = normalizeProjectConfig({
                ...current,
                type: 'desktop',
                hideConsole: true
            });
            vm.runtime.cinderProjectConfig = recommended;
            vm.runtime.emit('CINDER_PROJECT_CONFIG_CHANGED', recommended);
            setConfig(recommended);
        };
        vm.runtime.on('CINDER_EXTENSIONS_CHANGED', recommendDesktop);
        return () => vm.runtime.removeListener('CINDER_EXTENSIONS_CHANGED', recommendDesktop);
    }, [vm]);

    useEffect(() => {
        const syncProjectConfig = next => {
            const normalized = normalizeProjectConfig(next || vm.runtime.cinderProjectConfig);
            setConfig(normalized);
            setXcodeLanguage(normalized.sourceLanguage);
        };
        const syncXcodePreferences = preferences => {
            const current = preferences || vm.runtime.cinderXcodePreferences || {};
            setXcodeLanguage(normalizeProjectConfig(vm.runtime.cinderProjectConfig).sourceLanguage || current.language || 'c');
        };
        vm.runtime.on('CINDER_PROJECT_CONFIG_CHANGED', syncProjectConfig);
        vm.runtime.on('CINDER_XCODE_PREFERENCES_CHANGED', syncXcodePreferences);
        return () => {
            vm.runtime.removeListener('CINDER_PROJECT_CONFIG_CHANGED', syncProjectConfig);
            vm.runtime.removeListener('CINDER_XCODE_PREFERENCES_CHANGED', syncXcodePreferences);
        };
    }, [vm]);

    useEffect(() => {
        const source = config.icon.mode === 'custom' && config.icon.customIconBase64 ?
            config.icon.customIconBase64 : null;
        setCustomIconPreview(source);
    }, [config.icon]);

    useEffect(() => {
        const host = previewCanvasHostElement;
        if (!host) return undefined;
        let active = true;
        const previewRenderer = CinderGLExtension.createPreview(vm.runtime);
        setPreviewCinderGLReady(false);

        Promise.resolve(previewRenderer.renderProject()).then(() => {
            if (!active) return;
            const canvas = previewRenderer.surface && previewRenderer.surface.canvas;
            if (!canvas) return;
            host.appendChild(canvas);
            setPreviewCinderGLReady(true);
        }).catch(() => {
            if (active) setPreviewCinderGLReady(false);
        });
        return () => {
            active = false;
            previewRenderer.disposePreview();
            while (host.firstChild) host.removeChild(host.firstChild);
        };
    }, [vm, previewDevice, previewRefreshKey, previewCanvasHostElement]);

    const applyConfig = next => {
        const normalized = normalizeProjectConfig(next);
        setConfig(normalized);
        vm.runtime.cinderProjectConfig = normalized;
        vm.runtime.emit('CINDER_PROJECT_CONFIG_CHANGED', normalized);
    };

    const updateXcodeLanguage = value => {
        setXcodeLanguage(value);
        applyConfig({...config, sourceLanguage: value});
        vm.runtime.cinderXcodePreferences = {
            ...(vm.runtime.cinderXcodePreferences || {}),
            language: value
        };
        vm.runtime.emit('CINDER_XCODE_PREFERENCES_CHANGED', vm.runtime.cinderXcodePreferences);
    };

    const updateSection = (section, field, value) => {
        applyConfig({
            ...config,
            [section]: {...config[section], [field]: value}
        });
    };

    const handleDownloadCb1 = async () => {
        try {
            const sb3Buffer = await vm.saveProjectSb3('uint8array');
            const sb3Base64 = sb3Buffer ? uint8ArrayToBase64(sb3Buffer) : null;
            const cb1 = serializeCb1Project({
                vm,
                language: locale,
                customHeaders: vm.runtime.cinderCustomHeaders || [],
                sb3Base64,
                projectConfig: config
            });
            downloadBlob(`${sanitizeAppName(projectTitle || config.metadata.appName)}.cb1`, new Blob([cb1], {
                type: 'application/json'
            }));
        } catch (saveError) {
            setError(saveError.message || String(saveError));
        }
    };

    const handleUploadIcon = event => {
        const file = event.target.files && event.target.files[0];
        if (!file) return;
        if (!/\.(png|svg|ico)$/i.test(file.name)) {
            setError('Choose a PNG, SVG, or ICO image.');
            event.target.value = '';
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            setError('Icon files must be 5 MB or smaller.');
            event.target.value = '';
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            setError('');
            applyConfig({
                ...config,
                icon: {mode: 'custom', customIconBase64: String(reader.result || '')}
            });
        };
        reader.onerror = () => setError('Unable to read the selected icon.');
        reader.readAsDataURL(file);
        event.target.value = '';
    };

    const handleWindowsBuild = async () => {
        setBusy(true);
        setProgress(0.05);
        setError('');
        setStatus('Preparing build sources...');
        try {
            const cSource = generateCSourceFromVM(vm);
            const iconSource = config.icon.mode === 'custom' ? config.icon.customIconBase64 : emberMascot;
            let iconBytes;
            const sourceIconBytes = iconSource && iconSource.startsWith('data:') ?
                base64ToUint8Array(iconSource.slice(iconSource.indexOf(',') + 1)) : null;
            if (sourceIconBytes && sourceIconBytes[0] === 0 && sourceIconBytes[1] === 0 &&
                sourceIconBytes[2] === 1 && sourceIconBytes[3] === 0) {
                iconBytes = sourceIconBytes;
            } else {
                iconBytes = await encodeImageAsIco(iconSource);
                iconBytes = toIco(iconBytes);
            }
            const iconBase64 = uint8ArrayToBase64(iconBytes);
            const payload = generateWindowsBuildPayload({
                appName: config.metadata.appName || projectTitle,
                cSource,
                customHeaders: vm.runtime.cinderCustomHeaders || [],
                assets: getProjectAssets(vm),
                projectConfig: config,
                appIconIcoBase64: iconBase64
            });
            setProgress(0.1);
            const endpoint = (typeof window !== 'undefined' &&
                (window.CINDER_BUILD_SERVER_URL || window.VITE_BUILD_SERVER_URL)) ||
                (typeof process !== 'undefined' && process.env &&
                    (process.env.CINDER_BUILD_SERVER_URL || process.env.VITE_BUILD_SERVER_URL)) ||
                '/api/export/exe';
            try {
                setStatus('Sending sources to the Windows build service...');
                const executable = await requestExecutable(endpoint, payload, (nextProgress, nextStatus) => {
                    setProgress(nextProgress);
                    setStatus(nextStatus);
                });
                setProgress(1);
                setStatus('Windows executable ready.');
                downloadBlob(`${payload.appName}.exe`, executable);
            } catch (buildError) {
                if (!buildError.useOfflinePackage) throw buildError;
                setStatus('Build service unavailable. Creating the offline source package...');
                const zip = await makeOfflineSourceArchive(payload, (nextProgress, nextStatus) => {
                    setProgress(nextProgress);
                    setStatus(nextStatus);
                });
                downloadBlob(`${payload.appName}_win_src.zip`, zip);
                setProgress(1);
                setStatus('Offline build package downloaded. Open README_BUILD.txt for instructions.');
            }
        } catch (buildError) {
            setError(buildError.message || String(buildError));
            setStatus('');
        } finally {
            setBusy(false);
        }
    };

    const handleDownloadC = () => {
        downloadBlob(`${sanitizeAppName(projectTitle || config.metadata.appName)}.c`,
            generateCSourceFromVM(vm), 'text/x-csrc;charset=utf-8');
    };

    const handleDownloadXcodeProject = async () => {
        setBusy(true);
        setError('');
        setStatus('Preparing the Xcode project...');
        try {
            const appName = sanitizeAppName(config.metadata.appName || projectTitle);
            const targetType = config.xcodeTargetType;
            const isIOS = isIOSXcodeTargetType(targetType);
            const archive = await createXcodeProjectArchive({
                appName,
                productName: xcodeProductName,
                cSource: generateCSourceFromVM(vm),
                language: xcodeLanguage,
                platform: isIOS ? 'ios' : 'macos',
                targetType,
                deploymentTarget: xcodeDeploymentTarget,
                iosDeploymentTarget: xcodeIOSDeploymentTarget,
                architecture: xcodeArchitecture,
                customHeaders: vm.runtime.cinderCustomHeaders || []
            });
            downloadBlob(`${appName}_${targetType}_xcode_project.zip`, archive);
            setStatus(`${targetType} Xcode project archive downloaded. Build it on macOS with Xcode.`);
        } catch (exportError) {
            setError(exportError.message || String(exportError));
            setStatus('');
        } finally {
            setBusy(false);
        }
    };

    const handleChooseType = type => {
        applyConfig({
            ...config,
            type,
            hideConsole: type === 'desktop' && vm.runtime.cinderGraphicsEnabled ? true :
                type === 'xcode' ? config.hideConsole : false
        });
    };

    const handleChooseXcodeTargetType = targetType => {
        applyConfig({...config, xcodeTargetType: targetType});
        if (isIOSXcodeTargetType(targetType) && !IOS_DEPLOYMENT_TARGETS.includes(xcodeIOSDeploymentTarget)) {
            setXcodeIOSDeploymentTarget(IOS_DEPLOYMENT_TARGETS[0]);
        }
    };

    const isIOSXcodeTarget = isIOSXcodeTargetType(config.xcodeTargetType);

    return (
        <Modal
            className={styles.modalContent}
            contentLabel={intl.formatMessage(settingsOnly ? dialogMessages.settingsTitle : dialogMessages.exportTitle)}
            id="cinderExportModal"
            onRequestClose={onClose}
        >
            <div className={styles.body}>
                <section className={styles.section}>
                    <h3><FormattedMessage defaultMessage="Project type" description="Export project type section" id="cinder.export.projectType" /></h3>
                    <div className={styles.typeChoices}>
                        <label>
                            <input checked={config.type === 'console'} name="project-type" type="radio" onChange={() => handleChooseType('console')} />
                            <FormattedMessage defaultMessage="Console CLI" description="Console project type" id="cinder.export.consoleType" />
                        </label>
                        <label>
                            <input checked={config.type === 'desktop'} name="project-type" type="radio" onChange={() => handleChooseType('desktop')} />
                            <FormattedMessage defaultMessage="Desktop App" description="Desktop project type" id="cinder.export.desktopType" />
                        </label>
                        <label>
                            <input checked={config.type === 'xcode'} name="project-type" type="radio" onChange={() => handleChooseType('xcode')} />
                            <FormattedMessage defaultMessage="Xcode Project" description="Xcode project type" id="cinder.export.xcodeType" />
                        </label>
                    </div>
                </section>

                {config.type === 'desktop' ? (
                    <section className={styles.section}>
                        <h3><FormattedMessage defaultMessage="App details" description="Desktop app metadata section" id="cinder.export.appDetails" /></h3>
                        <div className={styles.fields}>
                            <label><FormattedMessage defaultMessage="Product name" description="Desktop product name field" id="cinder.export.productName" /><input maxLength="120" value={config.metadata.appName} onChange={event => updateSection('metadata', 'appName', event.target.value)} /></label>
                            <label><FormattedMessage defaultMessage="Version" description="Desktop app version field" id="cinder.export.version" /><input pattern="\\d+\\.\\d+\\.\\d+\\.\\d+" value={versionDraft} onBlur={() => {
                                if (!/^\d+\.\d+\.\d+\.\d+$/.test(versionDraft)) {
                                    setError('Version must contain four numbers, for example 1.0.0.0.');
                                    setVersionDraft(config.metadata.version);
                                }
                            }} onChange={event => {
                                const nextVersion = event.target.value;
                                setVersionDraft(nextVersion);
                                if (/^\d+\.\d+\.\d+\.\d+$/.test(nextVersion)) {
                                    updateSection('metadata', 'version', nextVersion);
                                    setError('');
                                }
                            }} /></label>
                            <label><FormattedMessage defaultMessage="Company" description="Desktop app company field" id="cinder.export.company" /><input maxLength="256" value={config.metadata.company} onChange={event => updateSection('metadata', 'company', event.target.value)} /></label>
                            <label><FormattedMessage defaultMessage="Description" description="Desktop app description field" id="cinder.export.description" /><input maxLength="512" value={config.metadata.description} onChange={event => updateSection('metadata', 'description', event.target.value)} /></label>
                            <label><FormattedMessage defaultMessage="Copyright" description="Desktop app copyright field" id="cinder.export.copyright" /><input maxLength="256" value={config.metadata.copyright} onChange={event => updateSection('metadata', 'copyright', event.target.value)} /></label>
                        </div>
                        <h3><FormattedMessage defaultMessage="App icon" description="Desktop app icon section" id="cinder.export.appIcon" /></h3>
                        <div className={styles.iconControls}>
                            <img alt="App icon preview" className={styles.iconPreview} src={customIconPreview || emberMascot} />
                            <label className={styles.checkboxLabel}>
                                <input checked={config.icon.mode === 'default'} name="icon-mode" type="radio" onChange={() => updateSection('icon', 'mode', 'default')} />
                                <FormattedMessage defaultMessage="Cinder ember icon" description="Default desktop app icon option" id="cinder.export.defaultIcon" />
                            </label>
                            <label className={styles.uploadLabel}>
                                <FormattedMessage defaultMessage="Choose image (.png, .svg, .ico)" description="Choose a custom desktop app icon" id="cinder.export.chooseIcon" />
                                <input accept=".png,.svg,.ico" type="file" onChange={handleUploadIcon} />
                            </label>
                            {config.icon.mode === 'custom' ? (
                                <button className={styles.secondaryButton} type="button" onClick={() => applyConfig({
                                    ...config,
                                    icon: {mode: 'default', customIconBase64: null}
                                })}><FormattedMessage defaultMessage="Use default icon" description="Reset the app icon to the Cinder default" id="cinder.export.resetIcon" /></button>
                            ) : null}
                        </div>
                        <h3><FormattedMessage defaultMessage="Setup installer" description="Desktop app installer section" id="cinder.export.installer" /></h3>
                        <div className={styles.typeChoices}>
                            <label><input checked={!config.installer.enabled} name="installer" type="radio" onChange={() => updateSection('installer', 'enabled', false)} /><FormattedMessage defaultMessage="Single executable only" description="Build a single Windows executable" id="cinder.export.singleExe" /></label>
                            <label><input checked={config.installer.enabled} name="installer" type="radio" onChange={() => updateSection('installer', 'enabled', true)} /><FormattedMessage defaultMessage="Create Setup.exe installer" description="Build a Windows setup installer" id="cinder.export.setupExe" /></label>
                        </div>
                        {config.installer.enabled ? (
                            <div className={styles.installerOptions}>
                                {Object.entries(installerOptionMessages).map(([field, message]) => (
                                    <label className={styles.checkboxLabel} key={field}>
                                        <input checked={config.installer[field]} type="checkbox" onChange={event => updateSection('installer', field, event.target.checked)} />
                                        <FormattedMessage {...message} />
                                    </label>
                                ))}
                                <label className={styles.licenseLabel}><FormattedMessage defaultMessage="License / setup notes (optional)" description="Optional setup license text field" id="cinder.export.licenseText" />
                                    <textarea maxLength="20000" value={config.installer.licenseText} onChange={event => updateSection('installer', 'licenseText', event.target.value)} />
                                </label>
                            </div>
                        ) : null}
                    </section>
                ) : null}

                {!settingsOnly ? (
                    <React.Fragment>
                        <section className={styles.section}>
                            <h3><FormattedMessage defaultMessage="Project and code" description="Immediate export targets" id="cinder.export.codeTargets" /></h3>
                            <div className={styles.targetRow}>
                                <button className={styles.secondaryButton} type="button" onClick={handleDownloadCb1}><FormattedMessage defaultMessage="Cinder project (.cb1)" description="Download a Cinder project archive" id="cinder.export.cb1Target" /></button>
                                <button className={styles.secondaryButton} type="button" onClick={handleDownloadC}><FormattedMessage defaultMessage="C source (.c)" description="Download generated C source" id="cinder.export.cTarget" /></button>
                            </div>
                            {config.type === 'xcode' ? (
                                <React.Fragment>
                                    <h3><FormattedMessage defaultMessage="Xcode project" description="Xcode project export section" id="cinder.export.xcodeTitle" /></h3>
                                    <div className={styles.xcodeControls}>
                                        <label htmlFor="cinder-xcode-target-type">{'Target type'}</label>
                                        <select id="cinder-xcode-target-type" value={config.xcodeTargetType} onChange={event => handleChooseXcodeTargetType(event.target.value)}>
                                            {XCODE_TARGET_TYPES.map(targetType => (
                                                <option key={targetType} value={targetType}><FormattedMessage {...xcodeTargetTypeMessages[targetType]} /></option>
                                            ))}
                                        </select>
                                        <label htmlFor="cinder-xcode-product-name">{'Product name'}</label>
                                        <input id="cinder-xcode-product-name" value={xcodeProductName} maxLength="70" onChange={event => setXcodeProductName(event.target.value)} />
                                        <label htmlFor="cinder-xcode-language"><FormattedMessage defaultMessage="Source language" description="Xcode export source language" id="cinder.export.xcodeLanguage" /></label>
                                        <select id="cinder-xcode-language" value={xcodeLanguage} onChange={event => updateXcodeLanguage(event.target.value)}>
                                            {Object.entries(XCODE_LANGUAGE_MODES).map(([value, mode]) => (
                                                <option key={value} value={value}>{mode.label}</option>
                                            ))}
                                        </select>
                                        <label htmlFor="cinder-xcode-deployment">{isIOSXcodeTarget ?
                                            <FormattedMessage defaultMessage="Minimum iOS" description="Xcode minimum iOS deployment target" id="cinder.export.minimumIos" /> :
                                            <FormattedMessage defaultMessage="Minimum macOS" description="Xcode minimum macOS deployment target" id="cinder.export.xcodeDeployment" />}</label>
                                        <select id="cinder-xcode-deployment" value={isIOSXcodeTarget ? xcodeIOSDeploymentTarget : xcodeDeploymentTarget} onChange={event => {
                                            if (isIOSXcodeTarget) setXcodeIOSDeploymentTarget(event.target.value);
                                            else setXcodeDeploymentTarget(event.target.value);
                                        }}>
                                            {(isIOSXcodeTarget ? IOS_DEPLOYMENT_TARGETS : XCODE_DEPLOYMENT_TARGETS).map(version => (
                                                <option key={version} value={version}>{`${isIOSXcodeTarget ? 'iOS' : 'macOS'} ${version}`}</option>
                                            ))}
                                        </select>
                                        {!isIOSXcodeTarget ? (
                                            <React.Fragment>
                                                <label htmlFor="cinder-xcode-architecture"><FormattedMessage defaultMessage="Architecture" description="Xcode architecture target" id="cinder.export.xcodeArchitecture" /></label>
                                                <select id="cinder-xcode-architecture" value={xcodeArchitecture} onChange={event => setXcodeArchitecture(event.target.value)}>
                                                    {Object.entries(XCODE_ARCHITECTURES).map(([value, label]) => (
                                                        <option key={value} value={value}>{value === 'universal' ? 'Universal (arm64 + x86_64)' : label}</option>
                                                    ))}
                                                </select>
                                            </React.Fragment>
                                        ) : null}
                                        <button className={styles.secondaryButton} disabled={busy} type="button" onClick={handleDownloadXcodeProject}>
                                            <FormattedMessage defaultMessage="Download Xcode project (.xcodeproj ZIP)" description="Download an Xcode project archive" id="cinder.export.xcodeDownload" />
                                        </button>
                                    </div>
                                    <p className={styles.note}>{'Code signing is disabled by default; no team, identity, or notarization is configured. For external distribution, configure signing and notarization separately. Build with Xcode on macOS.'}</p>
                                    {XCODE_SPECIAL_TARGET_TYPES.includes(config.xcodeTargetType) ? (
                                        <p className={styles.note}>{locale && locale.toLowerCase().startsWith('ko') ?
                                            '특수 템플릿은 프로젝트·타깃·메타데이터 scaffold입니다. 구조 단위 테스트만 통과했으며, Apple SDK를 사용한 Xcode 빌드·시뮬레이터 검증은 아직 되지 않았습니다.' :
                                            'Special templates are project/target/metadata scaffolds. Structural unit tests pass, but no Xcode build or simulator validation with Apple SDKs has been performed.'}</p>
                                    ) : null}
                                </React.Fragment>
                            ) : null}
                            <div className={styles.iosPreviewSection}>
                                <h3>{locale && locale.toLowerCase().startsWith('ko') ? 'iOS 무대 시뮬레이터' : 'iOS stage simulator'}</h3>
                                <div className={styles.iosSimulatorControls}>
                                    <label htmlFor="cinder-ios-preview-device">{locale && locale.toLowerCase().startsWith('ko') ? '기기 화면 비율' : 'Device frame'}</label>
                                    <select id="cinder-ios-preview-device" value={previewDevice} onChange={event => setPreviewDevice(event.target.value)}>
                                        <option value="iphone">{'iPhone · 9:19.5'}</option><option value="ipad">{'iPad · 3:4'}</option>
                                    </select>
                                    <button className={styles.secondaryButton} type="button" onClick={() => setPreviewRefreshKey(current => current + 1)}>
                                        {locale && locale.toLowerCase().startsWith('ko') ? '무대 새로 고침' : 'Refresh stage'}
                                    </button>
                                    <label className={styles.iosGlassToggle} htmlFor="cinder-ios-glass-preview">
                                        <input checked={previewGlassRendering} id="cinder-ios-glass-preview" onChange={event => setPreviewGlassRendering(event.target.checked)} type="checkbox" />
                                        {locale && locale.toLowerCase().startsWith('ko') ? '유리 렌더링 · 미리보기 전용' : 'Glass rendering · preview only'}
                                    </label>
                                </div>
                                <div aria-label={previewDevice === 'ipad' ? 'iPad stage simulator' : 'iPhone stage simulator'} className={`${styles.iosDevice} ${previewDevice === 'ipad' ? styles.iosTablet : ''} ${previewGlassRendering ? styles.iosDeviceGlass : ''}`} role="group">
                                    <div className={styles.iosStatusBar}><span>{'9:41'}</span><span>{'●●● ▰'}</span></div>
                                    <div className={styles.iosSimulatorHeader}>{locale && locale.toLowerCase().startsWith('ko') ? 'Cinder · 무대' : 'Cinder · Stage'}</div>
                                    <div className={styles.iosStage}>
                                        <div className={styles.iosCinderGlCanvas} ref={previewCanvasHostRef} />
                                        {!previewCinderGLReady ? <span>{locale && locale.toLowerCase().startsWith('ko') ? '블록 프로젝트 무대 준비 중…' : 'Preparing block project stage…'}</span> : null}
                                    </div>
                                </div>
                                <p className={styles.note}>{locale && locale.toLowerCase().startsWith('ko') ?
                                    '블록은 기존 Cinder 편집기에서 작성합니다. 이 창은 현재 프로젝트 무대를 iPhone/iPad 화면 비율로 미리 보는 시뮬레이터이며 iOS 앱을 생성하거나 빌드하지 않습니다. 미리보기 렌더러는 VM 무대와 스프라이트 상태를 변경하지 않습니다.' :
                                    'Write blocks in the existing Cinder editor. This simulator previews the current project stage in an iPhone/iPad aspect ratio; it does not create or build an iOS app. Its isolated renderer does not change VM stage or sprite state.'}</p>
                            </div>
                        </section>
                        <section className={styles.section}>
                            <h3><FormattedMessage defaultMessage="Desktop builds" description="Desktop build targets" id="cinder.export.desktopBuilds" /></h3>
                            {vm.runtime.cinderGraphicsEnabled ? (
                                <label className={styles.checkboxLabel}>
                                    <input checked={config.hideConsole} type="checkbox" onChange={event => applyConfig({
                                        ...config,
                                        hideConsole: event.target.checked
                                    })} />
                                    <FormattedMessage defaultMessage="Hide console window (-mwindows)" description="Hide the console window when launching a graphical Windows app" id="cinder.export.hideConsole" />
                                </label>
                            ) : <p className={styles.note}><FormattedMessage defaultMessage="Console window enabled for CLI projects." description="Console subsystem hint for CLI builds" id="cinder.export.consoleEnabled" /></p>}
                            <div className={styles.targetRow}>
                                <button className={styles.primaryButton} disabled={busy} type="button" onClick={handleWindowsBuild}>
                                    {busy ? (
                                        <FormattedMessage defaultMessage="Building Windows (.exe)..." description="Windows executable build progress button" id="cinder.export.buildingWindows" />
                                    ) : (
                                        <FormattedMessage defaultMessage="Windows (.exe)" description="Windows executable export target" id="cinder.export.windowsTarget" />
                                    )}
                                </button>
                                <button className={styles.disabledTarget} disabled type="button"><FormattedMessage defaultMessage="macOS (.dmg / .pkg) · Coming Soon" description="Disabled macOS export target" id="cinder.export.macosComingSoon" /></button>
                                <button className={styles.disabledTarget} disabled type="button"><FormattedMessage defaultMessage="Linux (.AppImage) · Coming Soon" description="Disabled Linux export target" id="cinder.export.linuxComingSoon" /></button>
                            </div>
                            {busy || status ? (
                                <div aria-live="polite" className={styles.progressArea}>
                                    <progress max="1" value={progress} />
                                    <span>{status}</span>
                                </div>
                            ) : null}
                        </section>
                    </React.Fragment>
                ) : null}
                {error ? <div className={styles.error}>{error}</div> : null}
            </div>
        </Modal>
    );
};

CinderExportModal.propTypes = {
    intl: intlShape,
    locale: PropTypes.string,
    onClose: PropTypes.func.isRequired,
    projectTitle: PropTypes.string,
    settingsOnly: PropTypes.bool,
    vm: PropTypes.object.isRequired
};

export default injectIntl(CinderExportModal);
