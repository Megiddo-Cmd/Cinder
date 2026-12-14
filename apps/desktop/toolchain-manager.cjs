const {execFile} = require('node:child_process');
const {createHash, randomUUID} = require('node:crypto');
const {createWriteStream} = require('node:fs');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const {Readable, Transform} = require('node:stream');
const {pipeline} = require('node:stream/promises');
const {promisify} = require('node:util');

const execFileAsync = promisify(execFile);
const DOTNET_CHANNEL = '11.0';
const DOTNET_RELEASES_URL = `https://dotnetcli.blob.core.windows.net/dotnet/release-metadata/${DOTNET_CHANNEL}/releases.json`;
const PSPDEV_RELEASE_URL = 'https://api.github.com/repos/pspdev/pspdev/releases/latest';
const MAX_SDK_ARCHIVE_BYTES = 512 * 1024 * 1024;

function decodeOutput(output) {
    const buffer = Buffer.isBuffer(output) ? output : Buffer.from(String(output));
    return buffer.includes(0) ? buffer.toString('utf16le').replace(/\0/g, '') : buffer.toString('utf8');
}

function parseWslDistributions(output) {
    return decodeOutput(output)
        .split(/\r?\n/)
        .map(line => line.match(/^\s*\*?\s*(.+?)\s{2,}\S+\s+([12])\s*$/))
        .filter(Boolean)
        .map(match => ({
            name: match[1].trim(),
            version: Number(match[2]),
            isDefault: /^\s*\*/.test(match[0])
        }));
}

function dotnetRuntimeIdentifier(platform, arch) {
    const operatingSystem = {
        win32: 'win',
        linux: 'linux',
        darwin: 'osx'
    }[platform];
    if (!operatingSystem || !['x64', 'arm64'].includes(arch)) {
        throw new Error(`.NET SDK installation is not supported on ${platform}-${arch}`);
    }
    return `${operatingSystem}-${arch}`;
}

function findLatestSdk(releases, platform, arch) {
    const version = releases['latest-sdk'];
    if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version)) {
        throw new Error('Microsoft release metadata has an invalid latest SDK version');
    }
    const release = releases.releases.find(item => item.sdk?.version === version);
    const rid = dotnetRuntimeIdentifier(platform, arch);
    const extension = platform === 'win32' ? 'zip' : 'tar.gz';
    const artifact = release?.sdk?.files?.find(file =>
        file.rid === rid && file.name === `dotnet-sdk-${rid}.${extension}`
    );
    const expectedUrl = `https://builds.dotnet.microsoft.com/dotnet/Sdk/${version}/dotnet-sdk-${version}-${rid}.${extension}`;
    if (!artifact || artifact.url !== expectedUrl ||
        !/^[a-f0-9]{128}$/i.test(artifact.hash)) {
        throw new Error(`Microsoft release metadata has no verified .NET SDK for ${rid}`);
    }
    return {
        ...artifact,
        version,
        rid,
        extension,
        algorithm: 'sha512',
        maxBytes: MAX_SDK_ARCHIVE_BYTES,
        trustedOrigins: ['https://builds.dotnet.microsoft.com']
    };
}

function findLatestPspdevRelease(release, assetName) {
    if (release.draft || release.prerelease || typeof release.tag_name !== 'string' ||
        !/^v\d{8}$/.test(release.tag_name)) {
        throw new Error('PSPDEV release metadata is not a supported stable release');
    }
    const asset = release.assets?.find(item => item.name === assetName);
    const expectedUrl = `https://github.com/pspdev/pspdev/releases/download/${release.tag_name}/${assetName}`;
    if (!asset || asset.browser_download_url !== expectedUrl ||
        !/^sha256:[a-f0-9]{64}$/i.test(asset.digest) ||
        !Number.isSafeInteger(asset.size) || asset.size <= 0 || asset.size > MAX_SDK_ARCHIVE_BYTES) {
        throw new Error(`PSPDEV release has no verified ${assetName} asset`);
    }
    return {
        version: release.tag_name,
        url: asset.browser_download_url,
        hash: asset.digest.slice('sha256:'.length),
        algorithm: 'sha256',
        maxBytes: MAX_SDK_ARCHIVE_BYTES,
        trustedOrigins: ['https://github.com', 'https://release-assets.githubusercontent.com']
    };
}

function pspdevAssetName(osRelease, architecture) {
    const values = new Map(
        osRelease
            .split(/\r?\n/)
            .map(line => line.match(/^(ID|VERSION_ID)=(?:"([^"]+)"|([^"]+))$/))
            .filter(Boolean)
            .map(match => [match[1], match[2] || match[3]])
    );
    if (values.get('ID') === 'ubuntu' && architecture === 'x86_64') {
        return 'pspdev-ubuntu-latest-x86_64.tar.gz';
    }
    if (values.get('ID') === 'ubuntu' && architecture === 'aarch64' && values.get('VERSION_ID') === '24.04') {
        return 'pspdev-ubuntu-24.04-arm-arm64.tar.gz';
    }
    if (values.get('ID') === 'debian' && architecture === 'x86_64') {
        return 'pspdev-debian-latest.tar.gz';
    }
    if (values.get('ID') === 'fedora' && architecture === 'x86_64') {
        return 'pspdev-fedora-latest.tar.gz';
    }
    throw new Error(`No official PSPDEV binary release supports ${values.get('ID') || 'this WSL distribution'}-${architecture}`);
}

async function downloadVerifiedArtifact(artifact, fetchImpl, destination) {
    const response = await fetchImpl(artifact.url);
    if (!response.ok || !response.body) {
        throw new Error(`Toolchain download failed with HTTP ${response.status}`);
    }
    if (response.url && !artifact.trustedOrigins.includes(new URL(response.url).origin)) {
        throw new Error('Toolchain download redirected to an untrusted host');
    }
    const declaredLength = Number(response.headers.get('content-length'));
    if (Number.isFinite(declaredLength) && declaredLength > artifact.maxBytes) {
        throw new Error(`Toolchain archive exceeds the ${Math.floor(artifact.maxBytes / (1024 * 1024))} MiB download limit`);
    }

    const hash = createHash(artifact.algorithm);
    let bytes = 0;
    const verifier = new Transform({
        transform(chunk, encoding, callback) {
            bytes += chunk.length;
            if (bytes > artifact.maxBytes) {
                callback(new Error(`Toolchain archive exceeds the ${Math.floor(artifact.maxBytes / (1024 * 1024))} MiB download limit`));
                return;
            }
            hash.update(chunk);
            callback(null, chunk);
        }
    });
    await pipeline(Readable.fromWeb(response.body), verifier, createWriteStream(destination, {flags: 'wx'}));
    if (hash.digest('hex') !== artifact.hash.toLowerCase()) {
        await fs.rm(destination, {force: true});
        const algorithm = artifact.algorithm === 'sha512' ? 'SHA-512' : 'SHA-256';
        throw new Error(`Toolchain ${algorithm} verification failed`);
    }
}

async function extractSdkArchive(archivePath, targetDirectory, platform) {
    if (platform === 'win32') {
        await execFileAsync('powershell.exe', [
            '-NoLogo',
            '-NoProfile',
            '-NonInteractive',
            '-Command',
            'Expand-Archive -LiteralPath $env:CINDER_DOTNET_ARCHIVE -DestinationPath $env:CINDER_DOTNET_DEST -Force'
        ], {
            windowsHide: true,
            timeout: 180000,
            env: {
                ...process.env,
                CINDER_DOTNET_ARCHIVE: archivePath,
                CINDER_DOTNET_DEST: targetDirectory
            }
        });
        return;
    }
    await execFileAsync('tar', ['-xzf', archivePath, '-C', targetDirectory], {
        timeout: 180000,
        maxBuffer: 16 * 1024 * 1024
    });
}

function createToolchainManager({
    appDataPath,
    platform = process.platform,
    arch = process.arch,
    execFileImpl = execFileAsync,
    fetchImpl = globalThis.fetch,
    extractArchiveImpl = extractSdkArchive
}) {
    const libraryPath = path.join(appDataPath, 'library');
    const dotnetInstallPath = path.join(libraryPath, 'toolchains', 'dotnet');
    const activeDotnetPath = path.join(dotnetInstallPath, 'active.json');
    const pspdevInstallPath = path.join(libraryPath, 'toolchains', 'pspdev');
    const activePspdevPath = path.join(pspdevInstallPath, 'active.json');

    async function runWsl(distro, args, timeout = 30000) {
        return execFileImpl('wsl.exe', ['--distribution', distro, '--exec', ...args], {
            timeout,
            windowsHide: true,
            encoding: 'buffer'
        });
    }

    async function writeActiveMarker(markerPath, marker) {
        const markerTempPath = path.join(
            path.dirname(markerPath),
            `.active-${randomUUID()}.tmp`
        );
        try {
            await fs.writeFile(markerTempPath, JSON.stringify(marker), {flag: 'wx'});
            await fs.rename(markerTempPath, markerPath);
        } finally {
            await fs.rm(markerTempPath, {force: true});
        }
    }

    async function detectDotnet() {
        let versionedExecutable;
        try {
            const active = JSON.parse(await fs.readFile(activeDotnetPath, 'utf8'));
            if (typeof active.version !== 'string' || !/^\d+\.\d+\.\d+$/.test(active.version)) {
                throw new Error('The app-managed .NET SDK marker has an invalid version');
            }
            versionedExecutable = path.join(
                dotnetInstallPath,
                active.version,
                platform === 'win32' ? 'dotnet.exe' : 'dotnet'
            );
        } catch (error) {
            if (error.code !== 'ENOENT') {
                return {available: false, location: 'library', error: error.message};
            }
        }
        const executable = versionedExecutable || path.join(
            dotnetInstallPath,
            platform === 'win32' ? 'dotnet.exe' : 'dotnet'
        );
        try {
            await fs.access(executable);
            const {stdout} = await execFileImpl(executable, ['--version'], {timeout: 5000, windowsHide: true});
            return {available: true, location: 'library', version: decodeOutput(stdout).trim()};
        } catch (error) {
            if (error.code !== 'ENOENT' && error.code !== 'EACCES') {
                return {available: false, location: 'library', error: error.message};
            }
        }

        try {
            const {stdout} = await execFileImpl(platform === 'win32' ? 'dotnet.exe' : 'dotnet', ['--version'], {
                timeout: 5000,
                windowsHide: true
            });
            return {available: true, location: 'system', version: decodeOutput(stdout).trim()};
        } catch (error) {
            if (error.code === 'ENOENT') {
                return {available: false, location: 'missing'};
            }
            return {available: false, location: 'system', error: error.message};
        }
    }

    async function installDotnet() {
        if (typeof fetchImpl !== 'function') {
            throw new Error('This runtime does not provide HTTPS download support');
        }
        const metadataResponse = await fetchImpl(DOTNET_RELEASES_URL);
        if (!metadataResponse.ok || !metadataResponse.body) {
            throw new Error(`Microsoft .NET release metadata request failed with HTTP ${metadataResponse.status}`);
        }
        const metadataUrl = metadataResponse.url || DOTNET_RELEASES_URL;
        if (new URL(metadataUrl).origin !== 'https://dotnetcli.blob.core.windows.net') {
            throw new Error('Microsoft .NET release metadata redirected to an untrusted host');
        }
        const metadata = await metadataResponse.json();
        const sdk = findLatestSdk(metadata, platform, arch);
        const stagingPath = path.join(dotnetInstallPath, `.install-${randomUUID()}`);
        const installPath = path.join(dotnetInstallPath, sdk.version);
        const archivePath = path.join(os.tmpdir(), `cinder-dotnet-${randomUUID()}.${sdk.extension}`);

        await fs.mkdir(dotnetInstallPath, {recursive: true});
        try {
            const installExists = await fs.stat(installPath).then(() => true, error => {
                if (error.code === 'ENOENT') return false;
                throw error;
            });
            if (installExists) {
                const installedExecutable = path.join(installPath, platform === 'win32' ? 'dotnet.exe' : 'dotnet');
                const {stdout} = await execFileImpl(installedExecutable, ['--version'], {
                    timeout: 30000,
                    windowsHide: true
                });
                if (decodeOutput(stdout).trim() !== sdk.version) {
                    throw new Error(`Existing .NET SDK ${sdk.version} installation failed validation`);
                }
            } else {
                await fs.mkdir(stagingPath, {recursive: true});
                await downloadVerifiedArtifact(sdk, fetchImpl, archivePath);
                await extractArchiveImpl(archivePath, stagingPath, platform);
                const stagedExecutable = path.join(stagingPath, platform === 'win32' ? 'dotnet.exe' : 'dotnet');
                const {stdout} = await execFileImpl(stagedExecutable, ['--version'], {
                    timeout: 30000,
                    windowsHide: true
                });
                if (decodeOutput(stdout).trim() !== sdk.version) {
                    throw new Error('Installed .NET SDK version did not match the verified release metadata');
                }
                await fs.rename(stagingPath, installPath);
            }

            await writeActiveMarker(activeDotnetPath, {version: sdk.version});
            return {version: sdk.version, installPath};
        } catch (error) {
            await fs.rm(stagingPath, {recursive: true, force: true});
            throw error;
        } finally {
            await fs.rm(archivePath, {force: true});
        }
    }

    async function buildDotnetProject(projectDirectory) {
        if (typeof projectDirectory !== 'string' || projectDirectory.trim().length === 0) {
            throw new TypeError('A .NET project directory is required');
        }
        const directory = path.resolve(projectDirectory);
        const projectFile = path.join(directory, 'CinderProject.csproj');
        await fs.access(projectFile);
        const status = await getStatus();
        if (!status.dotnet.available) {
            throw new Error(status.dotnet.error || 'Install a .NET 11 SDK before building this project');
        }

        let executable = platform === 'win32' ? 'dotnet.exe' : 'dotnet';
        if (status.dotnet.location === 'library') {
            let version;
            try {
                const active = JSON.parse(await fs.readFile(activeDotnetPath, 'utf8'));
                if (typeof active.version !== 'string' || !/^\d+\.\d+\.\d+$/.test(active.version)) {
                    throw new Error('The app-managed .NET SDK marker has an invalid version');
                }
                version = active.version;
            } catch (error) {
                if (error.code !== 'ENOENT') {
                    throw error;
                }
            }
            executable = path.join(
                dotnetInstallPath,
                version || '',
                platform === 'win32' ? 'dotnet.exe' : 'dotnet'
            );
        }

        try {
            await execFileImpl(executable, [
                'build',
                projectFile,
                '--configuration',
                'Release',
                '--nologo'
            ], {
                cwd: directory,
                timeout: 300000,
                maxBuffer: 16 * 1024 * 1024,
                windowsHide: true
            });
        } catch (error) {
            throw new Error(`.NET project build failed: ${error.message}`);
        }
        const assemblyPath = path.join(directory, 'bin', 'Release', 'net11.0', 'CinderProject.dll');
        const assembly = await fs.stat(assemblyPath).catch(error => {
            if (error.code === 'ENOENT') {
                throw new Error('The .NET build completed without producing CinderProject.dll');
            }
            throw error;
        });
        if (!assembly.isFile() || assembly.size === 0) {
            throw new Error('The .NET build produced an empty or invalid CinderProject.dll');
        }
        return {assemblyPath, size: assembly.size};
    }

    async function detectWsl2() {
        if (platform !== 'win32') {
            return {available: false, reason: 'PSPDEV toolchain provisioning requires Windows with WSL2'};
        }

        try {
            const {stdout} = await execFileImpl('wsl.exe', ['--list', '--verbose'], {
                timeout: 5000,
                windowsHide: true,
                encoding: 'buffer'
            });
            const distributions = parseWslDistributions(stdout);
            return {
                available: distributions.some(distribution => distribution.version === 2),
                distributions
            };
        } catch (error) {
            if (error.code === 'ENOENT') {
                return {available: false, reason: 'wsl-not-installed'};
            }
            return {available: false, reason: 'wsl-command-failed', error: error.message};
        }
    }

    async function detectPspdev(wsl) {
        if (platform !== 'win32' || !wsl.available) {
            return {
                available: false,
                provisioned: false,
                wsl2Available: wsl.available,
                distributions: wsl.distributions || [],
                reason: wsl.reason,
                error: wsl.error
            };
        }

        try {
            const marker = JSON.parse(await fs.readFile(activePspdevPath, 'utf8'));
            if (!/^v\d{8}$/.test(marker.version) ||
                typeof marker.distribution !== 'string' ||
                typeof marker.path !== 'string' ||
                !/^\/[A-Za-z0-9._/-]+$/.test(marker.path)) {
                throw new Error('The app-managed PSPDEV marker is invalid');
            }
            if (!wsl.distributions.some(distribution =>
                distribution.version === 2 && distribution.name === marker.distribution
            )) {
                return {
                    available: false,
                    provisioned: false,
                    wsl2Available: true,
                    distributions: wsl.distributions,
                    reason: `WSL2 distribution "${marker.distribution}" is no longer available`
                };
            }
            const executable = `${marker.path}/bin/psp-gcc`;
            const {stdout} = await runWsl(marker.distribution, [
                'env',
                `PSPDEV=${marker.path}`,
                `PATH=${marker.path}/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin`,
                executable,
                '--version'
            ]);
            return {
                available: true,
                provisioned: true,
                wsl2Available: true,
                distributions: wsl.distributions,
                version: marker.version,
                distribution: marker.distribution,
                path: marker.path,
                compiler: decodeOutput(stdout).trim()
            };
        } catch (error) {
            if (error.code === 'ENOENT') {
                return {
                    available: false,
                    provisioned: false,
                    wsl2Available: true,
                    distributions: wsl.distributions
                };
            }
            return {
                available: false,
                provisioned: false,
                wsl2Available: true,
                distributions: wsl.distributions,
                error: error.message
            };
        }
    }

    async function installPspdev() {
        if (platform !== 'win32') {
            throw new Error('PSPDEV installation is currently supported only on Windows through WSL2');
        }
        const wsl = await detectWsl2();
        if (!wsl.available) {
            throw new Error(wsl.reason || wsl.error || 'Install and initialize a WSL2 Linux distribution first');
        }
        const distribution = wsl.distributions.find(item => item.version === 2 && item.isDefault) ||
            wsl.distributions.find(item => item.version === 2);
        if (!distribution) {
            throw new Error('No WSL2 distribution is available for PSPDEV installation');
        }

        const [osOutput, architectureOutput, homeOutput] = await Promise.all([
            runWsl(distribution.name, ['cat', '/etc/os-release']).then(result => decodeOutput(result.stdout)),
            runWsl(distribution.name, ['uname', '-m']).then(result => decodeOutput(result.stdout)),
            runWsl(distribution.name, ['printenv', 'HOME']).then(result => decodeOutput(result.stdout))
        ]);
        const assetName = pspdevAssetName(osOutput, architectureOutput.trim());
        const home = homeOutput.trim();
        if (!/^\/[A-Za-z0-9._/-]+$/.test(home) || home.split('/').includes('..')) {
            throw new Error('The WSL2 home path contains unsupported characters');
        }

        const releaseResponse = await fetchImpl(PSPDEV_RELEASE_URL, {
            headers: {'accept': 'application/vnd.github+json'}
        });
        if (!releaseResponse.ok || !releaseResponse.body) {
            throw new Error(`PSPDEV release request failed with HTTP ${releaseResponse.status}`);
        }
        const releaseUrl = releaseResponse.url || PSPDEV_RELEASE_URL;
        if (new URL(releaseUrl).origin !== 'https://api.github.com') {
            throw new Error('PSPDEV release metadata redirected to an untrusted host');
        }
        const release = findLatestPspdevRelease(await releaseResponse.json(), assetName);
        const toolchainRoot = path.posix.join(
            home,
            '.local',
            'share',
            'cinder',
            'library',
            'toolchains',
            'pspdev'
        );
        const installPath = path.posix.join(toolchainRoot, release.version);
        const existingCompiler = `${installPath}/bin/psp-gcc`;
        let existingInstallation = true;
        try {
            await runWsl(distribution.name, ['test', '-x', existingCompiler]);
        } catch (error) {
            if (error.code !== 1 && error.code !== 'ENOENT') {
                throw error;
            }
            existingInstallation = false;
        }
        if (existingInstallation) {
            const {stdout} = await runWsl(distribution.name, [
                'env',
                `PSPDEV=${installPath}`,
                `PATH=${installPath}/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin`,
                existingCompiler,
                '--version'
            ]);
            await fs.mkdir(pspdevInstallPath, {recursive: true});
            await writeActiveMarker(activePspdevPath, {
                version: release.version,
                distribution: distribution.name,
                path: installPath,
                digest: `sha256:${release.hash}`
            });
            return {version: release.version, distribution: distribution.name, path: installPath, compiler: decodeOutput(stdout).trim()};
        }
        try {
            await runWsl(distribution.name, ['test', '-e', installPath]);
            throw new Error(`An incomplete PSPDEV installation already exists at ${installPath}; remove it from WSL2 before retrying`);
        } catch (error) {
            if (error.code !== 1 && error.code !== 'ENOENT') {
                throw error;
            }
        }

        const archivePath = path.join(os.tmpdir(), `cinder-pspdev-${randomUUID()}.tar.gz`);
        const stagingPath = path.posix.join(toolchainRoot, `.install-${release.version}-${randomUUID()}`);
        let wslArchivePath;
        let stagingCreated = false;
        try {
            await downloadVerifiedArtifact(release, fetchImpl, archivePath);
            const archivePathResult = await runWsl(distribution.name, ['wslpath', '-u', archivePath]);
            wslArchivePath = decodeOutput(archivePathResult.stdout).trim();
            if (!wslArchivePath.startsWith('/') || /[\u0000-\u001f]/.test(wslArchivePath) ||
                wslArchivePath.split('/').includes('..')) {
                throw new Error('The downloaded PSPDEV archive could not be mapped into WSL2');
            }
            await runWsl(distribution.name, ['mkdir', '-p', stagingPath]);
            stagingCreated = true;
            await runWsl(distribution.name, ['tar', '-xzf', wslArchivePath, '-C', stagingPath], 180000);
            const compilerResult = await runWsl(distribution.name, [
                'find',
                stagingPath,
                '-maxdepth',
                '5',
                '-type',
                'f',
                '-path',
                '*/bin/psp-gcc',
                '-print',
                '-quit'
            ]);
            const compiler = decodeOutput(compilerResult.stdout).trim();
            const suffix = '/bin/psp-gcc';
            if (!compiler.startsWith(`${stagingPath}/`) || !compiler.endsWith(suffix)) {
                throw new Error('The PSPDEV archive did not contain bin/psp-gcc');
            }
            const extractedPath = compiler.slice(0, -suffix.length);
            const {stdout} = await runWsl(distribution.name, [
                'env',
                `PSPDEV=${extractedPath}`,
                `PATH=${extractedPath}/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin`,
                compiler,
                '--version'
            ]);
            await runWsl(distribution.name, ['mkdir', '-p', toolchainRoot]);
            await runWsl(distribution.name, ['mv', extractedPath, installPath]);
            stagingCreated = false;
            await fs.mkdir(pspdevInstallPath, {recursive: true});
            await writeActiveMarker(activePspdevPath, {
                version: release.version,
                distribution: distribution.name,
                path: installPath,
                digest: `sha256:${release.hash}`
            });
            return {
                version: release.version,
                distribution: distribution.name,
                path: installPath,
                compiler: decodeOutput(stdout).trim()
            };
        } catch (error) {
            if (stagingCreated) {
                try {
                    await runWsl(distribution.name, ['rm', '-r', '--', stagingPath]);
                } catch (cleanupError) {
                    error.message += `; WSL2 staging cleanup failed: ${cleanupError.message}`;
                }
            }
            throw error;
        } finally {
            await fs.rm(archivePath, {force: true});
        }
    }

    async function buildPspdevProject(projectDirectory) {
        if (platform !== 'win32') {
            throw new Error('PSPDEV builds are currently supported only on Windows through WSL2');
        }
        if (typeof projectDirectory !== 'string' || projectDirectory.trim().length === 0) {
            throw new TypeError('A PSPDEV project directory is required');
        }
        const directory = path.resolve(projectDirectory);
        await fs.access(path.join(directory, 'Makefile'));
        const status = await getStatus();
        if (!status.pspdev.provisioned) {
            throw new Error(status.pspdev.error || 'Install PSPDEV in a supported WSL2 distribution before building');
        }
        const {stdout: pathOutput} = await runWsl(status.pspdev.distribution, ['wslpath', '-u', directory]);
        const wslDirectory = decodeOutput(pathOutput).trim();
        if (!wslDirectory.startsWith('/') || /[\u0000-\u001f]/.test(wslDirectory) ||
            wslDirectory.split('/').includes('..')) {
            throw new Error('The PSPDEV project directory could not be mapped into WSL2');
        }
        try {
            await runWsl(status.pspdev.distribution, ['make', '--version']);
        } catch (error) {
            throw new Error(`GNU make is required in WSL2 to build PSPDEV projects: ${error.message}`);
        }
        const toolchainPath = status.pspdev.path;
        try {
            await runWsl(status.pspdev.distribution, [
                'env',
                `PSPDEV=${toolchainPath}`,
                `PATH=${toolchainPath}/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin`,
                'make',
                '-C',
                wslDirectory
            ], 300000);
        } catch (error) {
            throw new Error(`PSPDEV build failed: ${error.message}`);
        }
        const packagePath = path.join(directory, 'EBOOT.PBP');
        const packageInfo = await fs.stat(packagePath).catch(error => {
            if (error.code === 'ENOENT') {
                throw new Error('PSPDEV build completed without producing EBOOT.PBP');
            }
            throw error;
        });
        if (!packageInfo.isFile() || packageInfo.size === 0) {
            throw new Error('PSPDEV build produced an empty or invalid EBOOT.PBP');
        }
        return {packagePath, size: packageInfo.size};
    }

    async function getStatus() {
        await fs.mkdir(libraryPath, {recursive: true});
        const [dotnet, wsl] = await Promise.all([detectDotnet(), detectWsl2()]);
        const pspdev = await detectPspdev(wsl);
        return {
            libraryPath,
            dotnet,
            pspdev
        };
    }

    return {buildDotnetProject, buildPspdevProject, getStatus, installDotnet, installPspdev};
}

module.exports = {
    createToolchainManager,
    findLatestSdk,
    findLatestPspdevRelease,
    parseWslDistributions,
    pspdevAssetName
};
