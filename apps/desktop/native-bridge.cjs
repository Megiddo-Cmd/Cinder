const {spawn} = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');

const IS_PACKAGED_ELECTRON = Boolean(process.resourcesPath) && !process.defaultApp;
const NATIVE_BINARY_DIRECTORY = IS_PACKAGED_ELECTRON
    ? path.join(process.resourcesPath, 'native')
    : path.resolve(__dirname, '../../compiler/target/release');
const COMMAND_WORKING_DIRECTORY = IS_PACKAGED_ELECTRON
    ? process.resourcesPath
    : path.resolve(__dirname, '../..');
const FRAME_WIDTH = 480;
const FRAME_HEIGHT = 360;
const MAX_OUTPUT_BYTES = 96 * 1024 * 1024;
const COMMAND_TIMEOUT_MS = 60_000;

function executablePath(name) {
    const executable = process.platform === 'win32' ? `${name}.exe` : name;
    return path.join(NATIVE_BINARY_DIRECTORY, executable);
}

function runNativeCommand(name, args, expectedBytes = MAX_OUTPUT_BYTES) {
    return new Promise((resolve, reject) => {
        const command = executablePath(name);
        const child = spawn(command, args, {
            cwd: COMMAND_WORKING_DIRECTORY,
            windowsHide: true,
            stdio: ['ignore', 'pipe', 'pipe']
        });
        const stdout = [];
        const stderr = [];
        let outputSize = 0;
        let errorSize = 0;
        let settled = false;
        const timeout = setTimeout(() => {
            child.kill();
            finish(new Error(`${name} exceeded the ${COMMAND_TIMEOUT_MS} ms time limit`));
        }, COMMAND_TIMEOUT_MS);

        const finish = error => {
            if (settled) return;
            settled = true;
            clearTimeout(timeout);
            if (error) {
                reject(error);
            } else {
                resolve({
                    stdout: Buffer.concat(stdout),
                    stderr: Buffer.concat(stderr).toString('utf8')
                });
            }
        };

        child.stdout.on('data', chunk => {
            outputSize += chunk.length;
            if (outputSize > expectedBytes) {
                child.kill();
                finish(new Error(`${name} exceeded its output size limit`));
                return;
            }
            stdout.push(chunk);
        });
        child.stderr.on('data', chunk => {
            errorSize += chunk.length;
            if (errorSize > 1024 * 1024) {
                child.kill();
                finish(new Error(`${name} exceeded its diagnostic size limit`));
                return;
            }
            stderr.push(chunk);
        });
        child.on('error', error => {
            finish(new Error(`Unable to start ${name}; build the native tools first: ${error.message}`));
        });
        child.on('close', (code, signal) => {
            if (code !== 0) {
                const message = Buffer.concat(stderr).toString('utf8').trim();
                finish(new Error(message || `${name} exited with ${signal || `code ${code}`}`));
                return;
            }
            finish();
        });
    });
}

function validateInputPath(inputPath) {
    if (typeof inputPath !== 'string' || inputPath.trim().length === 0) {
        throw new TypeError('A Scratch project file path is required');
    }
    return path.resolve(inputPath);
}

async function compileProject(target, inputPath) {
    if (!['pspdev', 'dotnet'].includes(target)) {
        throw new TypeError(`Unsupported Cinder target: ${target}`);
    }
    const projectPath = validateInputPath(inputPath);
    const result = await runNativeCommand('cinder-compile', [target, projectPath]);
    return {
        source: result.stdout.toString('utf8'),
        diagnostics: result.stderr.trim()
    };
}

async function exportTargetProject(target, inputPath, parentDirectory) {
    if (!['pspdev', 'dotnet'].includes(target)) {
        throw new TypeError(`Unsupported Cinder target: ${target}`);
    }
    const projectPath = validateInputPath(inputPath);
    if (typeof parentDirectory !== 'string' || parentDirectory.trim().length === 0) {
        throw new TypeError('An output directory is required');
    }
    const parentPath = path.resolve(parentDirectory);
    const projectName = path.basename(projectPath, path.extname(projectPath))
        .replace(/[^A-Za-z0-9._-]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'CinderProject';
    const directory = path.join(parentPath, `${projectName}-${target}`);
    const result = await compileProject(target, projectPath);

    await fs.mkdir(directory);
    try {
        if (target === 'pspdev') {
            await fs.writeFile(path.join(directory, 'main.c'), result.source, {encoding: 'utf8', flag: 'wx'});
            await fs.writeFile(path.join(directory, 'Makefile'), [
                'TARGET = EBOOT',
                'OBJS = main.o',
                'CFLAGS = -O2 -G0 -Wall',
                'CXXFLAGS = $(CFLAGS) -fno-exceptions -fno-rtti',
                'ASFLAGS = $(CFLAGS)',
                'LIBS = -lpspdebug -lpspdisplay',
                'BUILD_PRX = 1',
                'EXTRA_TARGETS = EBOOT.PBP',
                'PSP_EBOOT_TITLE = Cinder Project',
                'PSPSDK = $(shell psp-config --pspsdk-path)',
                'include $(PSPSDK)/lib/build.mak',
                ''
            ].join('\n'), {encoding: 'utf8', flag: 'wx'});
            await fs.writeFile(path.join(directory, 'README.txt'), [
                'Build this project inside the WSL2 distribution where PSPDEV is installed:',
                '  make',
                '',
                'The PSP package will be written to EBOOT.PBP.',
                ''
            ].join('\n'), {encoding: 'utf8', flag: 'wx'});
        } else {
            await fs.writeFile(path.join(directory, 'Program.cs'), result.source, {encoding: 'utf8', flag: 'wx'});
            await fs.writeFile(path.join(directory, 'CinderProject.csproj'), [
                '<Project Sdk="Microsoft.NET.Sdk">',
                '  <PropertyGroup>',
                '    <OutputType>Exe</OutputType>',
                '    <TargetFramework>net11.0</TargetFramework>',
                '    <ImplicitUsings>enable</ImplicitUsings>',
                '    <Nullable>disable</Nullable>',
                '  </PropertyGroup>',
                '</Project>',
                ''
            ].join('\n'), {encoding: 'utf8', flag: 'wx'});
        }
    } catch (error) {
        await fs.rm(directory, {recursive: true, force: true});
        throw error;
    }
    return {directory, diagnostics: result.diagnostics};
}

async function renderNativePreview(inputPath) {
    const projectPath = validateInputPath(inputPath);
    const result = await runNativeCommand(
        'cinder-preview',
        [projectPath, '-'],
        FRAME_WIDTH * FRAME_HEIGHT * 4
    );
    const expectedSize = FRAME_WIDTH * FRAME_HEIGHT * 4;
    if (result.stdout.length !== expectedSize) {
        throw new Error(`Native preview returned ${result.stdout.length} bytes; expected ${expectedSize}`);
    }
    return {
        width: FRAME_WIDTH,
        height: FRAME_HEIGHT,
        rgba: result.stdout,
        diagnostics: result.stderr.trim()
    };
}

module.exports = {
    compileProject,
    exportTargetProject,
    renderNativePreview
};
