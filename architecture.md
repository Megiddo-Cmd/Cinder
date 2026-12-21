# Cinder 기존 아키텍처

Cinder는 React 16, Redux, CSS Modules와 Webpack을 사용하는 기존 편집기다. `src/playground`는 홈페이지·편집기·임베드·애드온·크레딧 진입점을 제공한다. `src/components`와 `src/containers`는 UI와 상태를 분리하며, `vm`은 포함된 가상 머신이다. WebAssembly C 실행 및 프로젝트 저장 경로는 유지한다.

기존 UI는 Cinder의 주황색 자체 브랜드와 현재 편집기 레이아웃을 유지한다. 번역은 기존 추가 번역 병합 경로를 사용하고 문의 URL은 브랜드 상수로 공유한다. 사용자 브랜딩과 법적 고지를 분리하며, 라이선스 페이지는 정적 배포에도 포함한다.

CinderGL 브라우저 확장은 `vm/src/extensions/cinder_cindergl`에 Scratch 프로젝트에서 복사한 독립 장면 상태를 보유하고 `cinder_canvas_helper`에 결과 캔버스만 전달한다. WebGL2, WebGPU 및 Canvas2D fallback은 같은 sprite snapshot/scene state를 사용하며 WebGPU는 직접 Vulkan API가 아니다. macOS Xcode export에는 별개인 portable C RGBA software renderer가 포함되어 텍스처를 복사 등록하고 framebuffer를 그린다. 내보내기 창의 iOS 영역은 앱 빌드가 아니라 기존 블록 편집기에서 작성한 프로젝트 무대의 가벼운 화면 비율 시뮬레이터다. 별도의 preview-only CinderGL instance가 현재 프로젝트의 target/costume 데이터를 복사해 렌더링하며, 확장 등록·VM stage 연결·사용자 확장 로드 없이 종료 시 renderer/canvas를 해제한다. 편집기 상단바에서는 Console CLI/Desktop App 타입과 C/C++/Objective-C/Swift Xcode 언어를 설정하고 내보내기 창과 공유한다.

Xcode export는 `src/lib/cinder-xcode-export.js`의 순수 프로젝트 generator와 기존 Cinder export modal을 사용한다. `.xcodeproj` 디렉터리, 선택 언어의 진입 파일, native renderer, header 및 README를 JSZip으로 묶어 브라우저에서 내려받는다. 사용자가 고른 C/C++/Objective-C/Swift command-line target으로 macOS를 내보내며 최소 deployment target과 arm64/x86_64/universal ARCHS를 선택한다. 내보내기 창은 iOS `.app` 생성/빌드를 제공하지 않고, iPhone/iPad 비율의 독립 무대 시뮬레이터에서 기존 블록 프로젝트의 CinderGL 렌더링을 미리 보여준다. macOS CLI의 code signing은 기본적으로 꺼져 있고 development team/signing identity/notarization 설정은 포함하지 않는다. Xcode 빌드/실행은 macOS와 Xcode가 필요하며, 배포 시 서명·공증은 별도 설정이다. Windows WSM 연계는 현재 요청에 없으므로 별도 구현하지 않는다. 유리 효과는 이 브라우저 미리보기에서만 시각적으로 적용하며 생성 프로젝트에는 넣지 않는다.

관리형 개발 환경은 원본 저장소와 분리된 복사본이며, 원본 GitHub 저장소 이력은 보존한다. 개발 서버는 `npm start -- --host 0.0.0.0 --port 3000`, 정적 결과는 `build/`다. 데이터베이스 및 서버 기능을 새로 추가하지 않는다.
