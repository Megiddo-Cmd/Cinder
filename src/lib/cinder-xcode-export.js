import JSZip from '@turbowarp/jszip';

export const XCODE_LANGUAGE_MODES = Object.freeze({
    c: {label: 'C', extension: 'c', fileType: 'sourcecode.c.c'},
    cpp: {label: 'C++', extension: 'cpp', fileType: 'sourcecode.cpp.cpp'},
    objc: {label: 'Objective-C', extension: 'm', fileType: 'sourcecode.c.objc'},
    swift: {label: 'Swift', extension: 'swift', fileType: 'sourcecode.swift'}
});
export const XCODE_DEPLOYMENT_TARGETS = Object.freeze(['12.0', '13.0', '14.0', '15.0', '26.0']);
export const IOS_DEPLOYMENT_TARGETS = Object.freeze(['16.0', '17.0', '18.0', '26.0']);
export const XCODE_ARCHITECTURES = Object.freeze({
    arm64: 'arm64',
    x86_64: 'x86_64',
    universal: 'arm64 x86_64'
});

const cleanName = value => String(value || 'CinderProject')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9_-]+/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '')
    .slice(0, 70) || 'CinderProject';
const safeHeaderName = value => {
    const name = String(value || '').replace(/\\/g, '/').split('/').pop();
    if (!/^[A-Za-z0-9_.-]+\.h(?:pp)?$/i.test(name) || name === '.' || name === '..') {
        throw new Error(`Unsafe custom header filename: ${value}`);
    }
    return name;
};
const safeBundleIdentifier = (value, name) => {
    const candidate = String(value || `com.cinder.${name.toLowerCase().replace(/[^a-z0-9-]+/g, '-')}`);
    return /^[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(candidate) ? candidate : `com.cinder.${name.toLowerCase()}`;
};

const nativeHeader = `#ifndef CINDERGL_H\n#define CINDERGL_H\n#ifdef __cplusplus\nextern "C" {\n#endif\n#define CINDERGL_BACKEND_CANVAS2D 0\n#define CINDERGL_BACKEND_OPENGL 1\n#define CINDERGL_BACKEND_VULKAN 2\n#define CINDERGL_ROTATION_ALL_AROUND 0\n#define CINDERGL_ROTATION_LEFT_RIGHT 1\n#define CINDERGL_ROTATION_NONE 2\n#define CINDERGL_EFFECT_COLOR 0\n#define CINDERGL_EFFECT_GHOST 1\n#define CINDERGL_EFFECT_BRIGHTNESS 2\nvoid CinderGL_Init(void);\nvoid CinderGL_SetBackend(int backend);\nvoid CinderGL_DrawSprite(const char*, int, int, int);\nvoid CinderGL_SetSpritePosition(const char*, int, int);\nvoid CinderGL_MoveSprite(const char*, int);\nvoid CinderGL_SetSpriteX(const char*, int);\nvoid CinderGL_SetSpriteY(const char*, int);\nvoid CinderGL_ChangeSpriteX(const char*, int);\nvoid CinderGL_ChangeSpriteY(const char*, int);\nvoid CinderGL_SetSpriteDirection(const char*, int);\nvoid CinderGL_TurnSprite(const char*, int);\nvoid CinderGL_SetSpriteRotationStyle(const char*, int);\nvoid CinderGL_SetSpriteCostume(const char*, int);\nvoid CinderGL_NextSpriteCostume(const char*);\nvoid CinderGL_PreviousSpriteCostume(const char*);\nvoid CinderGL_SetSpriteVisible(const char*, int);\nvoid CinderGL_SetSpriteSize(const char*, int);\nvoid CinderGL_ChangeSpriteSize(const char*, int);\nvoid CinderGL_SetSpriteEffect(const char*, int, int);\nvoid CinderGL_ClearSpriteEffects(const char*);\nvoid CinderGL_BringSpriteToFront(const char*);\nvoid CinderGL_SendSpriteToBack(const char*);\nvoid CinderGL_SetBackdrop(int);\nvoid CinderGL_SetBackdropByName(const char*);\nvoid CinderGL_NextBackdrop(void);\nvoid CinderGL_PreviousBackdrop(void);\n#ifdef __cplusplus\n}\n#endif\n#endif\n`;
const nativeStub = `#include "CinderGL.h"\n#include <stdio.h>\nstatic void unavailable(void) { static int warned = 0; if (!warned) { fprintf(stderr, "CinderGL native renderer is not included in this export yet; graphics calls are no-ops.\\n"); warned = 1; } }\n#define NOOP0(name) void name(void) { unavailable(); }\n#define NAME(name) void name(const char* s) { (void)s; unavailable(); }\n#define NAME_INT(name) void name(const char* s, int x) { (void)s; (void)x; unavailable(); }\nNOOP0(CinderGL_Init)\nvoid CinderGL_SetBackend(int backend) { (void)backend; unavailable(); }\nvoid CinderGL_DrawSprite(const char* s, int x, int y, int z) { (void)s; (void)x; (void)y; (void)z; unavailable(); }\nvoid CinderGL_SetSpritePosition(const char* s, int x, int y) { (void)s; (void)x; (void)y; unavailable(); }\nNAME_INT(CinderGL_MoveSprite)\nNAME_INT(CinderGL_SetSpriteX)\nNAME_INT(CinderGL_SetSpriteY)\nNAME_INT(CinderGL_ChangeSpriteX)\nNAME_INT(CinderGL_ChangeSpriteY)\nNAME_INT(CinderGL_SetSpriteDirection)\nNAME_INT(CinderGL_TurnSprite)\nNAME_INT(CinderGL_SetSpriteRotationStyle)\nNAME_INT(CinderGL_SetSpriteCostume)\nNAME(CinderGL_NextSpriteCostume)\nNAME(CinderGL_PreviousSpriteCostume)\nvoid CinderGL_SetSpriteVisible(const char* s, int v) { (void)s; (void)v; unavailable(); }\nNAME_INT(CinderGL_SetSpriteSize)\nNAME_INT(CinderGL_ChangeSpriteSize)\nvoid CinderGL_SetSpriteEffect(const char* s, int e, int v) { (void)s; (void)e; (void)v; unavailable(); }\nNAME(CinderGL_ClearSpriteEffects)\nNAME(CinderGL_BringSpriteToFront)\nNAME(CinderGL_SendSpriteToBack)\nvoid CinderGL_SetBackdrop(int n) { (void)n; unavailable(); }\nNAME(CinderGL_SetBackdropByName)\nNOOP0(CinderGL_NextBackdrop)\nNOOP0(CinderGL_PreviousBackdrop)\n`;

const iosAppSource = productName => `import SwiftUI\n@_silgen_name("cinder_main") private func cinder_main()\n@main struct CinderGeneratedApp: App {\n    var body: some Scene { WindowGroup { CinderStageView().onAppear { cinder_main() } } }\n}\nstruct CinderStageView: View {\n    var body: some View { VStack(spacing: 12) { Text("${productName}").font(.title2.bold()); ZStack { Color(red: 0.94, green: 0.95, blue: 0.98); Text("Cinder stage preview").foregroundColor(.secondary) }.aspectRatio(9.0 / 19.5, contentMode: .fit).clipShape(RoundedRectangle(cornerRadius: 20)); Text("Lightweight UI shell · native graphics renderer not included").font(.footnote).foregroundColor(.secondary) }.padding() }\n}\n`;
const pbxproj = ({name, mainFile, language, swiftSource = false, platform = 'macos', bundleIdentifier = ''}) => {
    const ids = {main: 'A10000000000000000000001', stub: 'A10000000000000000000002', product: 'A10000000000000000000003', mainBuild: 'A10000000000000000000004', stubBuild: 'A10000000000000000000005', sources: 'A10000000000000000000006', root: 'A10000000000000000000007', products: 'A10000000000000000000008', target: 'A10000000000000000000009', project: 'A1000000000000000000000A', projectConfigs: 'A1000000000000000000000B', targetConfigs: 'A1000000000000000000000C', projectDebug: 'A1000000000000000000000D', projectRelease: 'A1000000000000000000000E', targetDebug: 'A1000000000000000000000F', targetRelease: 'A10000000000000000000010', swift: 'A10000000000000000000011', swiftBuild: 'A10000000000000000000012'};
    const isIOS = platform === 'ios';
    const hasSwift = swiftSource || isIOS;
    const sourceKind = language === 'cpp' ? 'sourcecode.cpp.cpp' : language === 'objc' ? 'sourcecode.c.objc' : 'sourcecode.c.c';
    const swiftEntries = hasSwift ? `\t\t${ids.swift} = {isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = main.swift; sourceTree = "<group>"; };\n\t\t${ids.swiftBuild} = {isa = PBXBuildFile; fileRef = ${ids.swift}; };\n` : '';
    const sourceBuildFiles = hasSwift ? `${ids.mainBuild}, ${ids.swiftBuild}, ${ids.stubBuild}` : `${ids.mainBuild}, ${ids.stubBuild}`;
    const groupChildren = hasSwift ? `${ids.main}, ${ids.swift}, ${ids.stub}, ${ids.products}` : `${ids.main}, ${ids.stub}, ${ids.products}`;
    const productType = isIOS ? 'com.apple.product-type.application' : 'com.apple.product-type.tool';
    const productPath = isIOS ? `${name}.app` : name;
    const platformSettings = isIOS ? `GENERATE_INFOPLIST_FILE = YES; IPHONEOS_DEPLOYMENT_TARGET = 16.0; PRODUCT_BUNDLE_IDENTIFIER = ${bundleIdentifier}; INFOPLIST_KEY_CFBundleDisplayName = "${name}"; TARGETED_DEVICE_FAMILY = "1,2"; SDKROOT = iphoneos; SUPPORTED_PLATFORMS = "iphoneos iphonesimulator";` : 'MACOSX_DEPLOYMENT_TARGET = 12.0; SDKROOT = macosx;';
    const archSettings = isIOS ? 'ARCHS = arm64; ONLY_ACTIVE_ARCH = NO;' : 'ARCHS = "arm64 x86_64"; ONLY_ACTIVE_ARCH = NO; SUPPORTED_PLATFORMS = macosx;';
    return `// !$*UTF8*$!\n{ archiveVersion = 1; classes = {}; objectVersion = 56; objects = {\n${ids.mainBuild} = {isa = PBXBuildFile; fileRef = ${ids.main}; };\n${ids.stubBuild} = {isa = PBXBuildFile; fileRef = ${ids.stub}; };\n${ids.main} = {isa = PBXFileReference; lastKnownFileType = ${sourceKind}; path = "${mainFile}"; sourceTree = "<group>"; };\n${ids.stub} = {isa = PBXFileReference; lastKnownFileType = sourcecode.c.c; path = CinderGLNative.c; sourceTree = "<group>"; };\n${swiftEntries}${ids.product} = {isa = PBXFileReference; explicitFileType = "${isIOS ? 'wrapper.application' : 'compiled.mach-o.executable'}"; includeInIndex = 0; path = "${productPath}"; sourceTree = BUILT_PRODUCTS_DIR; };\n${ids.sources} = {isa = PBXSourcesBuildPhase; buildActionMask = 2147483647; files = (${sourceBuildFiles},); runOnlyForDeploymentPostprocessing = 0; };\n${ids.root} = {isa = PBXGroup; children = (${groupChildren},); sourceTree = "<group>"; };\n${ids.products} = {isa = PBXGroup; children = (${ids.product},); name = Products; sourceTree = "<group>"; };\n${ids.target} = {isa = PBXNativeTarget; buildConfigurationList = ${ids.targetConfigs}; buildPhases = (${ids.sources},); buildRules = (); dependencies = (); name = "${name}"; productName = "${name}"; productReference = ${ids.product}; productType = "${productType}"; };\n${ids.project} = {isa = PBXProject; attributes = {LastUpgradeCheck = 1500;}; buildConfigurationList = ${ids.projectConfigs}; compatibilityVersion = "Xcode 14.0"; developmentRegion = en; hasScannedForEncodings = 0; knownRegions = (en, Base,); mainGroup = ${ids.root}; productRefGroup = ${ids.products}; projectDirPath = ""; projectRoot = ""; targets = (${ids.target},); };\n${ids.projectConfigs} = {isa = XCConfigurationList; buildConfigurations = (${ids.projectDebug}, ${ids.projectRelease},); defaultConfigurationIsVisible = 0; defaultConfigurationName = Release; };\n${ids.targetConfigs} = {isa = XCConfigurationList; buildConfigurations = (${ids.targetDebug}, ${ids.targetRelease},); defaultConfigurationIsVisible = 0; defaultConfigurationName = Release; };\n${ids.projectDebug} = {isa = XCBuildConfiguration; buildSettings = {${platformSettings}}; name = Debug; };\n${ids.projectRelease} = {isa = XCBuildConfiguration; buildSettings = {${platformSettings}}; name = Release; };\n${ids.targetDebug} = {isa = XCBuildConfiguration; buildSettings = {CLANG_ENABLE_OBJC_ARC = YES; CODE_SIGNING_ALLOWED = NO; ${archSettings} PRODUCT_NAME = "${name}";${isIOS ? '' : (swiftSource ? ' SWIFT_VERSION = 5.0;' : '')}}; name = Debug; };\n${ids.targetRelease} = {isa = XCBuildConfiguration; buildSettings = {CLANG_ENABLE_OBJC_ARC = YES; CODE_SIGNING_ALLOWED = NO; ${archSettings} PRODUCT_NAME = "${name}";${isIOS ? '' : (swiftSource ? ' SWIFT_VERSION = 5.0;' : '')}}; name = Release; };\n}; rootObject = ${ids.project}; }\n`;
};

export const buildXcodeProjectFiles = ({appName, productName = appName, bundleIdentifier = '', cSource, language = 'c', customHeaders = [], deploymentTarget = '13.0', architecture = 'universal', platform = 'macos', iosDeploymentTarget = '16.0'}) => {
    if (!Object.prototype.hasOwnProperty.call(XCODE_LANGUAGE_MODES, language)) throw new Error(`Unsupported Xcode source language: ${language}`);
    if (!['macos', 'ios'].includes(platform)) throw new Error(`Unsupported Xcode platform: ${platform}`);
    const name = cleanName(productName || appName);
    const mode = XCODE_LANGUAGE_MODES[language];
    const isIOS = platform === 'ios';
    const minimumVersion = isIOS ? (IOS_DEPLOYMENT_TARGETS.includes(String(iosDeploymentTarget)) ? String(iosDeploymentTarget) : '16.0') : (XCODE_DEPLOYMENT_TARGETS.includes(String(deploymentTarget)) ? String(deploymentTarget) : '13.0');
    const architectures = isIOS ? 'arm64' : (XCODE_ARCHITECTURES[architecture] || XCODE_ARCHITECTURES.universal);
    const identifier = safeBundleIdentifier(bundleIdentifier, name);
    const projectDir = `${name}.xcodeproj`;
    const isSwift = language === 'swift';
    let generatedSource = String(cSource || '#include <stdio.h>\nint main(void) { return 0; }\n');
    if (isSwift || isIOS) generatedSource = generatedSource.replace(/\bint\s+main\s*\(\s*void\s*\)/, isIOS && language === 'cpp' ? 'extern "C" int cinder_main(void)' : 'int cinder_main(void)');
    const mainFile = (isSwift || isIOS) ? 'CinderGenerated.c' : `main.${mode.extension}`;
    const files = {
        [`${projectDir}/project.pbxproj`]: pbxproj({name, mainFile, language, swiftSource: isSwift || isIOS, platform, bundleIdentifier: identifier}),
        'CinderGL.h': nativeHeader,
        'CinderGLNative.c': nativeStub,
        'README_XCODE.md': `# ${name}\n\nPlatform: ${isIOS ? 'iOS application' : 'macOS command-line tool'}\nProduct name: ${name}\nBundle identifier: ${isIOS ? identifier : 'not applicable'}\nDeployment target: ${minimumVersion}\nArchitecture: ${architectures}\nSigning: disabled in the generated project; configure Apple signing in Xcode for device installation/distribution.\n\nThe native CinderGL renderer is not included. Calls link through a no-op stub. The browser UI preview is a lightweight layout preview, not an iOS simulator and does not execute the native application. Build iOS projects on macOS with Xcode.\n`
    };
    const projectPath = `${projectDir}/project.pbxproj`;
    files[projectPath] = files[projectPath]
        .replace(/MACOSX_DEPLOYMENT_TARGET = 12\.0;/g, `MACOSX_DEPLOYMENT_TARGET = ${minimumVersion};`)
        .replace(/IPHONEOS_DEPLOYMENT_TARGET = 16\.0;/g, `IPHONEOS_DEPLOYMENT_TARGET = ${minimumVersion};`)
        .replace(/ARCHS = "arm64 x86_64"; ONLY_ACTIVE_ARCH = NO; SUPPORTED_PLATFORMS = macosx;/g, `ARCHS = "${architectures}"; ONLY_ACTIVE_ARCH = NO; SUPPORTED_PLATFORMS = macosx;`);
    if (isIOS) files['main.swift'] = iosAppSource(name);
    else if (isSwift) files['main.swift'] = 'import Foundation\n@_silgen_name("cinder_main") private func cinder_main()\ncinder_main()\n';
    if (isSwift || isIOS) files['CinderGenerated.c'] = generatedSource;
    else files[`main.${mode.extension}`] = generatedSource;
    const seen = new Set(['CinderGL.h']);
    customHeaders.forEach(header => {
        const filename = safeHeaderName(header.filename);
        if (seen.has(filename)) throw new Error(`Duplicate Xcode header filename: ${filename}`);
        seen.add(filename);
        files[filename] = String(header.content || '');
    });
    return files;
};
export const createXcodeProjectArchive = async options => {
    const zip = new JSZip();
    Object.entries(buildXcodeProjectFiles(options)).forEach(([path, contents]) => zip.file(path, contents));
    return zip.generateAsync({type: 'blob'});
};
