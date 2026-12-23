# Cinder 개선 요구사항

기존 React·Redux·Webpack 기반 블록형 IDE의 편집기 구조, Cinder 디자인, 프로젝트 저장·불러오기 및 기존 실행 기능을 유지한다. C/C++ 코드 생성과 지원되는 C 프로그램 실행은 IDE의 기능으로 제공한다.

- 무대 그래픽의 표시와 설정 기능을 개선한다. 기존 VM 및 C 그래픽 실행 경로와 충돌하지 않아야 한다.
- 스프라이트 검색·정렬 및 관리 기능을 개선한다. 기존 선택·복제·삭제·내보내기와 드래그 순서가 손상되지 않아야 한다.
- 사용자 화면의 TurboWarp 제품 상표·표기·로고는 제거하고 Cinder로 통일한다. 실행에 필요한 패키지 식별자, 호환성 데이터, 실제 외부 서비스 URL 및 원저작권 고지는 임의로 변경하지 않는다.
- 기존 Cinder 자체 아이콘을 파비콘 및 관련 아이콘으로 사용하며 새 상표 이미지를 생성하지 않는다.
- Scratch 특집 프로젝트 영역과 해당 진입 버튼을 제거한다. 기존 사용자 프로젝트 불러오기는 유지한다.
- 문의하기는 편집기, 홈페이지, 애드온 설정, 시작 오류 안내에서 https://github.com/Megiddo-Cmd/Cinder/issues 로 연결한다.
- 실제 사용하는 TurboWarp 코드·패키지·리소스의 원출처와 적용 라이선스를 구분해 정확히 고지한다. 기존 GPL·MPL 및 필요한 저작권 전문을 보존한다.
- CinderGL은 C 헤더 API를 제공하고 현재 Scratch 프로젝트의 스프라이트·모양 데이터를 복사해 독립 렌더러에서 처리한다. Scratch VM은 최종 캔버스 표시만 담당하며 VM의 스프라이트·무대 상태를 CinderGL 호출로 변경하지 않는다.
- 확장은 사용자가 확장 탭에서 선택해 로드할 때만 활성화한다. C `#include` 블록은 생성 코드의 include 선언만 만들고 확장을 자동 로드·언로드하지 않는다.
- 콘솔은 그래픽 확장 상태가 바뀌어도 배낭 영역의 기존 dock 위치를 유지한다. 그래픽 확장이 비활성 상태일 때 콘솔로 무대를 대체하지 않고, 무대 위에 그래픽 사용 불가 안내를 표시한다.
- 현재 요청 범위: CinderGL에 GPU 렌더링 경로를 추가한다. 브라우저에서는 OpenGL ES 호환 WebGL2와 WebGPU를 사용하며, WebGPU가 내부에서 Vulkan을 선택할 수 있어도 직접 Vulkan API 사용이라고 표시하지 않는다. 기존 Canvas2D 경로는 호환성 fallback으로 유지한다.
- 현재 요청 범위: 상단바에서 Console CLI, Desktop App, Xcode Project를 고르고 Xcode 언어(C, C++, Objective-C, Swift)와 제품 템플릿을 지정할 수 있게 한다. iPhone 및 macOS의 Xcode 26 템플릿 카탈로그 전반(앱, Game/AR/Document 계열, App Clip/Messages/Widget 등의 확장 타깃, 테스트 타깃, 정적 라이브러리, Framework, CLI 포함)을 대상에 맞는 `.pbxproj`, 소스/리소스, 타깃 의존성, bundle identity, Info.plist, entitlement, scheme으로 생성한다. 실제 생성·검증되지 않은 템플릿은 지원한다고 표시하지 않는다. Xcode 실행/빌드는 macOS와 해당 Xcode SDK가 필요하며 Windows에서 Xcode 실행을 보장하지 않는다.
- iOS 앱 프로젝트는 SwiftUI/UIKit 선택을 제공할 수 있다. Xcode iOS 앱 타깃 선택 시 편집기의 기본 Scratch 무대 대신 같은 독립 CinderGL snapshot preview를 사용하는 iPhone stage simulator를 표시하고, 다른 제품 유형에서는 Scratch 무대를 유지한다. 앱 타깃 생성과 웹 편집기 내 simulator preview는 별개 기능으로 둔다.
- Xcode 배포 대상·아키텍처·제품 유형은 대상 플랫폼에서 의미 있는 선택지만 표시한다. macOS 코드 서명은 기본 비활성화이며 개발팀·identity·공증을 자동 설정하지 않는다. Xcode 내보내기와 무대 미리보기 모두 프로젝트 종류 및 언어 선택과 동기화한다.
- macOS Xcode target의 CinderGL은 표준 C의 portable CPU RGBA8 software renderer다. C API는 caller-owned framebuffer 설정·조회, 복사 기반 RGBA 텍스처 등록, 스프라이트 위치·크기·방향·가시성·모양·레이어, 배경 및 기본 효과 렌더링을 지원한다. 네이티브 GPU backend, PNG/SVG decoding, Scratch 이벤트·클론 semantics는 범위 밖이며 앱은 Scratch 자산을 RGBA8로 디코딩해 직접 등록해야 한다.
- iOS 무대 시뮬레이터는 iPhone/iPad 비율을 지원하는 가벼운 preview-only CinderGL renderer다. 내보내기 창의 미리보기와 편집기 기본 무대 대체 표시 모두 현재 프로젝트의 stage/sprite/costume snapshot을 복사해 렌더링한다. 확장 탭에서 사용자가 CinderGL을 로드할 필요가 없으며, renderer는 확장을 등록·활성화하거나 VM 무대·스프라이트 상태를 변경하지 않는다. 유리 렌더링은 시뮬레이터 미리보기 안에서만 적용한다.
- 전역 소스 언어(C/C++/Objective-C/Swift)는 상단바에서 선택하고 `.cb1`에 저장·복원한다. 내보내기 설정, 확장 목록, 이미 로드된 확장 카테고리의 블록 표시가 같은 선택을 따른다. 언어가 바뀌면 호환되지 않는 카테고리는 숨기되 확장을 자동 unload하거나 프로젝트 블록 데이터를 삭제하지 않는다.
- CinderGL 스크래치형 블록/카테고리는 확장 탭에서 `cindergl`을 불러온 뒤에만 표시한다. 프로젝트 언어가 바뀌어도 지원 언어에 맞춰 Cinder 확장 블록 카테고리를 다시 필터링한다.
- iOS 앱 타깃을 포함한 Xcode 템플릿은 적절한 SwiftUI/UIKit 또는 플랫폼별 진입 코드를 생성한다. 기존 블록 편집기를 유지하며, 일반 앱 UI 편집과 Xcode 특수 템플릿의 기능은 실제로 생성·검증된 범위만 제공한다.
- 검증: 변경 로직에 대한 지속적인 단위 테스트, 기존 테스트, 린트, Webpack 빌드 및 HTTP 응답 검사. GPU 경로는 지원 가능한 브라우저 capability를 구분하고 fallback을 검증한다. 저장소 변경은 원본 Cinder GitHub 저장소에 반영하며, 라이브 사이트의 수동 배포는 이 작업 범위가 아니다.
