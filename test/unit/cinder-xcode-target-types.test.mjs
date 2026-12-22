import assert from 'node:assert/strict';
import test from 'node:test';
import {buildXcodeProjectFiles, XCODE_TARGET_TYPES} from '../../src/lib/cinder-xcode-export.js';
import {XCODE_SPECIAL_TARGET_TYPES} from '../../src/lib/cinder-xcode-special-templates.js';

const source = '#include "CinderGL.h"\nint main(void) { CinderGL_Init(); return 0; }\n';
const filesFor = (targetType, extra = {}) => buildXcodeProjectFiles({
    appName: 'Target Types', productName: 'CinderKit', cSource: source, targetType, ...extra
});
const project = files => files['CinderKit.xcodeproj/project.pbxproj'];

test('the explicit target-type API lists supported target forms and keeps the CLI default', () => {
    assert.deepEqual(XCODE_TARGET_TYPES.slice(0, 4), ['macos-cli', 'ios-app', 'ios-library', 'macos-framework']);
    assert.deepEqual(XCODE_TARGET_TYPES.slice(4), XCODE_SPECIAL_TARGET_TYPES);
    const implicit = buildXcodeProjectFiles({appName: 'CinderKit', cSource: source});
    const explicit = filesFor('macos-cli');
    for (const files of [implicit, explicit]) {
        const pbx = project(files);
        assert.match(pbx, /com\.apple\.product-type\.tool/);
        assert.match(pbx, /explicitFileType = "compiled\.mach-o\.executable"/);
        assert.match(pbx, /path = "CinderKit"/);
        assert.match(pbx, /SDKROOT = macosx/);
        assert.match(pbx, /SUPPORTED_PLATFORMS = macosx/);
        assert.match(files['README_XCODE.md'], /macOS command-line tool/);
        assert.match(files['main.c'], /int main\(void\)/);
    }
    assert.match(filesFor('macos-cli')['README_XCODE.md'], /Target type: macos-cli/);
    for (const targetType of XCODE_SPECIAL_TARGET_TYPES) {
        const special = buildXcodeProjectFiles({appName: 'CinderKit', productName: 'CinderKit', targetType});
        assert.ok(special['CinderKit.xcodeproj/project.pbxproj'], `${targetType} routes through the normal export API`);
    }
    assert.throws(() => filesFor('watchos-widget'), /Unsupported Xcode target type/);
});

test('iOS app target retains its SwiftUI shell and produces an iOS application bundle', () => {
    const files = filesFor('ios-app');
    const pbx = project(files);
    assert.match(pbx, /com\.apple\.product-type\.application/);
    assert.match(pbx, /explicitFileType = "wrapper\.application"/);
    assert.match(pbx, /path = "CinderKit\.app"/);
    assert.match(pbx, /SDKROOT = iphoneos/);
    assert.match(pbx, /SUPPORTED_PLATFORMS = "iphoneos iphonesimulator"/);
    assert.match(pbx, /ARCHS = arm64/);
    assert.match(pbx, /TARGETED_DEVICE_FAMILY = "1,2"/);
    assert.match(files['CinderSwiftUIApp.swift'], /@main struct CinderGeneratedApp/);
    assert.match(files['CinderSwiftUIApp.swift'], /CinderGL_GetFramebuffer/);
    assert.match(files['CinderGenerated.c'], /int cinder_main\(void\)/);
    assert.equal(files['CinderGL-Bridging-Header.h'], '#include "CinderGL.h"\n');
    assert.match(files['README_XCODE.md'], /iOS application \(SwiftUI\)/);

    const legacyAlias = buildXcodeProjectFiles({appName: 'CinderKit', platform: 'ios', cSource: source});
    assert.match(project(legacyAlias), /com\.apple\.product-type\.application/);
    assert.ok(legacyAlias['CinderSwiftUIApp.swift']);
});

test('iOS library is a static archive with public Cinder headers and no process main symbol', () => {
    const files = filesFor('ios-library', {iosDeploymentTarget: '17.0', customHeaders: [{filename: 'extra.h', content: '#define EXTRA 1'}]});
    const pbx = project(files);
    assert.match(pbx, /com\.apple\.product-type\.library\.static/);
    assert.match(pbx, /explicitFileType = "archive\.ar"/);
    assert.match(pbx, /path = "libCinderKit\.a"/);
    assert.match(pbx, /MACH_O_TYPE = staticlib/);
    assert.match(pbx, /SDKROOT = iphoneos/);
    assert.match(pbx, /SUPPORTED_PLATFORMS = "iphoneos iphonesimulator"/);
    assert.match(pbx, /IPHONEOS_DEPLOYMENT_TARGET = 17\.0/);
    assert.match(pbx, /ARCHS = "\$\(ARCHS_STANDARD\)"/);
    assert.match(pbx, /isa = PBXHeadersBuildPhase/);
    assert.match(pbx, /ATTRIBUTES = \(Public,\)/);
    assert.match(pbx, /path = CinderGL\.h/);
    assert.match(pbx, /path = CinderLibrary\.h/);
    assert.match(pbx, /CinderGLNative\.c/);
    assert.match(files['CinderLibrary.h'], /#include "CinderGL\.h"/);
    assert.match(files['CinderLibrary.h'], /int cinder_main\(void\);/);
    assert.match(files['CinderGenerated.c'], /int cinder_main\(void\)/);
    assert.doesNotMatch(files['CinderGenerated.c'], /\bint\s+main\s*\(/);
    assert.equal(files['extra.h'], '#define EXTRA 1');
    assert.match(files['README_XCODE.md'], /Product: libCinderKit\.a/);
    assert.throws(() => filesFor('ios-library', {customHeaders: [{filename: 'nested/CinderLibrary.h'}]}), /Duplicate Xcode header filename/);
});

test('macOS framework target exports public headers in a framework product and renames generated entrypoint', () => {
    const files = filesFor('macos-framework', {deploymentTarget: '14.0', architecture: 'universal'});
    const pbx = project(files);
    assert.match(pbx, /com\.apple\.product-type\.framework/);
    assert.match(pbx, /explicitFileType = "wrapper\.framework"/);
    assert.match(pbx, /path = "CinderKit\.framework"/);
    assert.match(pbx, /SDKROOT = macosx/);
    assert.match(pbx, /SUPPORTED_PLATFORMS = macosx/);
    assert.match(pbx, /MACOSX_DEPLOYMENT_TARGET = 14\.0/);
    assert.match(pbx, /ARCHS = "arm64 x86_64"/);
    assert.match(pbx, /DEFINES_MODULE = YES/);
    assert.match(pbx, /MACH_O_TYPE = mh_dylib/);
    assert.match(pbx, /PRODUCT_BUNDLE_IDENTIFIER = com\.cinder\.cinderkit/);
    assert.match(pbx, /DYLIB_INSTALL_NAME_BASE = "@rpath"/);
    assert.match(pbx, /isa = PBXHeadersBuildPhase/);
    assert.match(pbx, /ATTRIBUTES = \(Public,\)/);
    assert.match(pbx, /path = CinderGL\.h/);
    assert.match(pbx, /path = CinderLibrary\.h/);
    assert.match(files['CinderGenerated.c'], /int cinder_main\(void\)/);
    assert.doesNotMatch(files['CinderGenerated.c'], /\bint\s+main\s*\(/);
    assert.match(files['README_XCODE.md'], /macOS framework/);
    assert.match(files['README_XCODE.md'], /Product: CinderKit\.framework/);
});
