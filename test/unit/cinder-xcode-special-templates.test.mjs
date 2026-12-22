import assert from 'node:assert/strict';
import test from 'node:test';
import {nativeRenderer} from '../../src/lib/cinder-native-renderer.js';
import {buildXcodeSpecialTemplateFiles, XCODE_SPECIAL_TARGET_TYPES} from '../../src/lib/cinder-xcode-special-templates.js';

const templates = {
    'ios-app-clip': {targets: 2, products: ['com.apple.product-type.application', 'com.apple.product-type.application.on-demand-install-capable'], dependency: true, copy: true},
    'ios-widget': {targets: 2, products: ['com.apple.product-type.application', 'com.apple.product-type.app-extension'], dependency: true, copy: true},
    'ios-messages': {targets: 2, products: ['com.apple.product-type.application', 'com.apple.product-type.app-extension'], dependency: true, copy: true},
    'ios-game': {targets: 1, products: ['com.apple.product-type.application']},
    'ios-ar': {targets: 1, products: ['com.apple.product-type.application']},
    'ios-document': {targets: 1, products: ['com.apple.product-type.application']},
    'ios-unit-tests': {targets: 2, products: ['com.apple.product-type.application', 'com.apple.product-type.bundle.unit-test'], dependency: true},
    'macos-unit-tests': {targets: 2, products: ['com.apple.product-type.application', 'com.apple.product-type.bundle.unit-test'], dependency: true}
};
const make = (targetType, extra = {}) => buildXcodeSpecialTemplateFiles({appName: 'Demo', productName: 'Cinder Demo', bundleIdentifier: 'org.example.Cinder Demo!', targetType, ...extra});
const project = files => files['Cinder_Demo.xcodeproj/project.pbxproj'];
const objectIds = pbx => Array.from(pbx.matchAll(/^\s*([A-Z0-9]{24}) = \{/gm), match => match[1]);
const nativeTargets = pbx => Array.from(pbx.matchAll(/^\s*[A-Z0-9]{24} = \{isa = PBXNativeTarget;([^\n]*)/gm), match => match[1]);

const assertStructuralIntegrity = files => {
    const pbx = project(files);
    assert.ok(pbx, 'project.pbxproj is present beneath the sanitized project directory');
    const ids = objectIds(pbx);
    assert.ok(ids.length > 0);
    assert.equal(new Set(ids).size, ids.length, 'object identifiers are unique');
    const known = new Set(ids);
    for (const [, reference] of pbx.matchAll(/\b([A-Z0-9]{24})\b/g)) assert.ok(known.has(reference), `referenced PBX ID ${reference} resolves`);
    assert.match(pbx, /rootObject = [A-Z0-9]{24}/);
    assert.match(pbx, /isa = PBXProject;/);
    assert.match(pbx, /isa = XCConfigurationList;/);
    assert.match(pbx, /buildConfigurations = \([^)]*\);/);

    const targets = nativeTargets(pbx);
    for (const target of targets) {
        assert.match(target, /buildConfigurationList = [A-Z0-9]{24}/);
        assert.match(target, /buildPhases = \([^)]*[A-Z0-9]{24}[^)]*\)/);
        assert.match(target, /productReference = [A-Z0-9]{24}/);
        assert.match(target, /productType = "com\.apple\.product-type\./);
    }
    const fileRefs = Array.from(pbx.matchAll(/= \{isa = PBXFileReference;([^\n]*)/g), match => match[1]);
    for (const ref of fileRefs) {
        const sourceTree = ref.match(/sourceTree = ([^;]+);/)?.[1];
        const filePath = ref.match(/path = "([^"]+)";/)?.[1];
        if (sourceTree === '"<group>"' && filePath) assert.ok(Object.hasOwn(files, filePath), `referenced project file ${filePath} exists in the files map`);
    }
    assert.ok(files['README_XCODE.md']);
    assert.ok(files['Cinder_Demo.xcodeproj/xcshareddata/xcschemes/Cinder_Demo.xcscheme'] || files['Cinder_Demo.xcodeproj/xcshareddata/xcschemes/Cinder_DemoHost.xcscheme']);
    return {pbx, targets};
};

test('declares only the eight implemented special multi-target templates', () => {
    assert.deepEqual(XCODE_SPECIAL_TARGET_TYPES, Object.keys(templates));
    for (const type of XCODE_SPECIAL_TARGET_TYPES) assert.ok(make(type));
    assert.throws(() => make('watchos-widget'), /Unsupported Xcode special target type/);
});

test('each special project is structurally complete, internally referenced, and product-consistent', () => {
    for (const [type, spec] of Object.entries(templates)) {
        const files = make(type);
        const {pbx, targets} = assertStructuralIntegrity(files);
        assert.equal(targets.length, spec.targets, `${type} target count`);
        for (const productType of spec.products) assert.ok(pbx.includes(`productType = "${productType}"`), `${type} includes ${productType}`);
        assert.match(pbx, /isa = PBXBuildFile;/);
        assert.match(pbx, /isa = PBXSourcesBuildPhase;/);
        assert.match(pbx, /isa = PBXFrameworksBuildPhase;/);
        assert.match(pbx, /isa = XCBuildConfiguration;[\s\S]*name = Debug/);
        assert.match(pbx, /name = Release/);
        assert.ok(files['Cinder_Demo.xcodeproj/project.pbxproj']);
        assert.match(files['README_XCODE.md'], new RegExp(`Special target type: ${type}`));
        assert.match(files['README_XCODE.md'], /structural unit-test coverage only/);
        assert.match(files['README_XCODE.md'], /Xcode build.*has not been performed/);
        if (spec.dependency) {
            assert.match(pbx, /isa = PBXTargetDependency;/);
            assert.match(pbx, /isa = PBXContainerItemProxy;/);
            assert.match(pbx, /remoteGlobalIDString = [A-Z0-9]{24}/);
        }
        if (spec.copy) {
            assert.match(pbx, /isa = PBXCopyFilesBuildPhase;/);
            assert.match(pbx, /isa = PBXBuildFile; fileRef = [A-Z0-9]{24}; settings = \{ATTRIBUTES = \(CodeSignOnCopy, RemoveHeadersOnCopy,\);\};/);
            assert.match(pbx, /dstSubfolderSpec = (13|16);/);
        }
    }
});

test('extensions have host-app identities, Info.plists, embedding, and App Clip entitlements', () => {
    const appClip = make('ios-app-clip');
    const clipPbx = project(appClip);
    assert.match(clipPbx, /PRODUCT_BUNDLE_IDENTIFIER = org\.example\.cinder-demo;/);
    assert.match(clipPbx, /PRODUCT_BUNDLE_IDENTIFIER = org\.example\.cinder-demo\.app\.clip/);
    assert.match(clipPbx, /Embed App Clips/);
    assert.match(appClip['Cinder_DemoClip-Info.plist'], /<key>NSAppClip<\/key>/);
    assert.match(appClip['Cinder_DemoClip.entitlements'], /com\.apple\.developer\.on-demand-install-capable/);
    assert.match(appClip['Cinder_DemoHost.entitlements'], /associated-appclip-app-identifiers/);
    assert.match(clipPbx, /CODE_SIGN_ENTITLEMENTS = "Cinder_DemoHost\.entitlements"/);

    const widget = make('ios-widget');
    assert.match(widget['Cinder_DemoWidgetExtension-Info.plist'], /com\.apple\.widgetkit-extension/);
    assert.match(widget['CinderWidget.swift'], /TimelineProvider/);
    assert.match(project(widget), /Embed App Extensions/);

    const messages = make('ios-messages');
    assert.match(messages['Cinder_DemoMessagesExtension-Info.plist'], /com\.apple\.message-payload-provider/);
    assert.match(messages['MessagesViewController.swift'], /MSMessagesAppViewController/);
});

test('Game, AR, and Document are native-renderer-backed iOS applications with meaningful starter code', () => {
    for (const [type, source, marker] of [
        ['ios-game', 'CinderGameApp.swift', 'Cinder Sprite Game'],
        ['ios-ar', 'CinderARApp.swift', 'ARWorldTrackingConfiguration'],
        ['ios-document', 'CinderDocumentApp.swift', 'DocumentGroup']
    ]) {
        const files = make(type);
        const pbx = project(files);
        assert.match(pbx, /com\.apple\.product-type\.application/);
        assert.match(pbx, /CinderGLNative\.c/);
        assert.match(pbx, /CinderGL-Bridging-Header\.h/);
        assert.equal(files['CinderGLNative.c'], nativeRenderer);
        assert.equal(files['CinderGL-Bridging-Header.h'], '#include "CinderGL.h"\n');
        assert.match(files[source], new RegExp(marker));
        assert.match(files[source], /CinderGL_Init/);
        assert.match(files[source], /cinder_main\(\)/);
        assert.match(files['CinderGenerated.c'], /int cinder_main\(void\)/);
        assert.doesNotMatch(files['CinderGenerated.c'], /\bint\s+main\s*\(/);
        assert.match(files['Cinder_Demo.xcodeproj/xcshareddata/xcschemes/Cinder_Demo.xcscheme'], /BlueprintName="Cinder_Demo"/);
        assert.match(files['CinderGL.h'], /CinderGL_GetFramebuffer/);
        if (type === 'ios-ar') assert.match(files['Cinder_Demo-Info.plist'], /NSCameraUsageDescription/);
    }
});

test('unit-test targets are hosted by the generated app and schemes point at testable products', () => {
    for (const type of ['ios-unit-tests', 'macos-unit-tests']) {
        const files = make(type);
        const pbx = project(files);
        assert.match(pbx, /TEST_HOST = "\$\(BUILT_PRODUCTS_DIR\)\/Cinder_DemoHost\.app/);
        assert.match(pbx, /BUNDLE_LOADER = "\$\(TEST_HOST\)"/);
        assert.match(pbx, /isa = PBXTargetDependency;/);
        assert.match(files['Cinder_Demo.xcodeproj/xcshareddata/xcschemes/Cinder_DemoHost.xcscheme'], /TestableReference/);
        assert.match(files['CinderHostTests.swift'], /XCTestCase/);
        if (type === 'macos-unit-tests') assert.match(pbx, /SDKROOT = macosx/);
        else assert.match(pbx, /SDKROOT = iphoneos/);
    }
});

test('names and bundle identifiers are sanitized in paths, target names, and metadata', () => {
    const files = buildXcodeSpecialTemplateFiles({productName: '../Cinder ❄️ Demo', bundleIdentifier: 'Not A.Bundle!!', targetType: 'ios-game'});
    assert.ok(files['Cinder_Demo.xcodeproj/project.pbxproj']);
    assert.match(files['README_XCODE.md'], /Bundle identifier: not-a\.bundle/);
    assert.doesNotMatch(project(files), /\.\.\//);
    assert.doesNotMatch(project(files), /Not A\.Bundle/);
});
