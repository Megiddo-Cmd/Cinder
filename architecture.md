# Cinder 기존 아키텍처

Cinder는 React 16, Redux, CSS Modules와 Webpack을 사용하는 기존 편집기다. `src/playground`는 홈페이지·편집기·임베드·애드온·크레딧 진입점을 제공한다. `src/components`와 `src/containers`는 UI와 상태를 분리하며, `vm`은 포함된 가상 머신이다. WebAssembly C 실행 및 프로젝트 저장 경로는 유지한다.

기존 UI는 Cinder의 주황색 자체 브랜드와 현재 편집기 레이아웃을 유지한다. 번역은 기존 추가 번역 병합 경로를 사용하고 문의 URL은 브랜드 상수로 공유한다. 사용자 브랜딩과 법적 고지를 분리하며, 라이선스 페이지는 정적 배포에도 포함한다.

CinderGL 브라우저 확장은 `vm/src/extensions/cinder_cindergl`에 Scratch 프로젝트에서 복사한 독립 장면 상태를 보유하고 `cinder_canvas_helper`에 결과 캔버스만 전달한다. WebGL2, WebGPU 및 Canvas2D fallback은 같은 sprite snapshot/scene state를 사용하며 WebGPU는 직접 Vulkan API가 아니다. 브라우저 편집기의 iOS 앱 제품 유형은 기본 Scratch Stage를 iPhone 프레임으로 교체할 수 있지만, 별도 preview-only CinderGL instance가 snapshot을 복사해 그리며 VM renderer target을 바꾸거나 확장을 로드하지 않는다. 내보내기 창의 iOS preview도 같은 격리 규칙을 따른다.

Xcode export는 `src/lib/cinder-xcode-export.js`의 순수 project/template generator와 기존 Cinder export modal을 사용하고 ZIP으로 내려받는다. top bar는 Console CLI, Desktop App, Xcode Project와 C/C++/Objective-C/Swift source mode를 공유한다. Xcode template registry는 iPhone/macOS의 단일 target 제품과 앱 extension/test 등의 multi-target template을 구분해 `.pbxproj`, Info.plist, bundle IDs, target dependencies, entitlements, schemes 및 소스를 구성해야 한다. `XCODE_TARGET_TYPES`의 유형만 실제 완전한 scaffold가 생성될 때 활성 선택지로 제공한다. 기존 macOS CLI는 최소 배포 대상과 arm64/x86_64/universal 아키텍처, 서명 기본 비활성화를 유지한다. 특수 App Clip, Widget, Messages, AR, Document, Game, test/extension templates는 Apple 문서상의 의존 관계와 entitlement를 반영하고, Xcode 26/Mac에서 확인할 수 없는 산출물은 검증되지 않았다고 표시한다. Windows에서 Xcode 실행을 보장하지 않으며 서명·공증은 별도 설정이다. 유리 효과는 브라우저 미리보기 전용이다.

관리형 개발 환경은 원본 저장소와 분리된 복사본이며, 원본 GitHub 저장소 이력은 보존한다. 개발 서버는 `npm start -- --host 0.0.0.0 --port 3000`, 정적 결과는 `build/`다. 데이터베이스 및 서버 기능을 새로 추가하지 않는다.
