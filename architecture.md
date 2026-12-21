# Cinder 기존 아키텍처

Cinder는 React 16, Redux, CSS Modules와 Webpack을 사용하는 기존 편집기다. `src/playground`는 홈페이지·편집기·임베드·애드온·크레딧 진입점을 제공한다. `src/components`와 `src/containers`는 UI와 상태를 분리하며, `vm`은 포함된 가상 머신이다. WebAssembly C 실행 및 프로젝트 저장 경로는 유지한다.

기존 UI는 Cinder의 주황색 자체 브랜드와 현재 편집기 레이아웃을 유지한다. 번역은 기존 추가 번역 병합 경로를 사용하고 문의 URL은 브랜드 상수로 공유한다. 사용자 브랜딩과 법적 고지를 분리하며, 라이선스 페이지는 정적 배포에도 포함한다.

CinderGL은 `vm/src/extensions/cinder_cindergl`에 독립 장면 상태를 보유하고 `cinder_canvas_helper`에 결과 캔버스만 전달한다. Backend 선택은 C API에서 renderer facade로 전달하고, WebGL2와 WebGPU backend는 동일한 스프라이트 snapshot/scene state를 소비한다. Canvas2D는 backend 초기화 실패 및 미지원 환경의 fallback으로 남긴다. WebGPU를 직접 Vulkan API라고 부르지 않으며, 브라우저·드라이버의 선택된 API를 강제하지 않는다.

Xcode export는 `src/lib/cinder-xcode-export.js`의 순수 프로젝트 generator와 기존 Cinder export modal을 사용한다. `.xcodeproj` 디렉터리, 선택된 언어의 진입 파일, 생성 Cinder 소스, README를 JSZip으로 묶어 브라우저에서 내려받는다. UI에서 macOS 최소 deployment target과 arm64/x86_64/universal ARCHS를 선택해 Xcode build settings에 적용한다. target은 macOS command-line tool이며 code signing은 기본적으로 꺼져 있고 development team/signing identity/notarization 설정은 포함하지 않는다. Xcode 빌드/실행은 사용자 macOS/Xcode 환경에서 수행되며, 배포 시 서명·공증은 별도 설정이다. Windows WSM 연계는 현재 요청에 없으므로 별도 구현하지 않는다.

관리형 개발 환경은 원본 저장소와 분리된 복사본이며, 원본 GitHub 저장소 이력은 보존한다. 개발 서버는 `npm start -- --host 0.0.0.0 --port 3000`, 정적 결과는 `build/`다. 데이터베이스 및 서버 기능을 새로 추가하지 않는다.
