import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import JSZip from '@turbowarp/jszip';
import {
    generateInnoSetupScript,
    generateWindowsBuildPayload,
    generateWindowsBuildBatch,
    generateWindowsResourceScript,
    hasGraphicsHeaders,
    makeOfflineSourceArchive,
    sanitizeAppName,
    toIco
} from '../../src/lib/cinder-export.js';

const require = createRequire(import.meta.url);
const buildExeHandler = require('../../scripts/buildExeHandler.js');

const desktopConfig = {
    type: 'desktop',
    metadata: {
        appName: 'My Ember App',
        version: '2.4.1.0',
        company: 'Cinder Studio',
        description: 'A tiny game',
        copyright: 'Copyright 2026'
    },
    icon: {mode: 'default', customIconBase64: null},
    installer: {
        enabled: true,
        createDesktopShortcut: true,
        createStartMenu: false,
        allowCustomDir: true,
        licenseText: 'Use at your own risk.'
    },
    hideConsole: true
};

test('Windows payload includes detected graphics subsystem and build metadata', () => {
    const payload = generateWindowsBuildPayload({
        appName: 'My Ember App',
        cSource: '#include <raylib.h>\nint main(void) { return 0; }\n',
        customHeaders: [{filename: 'helpers.h', content: '#define N 1'}],
        assets: [{filename: 'assets/actor.png', contentBase64: 'AAAA'}],
        projectConfig: desktopConfig,
        appIconIcoBase64: 'AA=='
    });
    assert.equal(payload.appName, 'My_Ember_App');
    assert.equal(payload.hasRaylib, true);
    assert.equal(payload.hasSDL, false);
    assert.equal(payload.hideConsole, true);
    assert.match(payload.appRc, /Cinder Studio/);
    assert.match(payload.installerIss, /My Ember App/);
    assert.match(payload.buildBat, /windres app\.rc/);
    assert.match(payload.buildBat, /RAYLIB_PATH/);
    assert.deepEqual(payload.customHeaders[0], {filename: 'helpers.h', content: '#define N 1'});
    assert.doesNotThrow(() => buildExeHandler.validatePayload(payload));
    assert.throws(() => buildExeHandler.validatePayload({
        ...payload,
        projectConfig: {...desktopConfig, metadata: {...desktopConfig.metadata, version: '1.0'}}
    }), /four numeric components/);
});

test('graphics header detection recognizes SDL variants and console projects', () => {
    assert.deepEqual(hasGraphicsHeaders('#include "SDL2/SDL.h"'), {hasRaylib: false, hasSDL: true});
    const payload = generateWindowsBuildPayload({
        cSource: '#include <stdio.h>',
        projectConfig: {...desktopConfig, hideConsole: false}
    });
    assert.equal(payload.hideConsole, false);
    const consolePayload = generateWindowsBuildPayload({
        cSource: '#include <stdio.h>',
        projectConfig: {...desktopConfig, type: 'console'}
    });
    assert.equal(consolePayload.installerIss, null);
});

test('resource and Inno scripts encode metadata and installer selections', () => {
    const rc = generateWindowsResourceScript(desktopConfig.metadata);
    const iss = generateInnoSetupScript(desktopConfig);
    assert.match(rc, /FILEVERSION 2,4,1,0/);
    assert.match(rc, /IDI_ICON1 ICON "app\.ico"/);
    assert.match(rc, /VALUE "CompanyName", "Cinder Studio\\0"/);
    assert.match(iss, /DisableDirPage=no/);
    assert.match(iss, /desktopicon/);
    assert.doesNotMatch(iss, /\{group\}/);
    assert.match(generateWindowsBuildBatch(desktopConfig, true), /-mwindows/);
});

test('offline archive contains source, headers, assets, resources, and installer scripts', async () => {
    const payload = generateWindowsBuildPayload({
        cSource: 'int main(void) { return 0; }',
        customHeaders: [{filename: 'helper.h', content: '#define VALUE 1'}],
        assets: [{filename: 'assets/sprite.png', contentBase64: 'AQID'}],
        projectConfig: desktopConfig,
        appIconIcoBase64: 'AQID'
    });
    const blob = await makeOfflineSourceArchive(payload);
    const zip = await JSZip.loadAsync(new Uint8Array(await blob.arrayBuffer()));
    assert.equal(await zip.file('main.c').async('string'), 'int main(void) { return 0; }');
    assert.equal(await zip.file('helper.h').async('string'), '#define VALUE 1');
    assert.deepEqual(Array.from(await zip.file('assets/sprite.png').async('uint8array')), [1, 2, 3]);
    assert.ok(zip.file('build_exe.bat'));
    assert.ok(zip.file('app.rc'));
    assert.ok(zip.file('app.ico'));
    assert.ok(zip.file('installer.iss'));
    assert.equal(await zip.file('license.txt').async('string'), 'Use at your own risk.');
});

test('icon wrapping and app-name/path validation are deterministic and safe', () => {
    const ico = toIco(new Uint8Array([0x89, 0x50, 0x4e, 0x47]));
    assert.equal(ico.length, 26);
    assert.equal(new DataView(ico.buffer).getUint16(2, true), 1);
    assert.equal(sanitizeAppName('../../My App'), 'My_App');
    assert.equal(buildExeHandler.safeRelativePath('assets/icon.png', true), 'assets/icon.png');
    assert.throws(() => buildExeHandler.safeRelativePath('../outside.h'), /Unsafe/);
});
