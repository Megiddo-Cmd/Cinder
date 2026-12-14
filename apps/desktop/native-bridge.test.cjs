const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const {compileProject, exportTargetProject, renderNativePreview} = require('./native-bridge.cjs');
const project = path.resolve(__dirname, '../../tests/fixtures/basic-project.json');

test('native bridge compiles project code for PSPDEV and .NET', async () => {
    const [pspdev, dotnet] = await Promise.all([
        compileProject('pspdev', project),
        compileProject('dotnet', project)
    ]);

    assert.match(pspdev.source, /int main\(void\)/);
    assert.match(dotnet.source, /public static class Program/);
    assert.equal(pspdev.diagnostics, '');
    assert.equal(dotnet.diagnostics, '');
});

test('native bridge returns a fixed-size C-rendered stage frame', async () => {
    const frame = await renderNativePreview(project);

    assert.equal(frame.width, 480);
    assert.equal(frame.height, 360);
    assert.equal(frame.rgba.length, 480 * 360 * 4);
    const hasNativeSprite = Array.from({length: frame.width * frame.height}, (_, index) => {
        const offset = index * 4;
        return frame.rgba[offset] === 255 && frame.rgba[offset + 1] === 75 && frame.rgba[offset + 2] === 75;
    }).some(Boolean);
    assert.ok(hasNativeSprite);
});

test('native bridge rejects unsupported targets and empty paths', async () => {
    await assert.rejects(compileProject('javascript', project), /Unsupported Cinder target/);
    await assert.rejects(renderNativePreview(' '), /project file path is required/);
});

test('exports buildable PSPDEV and .NET project layouts without overwriting existing output', async () => {
    const parentDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'cinder-export-'));
    try {
        const pspdev = await exportTargetProject('pspdev', project, parentDirectory);
        const pspdevSource = await fs.readFile(path.join(pspdev.directory, 'main.c'), 'utf8');
        const makefile = await fs.readFile(path.join(pspdev.directory, 'Makefile'), 'utf8');
        assert.match(pspdevSource, /pspDebugScreenInit\(\)/);
        assert.match(makefile, /EXTRA_TARGETS = EBOOT\.PBP/);
        assert.match(makefile, /include \$\(PSPSDK\)\/lib\/build\.mak/);

        const dotnet = await exportTargetProject('dotnet', project, parentDirectory);
        const projectFile = await fs.readFile(path.join(dotnet.directory, 'CinderProject.csproj'), 'utf8');
        assert.match(await fs.readFile(path.join(dotnet.directory, 'Program.cs'), 'utf8'), /public static class Program/);
        assert.match(projectFile, /<TargetFramework>net11\.0<\/TargetFramework>/);
        await assert.rejects(exportTargetProject('dotnet', project, parentDirectory), /EEXIST/);
        await fs.access(path.join(dotnet.directory, 'Program.cs'));
    } finally {
        await fs.rm(parentDirectory, {recursive: true, force: true});
    }
});
