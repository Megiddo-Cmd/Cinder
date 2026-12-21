# CinderGL 그래픽 및 Xcode 내보내기

## 브라우저 렌더링 경로

CinderGL은 C 헤더 기반 API를 제공하며 Scratch 프로젝트에서 복사한 스프라이트·모양 데이터를 독립 장면 상태로 렌더링합니다. Scratch VM은 결과 캔버스만 표시하고, CinderGL 호출이 VM의 원래 스프라이트 또는 무대 상태를 변경하지 않습니다. 확장은 사용자가 확장 탭에서 명시적으로 로드해야 합니다. C `#include` 블록은 생성 소스에 include 선언만 추가하며 확장을 자동으로 로드하지 않습니다.

- **Canvas2D**는 호환성을 위한 기본 경로이자 GPU 초기화 실패 시 fallback입니다.
- **OpenGL 호환 경로**는 브라우저 WebGL2를 사용합니다. 이는 브라우저의 OpenGL ES 스타일 API이지, 네이티브 데스크톱 OpenGL 컨텍스트가 아닙니다.
- **Vulkan 호환 선택지**는 브라우저 WebGPU를 사용합니다. WebGPU는 API 추상화이며 브라우저·드라이버가 내부에서 Vulkan, Metal 또는 Direct3D를 선택할 수 있습니다. 따라서 이 모드는 직접 Vulkan API를 호출하거나 Vulkan backend를 강제하지 않습니다.

GPU 기능은 브라우저와 드라이버 지원에 의존합니다. 미지원 또는 초기화 실패 시 Canvas2D fallback을 사용합니다.

## Xcode 프로젝트 내보내기

Export 화면에서 C, C++, Objective-C, Swift 언어 모드와 아래 macOS 배포 설정을 선택해 `.xcodeproj`가 포함된 ZIP을 만듭니다.

- **Minimum macOS deployment target:** 12.0, 13.0, 14.0, 15.0 또는 26.0.
- **Architectures:** arm64, x86_64 또는 universal(arm64 + x86_64).
- **Target type:** macOS command-line tool. GUI 앱이나 `.app` 번들이 아닙니다.
- **Code signing:** 기본 비활성화이며 개발팀, signing identity, entitlements, notarization은 설정되지 않습니다. 사용자 배포 시에는 별도 서명·공증 설정이 필요할 수 있습니다.

이 프로젝트는 브라우저에서 생성되지만 Xcode로 빌드·실행하려면 macOS와 Xcode가 필요합니다. Windows에서 Xcode 빌드를 수행할 수 있다고 보장하지 않습니다. 생성물의 `README_XCODE.md`에는 선택한 target 설정도 기록됩니다.

### 네이티브 그래픽 한계

현재 내보내기에 포함된 `CinderGLNative.c`는 링크 가능한 no-op placeholder입니다. 경고를 출력할 뿐 그래픽을 그리지 않습니다. 브라우저의 WebGL2/WebGPU 구현은 Xcode native framework로 패키징되지 않으며, Xcode 내보내기에서는 사용할 수 없습니다.
