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
    IOS_SWIFT_IMPORTS,
    IOS_UI_FRAMEWORKS,
    XCODE_ARCHITECTURES,
    XCODE_DEPLOYMENT_TARGETS,
    XCODE_LANGUAGE_MODES
} from '../../src/lib/cinder-xcode-export.js';
import {
    CINDER_IOS_UI_MAX_DEPTH,
    CINDER_IOS_UI_MAX_NODES,
    CINDER_IOS_UI_MAX_TEXT_LENGTH,
    DEFAULT_IOS_UI_TREE,
    getIOSUIColorPreview,
    generateSwiftUILayout,
    generateUIKitLayout,
    normalizeIOSUITree,
    parseIOSUIColorValue,
    validateIOSUITree
} from '../../src/lib/cinder-ios-ui-tree.js';

const source = '#include "CinderGL.h"\nint main(void) { CinderGL_Init(); return 0; }\n';
const exportModalSource = readFileSync(new URL('../../src/components/cinder-export-modal/cinder-export-modal.jsx', import.meta.url), 'utf8');
const stageWrapperSource = readFileSync(new URL('../../src/components/stage-wrapper/stage-wrapper.jsx', import.meta.url), 'utf8');
const declarations = text => Array.from(text.matchAll(/\b(?:void|int|const\s+uint8_t\s*\*)\s+(CinderGL_\w+)\s*\(([^;]*)\)\s*;/g), match => [
    match[1], match[2].trim() === 'void' || !match[2].trim() ? 0 : match[2].split(',').length
]).sort(([a], [b]) => a.localeCompare(b));

test('Project Settings selects Xcode targets while the iOS simulator replaces the editor stage', () => {
    assert.match(exportModalSource, /targetType,/);
    assert.match(exportModalSource, /platform: isIOS \? 'ios' : 'macos'/);
    assert.match(exportModalSource, /XCODE_TARGET_TYPES\.map/);
    assert.match(exportModalSource, /IOS_DEPLOYMENT_TARGETS : XCODE_DEPLOYMENT_TARGETS/);
    assert.match(exportModalSource, /config\.type === 'xcode'/);
    assert.match(exportModalSource, /settingsOnly \? <section/);
    assert.doesNotMatch(exportModalSource, /iosPreviewSection|createPreview\(vm\.runtime\)/);
    assert.match(stageWrapperSource, /isIOSSimulator \? \(/);
    assert.match(stageWrapperSource, /<IOSStageSimulator vm=\{vm\} \/>/);
    assert.match(exportModalSource, /cinder\.export\.targetIosApp/);
    assert.match(exportModalSource, /cinder\.export\.targetIosLibrary/);
});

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

test('iOS Swift imports are selectable from an explicit allowlist and deduplicated', () => {
    assert.deepEqual(IOS_SWIFT_IMPORTS, ['Foundation', 'Combine', 'CoreLocation', 'MapKit', 'AVFoundation', 'CoreGraphics', 'CoreData', 'PhotosUI', 'StoreKit', 'UserNotifications', 'WebKit']);
    const files = buildXcodeProjectFiles({
        appName: 'Imports', cSource: source, platform: 'ios',
        extraSwiftImports: ['Foundation', 'MapKit', 'MapKit', 'AVFoundation', 'CoreData', 'UIKit.framework', 'import os']
    });
    const swift = files['CinderSwiftUIApp.swift'];
    assert.match(swift, /^import Foundation$/m);
    assert.doesNotMatch(swift, /^import MapKit$/m);
    assert.doesNotMatch(swift, /^import AVFoundation$/m);
    assert.doesNotMatch(swift, /^import CoreData$/m);
    assert.equal((swift.match(/^import MapKit$/gm) || []).length, 0);
    assert.doesNotMatch(swift, /UIKit\.framework|import os/);
    assert.match(swift, /^import Foundation$/m);
    assert.match(swift, /^import UIKit$/m);
});



test('Swift import block markers are moved into the Xcode app shell only for modules used by that shell', () => {
    const files = buildXcodeProjectFiles({
        appName: 'Imports', platform: 'ios', language: 'swift',
        cSource: '/* CINDER_SWIFT_IMPORT:SwiftUI */\n/* CINDER_SWIFT_IMPORT:MapKit */\nint main(void) { return 0; }'
    });
    const app = files['CinderSwiftUIApp.swift'];
    assert.match(app, /^import SwiftUI$/m);
    assert.doesNotMatch(app, /^import MapKit$/m);
    assert.doesNotMatch(files['CinderGenerated.c'], /CINDER_SWIFT_IMPORT/);
});

test('iOS UI-tree normalization strips invalid leaf children and repairs malformed nodes safely', () => {
    assert.equal(DEFAULT_IOS_UI_TREE.type, 'vstack');
    const normalized = normalizeIOSUITree({
        id: 'root', type: 'vstack', arbitrarySwift: 'import Foundation',
        children: [
            {id: 'label', type: 'text', text: 'Safe', children: [{id: 'bad-child', type: 'stage'}]},
            {id: 'bad-type', type: 'rawSwift', code: 'fatalError()'},
            {id: 'button', type: 'button', text: 42},
            {id: 'nested', type: 'hstack', children: 'not-an-array'}
        ]
    });
    assert.deepEqual(normalized, {
        id: 'root', type: 'vstack', children: [
            {id: 'label', type: 'text', text: 'Safe'},
            {id: 'button', type: 'button', text: ''},
            {id: 'nested', type: 'hstack', children: []}
        ]
    });
    assert.equal(validateIOSUITree(normalized).valid, true);
    assert.equal(validateIOSUITree({id: 'root', type: 'vstack', children: [{id: 'leaf', type: 'text', text: 'x', children: []}]}).valid, false);
    const duplicatedStages = {id: 'root', type: 'vstack', children: [
        {id: 'stage-one', type: 'stage'}, {id: 'stage-two', type: 'stage'}
    ]};
    assert.equal(validateIOSUITree(duplicatedStages).valid, false);
    assert.deepEqual(normalizeIOSUITree(duplicatedStages).children, [{id: 'stage-one', type: 'stage'}]);
    const wrapped = normalizeIOSUITree({id: 'row', type: 'hstack', children: [{id: 'row-text', type: 'text', text: 'Wrapped'}]});
    assert.equal(wrapped.type, 'vstack');
    assert.equal(wrapped.children[0].id, 'row');
    assert.equal(normalizeIOSUITree({id: 'root', type: 'unknown'}).type, 'vstack');
});

test('iOS UI-tree normalization enforces size limits and keeps safe stable IDs', () => {
    const overLimit = {id: 'root', type: 'vstack', children: Array.from({length: CINDER_IOS_UI_MAX_NODES + 20}, (_, index) => ({id: `item-${index}`, type: 'stage'}))};
    const normalized = normalizeIOSUITree(overLimit);
    const count = node => 1 + (node.children || []).reduce((total, child) => total + count(child), 0);
    assert.ok(count(normalized) <= CINDER_IOS_UI_MAX_NODES);
    assert.equal(validateIOSUITree(overLimit).valid, false);
    assert.equal(normalized.children[0].id, 'item-0');

    let tooDeep = {id: 'text', type: 'text', text: 'leaf'};
    for (let depth = CINDER_IOS_UI_MAX_DEPTH; depth > 1; depth -= 1) tooDeep = {id: `stack-${depth}`, type: 'vstack', children: [tooDeep]};
    const depthResult = normalizeIOSUITree({id: 'root', type: 'vstack', children: [tooDeep]});
    assert.equal(validateIOSUITree(depthResult).valid, true);
    assert.equal(validateIOSUITree({id: 'root', type: 'vstack', children: [tooDeep]}).valid, false);
    assert.ok(Array.from(JSON.stringify(depthResult).matchAll(/"type":"/g)).length <= CINDER_IOS_UI_MAX_DEPTH);

    const longText = `🙂${'x'.repeat(CINDER_IOS_UI_MAX_TEXT_LENGTH)}`;
    const safeText = normalizeIOSUITree({id: 'root', type: 'vstack', children: [{id: 'text', type: 'text', text: longText}]}).children[0].text;
    assert.equal(Array.from(safeText).length, CINDER_IOS_UI_MAX_TEXT_LENGTH);
    assert.equal(Array.from(safeText)[0], '🙂');
});

test('nested iOS UI-tree stacks and leaf nodes generate SwiftUI and UIKit layout source', () => {
    const uiTree = {
        id: 'root', type: 'vstack', children: [
            {id: 'row', type: 'hstack', children: [
                {id: 'hello', type: 'text', text: 'Hello'},
                {id: 'action', type: 'button', text: 'Run'},
                {id: 'gap', type: 'spacer'}
            ]},
            {id: 'stage', type: 'stage'}
        ]
    };
    const swiftUI = generateSwiftUILayout(uiTree);
    const uiKit = generateUIKitLayout(uiTree);
    assert.match(swiftUI, /VStack\(/);
    assert.match(swiftUI, /HStack\(/);
    assert.match(swiftUI, /Text\("Hello"\)/);
    assert.match(swiftUI, /Button\("Run"/);
    assert.match(swiftUI, /Spacer\(minLength: 12\)/);
    assert.match(swiftUI, /TimelineView/);
    assert.match(uiKit, /UIStackView\(\)/);
    assert.match(uiKit, /\.axis = \.horizontal/);
    assert.match(uiKit, /UILabel\(\)/);
    assert.match(uiKit, /UIButton\(type: \.system\)/);
    assert.match(uiKit, /UIImageView\(\)/);
    const swiftFiles = buildXcodeProjectFiles({appName: 'Tree', cSource: source, platform: 'ios', uiTree});
    assert.match(swiftFiles['CinderSwiftUIApp.swift'], /Button\("Run"/);
    const uiKitFiles = buildXcodeProjectFiles({appName: 'Tree', cSource: source, platform: 'ios', iosUIFramework: 'uikit', uiTree});
    assert.match(uiKitFiles['CinderUIKitApp.swift'], /UIButton\(type: \.system\)/);
});

test('iOS UI-tree text is emitted only as escaped Swift string literals', () => {
    const dangerousText = 'Quote: " slash: \\ newline:\n interpolation: \\(fatalError())';
    const uiTree = {id: 'root', type: 'vstack', children: [{id: 'text', type: 'text', text: dangerousText}]};
    const swiftUI = generateSwiftUILayout(uiTree);
    assert.ok(swiftUI.includes('Quote: \\"'));
    assert.ok(swiftUI.includes('slash: \\\\'));
    assert.ok(swiftUI.includes('newline:\\n'));
    assert.ok(swiftUI.includes('interpolation: \\\\(fatalError())'));
    assert.doesNotMatch(swiftUI, /newline:\n interpolation:/);
    const uiKit = generateUIKitLayout(uiTree);
    assert.ok(uiKit.includes('text = "Quote: \\"'));
    assert.doesNotMatch(uiKit, /fatalError\(\);/);
});

test('expanded iOS controls normalize and generate matching SwiftUI and UIKit source', () => {
    const tree = normalizeIOSUITree({id: 'root', type: 'vstack', children: [
        {id: 'input', type: 'textfield', text: 'Name'},
        {id: 'toggle', type: 'toggle', text: 'Enabled'},
        {id: 'image', type: 'image', systemName: 'star.fill'},
        {id: 'divider', type: 'divider'}
    ]});
    assert.equal(validateIOSUITree(tree).valid, true);
    const swiftUI = generateSwiftUILayout(tree);
    const uiKit = generateUIKitLayout(tree);
    assert.match(swiftUI, /TextField\("Name"/);
    assert.match(swiftUI, /Toggle\("Enabled"/);
    assert.match(swiftUI, /Image\(systemName: "star.fill"\)/);
    assert.match(swiftUI, /Divider\(\)/);
    assert.match(uiKit, /UITextField\(\)/);
    assert.match(uiKit, /UISwitch\(\)/);
    assert.match(uiKit, /UIImage\(systemName: "star.fill"\)/);
    assert.match(uiKit, /\.backgroundColor = \.separator/);
    assert.equal(validateIOSUITree({id: 'root', type: 'vstack', children: [{id: 'bad-image', type: 'image', systemName: 'star(); import Foundation'}]}).valid, false);
});

test('iOS foreground color paths are allowlisted, previewable, and mapped into SwiftUI/UIKit safely', () => {
    const uiTree = {id: 'root', type: 'vstack', children: [
        {id: 'label', type: 'text', text: 'Safe', foregroundColor: 'Color.red'},
        {id: 'button', type: 'button', text: 'Run', foregroundColor: 'UIColor.systemBlue'}
    ]};
    assert.equal(validateIOSUITree(uiTree).valid, true);
    assert.equal(parseIOSUIColorValue('Color.red').uiKit, 'UIColor.systemRed');
    assert.equal(getIOSUIColorPreview('Color.red'), '#ff453a');
    assert.match(generateSwiftUILayout(uiTree), /foregroundStyle\(Color\.red\)/);
    assert.match(generateSwiftUILayout(uiTree), /\.tint\(Color\(uiColor: UIColor\.systemBlue\)\)/);
    assert.match(generateUIKitLayout(uiTree), /\.textColor = UIColor\.systemRed/);
    assert.match(generateUIKitLayout(uiTree), /\.setTitleColor\(UIColor\.systemBlue, for: \.normal\)/);

    const unsafeTree = {id: 'root', type: 'vstack', children: [
        {id: 'unsafe', type: 'text', text: 'No injection', foregroundColor: 'Color.red.opacity(0.5); fatalError()'}
    ]};
    assert.equal(validateIOSUITree(unsafeTree).valid, false);
    assert.equal(normalizeIOSUITree(unsafeTree).children[0].foregroundColor, undefined);
    assert.doesNotMatch(generateSwiftUILayout(unsafeTree), /opacity|fatalError/);
    assert.equal(parseIOSUIColorValue('Color.unknown').valid, false);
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

const assertObjectiveCSourceInBuildPhase = (project, filename) => {
    const escaped = filename.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const ref = project.match(new RegExp(`([A-Z0-9]{24}) = \\{isa = PBXFileReference; lastKnownFileType = sourcecode\\.c\\.objc; path = "${escaped}"`));
    assert.ok(ref, `missing Objective-C file reference for ${filename}`);
    const build = project.match(new RegExp(`([A-Z0-9]{24}) = \\{isa = PBXBuildFile; fileRef = ${ref[1]};`));
    assert.ok(build, `missing PBXBuildFile for ${filename}`);
    const sourcePhases = [...project.matchAll(/[A-Z0-9]{24} = \{isa = PBXSourcesBuildPhase;[^}]*\}/g)];
    assert.ok(sourcePhases.some(phase => phase[0].includes(build[1])), `${filename} build file is not in a sources phase`);
};

test('Objective-C .m managed files are exported and registered as source build files', () => {
    const customSource = {filename: 'nested/Helpers.m', content: '#import <Foundation/Foundation.h>\nvoid helper(void) {}\n'};
    const files = buildXcodeProjectFiles({
        appName: 'ObjC', language: 'objc', platform: 'ios', cSource: source,
        customHeaders: [customSource]
    });
    const project = files['ObjC.xcodeproj/project.pbxproj'];
    assert.equal(files['Helpers.m'], customSource.content);
    assertObjectiveCSourceInBuildPhase(project, 'Helpers.m');
    assert.throws(() => buildXcodeProjectFiles({
        language: 'c', customHeaders: [customSource]
    }), /require Objective-C language/);
    assert.throws(() => buildXcodeProjectFiles({
        language: 'objc', customHeaders: [{filename: 'one/Helper.m'}, {filename: 'two/helper.M'}]
    }), /Duplicate Xcode source filename/);
});

test('Objective-C .m managed files are registered in native special-template targets', () => {
    const customSource = {filename: 'CustomLogic.m', content: '@implementation CustomLogic\n@end\n'};
    const files = buildXcodeProjectFiles({
        appName: 'Game', language: 'objc', targetType: 'ios-game',
        customHeaders: [customSource]
    });
    assert.equal(files['CustomLogic.m'], customSource.content);
    const project = files['Game.xcodeproj/project.pbxproj'];
    assertObjectiveCSourceInBuildPhase(project, 'CustomLogic.m');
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
