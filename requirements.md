# Cinder 개선 요구사항

기존 React·Redux·Webpack 기반 블록형 C 컴파일러의 편집기 구조, Cinder 디자인, 프로젝트 저장·불러오기 및 기존 실행 기능을 유지한다.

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
- 현재 요청 범위: Cinder 프로젝트를 `.xcodeproj`가 들어 있는 ZIP으로 내보내고 C, C++, Objective-C, Swift 모드를 선택할 수 있게 한다. macOS는 최소 배포 버전(12.0, 13.0, 14.0, 15.0, 26.0), arm64/x86_64/universal 아키텍처를 지원하는 command-line tool target이다. iOS는 제품명·Bundle Identifier·최소 배포 버전과 선택 가능한 SwiftUI/UIKit shell을 포함한 `.app` target이다. macOS 코드 서명은 기본 비활성화이며 개발팀·identity·공증을 자동 설정하지 않는다. 실제 Xcode 빌드에는 macOS와 Xcode가 필요하고 Windows에서 Xcode 실행을 보장하지 않는다.
- Xcode target의 CinderGL은 표준 C의 portable CPU RGBA8 software renderer다. C API는 caller-owned framebuffer 설정·조회, 복사 기반 RGBA 텍스처 등록, 스프라이트 위치·크기·방향·가시성·모양·레이어, 배경 및 기본 효과 렌더링을 지원한다. 네이티브 GPU backend, PNG/SVG decoding, Scratch 이벤트·클론 semantics는 범위 밖이며 앱은 Scratch 자산을 RGBA8로 디코딩해 직접 등록해야 한다. iOS shell은 framebuffer를 SwiftUI 또는 UIKit view로 표시한다.
- iOS 내보내기 UI 미리보기는 생성 native app을 실행하지 않는다. 별도의 preview-only CinderGL renderer가 현재 프로젝트 스냅샷으로 실제 canvas를 즉시 그리며, 확장 탭에서 사용자가 CinderGL을 로드할 필요가 없다. 이 renderer는 확장을 등록·활성화하지 않고 VM 무대·스프라이트 상태를 변경하지 않는다.
- 편집기 상단바에서 Console CLI/Desktop App 프로젝트 타입과 C/C++/Objective-C/Swift Xcode 소스 언어를 설정할 수 있으며, 값은 내보내기 창과 공유한다. iOS/macOS platform, 제품명, Bundle Identifier 및 배포 옵션은 기존 내보내기 창에서 계속 설정한다.
- iOS UI 빌더는 SwiftUI/UIKit 우선으로 UI 요소를 드래그해 배치하고, VStack/HStack 등의 유효한 컨테이너에만 자식 요소가 스냅되도록 한다. 내부 구조화 트리에서 SwiftUI/UIKit 소스 텍스트와 자동 적층된 시각 블록을 생성하며, 같은 레이아웃을 기기 미리보기와 Xcode export에서 사용한다. 임의의 Swift 코드는 실행·삽입하지 않는다.
- 검증: 변경 로직에 대한 지속적인 단위 테스트, 기존 테스트, 린트, Webpack 빌드 및 HTTP 응답 검사. GPU 경로는 지원 가능한 브라우저 capability를 구분하고 fallback을 검증한다. 저장소 변경은 원본 Cinder GitHub 저장소에 반영하며, 라이브 사이트의 수동 배포는 이 작업 범위가 아니다.
