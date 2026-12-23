import JSZip from '@turbowarp/jszip';
import {nativeHeader, nativeRenderer} from './cinder-native-renderer.js';
import {createDefaultIOSUITree, generateSwiftUILayout, generateUIKitLayout} from './cinder-ios-ui-tree.js';
import {buildXcodeSpecialTemplateFiles, XCODE_SPECIAL_TARGET_TYPES} from './cinder-xcode-special-templates.js';

export const XCODE_LANGUAGE_MODES = Object.freeze({
    c: {label: 'C', extension: 'c', fileType: 'sourcecode.c.c'},
    cpp: {label: 'C++', extension: 'cpp', fileType: 'sourcecode.cpp.cpp'},
    objc: {label: 'Objective-C', extension: 'm', fileType: 'sourcecode.c.objc'},
    swift: {label: 'Swift', extension: 'swift', fileType: 'sourcecode.swift'}
});
export {XCODE_SPECIAL_TARGET_TYPES};
export const XCODE_DEPLOYMENT_TARGETS = Object.freeze(['12.0', '13.0', '14.0', '15.0', '26.0']);
export const IOS_DEPLOYMENT_TARGETS = Object.freeze(['16.0', '17.0', '18.0', '26.0']);
export const IOS_UI_FRAMEWORKS = Object.freeze(['swiftui', 'uikit']);
export const IOS_SWIFT_IMPORTS = Object.freeze(['Foundation', 'Combine', 'CoreLocation', 'MapKit', 'AVFoundation', 'CoreGraphics', 'CoreData', 'PhotosUI', 'StoreKit', 'UserNotifications', 'WebKit']);
export const XCODE_ARCHITECTURES = Object.freeze({arm64: 'arm64', x86_64: 'x86_64', universal: 'arm64 x86_64'});
export const XCODE_TARGET_TYPES = Object.freeze([
    'macos-cli', 'ios-app', 'ios-library', 'macos-framework', ...XCODE_SPECIAL_TARGET_TYPES
]);

const cleanName = value => String(value || 'CinderProject').normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9_-]+/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '').slice(0, 70) || 'CinderProject';
const safeCustomFileName = value => {
    const name = String(value || '').replace(/\\/g, '/').split('/').pop();
    if (!/^[A-Za-z0-9_.-]+\.(?:h|hpp|m)$/i.test(name) || name === '.' || name === '..') throw new Error(`Unsafe custom file filename: ${value}`);
    return name;
};
const duplicateCustomFileError = filename => (
    /\.(h|hpp)$/i.test(filename) ? `Duplicate Xcode header filename: ${filename}` : `Duplicate Xcode source filename: ${filename}`
);
const safeBundleIdentifier = (value, name) => {
    const candidate = String(value || `com.cinder.${name.toLowerCase().replace(/[^a-z0-9-]+/g, '-')}`);
    return /^[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(candidate) ? candidate : `com.cinder.${name.toLowerCase()}`;
};

const cgImageSwift = `private enum CinderFrame {
    static func image() -> UIImage? {
        var width: Int32 = 0, height: Int32 = 0, stride: Int32 = 0
        guard let pixels = CinderGL_GetFramebuffer(&width, &height, &stride), width > 0, height > 0 else { return nil }
        let data = Data(bytes: pixels, count: Int(height * stride))
        guard let provider = CGDataProvider(data: data as CFData), let cgImage = CGImage(
            width: Int(width), height: Int(height), bitsPerComponent: 8, bitsPerPixel: 32,
            bytesPerRow: Int(stride), space: CGColorSpaceCreateDeviceRGB(),
            bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue),
            provider: provider, decode: nil, shouldInterpolate: false, intent: .defaultIntent
        ) else { return nil }
        return UIImage(cgImage: cgImage)
    }
}`;
const entryGuardSwift = 'private enum CinderEntry { static var started = false; static func start() { guard !started else { return }; started = true; cinder_main() } }';
const normalizeSwiftImports = imports => Array.from(new Set((Array.isArray(imports) ? imports : [])
    .filter(module => IOS_SWIFT_IMPORTS.includes(module))));
const importsFor = (base, extras) => Array.from(new Set([...base, ...normalizeSwiftImports(extras)]))
    .map(module => `import ${module}`).join('\n');
const swiftUIAppSource = (uiTree, extraImports = []) => `${importsFor(['Foundation', 'SwiftUI', 'UIKit', 'CoreGraphics'], extraImports)}\n@_silgen_name("cinder_main") private func cinder_main()\n${entryGuardSwift}\n${cgImageSwift}\n@main struct CinderGeneratedApp: App {\n    var body: some Scene { WindowGroup { CinderStageView().onAppear { CinderEntry.start() } } }\n}\nstruct CinderStageView: View {\n    var body: some View {\n${generateSwiftUILayout(uiTree).split('\n').map(line => `        ${line}`).join('\n')}\n            .padding()\n    }\n}\n`;
const uiKitAppSource = (uiTree, extraImports = []) => `${importsFor(['Foundation', 'UIKit', 'CoreGraphics'], extraImports)}\n@_silgen_name("cinder_main") private func cinder_main()\n${cgImageSwift}\n@main final class CinderGeneratedAppDelegate: UIResponder, UIApplicationDelegate {\n    var window: UIWindow?\n    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {\n        cinder_main(); let window = UIWindow(frame: UIScreen.main.bounds); window.rootViewController = CinderStageViewController(); window.makeKeyAndVisible(); self.window = window; return true\n    }\n}\nfinal class CinderStageViewController: UIViewController {\n    private var stageImageViews: [UIImageView] = []; private var timer: CADisplayLink?\n    override func viewDidLoad() {\n        super.viewDidLoad(); view.backgroundColor = .systemBackground\n${generateUIKitLayout(uiTree)}\n        refreshFrame()\n    }\n    override func viewDidAppear(_ animated: Bool) { super.viewDidAppear(animated); timer = CADisplayLink(target: self, selector: #selector(refreshFrame)); timer?.add(to: .main, forMode: .common) }\n    override func viewWillDisappear(_ animated: Bool) { super.viewWillDisappear(animated); timer?.invalidate(); timer = nil }\n    @objc private func refreshFrame() { let frame = CinderFrame.image(); stageImageViews.forEach { $0.image = frame } }\n    deinit { timer?.invalidate() }\n}\n`;
const swiftRunner = 'import Foundation\n@_silgen_name("cinder_main") private func cinder_main()\ncinder_main()\n';

const pbxproj = ({name, mainFile, language, swiftSource = false, targetType, bundleIdentifier = '', iosUIFramework = 'swiftui', customSources = []}) => {
    const ids = {
        main: 'A10000000000000000000001', native: 'A10000000000000000000002', product: 'A10000000000000000000003',
        mainBuild: 'A10000000000000000000004', nativeBuild: 'A10000000000000000000005', sources: 'A10000000000000000000006',
        root: 'A10000000000000000000007', products: 'A10000000000000000000008', target: 'A10000000000000000000009',
        project: 'A1000000000000000000000A', projectConfigs: 'A1000000000000000000000B', targetConfigs: 'A1000000000000000000000C',
        projectDebug: 'A1000000000000000000000D', projectRelease: 'A1000000000000000000000E', targetDebug: 'A1000000000000000000000F',
        targetRelease: 'A10000000000000000000010', swift: 'A10000000000000000000011', swiftBuild: 'A10000000000000000000012',
        bridge: 'A10000000000000000000013', resources: 'A10000000000000000000014', frameworks: 'A10000000000000000000015',
        uiFramework: 'A10000000000000000000016', uiFrameworkBuild: 'A10000000000000000000017',
        glHeader: 'A10000000000000000000018', libraryHeader: 'A10000000000000000000019',
        glHeaderBuild: 'A1000000000000000000001A', libraryHeaderBuild: 'A1000000000000000000001B', headers: 'A1000000000000000000001C'
    };
    const isIOS = targetType === 'ios-app' || targetType === 'ios-library';
    const isApp = targetType === 'ios-app';
    const isLibrary = targetType === 'ios-library' || targetType === 'macos-framework';
    const isFramework = targetType === 'macos-framework';
    const useSwift = swiftSource || isApp;
    const uiName = iosUIFramework === 'uikit' ? 'UIKit' : 'SwiftUI';
    const swiftFilename = isApp ? (iosUIFramework === 'uikit' ? 'CinderUIKitApp.swift' : 'CinderSwiftUIApp.swift') : 'main.swift';
    const sourceKind = language === 'cpp' ? 'sourcecode.cpp.cpp' : language === 'objc' ? 'sourcecode.c.objc' : 'sourcecode.c.c';
    const customSourceObjects = customSources.map((source, index) => ({
        ref: `B${String(index + 1).padStart(23, '0')}`,
        build: `C${String(index + 1).padStart(23, '0')}`,
        filename: source.filename
    }));
    const customSourceEntries = customSourceObjects.map(source => (
        `${source.build} = {isa = PBXBuildFile; fileRef = ${source.ref}; };\n${source.ref} = {isa = PBXFileReference; lastKnownFileType = sourcecode.c.objc; path = "${source.filename}"; sourceTree = "<group>"; };\n`
    )).join('');
    const swiftEntries = useSwift ? `\t\t${ids.swift} = {isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = ${swiftFilename}; sourceTree = "<group>"; };\n\t\t${ids.swiftBuild} = {isa = PBXBuildFile; fileRef = ${ids.swift}; };\n` : '';
    const bridgeEntries = isApp ? `\t\t${ids.bridge} = {isa = PBXFileReference; lastKnownFileType = sourcecode.c.h; path = CinderGL-Bridging-Header.h; sourceTree = "<group>"; };\n` : '';
    const uiFrameworkEntries = isApp ? `\t\t${ids.uiFramework} = {isa = PBXFileReference; lastKnownFileType = wrapper.framework; name = ${uiName}.framework; path = System/Library/Frameworks/${uiName}.framework; sourceTree = SDKROOT; };\n\t\t${ids.uiFrameworkBuild} = {isa = PBXBuildFile; fileRef = ${ids.uiFramework}; };\n` : '';
    const headerEntries = (isLibrary ? `${ids.glHeader} = {isa = PBXFileReference; lastKnownFileType = sourcecode.c.h; path = CinderGL.h; sourceTree = "<group>"; };\n${ids.libraryHeader} = {isa = PBXFileReference; lastKnownFileType = sourcecode.c.h; path = CinderLibrary.h; sourceTree = "<group>"; };\n${ids.glHeaderBuild} = {isa = PBXBuildFile; fileRef = ${ids.glHeader}; settings = {ATTRIBUTES = (Public,);}; };\n${ids.libraryHeaderBuild} = {isa = PBXBuildFile; fileRef = ${ids.libraryHeader}; settings = {ATTRIBUTES = (Public,);}; };\n` : '') + customSourceEntries;
    const sourceBuildFiles = [...(useSwift ? [ids.mainBuild, ids.swiftBuild, ids.nativeBuild] : [ids.mainBuild, ids.nativeBuild]), ...customSourceObjects.map(source => source.build)].join(', ');
    const groupChildren = [ids.main, ...(useSwift ? [ids.swift] : []), ...(isApp ? [ids.bridge, ids.uiFramework] : []), ...(isLibrary ? [ids.glHeader, ids.libraryHeader] : []), ids.native, ...customSourceObjects.map(source => source.ref), ids.products].join(', ');
    const productType = isApp ? 'com.apple.product-type.application' : targetType === 'ios-library' ? 'com.apple.product-type.library.static' : isFramework ? 'com.apple.product-type.framework' : 'com.apple.product-type.tool';
    const productExtension = isApp ? '.app' : isFramework ? '.framework' : '';
    const productPath = targetType === 'ios-library' ? `lib${name}.a` : `${name}${productExtension}`;
    const productFileType = isApp ? 'wrapper.application' : targetType === 'ios-library' ? 'archive.ar' : isFramework ? 'wrapper.framework' : 'compiled.mach-o.executable';
    const platformSettings = isIOS ? `IPHONEOS_DEPLOYMENT_TARGET = 16.0; SDKROOT = iphoneos; SUPPORTED_PLATFORMS = "iphoneos iphonesimulator";${isApp ? ` GENERATE_INFOPLIST_FILE = YES; PRODUCT_BUNDLE_IDENTIFIER = ${bundleIdentifier}; INFOPLIST_KEY_CFBundleDisplayName = "${name}"; TARGETED_DEVICE_FAMILY = "1,2";` : ''}` : 'MACOSX_DEPLOYMENT_TARGET = 12.0; SDKROOT = macosx;';
    const archSettings = isIOS ? (targetType === 'ios-library' ? 'ARCHS = "$(ARCHS_STANDARD)"; ONLY_ACTIVE_ARCH = NO;' : 'ARCHS = arm64; ONLY_ACTIVE_ARCH = NO;') : 'ARCHS = "arm64 x86_64"; ONLY_ACTIVE_ARCH = NO; SUPPORTED_PLATFORMS = macosx;';
    const targetKindSettings = targetType === 'ios-library' ? 'MACH_O_TYPE = staticlib; SKIP_INSTALL = NO;' : isFramework ? `DEFINES_MODULE = YES; GENERATE_INFOPLIST_FILE = YES; PRODUCT_BUNDLE_IDENTIFIER = ${bundleIdentifier}; MACH_O_TYPE = mh_dylib; DYLIB_INSTALL_NAME_BASE = "@rpath"; INSTALL_PATH = "$(LOCAL_LIBRARY_DIR)/Frameworks"; FRAMEWORK_VERSION = A; SKIP_INSTALL = YES;` : '';
    const frameworkBuildPhase = isApp ? `${ids.frameworks} = {isa = PBXFrameworksBuildPhase; buildActionMask = 2147483647; files = (${ids.uiFrameworkBuild},); runOnlyForDeploymentPostprocessing = 0; };\n` : isFramework ? `${ids.frameworks} = {isa = PBXFrameworksBuildPhase; buildActionMask = 2147483647; files = (); runOnlyForDeploymentPostprocessing = 0; };\n` : '';
    const headersBuildPhase = isLibrary ? `${ids.headers} = {isa = PBXHeadersBuildPhase; buildActionMask = 2147483647; files = (${ids.glHeaderBuild}, ${ids.libraryHeaderBuild}); runOnlyForDeploymentPostprocessing = 0; };\n` : '';
    const targetPhases = [ ...(isLibrary ? [ids.headers] : []), ids.sources, ...(isApp || isFramework ? [ids.frameworks] : []), ids.resources ].join(', ');
    const swiftSettings = useSwift ? ` SWIFT_VERSION = 5.0;${isApp ? ' SWIFT_OBJC_BRIDGING_HEADER = "CinderGL-Bridging-Header.h";' : ''}` : '';
    return `// !$*UTF8*$!\n{ archiveVersion = 1; classes = {}; objectVersion = 56; objects = {\n${ids.mainBuild} = {isa = PBXBuildFile; fileRef = ${ids.main}; };\n${ids.nativeBuild} = {isa = PBXBuildFile; fileRef = ${ids.native}; };\n${ids.main} = {isa = PBXFileReference; lastKnownFileType = ${sourceKind}; path = "${mainFile}"; sourceTree = "<group>"; };\n${ids.native} = {isa = PBXFileReference; lastKnownFileType = sourcecode.c.c; path = CinderGLNative.c; sourceTree = "<group>"; };\n${swiftEntries}${bridgeEntries}${uiFrameworkEntries}${headerEntries}${ids.product} = {isa = PBXFileReference; explicitFileType = "${productFileType}"; includeInIndex = 0; path = "${productPath}"; sourceTree = BUILT_PRODUCTS_DIR; };\n${ids.sources} = {isa = PBXSourcesBuildPhase; buildActionMask = 2147483647; files = (${sourceBuildFiles},); runOnlyForDeploymentPostprocessing = 0; };\n${headersBuildPhase}${frameworkBuildPhase}${ids.resources} = {isa = PBXResourcesBuildPhase; buildActionMask = 2147483647; files = (); runOnlyForDeploymentPostprocessing = 0; };\n${ids.root} = {isa = PBXGroup; children = (${groupChildren}); sourceTree = "<group>"; };\n${ids.products} = {isa = PBXGroup; children = (${ids.product}); name = Products; sourceTree = "<group>"; };\n${ids.target} = {isa = PBXNativeTarget; buildConfigurationList = ${ids.targetConfigs}; buildPhases = (${targetPhases}); buildRules = (); dependencies = (); name = "${name}"; productName = "${name}"; productReference = ${ids.product}; productType = "${productType}"; };\n${ids.project} = {isa = PBXProject; attributes = {LastUpgradeCheck = 1500;}; buildConfigurationList = ${ids.projectConfigs}; compatibilityVersion = "Xcode 14.0"; developmentRegion = en; hasScannedForEncodings = 0; knownRegions = (en, Base,); mainGroup = ${ids.root}; productRefGroup = ${ids.products}; projectDirPath = ""; projectRoot = ""; targets = (${ids.target}); };\n${ids.projectConfigs} = {isa = XCConfigurationList; buildConfigurations = (${ids.projectDebug}, ${ids.projectRelease}); defaultConfigurationIsVisible = 0; defaultConfigurationName = Release; };\n${ids.targetConfigs} = {isa = XCConfigurationList; buildConfigurations = (${ids.targetDebug}, ${ids.targetRelease}); defaultConfigurationIsVisible = 0; defaultConfigurationName = Release; };\n${ids.projectDebug} = {isa = XCBuildConfiguration; buildSettings = {${platformSettings}}; name = Debug; };\n${ids.projectRelease} = {isa = XCBuildConfiguration; buildSettings = {${platformSettings}}; name = Release; };\n${ids.targetDebug} = {isa = XCBuildConfiguration; buildSettings = {CLANG_ENABLE_OBJC_ARC = YES; CODE_SIGNING_ALLOWED = NO; ${archSettings} ${targetKindSettings} PRODUCT_NAME = "${name}";${swiftSettings}}; name = Debug; };\n${ids.targetRelease} = {isa = XCBuildConfiguration; buildSettings = {CLANG_ENABLE_OBJC_ARC = YES; CODE_SIGNING_ALLOWED = NO; ${archSettings} ${targetKindSettings} PRODUCT_NAME = "${name}";${swiftSettings}}; name = Release; };\n}; rootObject = ${ids.project}; }\n`;
};

export const buildXcodeProjectFiles = ({appName, productName = appName, bundleIdentifier = '', cSource, language = 'c', customHeaders = [], deploymentTarget = '13.0', architecture = 'universal', platform = 'macos', targetType, iosDeploymentTarget = '16.0', iosUIFramework = 'swiftui', extraSwiftImports = [], uiTree}) => {
    if (!Object.prototype.hasOwnProperty.call(XCODE_LANGUAGE_MODES, language)) throw new Error(`Unsupported Xcode source language: ${language}`);
    if (!Array.isArray(customHeaders)) throw new Error('Custom files must be an array.');
    const customFiles = customHeaders.map(file => {
        const filename = safeCustomFileName(file && file.filename);
        const content = String((file && file.content) || '');
        if (content.length > 2 * 1024 * 1024) throw new Error(`Custom file exceeds the 2 MB limit: ${filename}`);
        if (/\.m$/i.test(filename) && language !== 'objc') throw new Error(`Objective-C source files require Objective-C language: ${filename}`);
        return {filename, content};
    });
    const customFileNames = new Set();
    for (const file of customFiles) {
        const key = file.filename.toLowerCase();
        if (customFileNames.has(key)) throw new Error(duplicateCustomFileError(file.filename));
        customFileNames.add(key);
    }
    const customSources = customFiles.filter(file => /\.m$/i.test(file.filename));
    const customHeadersOnly = customFiles.filter(file => !/\.m$/i.test(file.filename));
    if (targetType === undefined && !['macos', 'ios'].includes(platform)) throw new Error(`Unsupported Xcode platform: ${platform}`);
    const resolvedTargetType = targetType === undefined ? (platform === 'ios' ? 'ios-app' : 'macos-cli') : targetType;
    if (!XCODE_TARGET_TYPES.includes(resolvedTargetType)) throw new Error(`Unsupported Xcode target type: ${resolvedTargetType}`);
    if (!IOS_UI_FRAMEWORKS.includes(iosUIFramework)) throw new Error(`Unsupported iOS UI framework: ${iosUIFramework}`);
    if (XCODE_SPECIAL_TARGET_TYPES.includes(resolvedTargetType)) {
        const files = buildXcodeSpecialTemplateFiles({
            appName, productName, bundleIdentifier, targetType: resolvedTargetType, cSource, customSources
        });
        customHeadersOnly.forEach(header => {
            if (Object.prototype.hasOwnProperty.call(files, header.filename)) throw new Error(duplicateCustomFileError(header.filename));
            files[header.filename] = header.content;
        });
        return files;
    }
    const name = cleanName(productName || appName), mode = XCODE_LANGUAGE_MODES[language];
    const isIOS = resolvedTargetType === 'ios-app' || resolvedTargetType === 'ios-library';
    const isApp = resolvedTargetType === 'ios-app';
    const isLibrary = resolvedTargetType === 'ios-library' || resolvedTargetType === 'macos-framework';
    const minimumVersion = isIOS ? (IOS_DEPLOYMENT_TARGETS.includes(String(iosDeploymentTarget)) ? String(iosDeploymentTarget) : '16.0') : (XCODE_DEPLOYMENT_TARGETS.includes(String(deploymentTarget)) ? String(deploymentTarget) : '13.0');
    const architectures = isIOS ? 'arm64' : (XCODE_ARCHITECTURES[architecture] || XCODE_ARCHITECTURES.universal);
    const identifier = safeBundleIdentifier(bundleIdentifier, name), projectDir = `${name}.xcodeproj`, isSwift = language === 'swift';
    const rawSource = String(cSource || '#include <stdio.h>\nint main(void) { return 0; }\n');
    const swiftImportBlocks = Array.from(rawSource.matchAll(/\/\* CINDER_SWIFT_IMPORT:([A-Za-z0-9_.]+) \*\//g), match => match[1]);
    let generatedSource = rawSource.replace(/^\s*\/\* CINDER_SWIFT_IMPORT:[A-Za-z0-9_.]+ \*\/\s*$/gm, '');
    if (isSwift || isApp || isLibrary) {
        const entryDefinition = language === 'cpp' ? 'extern "C" int cinder_main(void)' : 'int cinder_main(void)';
        generatedSource = generatedSource.replace(/\bint\s+main\s*\(\s*(?:void\s*)?\)/, entryDefinition);
    }
    if (isLibrary) generatedSource = `#include "CinderLibrary.h"\n${generatedSource}`;
    const mainFile = isApp || isLibrary ? `CinderGenerated.${isSwift ? 'c' : mode.extension}` : (isSwift ? 'CinderGenerated.c' : `main.${mode.extension}`);
    const swiftFile = isApp ? (iosUIFramework === 'uikit' ? 'CinderUIKitApp.swift' : 'CinderSwiftUIApp.swift') : 'main.swift';
    const iosLayout = uiTree === undefined ? createDefaultIOSUITree(name) : uiTree;
    const productFileName = resolvedTargetType === 'ios-library' ? `lib${name}.a` : resolvedTargetType === 'macos-framework' ? `${name}.framework` : resolvedTargetType === 'ios-app' ? `${name}.app` : name;
    const targetDescription = resolvedTargetType === 'ios-app' ? `iOS application (${iosUIFramework === 'uikit' ? 'UIKit' : 'SwiftUI'})` : resolvedTargetType === 'ios-library' ? 'iOS static library' : resolvedTargetType === 'macos-framework' ? 'macOS framework' : 'macOS command-line tool';
    const files = {
        [`${projectDir}/project.pbxproj`]: pbxproj({name, mainFile, language, swiftSource: resolvedTargetType === 'macos-cli' && isSwift, targetType: resolvedTargetType, bundleIdentifier: identifier, iosUIFramework, customSources}),
        'CinderGL.h': nativeHeader,
        'CinderGLNative.c': nativeRenderer,
        'README_XCODE.md': `# ${name}\n\nTarget type: ${resolvedTargetType}\nPlatform: ${targetDescription}\nProject: ${projectDir}\nProduct: ${productFileName}\nBundle identifier: ${isApp || resolvedTargetType === 'macos-framework' ? identifier : 'not applicable'}\nDeployment target: ${minimumVersion}\nArchitecture: ${architectures}\nSigning: disabled in the generated project; configure Apple signing in Xcode for device installation/distribution.\n\nCinderGL is a portable software renderer. Register RGBA8 sprite/backdrop textures with the C API, then read the framebuffer with CinderGL_GetFramebuffer. The renderer copies registered texture bytes. ${isApp ? `The iOS shell uses ${iosUIFramework === 'uikit' ? 'UIKit UIImageView/CADisplayLink' : 'SwiftUI Image/TimelineView'}.` : isLibrary ? 'CinderGL.h and CinderLibrary.h are exported as public headers; generated entry code is exposed as cinder_main rather than a process main symbol.' : 'No UI framework is linked.'} Build Apple platform projects on macOS with Xcode.\n`
    };
    files[`${projectDir}/project.pbxproj`] = files[`${projectDir}/project.pbxproj`]
        .replace(/MACOSX_DEPLOYMENT_TARGET = 12\.0;/g, `MACOSX_DEPLOYMENT_TARGET = ${minimumVersion};`)
        .replace(/IPHONEOS_DEPLOYMENT_TARGET = 16\.0;/g, `IPHONEOS_DEPLOYMENT_TARGET = ${minimumVersion};`)
        .replace(/ARCHS = "arm64 x86_64"; ONLY_ACTIVE_ARCH = NO; SUPPORTED_PLATFORMS = macosx;/g, `ARCHS = "${architectures}"; ONLY_ACTIVE_ARCH = NO; SUPPORTED_PLATFORMS = macosx;`);
    if (isApp) {
        files['CinderGL-Bridging-Header.h'] = '#include "CinderGL.h"\n';
        const modulesUsedByAppShell = new Set(['Foundation', 'UIKit', 'CoreGraphics', ...(iosUIFramework === 'swiftui' ? ['SwiftUI'] : [])]);
        const importsUsedByAppShell = [...new Set([...extraSwiftImports, ...swiftImportBlocks])]
            .filter(module => modulesUsedByAppShell.has(module));
        files[swiftFile] = iosUIFramework === 'uikit' ? uiKitAppSource(iosLayout, importsUsedByAppShell) : swiftUIAppSource(iosLayout, importsUsedByAppShell);
    } else if (resolvedTargetType === 'macos-cli' && isSwift) files[swiftFile] = swiftRunner;
    if (isApp || isLibrary || isSwift) files['CinderGenerated.c'] = generatedSource;
    else files[`main.${mode.extension}`] = generatedSource;
    if (isLibrary) files['CinderLibrary.h'] = '#ifndef CINDER_LIBRARY_H\n#define CINDER_LIBRARY_H\n#include "CinderGL.h"\n#ifdef __cplusplus\nextern "C" {\n#endif\nint cinder_main(void);\n#ifdef __cplusplus\n}\n#endif\n#endif\n';
    const seen = new Set(['CinderGL.h', 'CinderGL-Bridging-Header.h', 'CinderGLNative.c', 'CinderGenerated.c', 'CinderLibrary.h', 'README_XCODE.md', mainFile, swiftFile].map(filename => filename.toLowerCase()));
    customFiles.forEach(header => {
        const filename = header.filename;
        const key = filename.toLowerCase();
        if (seen.has(key)) throw new Error(duplicateCustomFileError(filename));
        seen.add(key); files[filename] = header.content;
    });
    return files;
};
export const createXcodeProjectArchive = async options => {
    const zip = new JSZip();
    Object.entries(buildXcodeProjectFiles(options)).forEach(([path, contents]) => zip.file(path, contents));
    return zip.generateAsync({type: 'blob'});
};
