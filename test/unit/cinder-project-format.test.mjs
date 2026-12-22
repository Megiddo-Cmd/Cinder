import test from 'node:test';
import assert from 'node:assert/strict';
import {
    CB1_FORMAT,
    CB1_VERSION,
    normalizeProjectConfig,
    serializeCb1Project,
    parseAndValidateCb1,
    uint8ArrayToBase64,
    base64ToUint8Array
} from '../../src/lib/cinder-project-format.js';

test('serializeCb1Project and parseAndValidateCb1 round-trip project and customHeaders', () => {
    const vm = {
        toJSON: () => JSON.stringify({targets: [], meta: {semver: '3.0.0'}}),
        editingTarget: {
            blocks: {
                getScripts: () => ['main'],
                getBlock: id => (id === 'main' ? {id: 'main', opcode: 'c_main', inputs: {}, fields: {}, next: null} : null)
            }
        },
        extensionManager: {
            isExtensionLoaded: id => id === 'stdio'
        }
    };
    const raw = serializeCb1Project({
        vm,
        language: 'ko',
        customHeaders: [
            {filename: 'math_ext.h', content: '#define ANSWER 42\n'}
        ],
        sb3Base64: uint8ArrayToBase64(new Uint8Array([1, 2, 3, 4]))
    });
    const parsed = parseAndValidateCb1(raw);
    assert.equal(parsed.format, CB1_FORMAT);
    assert.equal(parsed.cinderVersion, CB1_VERSION);
    assert.equal(parsed.language, 'ko');
    assert.equal(parsed.projectConfig.type, 'console');
    assert.equal(parsed.projectConfig.metadata.version, '1.0.0.0');
    assert.equal(parsed.customHeaders.length, 1);
    assert.deepEqual(parsed.customHeaders[0], {filename: 'math_ext.h', content: '#define ANSWER 42\n'});
    assert.match(parsed.generatedCode, /#include <stdio\.h>/);
    assert.match(parsed.generatedCode, /int main\(void\)/);
    assert.deepEqual(Array.from(base64ToUint8Array(parsed.workspace.sb3Base64)), [1, 2, 3, 4]);
});

test('project settings survive CB1 serialization and version validation', () => {
    const config = {
        type: 'desktop',
        xcodeTargetType: 'macos-cli',
        sourceLanguage: 'cpp',
        xcodeSettings: {
            productName: 'CinderKit',
            deploymentTarget: '14.0',
            iosDeploymentTarget: '17.0',
            architecture: 'arm64',
            iosUIFramework: 'uikit'
        },
        metadata: {
            appName: 'Ember',
            version: '2.3.4.5',
            company: 'Cinder Labs',
            description: 'Demo',
            copyright: 'Copyright 2026'
        },
        icon: {mode: 'custom', customIconBase64: 'data:image/png;base64,AAAA'},
        installer: {
            enabled: false,
            createDesktopShortcut: false,
            createStartMenu: true,
            allowCustomDir: false,
            licenseText: 'Terms'
        },
        hideConsole: true
    };
    const raw = serializeCb1Project({vm: null, projectConfig: config});
    const parsed = parseAndValidateCb1(raw);
    assert.deepEqual(parsed.projectConfig, config);
    assert.throws(() => serializeCb1Project({
        vm: null,
        projectConfig: {...config, metadata: {...config.metadata, version: '1.2'}}
    }), /four numeric components/);
});

test('Xcode project kind and target type are normalized and serialized', () => {
    assert.equal(normalizeProjectConfig().type, 'console');
    assert.equal(normalizeProjectConfig().xcodeTargetType, 'macos-cli');
    assert.equal(normalizeProjectConfig().sourceLanguage, 'c');
    assert.deepEqual(normalizeProjectConfig({type: 'xcode'}), {
        ...normalizeProjectConfig(),
        type: 'xcode',
        xcodeTargetType: 'macos-cli'
    });
    const config = normalizeProjectConfig({type: 'xcode', xcodeTargetType: 'ios-library'});
    assert.equal(config.type, 'xcode');
    assert.equal(config.xcodeTargetType, 'ios-library');
    const parsed = parseAndValidateCb1(serializeCb1Project({vm: null, projectConfig: config}));
    assert.equal(parsed.projectConfig.type, 'xcode');
    assert.equal(parsed.projectConfig.xcodeTargetType, 'ios-library');
    const special = normalizeProjectConfig({type: 'xcode', xcodeTargetType: 'ios-widget'});
    assert.equal(special.xcodeTargetType, 'ios-widget');
    assert.equal(parseAndValidateCb1(serializeCb1Project({vm: null, projectConfig: special})).projectConfig.xcodeTargetType, 'ios-widget');
    assert.equal(parsed.projectConfig.sourceLanguage, 'c');
    assert.equal(normalizeProjectConfig({sourceLanguage: 'swift'}).sourceLanguage, 'swift');
    assert.equal(normalizeProjectConfig({sourceLanguage: 'rust'}).sourceLanguage, 'c');
    assert.equal(normalizeProjectConfig({type: 'invalid', xcodeTargetType: 'watchos-widget'}).type, 'console');
    assert.equal(normalizeProjectConfig({type: 'xcode', xcodeTargetType: 'watchos-widget'}).xcodeTargetType, 'macos-cli');
});

test('parseAndValidateCb1 normalizes dictionary-form customHeaders', () => {
    const raw = JSON.stringify({
        format: 'cb1',
        cinderVersion: '1.0.0',
        language: 'en',
        workspace: {xml: ''},
        customHeaders: {
            'helper.h': '#define LIMIT 10\n',
            'utils.h': {filename: 'utils.h', content: 'void ping(void);\n'}
        },
        generatedCode: 'int main(void) { return 0; }\n'
    });
    const parsed = parseAndValidateCb1(raw);
    assert.equal(parsed.customHeaders.length, 2);
    assert.deepEqual(parsed.customHeaders[0], {filename: 'helper.h', content: '#define LIMIT 10\n'});
    assert.deepEqual(parsed.customHeaders[1], {filename: 'utils.h', content: 'void ping(void);\n'});
});

test('parseAndValidateCb1 rejects malformed JSON and invalid formats', () => {
    assert.throws(() => parseAndValidateCb1('{bad json'), /malformed JSON/);
    assert.throws(() => parseAndValidateCb1(JSON.stringify({format: 'sb3', cinderVersion: '1.0.0', workspace: {}})), /Unsupported project format/);
    assert.throws(() => parseAndValidateCb1(JSON.stringify({format: 'cb1', cinderVersion: 'bad', workspace: {}})), /cinderVersion/);
    assert.throws(() => parseAndValidateCb1(JSON.stringify({format: 'cb1', cinderVersion: '1.0.0'})), /workspace/);
    assert.throws(() => parseAndValidateCb1(JSON.stringify({
        format: 'cb1',
        cinderVersion: '1.1.0',
        workspace: {}
    })), /Unsupported Cinder version/);
});
