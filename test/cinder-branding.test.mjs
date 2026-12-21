import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {brandUiMessage, brandUiMessages} from '../src/lib/cinder-branding.js';
import brand from '../src/lib/brand.js';
import addAdditionalTranslations from '../src/lib/tw-translations/index.js';

const read = file => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('editor copy is rebranded without rewriting source and service URLs', () => {
    assert.equal(brandUiMessage('TurboWarp crashed'), 'Cinder crashed');
    assert.equal(brandUiMessage('TurboWarp에서 프로젝트를 열기'), 'Cinder에서 프로젝트를 열기');
    assert.equal(brandUiMessage('turbowarp'), 'Cinder');
    assert.equal(brandUiMessage('https://github.com/TurboWarp/scratch-gui'),
        'https://github.com/TurboWarp/scratch-gui');
    assert.equal(brandUiMessage(null), null);
    const messages = {title: 'TurboWarp', url: 'https://turbowarp.org'};
    assert.equal(brandUiMessages(messages), messages);
    assert.deepEqual(messages, {title: 'Cinder', url: 'https://turbowarp.org'});
});

test('English and Korean editor translations use Cinder and the contact label', () => {
    const locales = {en: {}, ko: {}, es: {}, 'es-419': {}};
    addAdditionalTranslations(locales);
    assert.equal(locales.ko['cinder.contact'], '문의하기');
    assert.equal(locales.en['cinder.contact'], 'Contact us');
    for (const messages of Object.values(locales)) {
        for (const value of Object.values(messages)) {
            const copyWithoutUrls = value.replace(/https?:\/\/[^\s<>"']+/gi, '');
            assert.doesNotMatch(copyWithoutUrls, /TurboWarp/i);
        }
    }
});

test('all application contact points use Cinder repository Issues', () => {
    assert.equal(brand.ISSUES_URL, 'https://github.com/Megiddo-Cmd/Cinder/issues');
    for (const file of ['src/components/menu-bar/menu-bar.jsx',
        'src/playground/render-interface.jsx', 'src/addons/settings/settings.jsx']) {
        const source = read(file);
        assert.doesNotMatch(source, /GarboMuffin\/#comments/);
    }
    assert.match(read('src/components/menu-bar/menu-bar.jsx'), /href=\{ISSUES_URL\}/);
    assert.match(read('src/playground/render-interface.jsx'), /href=\{ISSUES_URL\}/);
    assert.match(read('src/addons/settings/settings.jsx'), /href=\{ISSUES_URL\}/);
    assert.match(read('src/playground/index.ejs'), /https:\/\/github.com\/Megiddo-Cmd\/Cinder\/issues/);
});

test('the homepage no longer imports or renders featured projects', () => {
    assert.doesNotMatch(read('src/playground/render-interface.jsx'), /FeaturedProjects|27205657/);
});

test('all HTML entry templates include the Cinder favicon and ICO fallback', () => {
    for (const file of ['index.ejs', 'simple.ejs', 'embed.ejs']) {
        const source = read(`src/playground/${file}`);
        assert.match(source, /favicon\.svg\?v=cinder2/);
        assert.match(source, /favicon\.ico\?v=cinder2/);
    }
});
