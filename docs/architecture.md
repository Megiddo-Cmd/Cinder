# Cinder architecture

## Intended desktop arrangement

The Electron shell launches the hosted TurboWarp Scratch GUI with its layout/styles unchanged; native compiler/preview actions are provided through the application menu, and the isolated native stage viewer uses a narrow preload bridge. The GUI's own preview still runs through its JavaScript VM; the C native preview is opened separately and currently requires selecting the project again. The intended endpoint remains JavaScript for editing UI only, with native C project execution/stage rendering in the editor. That stage replacement is not yet implemented. By default the editor is remote; `CINDER_EDITOR_URL` can point at a local instance.

The native runtime currently exposes a C API for stage state, sprite movement, turning, cubes, and software rendering to an RGBA buffer. A native preview command executes a limited set of green-flag scripts and writes the rendered frame as raw RGBA. It draws simple triangular placeholder sprites and wireframe cubes; it does not yet decode Scratch costumes, render vector assets, play sounds, clone sprites, or schedule concurrent scripts.

## Compiler prototype

The command-line compiler reads a Scratch project JSON document or an `.sb3` archive (only `project.json` is read):

```text
cinder-compile <pspdev|dotnet> <project.json> [output-file]
```

It limits the project JSON document to 64 MiB and currently recognizes green-flag scripts containing:

- motion: move steps, change/set x or y, go to x/y, turn left/right;
- looks: say/think a literal text input;
- data: set/change a variable;
- control: repeat, repeat-until, forever, if, if/else, and wait;
- arithmetic, logical, and numeric comparison reporters used by supported blocks.

Unsupported blocks are reported to stderr as warnings and omitted from generated source. This is intentionally not a compatibility guarantee: scripts with unsupported blocks do not preserve full Scratch behavior. The generated output currently uses a small console-oriented stage model, not the native preview renderer. Desktop export can generate a PSPDEV `Makefile` project that packages as `EBOOT.PBP` using the installed PSPSDK make rules and a buildable .NET 11 `.csproj`; the PSP package path remains unverified on a Windows/WSL2 host.

## Extensions and toolchains

The three `extensions/*/manifest.json` files reserve stable extension IDs and describe intended targets. The compiler recognizes PSP frame-wait, .NET console-output, and 3D cube transform blocks, but the manifests do not yet register blocks in Scratch GUI. The native preview renders wireframe cubes; generated C/C++ and C# programs render a wireframe cube to `cinder-stage.ppm`. The desktop toolchain manager installs the latest .NET 11 SDK into a versioned directory under `userData/library/toolchains/dotnet`, after verifying the SHA-512 hash in Microsoft's official release metadata. It also detects system/library .NET installations and WSL2 distributions. Desktop builds can compile exported .NET projects and verify `CinderProject.dll`. On Windows, the manager can provision a verified official PSPDEV release into a supported WSL2 distribution and invoke the generated PSPDEV Makefile there, checking the resulting `EBOOT.PBP`; both WSL-specific paths have simulated tests but have not been validated on Windows/WSL2.

## Compatibility, licensing, and security

Before bundling upstream editor code, confirm the exact TurboWarp repository revision, dependency notices, and redistribution obligations. Native project import should validate block graph references and impose resource limits before compilation. Toolchain downloads must be integrity checked and extracted without path traversal; installer failures must be surfaced to the user.
