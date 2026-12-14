const {execFile} = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');
const {promisify} = require('node:util');

const execFileAsync = promisify(execFile);
const electronPath = path.dirname(require.resolve('electron/package.json'));
const electronInstallScript = require.resolve('electron/install.js');

function executableRelativePath(platform) {
    if (platform === 'win32') {
        return 'electron.exe';
    }
    if (platform === 'darwin') {
        return 'Electron.app/Contents/MacOS/Electron';
    }
    if (platform === 'linux' || platform === 'freebsd' || platform === 'openbsd') {
        return 'electron';
    }
    throw new Error(`Electron is not supported on ${platform}`);
}

async function ensureElectronBinary() {
    const platform = process.env.npm_config_platform || process.platform;
    const relativePath = executableRelativePath(platform);
    const pathFile = path.join(electronPath, 'path.txt');

    await execFileAsync(process.execPath, [electronInstallScript], {
        windowsHide: true,
        timeout: 180000,
        maxBuffer: 16 * 1024 * 1024
    });

    const installedPath = (await fs.readFile(pathFile, 'utf8')).trim();
    if (installedPath !== relativePath) {
        throw new Error(`Electron installed an unexpected runtime path: ${installedPath}`);
    }
    await fs.access(path.join(electronPath, 'dist', relativePath));
}

ensureElectronBinary().catch(error => {
    const detail = error.stderr?.trim() || error.stack || error.message;
    console.error(`Unable to install Electron runtime: ${detail}`);
    process.exitCode = 1;
});
