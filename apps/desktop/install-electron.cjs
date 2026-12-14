const {execFile} = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');
const {promisify} = require('node:util');
const {downloadArtifact} = require('@electron/get');

const execFileAsync = promisify(execFile);
const electronPath = path.dirname(require.resolve('electron/package.json'));
const electronPackage = require(path.join(electronPath, 'package.json'));
const checksums = require(path.join(electronPath, 'checksums.json'));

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
    const arch = process.env.npm_config_arch || process.arch;
    const relativePath = executableRelativePath(platform);
    const distributionPath = path.join(electronPath, 'dist');
    const executablePath = path.join(distributionPath, relativePath);
    const pathFile = path.join(electronPath, 'path.txt');

    try {
        const installedPath = (await fs.readFile(pathFile, 'utf8')).trim();
        if (installedPath === relativePath) {
            await fs.access(executablePath);
            return;
        }
    } catch (error) {
        if (error.code !== 'ENOENT') {
            throw error;
        }
    }

    const archiveName = `electron-v${electronPackage.version}-${platform}-${arch}.zip`;
    if (!checksums[archiveName]) {
        throw new Error(`No published Electron checksum is available for ${archiveName}`);
    }
    const archivePath = await downloadArtifact({
        version: electronPackage.version,
        artifactName: 'electron',
        platform,
        arch,
        checksums
    });

    await fs.mkdir(distributionPath, {recursive: true});
    if (platform === 'win32') {
        await execFileAsync('powershell.exe', [
            '-NoLogo',
            '-NoProfile',
            '-NonInteractive',
            '-Command',
            'Expand-Archive -LiteralPath $env:CINDER_ELECTRON_ARCHIVE -DestinationPath $env:CINDER_ELECTRON_DEST -Force'
        ], {
            windowsHide: true,
            timeout: 180000,
            env: {
                ...process.env,
                CINDER_ELECTRON_ARCHIVE: archivePath,
                CINDER_ELECTRON_DEST: distributionPath
            }
        });
    } else {
        await execFileAsync('unzip', ['-q', '-o', archivePath, '-d', distributionPath], {
            timeout: 180000,
            maxBuffer: 16 * 1024 * 1024
        });
    }

    await fs.access(executablePath);
    await fs.writeFile(pathFile, relativePath, 'utf8');
}

ensureElectronBinary().catch(error => {
    console.error(`Unable to install Electron runtime: ${error.message}`);
    process.exitCode = 1;
});
