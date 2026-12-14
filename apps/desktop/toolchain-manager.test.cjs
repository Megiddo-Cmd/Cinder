const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const {
    createToolchainManager,
    findLatestSdk,
    findLatestPspdevRelease,
    parseWslDistributions,
    pspdevAssetName
} = require('./toolchain-manager.cjs');

test('parses WSL2 distributions from UTF-8 and UTF-16 output', () => {
    const output = '  NAME                   STATE           VERSION\r\n* Ubuntu                 Running         2\r\n  Debian                 Stopped         1\r\n';
    const utf16 = Buffer.from(output, 'utf16le');
    assert.deepEqual(parseWslDistributions(output), [
        {name: 'Ubuntu', version: 2, isDefault: true},
        {name: 'Debian', version: 1, isDefault: false}
    ]);
    assert.deepEqual(parseWslDistributions(utf16), [
        {name: 'Ubuntu', version: 2, isDefault: true},
        {name: 'Debian', version: 1, isDefault: false}
    ]);
});

test('selects only supported PSPDEV release assets with published digests', () => {
    const release = {
        tag_name: 'v20261203',
        draft: false,
        prerelease: false,
        assets: [{
            name: 'pspdev-ubuntu-latest-x86_64.tar.gz',
            browser_download_url: 'https://github.com/pspdev/pspdev/releases/download/v20261203/pspdev-ubuntu-latest-x86_64.tar.gz',
            digest: `sha256:${'a'.repeat(64)}`,
            size: 176661531
        }]
    };
    assert.equal(
        findLatestPspdevRelease(release, 'pspdev-ubuntu-latest-x86_64.tar.gz').version,
        'v20261203'
    );
    assert.equal(
        pspdevAssetName('ID=ubuntu\nVERSION_ID="24.04"\n', 'x86_64'),
        'pspdev-ubuntu-latest-x86_64.tar.gz'
    );
    assert.throws(
        () => pspdevAssetName('ID=arch\nVERSION_ID=rolling\n', 'x86_64'),
        /No official PSPDEV binary release/
    );
    assert.throws(
        () => findLatestPspdevRelease({...release, assets: []}, 'pspdev-ubuntu-latest-x86_64.tar.gz'),
        /no verified/
    );
});

test('creates the app library and reports Windows toolchain availability', async () => {
    const appDataPath = await fs.mkdtemp(path.join(os.tmpdir(), 'cinder-toolchains-'));
    const calls = [];
    const manager = createToolchainManager({
        appDataPath,
        platform: 'win32',
        execFileImpl: async (command, args) => {
            calls.push(command);
            if (command === 'wsl.exe') {
                return {stdout: Buffer.from('  NAME       STATE    VERSION\r\n* Ubuntu    Running  2\r\n', 'utf16le')};
            }
            if (command === 'dotnet.exe') {
                return {stdout: '11.0.100\r\n'};
            }
            throw new Error(`Unexpected command: ${command}`);
        }
    });

    try {
        const status = await manager.getStatus();
        assert.equal(status.libraryPath, path.join(appDataPath, 'library'));
        assert.equal(status.dotnet.available, true);
        assert.equal(status.dotnet.location, 'system');
        assert.equal(status.dotnet.version, '11.0.100');
        assert.equal(status.pspdev.wsl2Available, true);
        assert.equal(status.pspdev.provisioned, false);
        assert.deepEqual(calls.sort(), ['dotnet.exe', 'wsl.exe']);
        await fs.access(status.libraryPath);
    } finally {
        await fs.rm(appDataPath, {recursive: true, force: true});
    }
});

test('reports WSL2 as unavailable outside Windows', async () => {
    const appDataPath = await fs.mkdtemp(path.join(os.tmpdir(), 'cinder-toolchains-'));
    const manager = createToolchainManager({
        appDataPath,
        platform: 'linux',
        execFileImpl: async () => ({stdout: '11.0.100'})
    });
    try {
        const status = await manager.getStatus();
        assert.equal(status.pspdev.wsl2Available, false);
        assert.match(status.pspdev.reason, /requires Windows with WSL2/);
    } finally {
        await fs.rm(appDataPath, {recursive: true, force: true});
    }
});

test('installs only a .NET SDK whose archive matches Microsoft release metadata', async () => {
    const appDataPath = await fs.mkdtemp(path.join(os.tmpdir(), 'cinder-dotnet-'));
    const archive = Buffer.from('verified SDK fixture');
    const hash = createHash('sha512').update(archive).digest('hex');
    const metadata = {
        'latest-sdk': '11.0.101',
        releases: [{
            sdk: {
                version: '11.0.101',
                files: [{
                    name: 'dotnet-sdk-linux-x64.tar.gz',
                    rid: 'linux-x64',
                    url: 'https://builds.dotnet.microsoft.com/dotnet/Sdk/11.0.101/dotnet-sdk-11.0.101-linux-x64.tar.gz',
                    hash
                }]
            }
        }]
    };
    const extractArchiveImpl = async (_archivePath, directory) => {
        await fs.writeFile(path.join(directory, 'dotnet'), 'verified executable');
    };
    const manager = createToolchainManager({
        appDataPath,
        platform: 'linux',
        arch: 'x64',
        execFileImpl: async () => ({stdout: '11.0.101'}),
        fetchImpl: async url => url.includes('releases.json')
            ? new Response(JSON.stringify(metadata), {headers: {'content-type': 'application/json'}})
            : new Response(archive),
        extractArchiveImpl
    });

    try {
        assert.equal(findLatestSdk(metadata, 'linux', 'x64').version, '11.0.101');
        const installed = await manager.installDotnet();
        assert.equal(installed.version, '11.0.101');
        const status = await manager.getStatus();
        assert.equal(status.dotnet.available, true);
        assert.equal(status.dotnet.location, 'library');
        assert.equal(status.dotnet.version, '11.0.101');
    } finally {
        await fs.rm(appDataPath, {recursive: true, force: true});
    }
});

test('rejects a .NET SDK archive with a mismatched SHA-512 hash', async () => {
    const appDataPath = await fs.mkdtemp(path.join(os.tmpdir(), 'cinder-dotnet-'));
    const metadata = {
        'latest-sdk': '11.0.101',
        releases: [{
            sdk: {
                version: '11.0.101',
                files: [{
                    name: 'dotnet-sdk-linux-x64.tar.gz',
                    rid: 'linux-x64',
                    url: 'https://builds.dotnet.microsoft.com/dotnet/Sdk/11.0.101/dotnet-sdk-11.0.101-linux-x64.tar.gz',
                    hash: '0'.repeat(128)
                }]
            }
        }]
    };
    const manager = createToolchainManager({
        appDataPath,
        platform: 'linux',
        arch: 'x64',
        execFileImpl: async () => ({stdout: '11.0.101'}),
        fetchImpl: async url => url.includes('releases.json')
            ? new Response(JSON.stringify(metadata), {headers: {'content-type': 'application/json'}})
            : new Response(Buffer.from('tampered SDK')),
        extractArchiveImpl: async () => {
            throw new Error('Unverified archive must never be extracted');
        }
    });

    try {
        await assert.rejects(manager.installDotnet(), /SHA-512 verification failed/);
        await assert.rejects(fs.access(path.join(appDataPath, 'library', 'toolchains', 'dotnet', 'active.json')));
    } finally {
        await fs.rm(appDataPath, {recursive: true, force: true});
    }
});

test('builds an exported .NET project with the detected SDK and verifies its assembly', async () => {
    const appDataPath = await fs.mkdtemp(path.join(os.tmpdir(), 'cinder-dotnet-build-'));
    const projectDirectory = path.join(appDataPath, 'exported project');
    await fs.mkdir(projectDirectory);
    await fs.writeFile(path.join(projectDirectory, 'CinderProject.csproj'), '<Project />');
    const manager = createToolchainManager({
        appDataPath,
        platform: 'linux',
        arch: 'x64',
        execFileImpl: async (command, args) => {
            if (args[0] === '--version' && command !== 'dotnet') {
                const error = new Error('library SDK missing');
                error.code = 'ENOENT';
                throw error;
            }
            if (command === 'dotnet' && args[0] === '--version') {
                return {stdout: '11.0.100\n'};
            }
            if (command === 'dotnet' && args[0] === 'build') {
                await fs.mkdir(path.join(projectDirectory, 'bin', 'Release', 'net11.0'), {recursive: true});
                await fs.writeFile(
                    path.join(projectDirectory, 'bin', 'Release', 'net11.0', 'CinderProject.dll'),
                    'assembly'
                );
                return {stdout: 'Build succeeded\n'};
            }
            throw new Error(`Unexpected command: ${command} ${args.join(' ')}`);
        }
    });

    try {
        const result = await manager.buildDotnetProject(projectDirectory);
        assert.equal(result.assemblyPath, path.join(projectDirectory, 'bin', 'Release', 'net11.0', 'CinderProject.dll'));
        assert.equal(result.size, Buffer.byteLength('assembly'));
    } finally {
        await fs.rm(appDataPath, {recursive: true, force: true});
    }
});

test('installs PSPDEV from its verified release into the selected WSL2 distribution', async () => {
    const appDataPath = await fs.mkdtemp(path.join(os.tmpdir(), 'cinder-pspdev-'));
    const archive = Buffer.from('verified PSPDEV fixture');
    const digest = createHash('sha256').update(archive).digest('hex');
    const release = {
        tag_name: 'v20261203',
        draft: false,
        prerelease: false,
        assets: [{
            name: 'pspdev-ubuntu-latest-x86_64.tar.gz',
            browser_download_url: 'https://github.com/pspdev/pspdev/releases/download/v20261203/pspdev-ubuntu-latest-x86_64.tar.gz',
            digest: `sha256:${digest}`,
            size: archive.length
        }]
    };
    const calls = [];
    let incompleteInstallation = false;
    let downloads = 0;
    const execFileImpl = async (command, args) => {
        calls.push(args);
        if (command === 'wsl.exe' && args[0] === '--list') {
            return {stdout: Buffer.from('  NAME       STATE    VERSION\r\n* Ubuntu    Running  2\r\n', 'utf16le')};
        }
        const wslCommand = args[3];
        if (wslCommand === 'cat') return {stdout: 'ID=ubuntu\nVERSION_ID="24.04"\n'};
        if (wslCommand === 'uname') return {stdout: 'x86_64\n'};
        if (wslCommand === 'printenv') return {stdout: '/home/test-user\n'};
        if (wslCommand === 'wslpath') return {stdout: '/mnt/c/Users/Test User/AppData/Temp/pspdev.tar.gz\n'};
        if (wslCommand === 'test') {
            if (incompleteInstallation && args[4] === '-e') return {stdout: ''};
            const error = new Error('PSPDEV not present');
            error.code = 1;
            throw error;
        }
        if (wslCommand === 'find') return {stdout: `${args[4]}/pspdev/bin/psp-gcc\n`};
        if (wslCommand === 'env') return {stdout: 'psp-gcc (PSPDEV) 1.0\n'};
        return {stdout: ''};
    };
    const manager = createToolchainManager({
        appDataPath,
        platform: 'win32',
        arch: 'x64',
        execFileImpl,
        fetchImpl: async url => {
            if (url.endsWith('/releases/latest')) {
                return new Response(JSON.stringify(release), {headers: {'content-type': 'application/json'}});
            }
            downloads += 1;
            return new Response(archive);
        }
    });

    try {
        const installed = await manager.installPspdev();
        assert.equal(installed.version, 'v20261203');
        assert.equal(installed.distribution, 'Ubuntu');
        assert.match(installed.path, /^\/home\/test-user\/\.local\/share\/cinder\/library\/toolchains\/pspdev\//);
        assert.ok(calls.some(args => args[3] === 'tar'));
        const status = await manager.getStatus();
        assert.equal(status.pspdev.provisioned, true);
        assert.equal(status.pspdev.version, 'v20261203');
        incompleteInstallation = true;
        await assert.rejects(manager.installPspdev(), /incomplete PSPDEV installation already exists/);
        assert.equal(downloads, 1);
    } finally {
        await fs.rm(appDataPath, {recursive: true, force: true});
    }
});

test('builds a PSPDEV project in its registered WSL2 distribution and verifies EBOOT output', async () => {
    const appDataPath = await fs.mkdtemp(path.join(os.tmpdir(), 'cinder-pspdev-build-'));
    const projectDirectory = path.join(appDataPath, 'exported project');
    const pspdevInstallPath = '/home/test-user/.local/share/cinder/library/toolchains/pspdev/v20261203';
    const wslProjectPath = '/mnt/c/Users/Test User/Cinder/exported project';
    const calls = [];
    await fs.mkdir(projectDirectory);
    await fs.writeFile(path.join(projectDirectory, 'Makefile'), 'all:\n');
    const pspdevInstallDirectory = path.join(appDataPath, 'library', 'toolchains', 'pspdev');
    await fs.mkdir(pspdevInstallDirectory, {recursive: true});
    await fs.writeFile(path.join(pspdevInstallDirectory, 'active.json'), JSON.stringify({
        version: 'v20261203',
        distribution: 'Ubuntu',
        path: pspdevInstallPath,
        digest: `sha256:${'a'.repeat(64)}`
    }));

    const manager = createToolchainManager({
        appDataPath,
        platform: 'win32',
        execFileImpl: async (command, args) => {
            calls.push(args);
            if (command === 'dotnet.exe') {
                const error = new Error('dotnet missing');
                error.code = 'ENOENT';
                throw error;
            }
            if (args[0] === '--list') {
                return {stdout: Buffer.from('  NAME       STATE    VERSION\r\n* Ubuntu    Running  2\r\n', 'utf16le')};
            }
            const wslCommand = args[3];
            if (wslCommand === 'env' && args.some(argument => argument.endsWith('/psp-gcc'))) {
                return {stdout: 'psp-gcc test\n'};
            }
            if (wslCommand === 'wslpath') return {stdout: `${wslProjectPath}\n`};
            if (wslCommand === 'make' && args[4] === '--version') return {stdout: 'GNU Make 4.3\n'};
            if (wslCommand === 'env' && args.includes('make')) {
                await fs.writeFile(path.join(projectDirectory, 'EBOOT.PBP'), 'test PSP package');
                return {stdout: 'built\n'};
            }
            throw new Error(`Unexpected WSL command: ${args.join(' ')}`);
        }
    });

    try {
        const result = await manager.buildPspdevProject(projectDirectory);
        assert.equal(result.packagePath, path.join(projectDirectory, 'EBOOT.PBP'));
        assert.equal(result.size, Buffer.byteLength('test PSP package'));
        assert.ok(calls.some(args => args.slice(-3).join('\0') === `make\0-C\0${wslProjectPath}`));
    } finally {
        await fs.rm(appDataPath, {recursive: true, force: true});
    }
});
