# Cinder

Cinder is a native-code Scratch-compatible desktop platform in early development. Its goal is to preserve the Scratch editing experience while running projects in a native C runtime and exporting PSPDEV C/C++ and .NET C# projects.

> **Current state:** the repository contains an Electron shell for the hosted TurboWarp editor, a native compiler/preview prototype, a C stage renderer, extension block prototypes, app-managed .NET installation, WSL2 PSPDEV provisioning, and the supplied Cinder icon. The upstream editor layout is unchanged. The GUI's own preview still uses its JavaScript VM; Cinder's native preview is available as a separate desktop window. Full VM compatibility, native-stage replacement inside the editor, and complete target build runtimes remain unfinished.

## Build and test

Requirements: Rust/Cargo, a C11 compiler, and `make`.

```sh
make test
make compiler
```

Start the Windows-first desktop shell after building the native binaries:

```sh
make compiler
cd apps/desktop
npm install
npm start
```

Publishing a GitHub Release tagged with a semantic version such as `v0.2.0` runs `.github/workflows/desktop-release.yml`. It builds the native tools and an unsigned Windows x64 NSIS installer, then uploads `Cinder-Setup-<version>-win-x64.exe` to that release. To run it manually, choose the workflow on the default branch, select **Run workflow**, and enter an existing release tag; manual runs use the latest default-branch source so packaging fixes can be applied without moving the release tag. Windows/macOS/Linux installers are not currently produced.

The shell launches the hosted TurboWarp editor without changing its UI and requires an internet connection. Set `CINDER_EDITOR_URL` to use a locally hosted editor build. Its **File** menu can open a selected project in the C native preview window, export supported blocks as C or C# source, or export a PSPDEV Makefile project and a .NET 11 project. The project must currently be selected separately in the editor and native preview. **Build PSPDEV EBOOT** generates a PSPDEV project, invokes `make` in the installed WSL2 toolchain, and checks for `EBOOT.PBP`; this Windows-specific build path has simulated tests but has not been validated on a Windows/WSL2 machine. **Build .NET project** builds the generated `.csproj` with the detected .NET SDK and verifies `CinderProject.dll`. **Tools → Install .NET SDK to app library** downloads the current .NET 11 SDK from Microsoft's release metadata, verifies its published SHA-512 hash, and installs it under the app's library. On Windows, **Tools → Install PSPDEV in WSL2** provisions the verified official PSPDEV release into a supported WSL2 distribution; this provisioning path also needs Windows/WSL2 validation. **Tools → Toolchain status** reports the app library path, detected .NET SDK, and WSL2/PSPDEV state.

Compile the example Scratch project to target source:

```sh
cargo run --manifest-path compiler/Cargo.toml -- pspdev tests/fixtures/basic-project.json /tmp/cinder-project.c
cargo run --manifest-path compiler/Cargo.toml -- dotnet tests/fixtures/basic-project.json /tmp/Program.cs
cargo run --manifest-path compiler/Cargo.toml --bin cinder-preview -- tests/fixtures/basic-project.json /tmp/cinder-frame.rgba
```

The compiler accepts either an extracted Scratch 3 project JSON file or an `.sb3` archive. It reads only `project.json` from an archive and enforces a 64 MiB limit on that document. Unsupported blocks produce warnings; there is no JavaScript execution fallback. The native preview renders basic sprites and wireframe cubes. Supported 3D exports render a wireframe cube to `cinder-stage.ppm` when the generated C/C++ or C# program runs. Extension registration in the editor and extension toolchain provisioning are not implemented.

## Repository layout

- `compiler/` — native Rust compiler that reads Scratch project JSON and emits C or C#.
- `native/runtime/` — C11 stage state, software sprite/cube renderer, and the native `.rgba` preview host.
- `apps/desktop/` — Electron shell, native preview window, and secure native-process bridge.
- `extensions/` — initial PSPDEV, .NET, and 3D extension manifests (currently scaffold metadata).
- `assets/cinder-icon.*` — source artwork and desktop-ready PNG/ICO versions of the supplied Cinder icon.
- `docs/architecture.md` — current architecture, supported compiler subset, and remaining integration work.
