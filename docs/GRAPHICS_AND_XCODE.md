# CinderGL 그래픽 및 Xcode 내보내기

## 브라우저 렌더링 경로

CinderGL은 C 헤더 기반 API를 제공하며 Scratch 프로젝트에서 복사한 스프라이트·모양 데이터를 독립 장면 상태로 렌더링합니다. Scratch VM은 결과 캔버스만 표시하고, CinderGL 호출이 VM의 원래 스프라이트 또는 무대 상태를 변경하지 않습니다. 확장은 사용자가 확장 탭에서 명시적으로 로드해야 합니다. C `#include` 블록은 생성 소스에 include 선언만 추가하며 확장을 자동으로 로드하지 않습니다.

- **Canvas2D**는 호환성을 위한 기본 경로이자 GPU 초기화 실패 시 fallback입니다.
- **OpenGL 호환 경로**는 브라우저 WebGL2를 사용합니다. 이는 브라우저의 OpenGL ES 스타일 API이지, 네이티브 데스크톱 OpenGL 컨텍스트가 아닙니다.
- **Vulkan 호환 선택지**는 브라우저 WebGPU를 사용합니다. WebGPU는 API 추상화이며 브라우저·드라이버가 내부에서 Vulkan, Metal 또는 Direct3D를 선택할 수 있습니다. 따라서 이 모드는 직접 Vulkan API를 호출하거나 Vulkan backend를 강제하지 않습니다.

GPU 기능은 브라우저와 드라이버 지원에 의존합니다. 미지원 또는 초기화 실패 시 Canvas2D fallback을 사용합니다. Export 화면의 iOS 기기 레이아웃 미리보기는 CSS로 그린 가짜 무대가 아닙니다. CinderGL 확장이 로드되어 있으면 현재 브라우저 확장의 실제 renderer canvas를 무대 영역에 붙이며, 확장이 없으면 확장 탭에서 CinderGL을 불러오라는 안내를 표시합니다. 기기 테두리·상단 및 하단 chrome만 레이아웃 예시입니다.

## Xcode 프로젝트 내보내기

Export 화면에서 C, C++, Objective-C, Swift 언어 모드와 아래 macOS 배포 설정을 선택해 `.xcodeproj`가 포함된 ZIP을 만듭니다.

- **Minimum macOS deployment target:** 12.0, 13.0, 14.0, 15.0 또는 26.0.
- **Architectures:** arm64, x86_64 또는 universal(arm64 + x86_64).
- **Target type:** macOS command-line tool. GUI 앱이나 `.app` 번들이 아닙니다.
- **Code signing:** 기본 비활성화이며 개발팀, signing identity, entitlements, notarization은 설정되지 않습니다. 사용자 배포 시에는 별도 서명·공증 설정이 필요할 수 있습니다.
- **iOS target:** 앱 product와 Bundle Identifier, iOS 배포 버전을 포함합니다. UI shell은 SwiftUI 또는 UIKit에서 선택할 수 있습니다. SwiftUI는 `Image`/`TimelineView`, UIKit은 `UIImageView`/`CADisplayLink`를 사용합니다. 두 shell은 `CinderGL-Bridging-Header.h`로 공통 C API를 호출합니다.

이 프로젝트는 브라우저에서 생성되지만 Xcode로 빌드·실행하려면 macOS와 Xcode가 필요합니다. Windows에서 Xcode 빌드를 수행할 수 있다고 보장하지 않습니다. 생성물의 `README_XCODE.md`에는 선택한 target 설정도 기록됩니다.

## 네이티브 소프트웨어 렌더러

`CinderGLNative.c`는 Apple framework나 외부 그래픽 라이브러리 없이 표준 C와 `math.h`만으로 빌드되는 CPU RGBA8 소프트웨어 renderer입니다. macOS command-line target과 iOS 앱 target이 같은 framework-neutral 코어를 포함합니다. 중심 원점의 Scratch 좌표, 스프라이트 위치·이동·방향·회전 스타일·크기·가시성·모양 인덱스·레이어, ghost/brightness/color 효과, 배경 인덱스/이름 상태를 처리하고, 등록한 텍스처를 framebuffer에 nearest-neighbor 방식으로 그립니다. 네이티브 `CinderGL_SetBackend`는 호환 API의 backend 값을 보관하지만 native renderer는 현재 GPU backend로 전환하지 않습니다.

Xcode 생성 소스에 추가된 `CinderGL.h` API:

- `CinderGL_SetFramebuffer`는 사용자 메모리를 RGBA8 출력 대상으로 지정합니다. 너비·높이·stride·바이트 용량을 검증하며, 해당 메모리는 교체하거나 renderer가 더 이상 사용하지 않을 때까지 호출자가 유지해야 합니다.
- `CinderGL_GetFramebuffer`는 현재 framebuffer와 width/height/stride를 반환합니다. 별도 출력 버퍼를 설정하지 않으면 480×360 기본 framebuffer를 사용합니다. 반환 포인터는 다음 프레임 출력 때 변경될 수 있습니다.
- `CinderGL_RegisterSpriteTexture` 및 `CinderGL_RegisterBackdropTexture`는 RGBA8 픽셀의 복사본을 저장하므로 입력 메모리는 호출 직후 재사용해도 됩니다. 모양과 배경 번호는 1부터 시작합니다.
- `CinderGL_Render`는 현재 장면을 다시 그립니다. 대부분의 장면 조작 함수도 상태 변경 후 자동 렌더링합니다. `CinderGL_ClearTextures`는 등록된 텍스처 복사본을 해제합니다.

사용 순서는 `CinderGL_Init`, 사용자 RGBA8 decoder/loader에서 픽셀 배열 준비, 텍스처 등록, 기존 장면 API 호출, `CinderGL_GetFramebuffer`에서 출력 소비입니다. 생성 프로젝트는 Scratch 프로젝트의 이미지 파일을 자동으로 디코딩·등록하지 않습니다. 앱에서 지원되는 이미지 loader로 RGBA8 데이터를 만들어 등록해야 합니다. 초기 제한은 스프라이트 128개, 텍스처 256개이며 텍스처별 최대 크기는 64 MiB입니다. 색상 효과는 간단한 채널 변환이고, 브라우저 Canvas/WebGL의 정확한 색조 연산과 동일하지 않습니다. 이벤트·클론·스케줄링 및 PNG/SVG decoding API는 제공하지 않습니다.

C renderer는 host `cc`로 컴파일·픽셀 smoke test를 실행할 수 있습니다. Apple 프로젝트 자체를 빌드하려면 여전히 macOS와 Xcode가 필요합니다.
