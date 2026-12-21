import JSZip from '@turbowarp/jszip';
import {nativeHeader, nativeRenderer} from './cinder-native-renderer.js';

export const XCODE_LANGUAGE_MODES = Object.freeze({
    c: {label: 'C', extension: 'c', fileType: 'sourcecode.c.c'},
    cpp: {label: 'C++', extension: 'cpp', fileType: 'sourcecode.cpp.cpp'},
    objc: {label: 'Objective-C', extension: 'm', fileType: 'sourcecode.c.objc'},
    swift: {label: 'Swift', extension: 'swift', fileType: 'sourcecode.swift'}
});
export const XCODE_DEPLOYMENT_TARGETS = Object.freeze(['12.0', '13.0', '14.0', '15.0', '26.0']);
export const IOS_DEPLOYMENT_TARGETS = Object.freeze(['16.0', '17.0', '18.0', '26.0']);
export const IOS_UI_FRAMEWORKS = Object.freeze(['swiftui', 'uikit']);
export const XCODE_ARCHITECTURES = Object.freeze({arm64: 'arm64', x86_64: 'x86_64', universal: 'arm64 x86_64'});

const cleanName = value => String(value || 'CinderProject').normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9_-]+/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '').slice(0, 70) || 'CinderProject';
const safeHeaderName = value => {
    const name = String(value || '').replace(/\\/g, '/').split('/').pop();
    if (!/^[A-Za-z0-9_.-]+\.h(?:pp)?$/i.test(name) || name === '.' || name === '..') throw new Error(`Unsafe custom header filename: ${value}`);
    return name;
};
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
const swiftUIAppSource = productName => `import SwiftUI\nimport UIKit\nimport CoreGraphics\n@_silgen_name("cinder_main") private func cinder_main()\n${entryGuardSwift}\n${cgImageSwift}\n@main struct CinderGeneratedApp: App {\n    var body: some Scene { WindowGroup { CinderStageView().onAppear { CinderEntry.start() } } }\n}\nstruct CinderStageView: View {\n    var body: some View { VStack(spacing: 12) { Text("${productName}").font(.title2.bold()); TimelineView(.periodic(from: .now, by: 1.0 / 30.0)) { _ in if let frame = CinderFrame.image() { Image(uiImage: frame).resizable().aspectRatio(contentMode: .fit) } else { Color.white } }.aspectRatio(4.0 / 3.0, contentMode: .fit).clipShape(RoundedRectangle(cornerRadius: 12)); Text("CinderGL software-rendered stage").font(.footnote).foregroundColor(.secondary) }.padding() }\n}\n`;
const uiKitAppSource = productName => `import UIKit\nimport CoreGraphics\n@_silgen_name("cinder_main") private func cinder_main()\n${cgImageSwift}\n@main final class CinderGeneratedAppDelegate: UIResponder, UIApplicationDelegate {\n    var window: UIWindow?\n    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {\n        cinder_main(); let window = UIWindow(frame: UIScreen.main.bounds); window.rootViewController = CinderStageViewController(); window.makeKeyAndVisible(); self.window = window; return true\n    }\n}\nfinal class CinderStageViewController: UIViewController {\n    private let imageView = UIImageView(); private var timer: CADisplayLink?\n    override func viewDidLoad() { super.viewDidLoad(); view.backgroundColor = .systemBackground; imageView.contentMode = .scaleAspectFit; imageView.translatesAutoresizingMaskIntoConstraints = false; view.addSubview(imageView); NSLayoutConstraint.activate([imageView.leadingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.leadingAnchor, constant: 16), imageView.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor, constant: -16), imageView.centerYAnchor.constraint(equalTo: view.centerYAnchor), imageView.heightAnchor.constraint(lessThanOrEqualTo: view.safeAreaLayoutGuide.heightAnchor, multiplier: 0.8)]); title = "${productName}"; refreshFrame() }\n    override func viewDidAppear(_ animated: Bool) { super.viewDidAppear(animated); timer = CADisplayLink(target: self, selector: #selector(refreshFrame)); timer?.add(to: .main, forMode: .common) }\n    override func viewWillDisappear(_ animated: Bool) { super.viewWillDisappear(animated); timer?.invalidate(); timer = nil }\n    @objc private func refreshFrame() { imageView.image = CinderFrame.image() }\n    deinit { timer?.invalidate() }\n}\n`;
const swiftRunner = 'import Foundation\n@_silgen_name("cinder_main") private func cinder_main()\ncinder_main()\n';

const pbxproj = ({name, mainFile, language, swiftSource = false, platform = 'macos', bundleIdentifier = '', iosUIFramework = 'swiftui'}) => {
    const ids = {
        main: 'A10000000000000000000001', native: 'A10000000000000000000002', product: 'A10000000000000000000003',
        mainBuild: 'A10000000000000000000004', nativeBuild: 'A10000000000000000000005', sources: 'A10000000000000000000006',
        root: 'A10000000000000000000007', products: 'A10000000000000000000008', target: 'A10000000000000000000009',
        project: 'A1000000000000000000000A', projectConfigs: 'A1000000000000000000000B', targetConfigs: 'A1000000000000000000000C',
        projectDebug: 'A1000000000000000000000D', projectRelease: 'A1000000000000000000000E', targetDebug: 'A1000000000000000000000F',
        targetRelease: 'A10000000000000000000010', swift: 'A10000000000000000000011', swiftBuild: 'A10000000000000000000012',
        bridge: 'A10000000000000000000013', resources: 'A10000000000000000000014', frameworks: 'A10000000000000000000015',
        uiFramework: 'A10000000000000000000016', uiFrameworkBuild: 'A10000000000000000000017'
    };
    const isIOS = platform === 'ios';
    const useSwift = swiftSource || isIOS;
    const uiName = iosUIFramework === 'uikit' ? 'UIKit' : 'SwiftUI';
    const swiftFilename = isIOS ? (iosUIFramework === 'uikit' ? 'CinderUIKitApp.swift' : 'CinderSwiftUIApp.swift') : 'main.swift';
    const sourceKind = language === 'cpp' ? 'sourcecode.cpp.cpp' : language === 'objc' ? 'sourcecode.c.objc' : 'sourcecode.c.c';
    const swiftEntries = useSwift ? `\t\t${ids.swift} = {isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = ${swiftFilename}; sourceTree = "<group>"; };\n\t\t${ids.swiftBuild} = {isa = PBXBuildFile; fileRef = ${ids.swift}; };\n` : '';
    const bridgeEntries = isIOS ? `\t\t${ids.bridge} = {isa = PBXFileReference; lastKnownFileType = sourcecode.c.h; path = CinderGL-Bridging-Header.h; sourceTree = "<group>"; };\n` : '';
    const fwEntries = isIOS ? `\t\t${ids.uiFramework} = {isa = PBXFileReference; lastKnownFileType = wrapper.framework; name = ${uiName}.framework; path = System/Library/Frameworks/${uiName}.framework; sourceTree = SDKROOT; };\n\t\t${ids.uiFrameworkBuild} = {isa = PBXBuildFile; fileRef = ${ids.uiFramework}; };\n` : '';
    const sourceBuildFiles = useSwift ? `${ids.mainBuild}, ${ids.swiftBuild}, ${ids.nativeBuild}` : `${ids.mainBuild}, ${ids.nativeBuild}`;
    const groupChildren = [ids.main, ...(useSwift ? [ids.swift] : []), ...(isIOS ? [ids.bridge, ids.uiFramework] : []), ids.native, ids.products].join(', ');
    const productType = isIOS ? 'com.apple.product-type.application' : 'com.apple.product-type.tool';
    const productPath = isIOS ? `${name}.app` : name;
    const platformSettings = isIOS ? `GENERATE_INFOPLIST_FILE = YES; IPHONEOS_DEPLOYMENT_TARGET = 16.0; PRODUCT_BUNDLE_IDENTIFIER = ${bundleIdentifier}; INFOPLIST_KEY_CFBundleDisplayName = "${name}"; TARGETED_DEVICE_FAMILY = "1,2"; SDKROOT = iphoneos; SUPPORTED_PLATFORMS = "iphoneos iphonesimulator";` : 'MACOSX_DEPLOYMENT_TARGET = 12.0; SDKROOT = macosx;';
    const archSettings = isIOS ? 'ARCHS = arm64; ONLY_ACTIVE_ARCH = NO;' : 'ARCHS = "arm64 x86_64"; ONLY_ACTIVE_ARCH = NO; SUPPORTED_PLATFORMS = macosx;';
    const frameworkBuildPhase = isIOS ? `${ids.frameworks} = {isa = PBXFrameworksBuildPhase; buildActionMask = 2147483647; files = (${ids.uiFrameworkBuild},); runOnlyForDeploymentPostprocessing = 0; };\n` : '';
    const frameworksInTarget = isIOS ? `, ${ids.frameworks}` : '';
    const swiftSettings = useSwift ? ` SWIFT_VERSION = 5.0;${isIOS ? ' SWIFT_OBJC_BRIDGING_HEADER = "CinderGL-Bridging-Header.h";' : ''}` : '';
    return `// !$*UTF8*$!\n{ archiveVersion = 1; classes = {}; objectVersion = 56; objects = {\n${ids.mainBuild} = {isa = PBXBuildFile; fileRef = ${ids.main}; };\n${ids.nativeBuild} = {isa = PBXBuildFile; fileRef = ${ids.native}; };\n${ids.main} = {isa = PBXFileReference; lastKnownFileType = ${sourceKind}; path = "${mainFile}"; sourceTree = "<group>"; };\n${ids.native} = {isa = PBXFileReference; lastKnownFileType = sourcecode.c.c; path = CinderGLNative.c; sourceTree = "<group>"; };\n${swiftEntries}${bridgeEntries}${fwEntries}${ids.product} = {isa = PBXFileReference; explicitFileType = "${isIOS ? 'wrapper.application' : 'compiled.mach-o.executable'}"; includeInIndex = 0; path = "${productPath}"; sourceTree = BUILT_PRODUCTS_DIR; };\n${ids.sources} = {isa = PBXSourcesBuildPhase; buildActionMask = 2147483647; files = (${sourceBuildFiles},); runOnlyForDeploymentPostprocessing = 0; };\n${frameworkBuildPhase}${ids.resources} = {isa = PBXResourcesBuildPhase; buildActionMask = 2147483647; files = (); runOnlyForDeploymentPostprocessing = 0; };\n${ids.root} = {isa = PBXGroup; children = (${groupChildren}); sourceTree = "<group>"; };\n${ids.products} = {isa = PBXGroup; children = (${ids.product}); name = Products; sourceTree = "<group>"; };\n${ids.target} = {isa = PBXNativeTarget; buildConfigurationList = ${ids.targetConfigs}; buildPhases = (${ids.sources}, ${ids.resources}${frameworksInTarget}); buildRules = (); dependencies = (); name = "${name}"; productName = "${name}"; productReference = ${ids.product}; productType = "${productType}"; };\n${ids.project} = {isa = PBXProject; attributes = {LastUpgradeCheck = 1500;}; buildConfigurationList = ${ids.projectConfigs}; compatibilityVersion = "Xcode 14.0"; developmentRegion = en; hasScannedForEncodings = 0; knownRegions = (en, Base,); mainGroup = ${ids.root}; productRefGroup = ${ids.products}; projectDirPath = ""; projectRoot = ""; targets = (${ids.target}); };\n${ids.projectConfigs} = {isa = XCConfigurationList; buildConfigurations = (${ids.projectDebug}, ${ids.projectRelease}); defaultConfigurationIsVisible = 0; defaultConfigurationName = Release; };\n${ids.targetConfigs} = {isa = XCConfigurationList; buildConfigurations = (${ids.targetDebug}, ${ids.targetRelease}); defaultConfigurationIsVisible = 0; defaultConfigurationName = Release; };\n${ids.projectDebug} = {isa = XCBuildConfiguration; buildSettings = {${platformSettings}}; name = Debug; };\n${ids.projectRelease} = {isa = XCBuildConfiguration; buildSettings = {${platformSettings}}; name = Release; };\n${ids.targetDebug} = {isa = XCBuildConfiguration; buildSettings = {CLANG_ENABLE_OBJC_ARC = YES; CODE_SIGNING_ALLOWED = NO; ${archSettings} PRODUCT_NAME = "${name}";${swiftSettings}}; name = Debug; };\n${ids.targetRelease} = {isa = XCBuildConfiguration; buildSettings = {CLANG_ENABLE_OBJC_ARC = YES; CODE_SIGNING_ALLOWED = NO; ${archSettings} PRODUCT_NAME = "${name}";${swiftSettings}}; name = Release; };\n}; rootObject = ${ids.project}; }\n`;
};

export const buildXcodeProjectFiles = ({appName, productName = appName, bundleIdentifier = '', cSource, language = 'c', customHeaders = [], deploymentTarget = '13.0', architecture = 'universal', platform = 'macos', iosDeploymentTarget = '16.0', iosUIFramework = 'swiftui'}) => {
    if (!Object.prototype.hasOwnProperty.call(XCODE_LANGUAGE_MODES, language)) throw new Error(`Unsupported Xcode source language: ${language}`);
    if (!['macos', 'ios'].includes(platform)) throw new Error(`Unsupported Xcode platform: ${platform}`);
    if (!IOS_UI_FRAMEWORKS.includes(iosUIFramework)) throw new Error(`Unsupported iOS UI framework: ${iosUIFramework}`);
    const name = cleanName(productName || appName), mode = XCODE_LANGUAGE_MODES[language], isIOS = platform === 'ios';
    const minimumVersion = isIOS ? (IOS_DEPLOYMENT_TARGETS.includes(String(iosDeploymentTarget)) ? String(iosDeploymentTarget) : '16.0') : (XCODE_DEPLOYMENT_TARGETS.includes(String(deploymentTarget)) ? String(deploymentTarget) : '13.0');
    const architectures = isIOS ? 'arm64' : (XCODE_ARCHITECTURES[architecture] || XCODE_ARCHITECTURES.universal);
    const identifier = safeBundleIdentifier(bundleIdentifier, name), projectDir = `${name}.xcodeproj`, isSwift = language === 'swift';
    let generatedSource = String(cSource || '#include <stdio.h>\nint main(void) { return 0; }\n');
    if (isSwift || isIOS) generatedSource = generatedSource.replace(/\bint\s+main\s*\(\s*void\s*\)/, isIOS && language === 'cpp' ? 'extern "C" int cinder_main(void)' : 'int cinder_main(void)');
    const mainFile = isIOS ? `CinderGenerated.${isSwift ? 'c' : mode.extension}` : (isSwift ? 'CinderGenerated.c' : `main.${mode.extension}`);
    const swiftFile = isIOS ? (iosUIFramework === 'uikit' ? 'CinderUIKitApp.swift' : 'CinderSwiftUIApp.swift') : 'main.swift';
    const files = {
        [`${projectDir}/project.pbxproj`]: pbxproj({name, mainFile, language, swiftSource: isSwift || isIOS, platform, bundleIdentifier: identifier, iosUIFramework}),
        'CinderGL.h': nativeHeader,
        'CinderGLNative.c': nativeRenderer,
        'README_XCODE.md': `# ${name}\n\nPlatform: ${isIOS ? `iOS application (${iosUIFramework === 'uikit' ? 'UIKit' : 'SwiftUI'})` : 'macOS command-line tool'}\nProduct name: ${name}\nBundle identifier: ${isIOS ? identifier : 'not applicable'}\nDeployment target: ${minimumVersion}\nArchitecture: ${architectures}\nSigning: disabled in the generated project; configure Apple signing in Xcode for device installation/distribution.\n\nCinderGL is a portable software renderer. Register RGBA8 sprite/backdrop textures with the C API, then read the framebuffer with CinderGL_GetFramebuffer. The renderer copies registered texture bytes. iOS shell uses ${isIOS ? (iosUIFramework === 'uikit' ? 'UIKit UIImageView/CADisplayLink' : 'SwiftUI Image/TimelineView') : 'no UI framework'}. Build iOS projects on macOS with Xcode.\n`
    };
    files[`${projectDir}/project.pbxproj`] = files[`${projectDir}/project.pbxproj`]
        .replace(/MACOSX_DEPLOYMENT_TARGET = 12\.0;/g, `MACOSX_DEPLOYMENT_TARGET = ${minimumVersion};`)
        .replace(/IPHONEOS_DEPLOYMENT_TARGET = 16\.0;/g, `IPHONEOS_DEPLOYMENT_TARGET = ${minimumVersion};`)
        .replace(/ARCHS = "arm64 x86_64"; ONLY_ACTIVE_ARCH = NO; SUPPORTED_PLATFORMS = macosx;/g, `ARCHS = "${architectures}"; ONLY_ACTIVE_ARCH = NO; SUPPORTED_PLATFORMS = macosx;`);
    if (isIOS) {
        files['CinderGL-Bridging-Header.h'] = '#include "CinderGL.h"\n';
        files[swiftFile] = iosUIFramework === 'uikit' ? uiKitAppSource(name) : swiftUIAppSource(name);
    } else if (isSwift) files[swiftFile] = swiftRunner;
    if (isSwift || isIOS) files['CinderGenerated.c'] = generatedSource;
    else files[`main.${mode.extension}`] = generatedSource;
    const seen = new Set(['CinderGL.h', 'CinderGL-Bridging-Header.h']);
    customHeaders.forEach(header => {
        const filename = safeHeaderName(header.filename);
        if (seen.has(filename)) throw new Error(`Duplicate Xcode header filename: ${filename}`);
        seen.add(filename); files[filename] = String(header.content || '');
    });
    return files;
};
export const createXcodeProjectArchive = async options => {
    const zip = new JSZip();
    Object.entries(buildXcodeProjectFiles(options)).forEach(([path, contents]) => zip.file(path, contents));
    return zip.generateAsync({type: 'blob'});
};
