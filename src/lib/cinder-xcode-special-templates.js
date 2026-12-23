import {nativeHeader, nativeRenderer} from './cinder-native-renderer.js';

export const XCODE_SPECIAL_TARGET_TYPES = Object.freeze([
    'ios-app-clip',
    'ios-widget',
    'ios-messages',
    'ios-game',
    'ios-ar',
    'ios-document',
    'ios-unit-tests',
    'macos-unit-tests'
]);

const templates = Object.freeze({
    'ios-app-clip': {label: 'iOS App Clip', kind: 'extension', extension: 'Clip', productType: 'com.apple.product-type.application.on-demand-install-capable', productExtension: 'app', point: null},
    'ios-widget': {label: 'iOS Widget', kind: 'extension', extension: 'WidgetExtension', productType: 'com.apple.product-type.app-extension', productExtension: 'appex', point: 'com.apple.widgetkit-extension'},
    'ios-messages': {label: 'iOS Messages', kind: 'extension', extension: 'MessagesExtension', productType: 'com.apple.product-type.app-extension', productExtension: 'appex', point: 'com.apple.message-payload-provider'},
    'ios-game': {label: 'iOS Game', kind: 'app', productType: 'com.apple.product-type.application'},
    'ios-ar': {label: 'iOS AR', kind: 'app', productType: 'com.apple.product-type.application'},
    'ios-document': {label: 'iOS Document', kind: 'app', productType: 'com.apple.product-type.application'},
    'ios-unit-tests': {label: 'iOS Unit Tests', kind: 'test', productType: 'com.apple.product-type.bundle.unit-test'},
    'macos-unit-tests': {label: 'macOS Unit Tests', kind: 'test', productType: 'com.apple.product-type.bundle.unit-test'}
});

const cleanName = value => String(value || 'CinderProject').normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9_-]+/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '').slice(0, 70) || 'CinderProject';
const cleanBundleIdentifier = (value, name) => {
    const fallbackName = name.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'project';
    const input = String(value || `com.cinder.${fallbackName}`).toLowerCase();
    const parts = input.split('.').map(part => part.replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '')).filter(Boolean);
    const identifier = parts.length >= 2 ? parts.join('.') : `com.cinder.${fallbackName}`;
    return identifier.split('.').every(part => /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(part)) ? identifier : `com.cinder.${fallbackName}`;
};
const quote = value => `"${String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
const xml = value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

const plist = (name, bundleIdentifier, packageType, extra = '') => `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict>\n  <key>CFBundleDevelopmentRegion</key><string>en</string>\n  <key>CFBundleExecutable</key><string>$(EXECUTABLE_NAME)</string>\n  <key>CFBundleIdentifier</key><string>${xml(bundleIdentifier)}</string>\n  <key>CFBundleInfoDictionaryVersion</key><string>6.0</string>\n  <key>CFBundleName</key><string>${xml(name)}</string>\n  <key>CFBundlePackageType</key><string>${packageType}</string>\n  <key>CFBundleShortVersionString</key><string>1.0</string>\n  <key>CFBundleVersion</key><string>1</string>\n${extra}</dict></plist>\n`;
const entitlements = (entries = '') => `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict>\n${entries}</dict></plist>\n`;

const sourceFor = type => {
    if (type === 'ios-game') return `import SwiftUI\nimport UIKit\nimport CoreGraphics\nimport SpriteKit\n@_silgen_name("CinderGL_Init") private func CinderGL_Init()\n@_silgen_name("CinderGL_DrawSprite") private func CinderGL_DrawSprite(_ name: UnsafePointer<CChar>, _ x: Int32, _ y: Int32, _ size: Int32)\n@_silgen_name("CinderGL_GetFramebuffer") private func CinderGL_GetFramebuffer(_ width: UnsafeMutablePointer<Int32>, _ height: UnsafeMutablePointer<Int32>, _ stride: UnsafeMutablePointer<Int32>) -> UnsafePointer<UInt8>?\nprivate func cinderImage() -> UIImage? { var w: Int32 = 0, h: Int32 = 0, stride: Int32 = 0; guard let p = CinderGL_GetFramebuffer(&w, &h, &stride), w > 0, h > 0, let data = CGDataProvider(data: Data(bytes: p, count: Int(h * stride)) as CFData), let cg = CGImage(width: Int(w), height: Int(h), bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: Int(stride), space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue), provider: data, decode: nil, shouldInterpolate: false, intent: .defaultIntent) else { return nil }; return UIImage(cgImage: cg) }\n@_silgen_name("cinder_main") private func cinder_main()\n@main struct CinderGameApp: App { init() { CinderGL_Init(); cinder_main(); "Player".withCString { CinderGL_DrawSprite($0, 0, 0, 100) } }\n    var body: some Scene { WindowGroup { VStack { Text("Cinder Sprite Game").font(.title); if let image = cinderImage() { Image(uiImage: image).interpolation(.none).resizable().scaledToFit().accessibilityLabel("Cinder software-rendered game stage") }; Text("Add SpriteKit gameplay in GameScene.swift.").font(.caption) }.padding() } } }\n`;
    if (type === 'ios-ar') return `import SwiftUI\nimport UIKit\nimport CoreGraphics\nimport ARKit\nimport RealityKit\n@_silgen_name("CinderGL_Init") private func CinderGL_Init()\n@_silgen_name("CinderGL_DrawSprite") private func CinderGL_DrawSprite(_ name: UnsafePointer<CChar>, _ x: Int32, _ y: Int32, _ size: Int32)\n@_silgen_name("cinder_main") private func cinder_main()\n@main struct CinderARApp: App { init() { CinderGL_Init(); cinder_main(); "AR Stage".withCString { CinderGL_DrawSprite($0, 0, 0, 100) } }\n    var body: some Scene { WindowGroup { VStack(spacing: 12) { Text("Cinder AR Starter").font(.title); ARStageView().frame(height: 420).clipShape(RoundedRectangle(cornerRadius: 16)); Text("Place a horizontal surface to begin.").font(.caption) }.padding() } } }\nprivate struct ARStageView: UIViewRepresentable { func makeUIView(context: Context) -> ARView { let view = ARView(frame: .zero); view.session.run(ARWorldTrackingConfiguration()); let anchor = AnchorEntity(plane: .horizontal); let box = ModelEntity(mesh: .generateBox(size: 0.08), materials: [SimpleMaterial(color: .cyan, isMetallic: false)]); anchor.addChild(box); view.scene.addAnchor(anchor); return view }\n    func updateUIView(_ uiView: ARView, context: Context) {} }\n`;
    if (type === 'ios-document') return `import SwiftUI\nimport UIKit\nimport CoreGraphics\nimport UniformTypeIdentifiers\n@_silgen_name("CinderGL_Init") private func CinderGL_Init()\n@_silgen_name("CinderGL_DrawSprite") private func CinderGL_DrawSprite(_ name: UnsafePointer<CChar>, _ x: Int32, _ y: Int32, _ size: Int32)\n@_silgen_name("cinder_main") private func cinder_main()\n@main struct CinderDocumentApp: App { init() { CinderGL_Init(); cinder_main(); "Document Preview".withCString { CinderGL_DrawSprite($0, 0, 0, 100) } }\n    var body: some Scene { DocumentGroup(newDocument: CinderTextDocument()) { file in TextEditor(text: file.$document.text).padding().navigationTitle(file.document.text.isEmpty ? "Untitled Cinder Document" : "Cinder Document") } } }\nstruct CinderTextDocument: FileDocument { static var readableContentTypes: [UTType] { [.plainText] }; var text = "# Cinder document\\n\\nEdit this starter document."; init() {}; init(configuration: ReadConfiguration) throws { text = String(decoding: configuration.file.regularFileContents ?? Data(), as: UTF8.self) }; func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper { FileWrapper(regularFileWithContents: Data(text.utf8)) } }\n`;
    if (type === 'ios-widget') return `import WidgetKit\nimport SwiftUI\nstruct CinderWidgetEntry: TimelineEntry { let date: Date }\nstruct CinderWidgetProvider: TimelineProvider { func placeholder(in context: Context) -> CinderWidgetEntry { CinderWidgetEntry(date: .now) }; func getSnapshot(in context: Context, completion: @escaping (CinderWidgetEntry) -> Void) { completion(CinderWidgetEntry(date: .now)) }; func getTimeline(in context: Context, completion: @escaping (Timeline<CinderWidgetEntry>) -> Void) { completion(Timeline(entries: [CinderWidgetEntry(date: .now)], policy: .never)) } }\nstruct CinderWidgetView: View { let entry: CinderWidgetEntry; var body: some View { VStack(alignment: .leading) { Label("Cinder", systemImage: "square.stack.3d.up").font(.headline); Text("Your project widget is ready.").font(.caption); Text(entry.date, style: .time).font(.caption2) }.padding() } }\n@main struct CinderWidgetBundle: Widget { let kind = "CinderWidget"; var body: some WidgetConfiguration { StaticConfiguration(kind: kind, provider: CinderWidgetProvider()) { entry in CinderWidgetView(entry: entry) }.configurationDisplayName("Cinder Widget").description("A minimal Cinder project widget.").supportedFamilies([.systemSmall, .systemMedium]) } }\n`;
    if (type === 'ios-messages') return `import UIKit\nimport Messages\nfinal class MessagesViewController: MSMessagesAppViewController { override func viewDidLoad() { super.viewDidLoad(); view.backgroundColor = .systemBackground; let label = UILabel(); label.text = "Cinder Messages Extension"; label.textAlignment = .center; label.translatesAutoresizingMaskIntoConstraints = false; view.addSubview(label); NSLayoutConstraint.activate([label.centerXAnchor.constraint(equalTo: view.centerXAnchor), label.centerYAnchor.constraint(equalTo: view.centerYAnchor)]) } }\n`;
    if (type === 'ios-app-clip') return `import SwiftUI\n@main struct CinderAppClip: App { var body: some Scene { WindowGroup { VStack(spacing: 12) { Image(systemName: "bolt.circle.fill").font(.largeTitle); Text("Welcome to the Cinder App Clip").font(.headline); Text("This lightweight experience is hosted by the companion Cinder app.").multilineTextAlignment(.center) }.padding() } } }\n`;
    if (type === 'ios-unit-tests') return `import XCTest\nfinal class CinderHostTests: XCTestCase { func testExample() throws { XCTAssertTrue(true, "Replace this with assertions against the host app.") } }\n`;
    if (type === 'macos-unit-tests') return `import XCTest\nfinal class CinderHostTests: XCTestCase { func testExample() throws { XCTAssertTrue(true, "Replace this with assertions against the host app.") } }\n`;
    return `import SwiftUI\n@_silgen_name("cinder_main") private func cinder_main()\n@main struct CinderHostApp: App { var body: some Scene { WindowGroup { ContentView().onAppear { cinder_main() } } } }\nstruct ContentView: View { var body: some View { Text("Cinder companion app") } }\n`;
};

/** Build a complete, deterministic files map for one special Xcode target template. */
export const buildXcodeSpecialTemplateFiles = ({
    appName = 'CinderProject', productName = appName, bundleIdentifier = '', targetType,
    cSource = '#include <stdio.h>\nint main(void) { return 0; }\n', customSources = []
} = {}) => {
    if (!Object.prototype.hasOwnProperty.call(templates, targetType)) throw new Error(`Unsupported Xcode special target type: ${targetType}`);
    const template = templates[targetType];
    const name = cleanName(productName || appName);
    const bundle = cleanBundleIdentifier(bundleIdentifier, name);
    const isMac = targetType === 'macos-unit-tests';
    const platform = isMac ? 'macOS' : 'iOS';
    const hostName = `${name}Host`;
    const hostBundle = bundle;
    const extensionName = `${name}${template.extension || ''}`;
    const specialBundle = template.kind === 'extension' ? `${bundle}.${targetType.slice(4).replace(/-/g, '.')}` : template.kind === 'test' ? `${bundle}.tests` : bundle;
    const projectDir = `${name}.xcodeproj`;
    const generatedSource = String(cSource).replace(/\bint\s+main\s*\(\s*(?:void\s*)?\)/, 'int cinder_main(void)');
    let serial = 0;
    const id = () => `B${String(++serial).padStart(23, '0')}`;
    const objects = [];
    const add = (isa, body, fixedId) => { const objectId = fixedId || id(); objects.push(`${objectId} = {isa = ${isa}; ${body} };`); return objectId; };
    const fileRef = (path, type, nameOverride) => add('PBXFileReference', `lastKnownFileType = ${type}; ${nameOverride ? `name = ${quote(nameOverride)}; ` : ''}path = ${quote(path)}; sourceTree = "<group>";`);
    const productRef = (path, type) => add('PBXFileReference', `explicitFileType = ${quote(type)}; includeInIndex = 0; path = ${quote(path)}; sourceTree = BUILT_PRODUCTS_DIR;`);
    const buildFile = (ref, settings = '') => add('PBXBuildFile', `fileRef = ${ref};${settings ? ` settings = {${settings}};` : ''}`);
    const projectId = id();
    const productsGroup = id();
    const rootGroup = id();
    const projectConfigList = id();
    const projectDebug = id();
    const projectRelease = id();
    const projectTargets = [];
    const targetIds = {};
    const buildPhases = {};
    const extensionFiles = {};

    const makeTarget = ({targetName, targetBundle, productType, productPath, productFileType, sourcePath, sourceFileType = 'sourcecode.swift', infoPath, entitlementPath, frameworks = [], native = false, role, appClip = false, testHostPath = ''}) => {
        const srcRef = fileRef(sourcePath, sourceFileType);
        const srcBuild = buildFile(srcRef);
        const srcs = [srcBuild];
        const groupChildren = [srcRef];
        if (native) {
            const generatedRef = fileRef('CinderGenerated.c', 'sourcecode.c.c'); groupChildren.push(generatedRef); srcs.push(buildFile(generatedRef));
            const nativeRef = fileRef('CinderGLNative.c', 'sourcecode.c.c'); groupChildren.push(nativeRef); srcs.push(buildFile(nativeRef));
            const headerRef = fileRef('CinderGL.h', 'sourcecode.c.h'); groupChildren.push(headerRef);
            const bridgeRef = fileRef('CinderGL-Bridging-Header.h', 'sourcecode.c.h'); groupChildren.push(bridgeRef);
            for (const source of customSources) {
                const sourceRef = fileRef(source.filename, 'sourcecode.c.objc');
                groupChildren.push(sourceRef);
                srcs.push(buildFile(sourceRef));
            }
        }
        const infoRef = fileRef(infoPath, 'text.plist.xml'); groupChildren.push(infoRef);
        if (entitlementPath) { const entitlementRef = fileRef(entitlementPath, 'text.plist.entitlements'); groupChildren.push(entitlementRef); }
        const frameworkBuildFiles = frameworks.map(framework => {
            const ref = add('PBXFileReference', `lastKnownFileType = wrapper.framework; name = ${quote(`${framework}.framework`)}; path = ${quote(`System/Library/Frameworks/${framework}.framework`)}; sourceTree = SDKROOT;`); groupChildren.push(ref); return buildFile(ref);
        });
        const sourcePhase = add('PBXSourcesBuildPhase', `buildActionMask = 2147483647; files = (${srcs.join(', ')}); runOnlyForDeploymentPostprocessing = 0;`);
        const frameworkPhase = add('PBXFrameworksBuildPhase', `buildActionMask = 2147483647; files = (${frameworkBuildFiles.join(', ')}); runOnlyForDeploymentPostprocessing = 0;`);
        const resourcesPhase = add('PBXResourcesBuildPhase', 'buildActionMask = 2147483647; files = (); runOnlyForDeploymentPostprocessing = 0;');
        const product = productRef(productPath, productFileType);
        const group = add('PBXGroup', `children = (${groupChildren.join(', ')}); name = ${quote(targetName)}; sourceTree = "<group>";`);
        const configurationList = id();
        const debugConfig = id(); const releaseConfig = id();
        const sdk = isMac ? 'macosx' : 'iphoneos';
        const supported = isMac ? 'macosx' : '"iphoneos iphonesimulator"';
        const minTarget = isMac ? 'MACOSX_DEPLOYMENT_TARGET = 12.0;' : 'IPHONEOS_DEPLOYMENT_TARGET = 16.0;';
        const testSettings = role === 'test' ? ` BUNDLE_LOADER = ${quote('$(TEST_HOST)')}; TEST_HOST = ${quote(testHostPath)}; TEST_TARGET_NAME = ${quote(hostName)};` : '';
        const settings = `CLANG_ENABLE_OBJC_ARC = YES; CODE_SIGNING_ALLOWED = NO; GENERATE_INFOPLIST_FILE = NO; INFOPLIST_FILE = ${quote(infoPath)}; ${minTarget} SDKROOT = ${sdk}; SUPPORTED_PLATFORMS = ${supported}; PRODUCT_BUNDLE_IDENTIFIER = ${targetBundle}; PRODUCT_NAME = ${quote(targetName)}; SWIFT_VERSION = 5.0;${isMac ? '' : ' TARGETED_DEVICE_FAMILY = "1,2";'}${entitlementPath ? ` CODE_SIGN_ENTITLEMENTS = ${quote(entitlementPath)};` : ''}${native ? ' SWIFT_OBJC_BRIDGING_HEADER = "CinderGL-Bridging-Header.h";' : ''}${appClip ? ' APPLICATION_EXTENSION_API_ONLY = YES;' : ''}${testSettings}`;
        for (const [configId, configName] of [[debugConfig, 'Debug'], [releaseConfig, 'Release']]) {
            add('XCBuildConfiguration', `buildSettings = {${settings}}; name = ${configName};`, configId);
        }
        add('XCConfigurationList', `buildConfigurations = (${debugConfig}, ${releaseConfig}); defaultConfigurationIsVisible = 0; defaultConfigurationName = Release;`, configurationList);
        const targetId = id();
        add('PBXNativeTarget', `buildConfigurationList = ${configurationList}; buildPhases = (${sourcePhase}, ${frameworkPhase}, ${resourcesPhase}); buildRules = (); dependencies = (); name = ${quote(targetName)}; productName = ${quote(targetName)}; productReference = ${product}; productType = ${quote(productType)};`, targetId);
        targetIds[role] = targetId;
        buildPhases[role] = {sourcePhase, frameworkPhase, resourcesPhase};
        projectTargets.push(targetId);
        if (role === 'extension' || role === 'test') extensionFiles[role] = {product, productPath, targetId, targetName};
        return {targetId, product, group, debugConfig, releaseConfig, configurationList, productPath, groupChildren};
    };

    let host, special;
    if (template.kind === 'app') {
        const mainName = targetType === 'ios-game' ? 'CinderGameApp.swift' : targetType === 'ios-ar' ? 'CinderARApp.swift' : 'CinderDocumentApp.swift';
        const frameworks = targetType === 'ios-game' ? ['SwiftUI', 'UIKit', 'CoreGraphics', 'SpriteKit'] : targetType === 'ios-ar' ? ['SwiftUI', 'UIKit', 'CoreGraphics', 'ARKit', 'RealityKit'] : ['SwiftUI', 'UIKit', 'CoreGraphics', 'UniformTypeIdentifiers'];
        special = makeTarget({targetName: name, targetBundle: bundle, productType: template.productType, productPath: `${name}.app`, productFileType: 'wrapper.application', sourcePath: mainName, infoPath: `${name}-Info.plist`, frameworks, native: true, role: 'app'});
    } else {
        const hostFile = `${hostName}App.swift`;
        const hostInfo = `${hostName}-Info.plist`;
        host = makeTarget({targetName: hostName, targetBundle: hostBundle, productType: 'com.apple.product-type.application', productPath: `${hostName}.app`, productFileType: 'wrapper.application', sourcePath: hostFile, infoPath: hostInfo, entitlementPath: targetType === 'ios-app-clip' ? `${hostName}.entitlements` : undefined, frameworks: isMac ? ['SwiftUI'] : ['SwiftUI', 'UIKit'], native: true, role: 'host'});
        if (template.kind === 'extension') {
            const sourcePath = targetType === 'ios-app-clip' ? 'CinderAppClip.swift' : targetType === 'ios-widget' ? 'CinderWidget.swift' : 'MessagesViewController.swift';
            const infoPath = `${extensionName}-Info.plist`;
            const entitlementsPath = targetType === 'ios-app-clip' ? `${extensionName}.entitlements` : undefined;
            const productType = template.productType;
            const productPath = `${extensionName}.${template.productExtension}`;
            const frameworks = targetType === 'ios-app-clip' ? ['SwiftUI'] : targetType === 'ios-widget' ? ['WidgetKit', 'SwiftUI'] : ['UIKit', 'Messages'];
            special = makeTarget({targetName: extensionName, targetBundle: specialBundle, productType, productPath, productFileType: template.productExtension === 'app' ? 'wrapper.application' : 'wrapper.app-extension', sourcePath, infoPath, entitlementPath: entitlementsPath, frameworks, role: 'extension', appClip: targetType === 'ios-app-clip'});
            extensionFiles.extension = { ...extensionFiles.extension, infoPath, entitlementsPath };
        } else {
            const sourcePath = 'CinderHostTests.swift';
            const infoPath = `${name}Tests-Info.plist`;
            const hostBinary = isMac ? `$(BUILT_PRODUCTS_DIR)/${hostName}.app/Contents/MacOS/${hostName}` : `$(BUILT_PRODUCTS_DIR)/${hostName}.app/${hostName}`;
            special = makeTarget({targetName: `${name}Tests`, targetBundle: specialBundle, productType: template.productType, productPath: `${name}Tests.xctest`, productFileType: 'wrapper.cfbundle', sourcePath, infoPath, frameworks: ['XCTest'], role: 'test', testHostPath: hostBinary});
        }
    }

    const dependency = (fromRole, toRole, targetName) => {
        const proxy = add('PBXContainerItemProxy', `containerPortal = ${projectId}; proxyType = 1; remoteGlobalIDString = ${targetIds[toRole]}; remoteInfo = ${quote(targetName)};`);
        return add('PBXTargetDependency', `name = ${quote(targetName)}; target = ${targetIds[toRole]}; targetProxy = ${proxy};`);
    };
    const dependencyIds = {};
    if (template.kind === 'extension') {
        dependencyIds.host = dependency('host', 'extension', extensionName);
        const embedBuild = buildFile(special.product, 'ATTRIBUTES = (CodeSignOnCopy, RemoveHeadersOnCopy,);');
        const destination = targetType === 'ios-app-clip' ? 16 : 13;
        const phaseName = targetType === 'ios-app-clip' ? 'Embed App Clips' : 'Embed App Extensions';
        const copyPath = targetType === 'ios-app-clip' ? 'AppClips' : '';
        const copyPhase = add('PBXCopyFilesBuildPhase', `buildActionMask = 2147483647; dstPath = ${quote(copyPath)}; dstSubfolderSpec = ${destination}; files = (${embedBuild},); name = ${quote(phaseName)}; runOnlyForDeploymentPostprocessing = 0;`);
        const hostObject = objects.find(object => object.startsWith(`${targetIds.host} = `));
        const updatedHost = hostObject.replace(/buildPhases = \(([^)]*)\);/, `buildPhases = ($1, ${copyPhase});`).replace('dependencies = ();', `dependencies = (${dependencyIds.host});`);
        objects[objects.indexOf(hostObject)] = updatedHost;
    } else if (template.kind === 'test') {
        dependencyIds.test = dependency('test', 'host', hostName);
        const testObject = objects.find(object => object.startsWith(`${targetIds.test} = `));
        objects[objects.indexOf(testObject)] = testObject.replace('dependencies = ();', `dependencies = (${dependencyIds.test});`);
    }

    const rootChildren = [host?.group, special.group].filter(Boolean);
    const productChildren = [host?.product, special.product].filter(Boolean);
    add('PBXGroup', `children = (${rootChildren.join(', ')}, ${productsGroup}); sourceTree = "<group>";`, rootGroup);
    add('PBXGroup', `children = (${productChildren.join(', ')}); name = Products; sourceTree = "<group>";`, productsGroup);
    const projectSettings = `CLANG_ENABLE_MODULES = YES; CODE_SIGNING_ALLOWED = NO; ${isMac ? 'MACOSX_DEPLOYMENT_TARGET = 12.0; SDKROOT = macosx; SUPPORTED_PLATFORMS = macosx;' : 'IPHONEOS_DEPLOYMENT_TARGET = 16.0; SDKROOT = iphoneos; SUPPORTED_PLATFORMS = "iphoneos iphonesimulator";'} SWIFT_VERSION = 5.0;`;
    for (const [configId, configName] of [[projectDebug, 'Debug'], [projectRelease, 'Release']]) add('XCBuildConfiguration', `buildSettings = {${projectSettings}}; name = ${configName};`, configId);
    add('XCConfigurationList', `buildConfigurations = (${projectDebug}, ${projectRelease}); defaultConfigurationIsVisible = 0; defaultConfigurationName = Release;`, projectConfigList);
    add('PBXProject', `attributes = {LastUpgradeCheck = 2600; TargetAttributes = {};}; buildConfigurationList = ${projectConfigList}; compatibilityVersion = "Xcode 16.0"; developmentRegion = en; hasScannedForEncodings = 0; knownRegions = (en, Base); mainGroup = ${rootGroup}; productRefGroup = ${productsGroup}; projectDirPath = ""; projectRoot = ""; targets = (${projectTargets.join(', ')});`, projectId);

    const files = {};
    const outputSources = new Map();
    if (template.kind === 'app') {
        const sourcePath = targetType === 'ios-game' ? 'CinderGameApp.swift' : targetType === 'ios-ar' ? 'CinderARApp.swift' : 'CinderDocumentApp.swift';
        outputSources.set(sourcePath, sourceFor(targetType));
        outputSources.set('CinderGL.h', nativeHeader);
        outputSources.set('CinderGLNative.c', nativeRenderer);
        outputSources.set('CinderGL-Bridging-Header.h', '#include "CinderGL.h"\n');
        outputSources.set('CinderGenerated.c', generatedSource);
    } else {
        outputSources.set(`${hostName}App.swift`, sourceFor('ios-host'));
        outputSources.set('CinderGL.h', nativeHeader);
        outputSources.set('CinderGLNative.c', nativeRenderer);
        outputSources.set('CinderGL-Bridging-Header.h', '#include "CinderGL.h"\n');
        outputSources.set('CinderGenerated.c', generatedSource);
        if (template.kind === 'extension') {
            const sourcePath = targetType === 'ios-app-clip' ? 'CinderAppClip.swift' : targetType === 'ios-widget' ? 'CinderWidget.swift' : 'MessagesViewController.swift';
            outputSources.set(sourcePath, sourceFor(targetType));
        } else outputSources.set('CinderHostTests.swift', sourceFor(targetType));
    }
    const reservedSourcePaths = new Set([...outputSources.keys()].map(path => path.toLowerCase()));
    for (const source of customSources) {
        const key = String(source.filename).toLowerCase();
        if (reservedSourcePaths.has(key)) throw new Error(`Duplicate Xcode source filename: ${source.filename}`);
        reservedSourcePaths.add(key);
        outputSources.set(source.filename, String(source.content || ''));
    }
    for (const [path, content] of outputSources) files[path] = content;

    const hostInfoPath = `${hostName}-Info.plist`;
    if (host) files[hostInfoPath] = plist(hostName, hostBundle, 'APPL', '  <key>UILaunchScreen</key><dict/>\n');
    const specialInfoPath = template.kind === 'app' ? `${name}-Info.plist` : template.kind === 'extension' ? `${extensionName}-Info.plist` : `${name}Tests-Info.plist`;
    let extra = template.kind === 'extension' && template.point ? `  <key>NSExtension</key><dict><key>NSExtensionPointIdentifier</key><string>${xml(template.point)}</string>` : '';
    if (targetType === 'ios-messages') extra += '<key>NSExtensionPrincipalClass</key><string>$(PRODUCT_MODULE_NAME).MessagesViewController</string>';
    if (targetType === 'ios-widget') extra += '<key>NSExtensionPrincipalClass</key><string>$(PRODUCT_MODULE_NAME).CinderWidgetBundle</string>';
    if (targetType === 'ios-app-clip') extra += `  <key>NSAppClip</key><dict><key>NSAppClipRequestEphemeralUserNotification</key><false/><key>NSAppClipRequestLocationConfirmation</key><false/></dict>\n`;
    if (template.kind === 'extension' && template.point) extra += '</dict>\n';
    if (targetType === 'ios-ar') extra += '  <key>NSCameraUsageDescription</key><string>Camera access is used to place the Cinder AR scene in your environment.</string>\n';
    files[specialInfoPath] = plist(template.kind === 'extension' ? extensionName : template.kind === 'test' ? `${name}Tests` : name, specialBundle, template.kind === 'extension' && targetType !== 'ios-app-clip' ? 'XPC!' : template.kind === 'test' ? 'BNDL' : 'APPL', extra);
    if (targetType === 'ios-app-clip') {
        files[`${extensionName}.entitlements`] = entitlements('  <key>com.apple.developer.on-demand-install-capable</key><true/>\n');
        files[`${hostName}.entitlements`] = entitlements(`  <key>com.apple.developer.associated-appclip-app-identifiers</key><array><string>$(AppIdentifierPrefix)${xml(specialBundle)}</string></array>\n`);
    }
    files[`${projectDir}/project.pbxproj`] = `// !$*UTF8*$!\n{ archiveVersion = 1; classes = {}; objectVersion = 60; objects = {\n${objects.map(object => `\t\t${object}`).join('\n')}\n\t}; rootObject = ${projectId}; }\n`;
    const scheme = template.kind === 'test' ? `${hostName}.xcscheme` : `${name}.xcscheme`;
    const schemeTargets = template.kind === 'test' ? [host, special] : [host || special, ...(template.kind === 'extension' ? [special] : [])];
    const schemeBuildEntries = schemeTargets.map(entry => `<BuildActionEntry buildForTesting="YES" buildForRunning="${entry === (host || special) ? 'YES' : 'NO'}" buildForProfiling="YES" buildForArchiving="YES" buildForAnalyzing="YES"><BuildableReference BuildableIdentifier="primary" BlueprintIdentifier="${entry.targetId}" BuildableName="${entry.productPath}" BlueprintName="${entry === host ? hostName : entry === special ? (template.kind === 'extension' ? extensionName : template.kind === 'test' ? `${name}Tests` : name) : name}" ReferencedContainer="container:${name}.xcodeproj"/></BuildActionEntry>`).join('');
    const testTarget = template.kind === 'test' ? special : null;
    const testAction = testTarget ? `<TestAction buildConfiguration="Debug" selectedDebuggerIdentifier="Xcode.DebuggerFoundation.Debugger.LLDB" selectedLauncherIdentifier="Xcode.DebuggerFoundation.Launcher.LLDB" shouldUseLaunchSchemeArgsEnv="YES"><Testables><TestableReference skipped="NO"><BuildableReference BuildableIdentifier="primary" BlueprintIdentifier="${testTarget.targetId}" BuildableName="${testTarget.productPath}" BlueprintName="${name}Tests" ReferencedContainer="container:${name}.xcodeproj"/></TestableReference></Testables></TestAction>` : '<TestAction buildConfiguration="Debug" selectedDebuggerIdentifier="Xcode.DebuggerFoundation.Debugger.LLDB" selectedLauncherIdentifier="Xcode.DebuggerFoundation.Launcher.LLDB" shouldUseLaunchSchemeArgsEnv="YES"/>';
    files[`${projectDir}/xcshareddata/xcschemes/${scheme}`] = `<?xml version="1.0" encoding="UTF-8"?>\n<Scheme LastUpgradeVersion="2600" version="1.7"><BuildAction parallelizeBuildables="YES" buildImplicitDependencies="YES">${schemeBuildEntries}</BuildAction>${testAction}<LaunchAction buildConfiguration="Debug"/><ProfileAction buildConfiguration="Release"/><AnalyzeAction buildConfiguration="Debug"/><ArchiveAction buildConfiguration="Release" revealArchiveInOrganizer="YES"/></Scheme>\n`;
    const productDescription = template.kind === 'extension' ? `${extensionName}.${template.productExtension} embedded in ${hostName}.app` : template.kind === 'test' ? `${name}Tests.xctest hosted by ${hostName}.app` : `${name}.app`;
    files['README_XCODE.md'] = `# ${name} — ${template.label}\n\nSpecial target type: ${targetType}\nPlatform: ${platform}\nProject: ${projectDir}\nProduct: ${productDescription}\nBundle identifier: ${bundle}\n${template.kind === 'extension' ? `Host app bundle identifier: ${hostBundle}\nExtension bundle identifier: ${specialBundle}\n` : ''}This template emits project structure and starter metadata for inspection and further editing. The generated files have structural unit-test coverage only; an Xcode build, simulator run, signing flow, or Apple SDK validation has not been performed. Build Apple platform projects on macOS with a compatible Xcode installation.\n`;
    return files;
};
