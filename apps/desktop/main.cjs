const {app, BrowserWindow, dialog, Menu, ipcMain} = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const {compileProject, exportTargetProject, renderNativePreview} = require('./native-bridge.cjs');
const {createToolchainManager} = require('./toolchain-manager.cjs');

const EDITOR_URL = new URL(process.env.CINDER_EDITOR_URL || 'https://turbowarp.org/editor');
if (!['http:', 'https:'].includes(EDITOR_URL.protocol)) {
    throw new Error('CINDER_EDITOR_URL must use HTTP or HTTPS');
}
const STAGE_HTML = path.join(__dirname, 'stage-viewer.html');
const ASSET_DIRECTORY = app.isPackaged
    ? path.join(process.resourcesPath, 'assets')
    : path.resolve(__dirname, '../../assets');
const WINDOW_ICON = path.join(
    ASSET_DIRECTORY,
    process.platform === 'win32' ? 'cinder-icon.ico' : 'cinder-icon.png'
);
let editorWindow;
let stageWindow;
let toolchainManager;

async function createStageWindow() {
    if (stageWindow && !stageWindow.isDestroyed()) {
        stageWindow.focus();
        if (stageWindow.webContents.isLoading()) {
            await new Promise(resolve => stageWindow.webContents.once('did-finish-load', resolve));
        }
        return stageWindow;
    }
    stageWindow = new BrowserWindow({
        width: 720,
        height: 560,
        title: 'Cinder Native Stage',
        backgroundColor: '#222222',
        icon: WINDOW_ICON,
        webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            preload: path.join(__dirname, 'preload.cjs')
        }
    });
    stageWindow.on('closed', () => {
        stageWindow = null;
    });
    await stageWindow.loadFile(STAGE_HTML);
    return stageWindow;
}

async function selectProjectFile() {
    const result = await dialog.showOpenDialog(editorWindow, {
        properties: ['openFile'],
        filters: [
            {name: 'Scratch projects', extensions: ['sb3', 'json']},
            {name: 'All files', extensions: ['*']}
        ]
    });
    return result.canceled ? null : result.filePaths[0];
}

async function runNativePreview() {
    const projectPath = await selectProjectFile();
    if (!projectPath) {
        return;
    }
    try {
        const frame = await renderNativePreview(projectPath);
        const window = await createStageWindow();
        window.webContents.send('native-preview-frame', {
            width: frame.width,
            height: frame.height,
            rgba: frame.rgba.buffer.slice(
                frame.rgba.byteOffset,
                frame.rgba.byteOffset + frame.rgba.byteLength
            )
        });
        if (frame.diagnostics) {
            dialog.showMessageBox(editorWindow, {
                type: 'warning',
                title: 'Native preview warnings',
                message: frame.diagnostics
            });
        }
    } catch (error) {
        dialog.showErrorBox('Native preview failed', error.message);
    }
}

async function compileFor(target) {
    const projectPath = await selectProjectFile();
    if (!projectPath) {
        return;
    }
    const extension = target === 'dotnet' ? 'cs' : 'c';
    const result = await dialog.showSaveDialog(editorWindow, {
        defaultPath: `${path.basename(projectPath, path.extname(projectPath))}.${extension}`,
        filters: [{name: target === 'dotnet' ? 'C# source' : 'C source', extensions: [extension]}]
    });
    if (result.canceled || !result.filePath) {
        return;
    }
    try {
        const output = await compileProject(target, projectPath);
        await fs.writeFile(result.filePath, output.source, 'utf8');
        if (output.diagnostics) {
            dialog.showMessageBox(editorWindow, {
                type: 'warning',
                title: 'Build diagnostics',
                message: output.diagnostics
            });
        }
    } catch (error) {
        dialog.showErrorBox('Compilation failed', error.message);
    }
}

async function exportProject(target) {
    const projectPath = await selectProjectFile();
    if (!projectPath) {
        return;
    }
    const result = await dialog.showOpenDialog(editorWindow, {
        properties: ['openDirectory']
    });
    if (result.canceled || !result.filePaths[0]) {
        return;
    }
    try {
        const exported = await exportTargetProject(target, projectPath, result.filePaths[0]);
        await dialog.showMessageBox(editorWindow, {
            title: 'Project exported',
            message: `Created ${path.basename(exported.directory)}`,
            detail: `${exported.directory}${exported.diagnostics ? `\n\nWarnings:\n${exported.diagnostics}` : ''}`
        });
    } catch (error) {
        dialog.showErrorBox('Project export failed', error.message);
    }
}

async function buildPspdevEboot() {
    let status;
    try {
        status = await toolchainManager.getStatus();
    } catch (error) {
        dialog.showErrorBox('PSPDEV build unavailable', error.message);
        return;
    }
    if (!status.pspdev.provisioned) {
        dialog.showErrorBox(
            'PSPDEV build unavailable',
            status.pspdev.error || 'Install PSPDEV in a supported WSL2 distribution before building.'
        );
        return;
    }

    const projectPath = await selectProjectFile();
    if (!projectPath) {
        return;
    }
    const result = await dialog.showOpenDialog(editorWindow, {
        properties: ['openDirectory']
    });
    if (result.canceled || !result.filePaths[0]) {
        return;
    }
    let exported;
    try {
        exported = await exportTargetProject('pspdev', projectPath, result.filePaths[0]);
        const built = await toolchainManager.buildPspdevProject(exported.directory);
        await dialog.showMessageBox(editorWindow, {
            title: 'PSP package built',
            message: 'Created EBOOT.PBP',
            detail: `${built.packagePath}\n${built.size} bytes`
        });
    } catch (error) {
        const retainedProject = exported ? `\n\nExported project retained at:\n${exported.directory}` : '';
        dialog.showErrorBox('PSPDEV build failed', `${error.message}${retainedProject}`);
    }
}

async function buildDotnetProject() {
    let status;
    try {
        status = await toolchainManager.getStatus();
    } catch (error) {
        dialog.showErrorBox('.NET build unavailable', error.message);
        return;
    }
    if (!status.dotnet.available) {
        dialog.showErrorBox(
            '.NET build unavailable',
            status.dotnet.error || 'Install a .NET 11 SDK before building.'
        );
        return;
    }

    const projectPath = await selectProjectFile();
    if (!projectPath) {
        return;
    }
    const result = await dialog.showOpenDialog(editorWindow, {
        properties: ['openDirectory']
    });
    if (result.canceled || !result.filePaths[0]) {
        return;
    }
    let exported;
    try {
        exported = await exportTargetProject('dotnet', projectPath, result.filePaths[0]);
        const built = await toolchainManager.buildDotnetProject(exported.directory);
        await dialog.showMessageBox(editorWindow, {
            title: '.NET project built',
            message: 'Created CinderProject.dll',
            detail: `${built.assemblyPath}\n${built.size} bytes`
        });
    } catch (error) {
        const retainedProject = exported ? `\n\nExported project retained at:\n${exported.directory}` : '';
        dialog.showErrorBox('.NET build failed', `${error.message}${retainedProject}`);
    }
}

async function showToolchainStatus() {
    try {
        const status = await toolchainManager.getStatus();
        const dotnetStatus = status.dotnet.available
            ? `${status.dotnet.version} (${status.dotnet.location})`
            : status.dotnet.error || 'Not installed';
        const wsl2Distributions = status.pspdev.distributions
            .filter(distribution => distribution.version === 2)
            .map(distribution => distribution.name);
        const pspdevStatus = status.pspdev.provisioned
            ? `${status.pspdev.version} (${status.pspdev.distribution})`
            : status.pspdev.wsl2Available
                ? `WSL2 available (${wsl2Distributions.join(', ')}); PSPDEV is not installed`
                : status.pspdev.error || status.pspdev.reason || 'WSL2 not available';
        await dialog.showMessageBox(editorWindow, {
            title: 'Cinder toolchains',
            message: `App library: ${status.libraryPath}\n.NET: ${dotnetStatus}\nPSPDEV: ${pspdevStatus}`,
            detail: 'Install the .NET SDK into the app library or provision PSPDEV in a supported WSL2 distribution from the Tools menu.'
        });
    } catch (error) {
        dialog.showErrorBox('Toolchain check failed', error.message);
    }
}

async function installDotnet() {
    const confirmation = await dialog.showMessageBox(editorWindow, {
        type: 'question',
        buttons: ['Install SDK', 'Cancel'],
        defaultId: 1,
        cancelId: 1,
        title: 'Install .NET SDK',
        message: "Download the latest .NET 11 SDK into Cinder's app library?",
        detail: 'The installer verifies Microsoft’s published SHA-512 hash before extracting the SDK.'
    });
    if (confirmation.response !== 0) {
        return;
    }

    try {
        const installed = await toolchainManager.installDotnet();
        await dialog.showMessageBox(editorWindow, {
            title: '.NET SDK installed',
            message: `Installed .NET SDK ${installed.version}`,
            detail: installed.installPath
        });
    } catch (error) {
        dialog.showErrorBox('.NET SDK installation failed', error.message);
    }
}

async function installPspdev() {
    const confirmation = await dialog.showMessageBox(editorWindow, {
        type: 'question',
        buttons: ['Install PSPDEV', 'Cancel'],
        defaultId: 1,
        cancelId: 1,
        title: 'Install PSPDEV toolchain',
        message: 'Download the latest PSPDEV release into your WSL2 library?',
        detail: 'Cinder selects a supported WSL2 distribution and verifies the official GitHub release SHA-256 digest before extraction.'
    });
    if (confirmation.response !== 0) {
        return;
    }

    try {
        const installed = await toolchainManager.installPspdev();
        await dialog.showMessageBox(editorWindow, {
            title: 'PSPDEV installed',
            message: `Installed ${installed.version} in ${installed.distribution}`,
            detail: installed.path
        });
    } catch (error) {
        dialog.showErrorBox('PSPDEV installation failed', error.message);
    }
}

function installApplicationMenu() {
    const menu = Menu.buildFromTemplate([
        {
            label: 'File',
            submenu: [
                {label: 'Native stage preview…', click: runNativePreview},
                {type: 'separator'},
                {
                    label: 'Export PSPDEV C source…',
                    click: () => compileFor('pspdev')
                },
                {
                    label: 'Export .NET C# source…',
                    click: () => compileFor('dotnet')
                },
                {
                    label: 'Export PSPDEV project…',
                    click: () => exportProject('pspdev')
                },
                {
                    label: 'Build PSPDEV EBOOT…',
                    click: buildPspdevEboot
                },
                {
                    label: 'Export .NET project…',
                    click: () => exportProject('dotnet')
                },
                {
                    label: 'Build .NET project…',
                    click: buildDotnetProject
                },
                {type: 'separator'},
                {role: 'quit'}
            ]
        },
        {
            label: 'Tools',
            submenu: [
                {label: 'Install .NET SDK to app library…', click: installDotnet},
                {label: 'Install PSPDEV in WSL2…', click: installPspdev},
                {label: 'Toolchain status…', click: showToolchainStatus}
            ]
        },
        {role: 'editMenu'},
        {role: 'viewMenu'},
        {role: 'windowMenu'}
    ]);
    Menu.setApplicationMenu(menu);
}

app.whenReady().then(async () => {
    toolchainManager = createToolchainManager({appDataPath: app.getPath('userData')});
    editorWindow = new BrowserWindow({
        width: 1440,
        height: 900,
        minWidth: 1024,
        minHeight: 700,
        title: 'Cinder',
        backgroundColor: '#ffffff',
        icon: WINDOW_ICON,
        webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true
        }
    });
    editorWindow.webContents.setWindowOpenHandler(() => ({action: 'deny'}));
    editorWindow.webContents.on('will-navigate', (event, url) => {
        if (new URL(url).origin !== EDITOR_URL.origin) {
            event.preventDefault();
        }
    });
    editorWindow.on('closed', () => {
        editorWindow = null;
    });
    installApplicationMenu();
    await editorWindow.loadURL(EDITOR_URL.href);
}).catch(error => {
    dialog.showErrorBox('Cinder could not start', error.message);
    app.quit();
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});

ipcMain.on('native-preview-ready', event => {
    if (stageWindow && !stageWindow.isDestroyed()) {
        stageWindow.webContents.send('native-preview-status', 'Native C stage ready');
    }
});
