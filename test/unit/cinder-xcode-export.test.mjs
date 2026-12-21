import assert from 'node:assert/strict';
import test from 'node:test';
import {
    buildXcodeProjectFiles,
    createXcodeProjectArchive,
    XCODE_ARCHITECTURES,
    XCODE_DEPLOYMENT_TARGETS,
    IOS_DEPLOYMENT_TARGETS,
    XCODE_LANGUAGE_MODES
} from '../../src/lib/cinder-xcode-export.js';

const source = '#include "CinderGL.h"\nint main(void) { CinderGL_Init(); return 0; }\n';

test('Xcode export creates a project file set for all four source language modes', () => {
    for (const [language, mode] of Object.entries(XCODE_LANGUAGE_MODES)) {
        const files = buildXcodeProjectFiles({appName: 'My App', cSource: source, language});
        const pbx = files['My_App.xcodeproj/project.pbxproj'];
        assert.ok(pbx.includes('PBXNativeTarget'));
        assert.ok(files['CinderGL.h'].includes('CinderGL_SetBackend'));
        assert.ok(files['CinderGLNative.c'].includes('graphics calls are no-ops'));
        if (language === 'swift') {
            assert.ok(files['main.swift'].includes('@_silgen_name("cinder_main")'));
            assert.ok(files['CinderGenerated.c'].includes('int cinder_main(void)'));
            assert.ok(pbx.includes('path = main.swift'));
            assert.ok(pbx.includes('SWIFT_VERSION = 5.0'));
        } else {
            assert.ok(files[`main.${mode.extension}`].includes('int main(void)'));
            assert.ok(pbx.includes(`lastKnownFileType = ${mode.fileType}`));
        }
    }
});

test('Xcode export packages custom headers by safe basename and rejects duplicate names', () => {
    const files = buildXcodeProjectFiles({
        appName: '../not-a-path',
        cSource: source,
        customHeaders: [{filename: 'nested/custom.h', content: '#define CUSTOM 1'}]
    });
    assert.ok(files['not-a-path.xcodeproj/project.pbxproj']);
    assert.equal(files['custom.h'], '#define CUSTOM 1');
    assert.throws(() => buildXcodeProjectFiles({
        cSource: source,
        customHeaders: [{filename: 'one/shared.h'}, {filename: 'two/shared.h'}]
    }), /Duplicate Xcode header filename/);
});

test('Xcode export applies deployment target, architecture, and unsigned CLI defaults', () => {
    assert.ok(XCODE_DEPLOYMENT_TARGETS.includes('14.0'));
    assert.equal(XCODE_ARCHITECTURES.universal, 'arm64 x86_64');
    const files = buildXcodeProjectFiles({
        appName: 'Targets',
        cSource: source,
        deploymentTarget: '14.0',
        architecture: 'x86_64'
    });
    const pbx = files['Targets.xcodeproj/project.pbxproj'];
    assert.equal((pbx.match(/MACOSX_DEPLOYMENT_TARGET = 14\.0;/g) || []).length, 2);
    assert.equal((pbx.match(/ARCHS = "x86_64";/g) || []).length, 2);
    assert.equal((pbx.match(/CODE_SIGNING_ALLOWED = NO;/g) || []).length, 2);
    assert.equal((pbx.match(/SUPPORTED_PLATFORMS = macosx;/g) || []).length, 2);
    assert.ok(pbx.includes('product-type.tool'));

    const fallback = buildXcodeProjectFiles({
        appName: 'Fallback',
        cSource: source,
        deploymentTarget: '13.3; malicious = YES',
        architecture: 'ppc'
    })['Fallback.xcodeproj/project.pbxproj'];
    assert.equal((fallback.match(/MACOSX_DEPLOYMENT_TARGET = 13\.0;/g) || []).length, 2);
    assert.ok(fallback.includes('ARCHS = "arm64 x86_64";'));
});

test('Xcode export produces a downloadable ZIP Blob', async () => {
    const archive = await createXcodeProjectArchive({appName: 'Demo', cSource: source, language: 'objc'});
    assert.equal(typeof archive.size, 'number');
    assert.ok(archive.size > 100);
});
