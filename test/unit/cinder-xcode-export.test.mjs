import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
    buildXcodeProjectFiles,
    createXcodeProjectArchive,
    IOS_DEPLOYMENT_TARGETS,
    IOS_UI_FRAMEWORKS,
    XCODE_ARCHITECTURES,
    XCODE_DEPLOYMENT_TARGETS,
    XCODE_LANGUAGE_MODES
} from '../../src/lib/cinder-xcode-export.js';

const source = '#include "CinderGL.h"\nint main(void) { CinderGL_Init(); return 0; }\n';
const declarations = text => Array.from(text.matchAll(/\b(?:void|int|const\s+uint8_t\s*\*)\s+(CinderGL_\w+)\s*\(([^;]*)\)\s*;/g), match => [
    match[1], match[2].trim() === 'void' || !match[2].trim() ? 0 : match[2].split(',').length
]).sort(([a], [b]) => a.localeCompare(b));

test('Xcode export preserves all four source language modes and includes a real native renderer', () => {
    for (const [language, mode] of Object.entries(XCODE_LANGUAGE_MODES)) {
        const files = buildXcodeProjectFiles({appName: 'My App', cSource: source, language});
        const pbx = files['My_App.xcodeproj/project.pbxproj'];
        assert.ok(pbx.includes('PBXNativeTarget'));
        assert.match(files['CinderGL.h'], /CinderGL_SetFramebuffer/);
        assert.match(files['CinderGLNative.c'], /static void cg_render\(/);
        assert.match(files['CinderGLNative.c'], /cg_render_sprite/);
        assert.doesNotMatch(files['CinderGLNative.c'], /graphics calls are no-ops/);
        assert.deepEqual(declarations(files['CinderGL.h']), declarations(readFileSync(new URL('../../src/lib/CinderGL.h', import.meta.url), 'utf8')));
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

test('iOS export selects a complete SwiftUI or UIKit shell and adds source/framework/resource references', () => {
    assert.deepEqual(IOS_UI_FRAMEWORKS, ['swiftui', 'uikit']);
    for (const framework of IOS_UI_FRAMEWORKS) {
        const files = buildXcodeProjectFiles({appName: 'Phone', cSource: source, platform: 'ios', iosUIFramework: framework});
        const pbx = files['Phone.xcodeproj/project.pbxproj'];
        const swift = framework === 'uikit' ? files['CinderUIKitApp.swift'] : files['CinderSwiftUIApp.swift'];
        assert.ok(swift.includes('CinderGL_GetFramebuffer'));
        assert.ok(swift.includes(framework === 'uikit' ? 'UIImageView' : 'TimelineView'));
        assert.ok(pbx.includes(framework === 'uikit' ? 'UIKit.framework' : 'SwiftUI.framework'));
        assert.ok(pbx.includes(framework === 'uikit' ? 'path = CinderUIKitApp.swift' : 'path = CinderSwiftUIApp.swift'));
        assert.ok(pbx.includes('PBXResourcesBuildPhase'));
        assert.ok(pbx.includes('CinderGL-Bridging-Header.h'));
        assert.equal(files['CinderGL-Bridging-Header.h'], '#include "CinderGL.h"\n');
        assert.ok(files['CinderGenerated.c'].includes('int cinder_main(void)'));
        assert.match(files['README_XCODE.md'], new RegExp(framework === 'uikit' ? 'UIKit' : 'SwiftUI'));
    }
    assert.throws(() => buildXcodeProjectFiles({platform: 'ios', iosUIFramework: 'appkit'}), /Unsupported iOS UI framework/);
});

test('Xcode export packages custom headers by safe basename and rejects duplicate names', () => {
    const files = buildXcodeProjectFiles({
        appName: '../not-a-path', cSource: source,
        customHeaders: [{filename: 'nested/custom.h', content: '#define CUSTOM 1'}]
    });
    assert.ok(files['not-a-path.xcodeproj/project.pbxproj']);
    assert.equal(files['custom.h'], '#define CUSTOM 1');
    assert.throws(() => buildXcodeProjectFiles({
        cSource: source, customHeaders: [{filename: 'one/shared.h'}, {filename: 'two/shared.h'}]
    }), /Duplicate Xcode header filename/);
});

test('Xcode export applies deployment target, architecture, and unsigned CLI defaults', () => {
    assert.ok(XCODE_DEPLOYMENT_TARGETS.includes('14.0'));
    assert.equal(XCODE_ARCHITECTURES.universal, 'arm64 x86_64');
    const files = buildXcodeProjectFiles({appName: 'Targets', cSource: source, deploymentTarget: '14.0', architecture: 'x86_64'});
    const pbx = files['Targets.xcodeproj/project.pbxproj'];
    assert.equal((pbx.match(/MACOSX_DEPLOYMENT_TARGET = 14\.0;/g) || []).length, 2);
    assert.equal((pbx.match(/ARCHS = "x86_64";/g) || []).length, 2);
    assert.equal((pbx.match(/CODE_SIGNING_ALLOWED = NO;/g) || []).length, 2);
    assert.equal((pbx.match(/SUPPORTED_PLATFORMS = macosx;/g) || []).length, 2);
    assert.ok(pbx.includes('product-type.tool'));
    const fallback = buildXcodeProjectFiles({appName: 'Fallback', cSource: source, deploymentTarget: '13.3; malicious = YES', architecture: 'ppc'})['Fallback.xcodeproj/project.pbxproj'];
    assert.equal((fallback.match(/MACOSX_DEPLOYMENT_TARGET = 13\.0;/g) || []).length, 2);
    assert.ok(fallback.includes('ARCHS = "arm64 x86_64";'));
    assert.ok(IOS_DEPLOYMENT_TARGETS.includes('17.0'));
});

test('generated portable C renderer compiles and rasterizes a registered RGBA sprite on the host', t => {
    const compiler = spawnSync('cc', ['--version'], {encoding: 'utf8'});
    if (compiler.error || compiler.status !== 0) return t.skip('Host C compiler (cc) unavailable');
    const files = buildXcodeProjectFiles({appName: 'Smoke', cSource: source});
    const dir = mkdtempSync(path.join(tmpdir(), 'cinder-native-renderer-'));
    try {
        writeFileSync(path.join(dir, 'CinderGL.h'), files['CinderGL.h']);
        writeFileSync(path.join(dir, 'CinderGLNative.c'), files['CinderGLNative.c']);
        writeFileSync(path.join(dir, 'smoke.c'), `#include "CinderGL.h"\n#include <stdint.h>\nint main(void) {\n uint8_t pixels[8 * 8 * 4] = {0};\n const uint8_t red[16] = {255,0,0,255, 255,0,0,255, 255,0,0,255, 255,0,0,255};\n int w=0,h=0,stride=0;\n CinderGL_Init();\n if (!CinderGL_SetFramebuffer(pixels, sizeof(pixels), 8, 8, 32)) return 1;\n if (!CinderGL_RegisterSpriteTexture("Sprite1", 1, 2, 2, red, 8)) return 2;\n CinderGL_DrawSprite("Sprite1", 0, 0, 100);\n const uint8_t *frame = CinderGL_GetFramebuffer(&w,&h,&stride);\n if (!frame || w != 8 || h != 8 || stride != 32) return 3;\n if (frame[4 * stride + 4 * 4] < 200 || frame[4 * stride + 4 * 4 + 1] > 20) return 4;\n CinderGL_SetSpriteVisible("Sprite1", 0);\n if (CinderGL_GetFramebuffer(&w,&h,&stride)[4 * stride + 4 * 4] != 255) return 5;\n return 0;\n}\n`);
        const result = spawnSync('cc', ['-std=c99', '-Wall', '-Wextra', '-Werror', path.join(dir, 'CinderGLNative.c'), path.join(dir, 'smoke.c'), '-I', dir, '-lm', '-o', path.join(dir, 'smoke')], {encoding: 'utf8'});
        assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
        const run = spawnSync(path.join(dir, 'smoke'), [], {encoding: 'utf8'});
        assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
    } finally {
        rmSync(dir, {recursive: true, force: true});
    }
});

test('Xcode export produces a downloadable ZIP Blob', async () => {
    const archive = await createXcodeProjectArchive({appName: 'Demo', cSource: source, language: 'objc'});
    assert.equal(typeof archive.size, 'number');
    assert.ok(archive.size > 100);
});
