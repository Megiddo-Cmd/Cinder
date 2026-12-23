# Cinder Extensions / Cinder 확장 기능

This guide documents the extension cards and Cinder-specific blocks currently present in the repository. It distinguishes blocks that generate C source from operations that the embedded browser compiler can actually execute. Cinder is not a full C or C++ toolchain.

이 문서는 저장소에 실제로 등록된 확장 카드와 Cinder 전용 블록을 안내합니다. C 코드를 생성하는 블록과 브라우저 내장 컴파일러에서 실제 실행할 수 있는 기능을 구분합니다. Cinder의 내장 도구는 완전한 C 또는 C++ 툴체인이 아닙니다.

## Available extensions / 사용 가능한 확장

The extension catalogue is `src/lib/libraries/extensions/index.jsx`.

확장 카탈로그는 `src/lib/libraries/extensions/index.jsx`에 정의되어 있습니다.

| Extension / 확장 | Purpose / 용도 | Notes / 참고 |
| --- | --- | --- |
| **SDL (`SDL.h`)** | 2D graphics, window setup and input-related SDL blocks. / 2D 그래픽, 창 설정 및 입력 관련 SDL 블록 | The current embedded graphics bridge handles initialization, window creation, draw color, clear, filled rectangle, line, present, delay and quit. / 내장 그래픽 브리지는 초기화, 창 생성, 그리기 색, 화면 지우기, 채워진 사각형, 선, 표시, 지연, 종료를 처리합니다. |
| **raylib (`raylib.h`)** | Window and simple 2D drawing blocks. / 창과 기본 2D 그리기 블록 | The embedded bridge handles window setup, begin/end drawing, background clear, rectangle, circle, line, text, close and window-close polling. / 내장 브리지는 창 설정, 그리기 시작·종료, 배경 지우기, 사각형·원·선·문자열 그리기, 창 닫기 및 닫힘 상태 확인을 처리합니다. |
| **CinderGL (`CinderGL.h`)** | Independently renders copied Scratch sprite, costume and backdrop data to a Cinder-owned canvas. / 복사한 Scratch 스프라이트·모양·배경 데이터를 Cinder 전용 캔버스에 독립 렌더링 | Load it explicitly from the Extensions tab. Browser rendering supports Canvas2D fallback, WebGL2 and WebGPU. Xcode exports include a portable native CPU RGBA renderer and texture/framebuffer APIs; apps must register decoded pixel buffers. / 확장 탭에서 직접 불러와야 합니다. 브라우저 렌더링은 Canvas2D fallback, WebGL2, WebGPU를 지원합니다. Xcode 내보내기는 이식 가능한 네이티브 CPU RGBA 렌더러와 텍스처·프레임버퍼 API를 포함하며 앱에서 디코딩한 픽셀 버퍼를 등록해야 합니다. |
| **stdio (`stdio.h`)** | Standard I/O-related C blocks, including formatted output and file-related block generation. / 형식화 출력 및 파일 관련 코드 생성을 포함한 표준 입출력 C 블록 | In the embedded compiler, the implemented output subset is `printf`, `puts` and `putchar`; see limitations below. / 내장 컴파일러에서 구현된 출력 하위 집합은 아래 제한사항의 `printf`, `puts`, `putchar`입니다. |
| **stdlib (`stdlib.h`)** | Standard utility and memory-related C blocks. / 표준 유틸리티 및 메모리 관련 C 블록 | A recognized header does not imply that every standard-library function is implemented by the browser runtime. / 헤더를 인식한다고 해서 모든 표준 라이브러리 함수가 브라우저 런타임에 구현된 것은 아닙니다. |

CinderGL blocks appear as the **CinderGL Sprites** category, and the extension tab includes a separately selectable **CinderGL (CinderGL.h)** card. An `#include` block only emits source text; it never loads or unloads an extension. CinderGL snapshots current-project sprite/costume assets and read-only state into its own renderer. The VM receives only the finished canvas for display; CinderGL changes its own scene state rather than calling VM target setters.

CinderGL 블록은 **CinderGL 스프라이트** 카테고리에 나타나며 확장 탭에서 별도로 선택할 수 있는 **CinderGL (CinderGL.h)** 카드도 제공합니다. `#include` 블록은 코드만 생성하며 확장을 불러오거나 해제하지 않습니다. CinderGL은 현재 프로젝트의 스프라이트·모양 데이터를 복사해 자체 렌더러에 저장합니다. VM은 완성된 캔버스 표시만 맡고, CinderGL은 VM target setter를 호출하지 않고 독립 장면 상태를 바꿉니다.

## CinderGL operations / CinderGL 기능

The current CinderGL blocks support:

현재 CinderGL 블록이 지원하는 기능은 다음과 같습니다.

- Initialize CinderGL. / CinderGL 초기화
- Draw a named sprite at x/y coordinates and a size. / 이름으로 지정한 스프라이트를 x/y 좌표와 크기로 표시
- Change a sprite costume by 1-based costume number; show or hide a sprite. / 1부터 시작하는 모양 번호로 모양 변경, 스프라이트 표시·숨김
- Set a sprite's color, ghost or brightness effect. / 스프라이트의 색깔·유령·밝기 효과 설정
- Set sprite position, direction, size, rotation style and layer order; step costumes forward/backward. / 스프라이트 위치·방향·크기·회전 방식·레이어 순서 설정, 모양 앞·뒤로 변경
- Change the stage backdrop by 1-based index or by name. / 1부터 시작하는 번호 또는 이름으로 무대 배경 변경

The browser CinderGL renderers include Canvas 2D, WebGL2, and WebGPU paths; Xcode exports bundle a separate software renderer rather than those browser GPU backends. The iOS project generator can create SwiftUI or UIKit shells. Platform requirements and the exact role of WSM must be validated before promising that Xcode projects can be built or run on Windows.

브라우저 CinderGL은 Canvas 2D, WebGL2, WebGPU 경로를 제공하고, Xcode 내보내기는 브라우저 GPU 경로와 별개인 소프트웨어 렌더러를 포함합니다. iOS 프로젝트 생성기는 SwiftUI 또는 UIKit 셸을 만들 수 있습니다. Xcode 프로젝트를 Windows에서 빌드·실행할 수 있다고 안내하기 전에 플랫폼 요구사항과 WSM의 정확한 역할을 검증해야 합니다.

## Embedded compiler and runtime limits / 내장 컴파일러 및 런타임 제한

The browser runner translates a limited C-like subset directly into WebAssembly; it does not invoke a system C compiler. The current parser is primarily integer-based. It handles basic integer arithmetic and comparisons, variables, `if`/`else`, `while`, `for`, `return`, and selected calls. It does **not** provide general C semantics, floating-point arithmetic, arbitrary pointer or array behavior, general function linking, or full standard-library implementations. C++ is not supported by this embedded compiler.

브라우저 실행기는 시스템 C 컴파일러를 호출하지 않고 제한된 C 유사 문법을 WebAssembly로 직접 변환합니다. 현재 파서는 주로 정수 기반이며 기본 정수 산술·비교, 변수, `if`/`else`, `while`, `for`, `return` 및 일부 함수 호출을 처리합니다. 일반적인 C 의미 체계, 부동소수점 연산, 임의의 포인터·배열 동작, 일반 함수 링크, 표준 라이브러리 전체 구현은 제공하지 않습니다. 이 내장 컴파일러는 C++를 지원하지 않습니다.

The implemented embedded output calls are `printf`, `puts` and `putchar`; `printf` supports a limited single-value formatting path, not the complete C formatting rules. The recognized `abs`, `rand`, `cinder_graphics` and `cinder_should_close` calls are also handled by the compiler/runtime. Other library calls may be emitted as C text by a block generator yet remain unimplemented in the embedded runner. In particular, do not assume that file I/O, `scanf`, `malloc`, or every `stdlib.h` function works in the browser just because a corresponding block or header is available. Header recognition and local-header preprocessing are not equivalent to linking a native C library.

내장 실행기에서 구현된 출력 호출은 `printf`, `puts`, `putchar`이며, `printf` 서식 처리는 일부 단일 값 경로에 한정되어 C 전체 서식 규칙을 지원하지 않습니다. `abs`, `rand`, `cinder_graphics`, `cinder_should_close`도 컴파일러·런타임에서 처리합니다. 블록 생성기가 C 코드를 출력하더라도 다른 라이브러리 호출이 내장 실행기에서 구현되어 있다는 뜻은 아닙니다. 특히 파일 입출력, `scanf`, `malloc` 또는 모든 `stdlib.h` 함수가 대응 블록이나 헤더가 있다는 이유만으로 브라우저에서 동작한다고 가정하지 마세요. 헤더 인식과 사용자 헤더 전처리는 네이티브 C 라이브러리 링크와 다릅니다.

Compiler syntax errors that reach the parser include the compiler-input line and column in their message. If headers are expanded during preprocessing, these coordinates refer to the compiler's preprocessed input rather than a complete source map back to the original block or header file.

파서가 감지한 문법 오류 메시지에는 컴파일 입력의 행과 열이 표시됩니다. 전처리 과정에서 헤더가 확장된 경우 이 좌표는 원래 블록이나 헤더 파일로 역매핑된 전체 소스 맵이 아니라 전처리 후 컴파일 입력을 기준으로 합니다.

## Adding or changing an extension / 확장 추가·수정 위치

When contributing an extension or block family, update and test the relevant layers together:

확장 또는 블록 종류를 기여할 때는 관련 계층을 함께 수정하고 테스트하세요.

1. **Catalogue and extension implementation:** add the user-visible entry and metadata in `src/lib/libraries/extensions/index.jsx`; keep the extension implementation under `src/lib/libraries/extensions/<extension-id>/`.
2. **Block definitions:** add or update Cinder C block specifications in `src/lib/cinder-block-specs.js`, or the relevant extension block definitions.
3. **C generation:** map opcodes to valid C in `src/lib/cinder-c-generator.js`. For browser execution, generated C must use operations the embedded compiler and host bridge implement.
4. **Execution bridge:** add or update compiler behavior in `src/lib/cinder-wasm-compiler.js` and the runtime bridge in `compileAndRunC` when required. Keep native C generation and browser-host behavior clearly distinguished.
5. **Regression tests:** add focused tests under `test/unit/` for generated source, compilation, runtime bridge calls and error behavior as appropriate. Run `npm test` and `npm run webpack -- --mode production` before proposing the change.

1. **카탈로그와 확장 구현:** `src/lib/libraries/extensions/index.jsx`에 사용자에게 표시되는 항목과 메타데이터를 추가하고, 구현 파일은 `src/lib/libraries/extensions/<extension-id>/` 아래에 둡니다.
2. **블록 정의:** `src/lib/cinder-block-specs.js` 또는 해당 확장 블록 정의에 Cinder C 블록 명세를 추가·수정합니다.
3. **C 코드 생성:** `src/lib/cinder-c-generator.js`에서 opcode를 유효한 C 코드로 매핑합니다. 브라우저 실행까지 지원하려면 생성된 C가 내장 컴파일러와 호스트 브리지에서 구현된 연산만 사용해야 합니다.
4. **실행 브리지:** 필요한 경우 `src/lib/cinder-wasm-compiler.js`의 컴파일러 동작과 `compileAndRunC`의 런타임 브리지를 수정합니다. 네이티브 C 코드 생성과 브라우저 호스트 동작을 명확히 구분하세요.
5. **회귀 테스트:** 변경에 맞춰 생성 코드, 컴파일, 런타임 브리지 호출, 오류 동작 등을 `test/unit/`에 집중 테스트로 추가합니다. 변경 제안 전에 `npm test`와 `npm run webpack -- --mode production`을 실행하세요.

## Source of truth / 기준 코드

The implementation references for this guide are `src/lib/libraries/extensions/index.jsx`, `src/lib/cinder-block-specs.js`, `src/lib/cinder-c-generator.js`, and `src/lib/cinder-wasm-compiler.js`. Update this document when those implementations change so that it remains an inventory of implemented behavior rather than a promise of future features.

이 문서의 구현 기준은 `src/lib/libraries/extensions/index.jsx`, `src/lib/cinder-block-specs.js`, `src/lib/cinder-c-generator.js`, `src/lib/cinder-wasm-compiler.js`입니다. 미래 기능을 약속하는 문서가 아니라 실제 구현 목록으로 유지되도록 해당 코드가 바뀌면 문서도 갱신하세요.
