# Xcode 26 template implementation notes

These notes preserve official-source facts used to shape Cinder's Xcode export work. They are not an exhaustive inventory of Xcode's installed templates; Apple documents template selection as platform- and technology-dependent, and exact available templates can vary with installed SDK components.

## Verified from Apple documentation

- Xcode's new-project flow selects a platform (including Multiplatform, iOS, or macOS) and then an Application template. Apple's examples include a basic SwiftUI app, a macOS command-line tool, an iOS augmented-reality app, and a visionOS immersive app. Product name, organization identifier, interface technology, and language are template options.
  Source: https://developer.apple.com/documentation/xcode/creating-an-xcode-project-for-an-app
- A Widget template creates a separate extension target with a widget; widgets are built with SwiftUI. The user adds it to an existing app project using File > New > Target. A project can contain multiple widget extensions.
  Source: https://developer.apple.com/documentation/widgetkit/creating-a-widget-extension
- An App Clip is not a standalone ordinary app target: Apple requires its corresponding full app in the same Xcode project, adds an App Clip target and scheme, assigns related bundle identifiers and entitlements, and embeds the App Clip in the full app.
  Source: https://developer.apple.com/documentation/appclip/creating-an-app-clip-with-xcode
- Xcode organizes code and resources into bundles and frameworks; Apple documents static frameworks, multiplatform binary framework bundles, and other bundle configuration separately.
  Source: https://developer.apple.com/documentation/xcode/bundles-and-frameworks
- Xcode 26 includes SDKs for iOS 26, macOS Tahoe 26, and other Apple platforms; Apple's release notes do not provide one exhaustive public list of all project and target templates.
  Source: https://developer.apple.com/documentation/xcode-release-notes/xcode-26-release-notes

## Engineering implications

- App, library, framework, and command-line outputs can be represented as individual native target product types.
- App Clip, Widget, Messages, and test templates require multi-target project structures, host/extension dependencies, platform-specific metadata, and in some cases entitlements; they should not be represented as mere labels mapped to an ordinary app target.
- This Linux sandbox has no `xcodebuild`; generated projects can be checked structurally and with available C/compiler tests, but actual Xcode 26 build/simulator validation requires macOS with Xcode 26 installed.

## Generated special-template subset

The exporter now generates project-file scaffolds for iOS App Clip (host app plus clip), Widget (host app plus extension), Messages (host app plus extension), Game, AR, Document, iOS app plus unit tests, and macOS app plus unit tests. These are wired to the exporter and project settings, and unit tests check target/product IDs, dependencies, embedding phases, schemes, metadata files, and generated Cinder entrypoint inclusion. The export UI explicitly labels these as scaffolds: no Apple SDK build, simulator run, signing, or Xcode 26 validation has been performed in this Linux environment. This subset is not an exhaustive implementation of every Xcode 26 template, and no other special template is advertised.
