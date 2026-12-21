import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import test from 'node:test';

registerHooks({
    load (url, context, nextLoad) {
        if (url.endsWith('.svg')) {
            return {format: 'module', shortCircuit: true, source: 'export default "theme-test.svg";'};
        }
        return nextLoad(url, context);
    }
});

const {
    ACCENT_MAP,
    ACCENT_RED,
    ACCENT_SKY,
    BLOCKS_DARK,
    BLOCKS_HIGH_CONTRAST,
    BLOCKS_THREE,
    GUI_DARK,
    Theme
} = await import('../../src/lib/themes/index.js');

test('accent menu keys include Cinder Orange, Xcode Sky, and Purple without breaking saved legacy keys', () => {
    assert.ok(Object.prototype.hasOwnProperty.call(ACCENT_MAP, ACCENT_RED));
    assert.ok(Object.prototype.hasOwnProperty.call(ACCENT_MAP, ACCENT_SKY));
    assert.ok(Object.prototype.hasOwnProperty.call(ACCENT_MAP, 'purple'));
    assert.equal(ACCENT_MAP[ACCENT_RED].guiColors['looks-secondary'], '#ff7a1a');
    assert.equal(ACCENT_MAP[ACCENT_SKY].guiColors['looks-secondary'], '#007AFF');

    const orangeTheme = Theme.light.set('accent', ACCENT_RED);
    const skyTheme = Theme.light.set('accent', ACCENT_SKY);
    assert.equal(orangeTheme.accent, ACCENT_RED);
    assert.equal(skyTheme.accent, ACCENT_SKY);
    assert.equal(skyTheme.gui, Theme.light.gui);
    assert.equal(skyTheme.blocks, Theme.light.blocks);
});

test('normal, high-contrast, and dark block palettes apply their own overrides independently of GUI mode', () => {
    const normal = Theme.light.getBlockColors();
    const highContrast = Theme.highContrast.getBlockColors();
    const darkBlocks = Theme.light.set('blocks', BLOCKS_DARK).getBlockColors();

    assert.equal(Theme.light.blocks, BLOCKS_THREE);
    assert.equal(Theme.highContrast.blocks, BLOCKS_HIGH_CONTRAST);
    assert.equal(normal.motion.primary, '#4C97FF');
    assert.equal(highContrast.motion.primary, '#7DB7FF');
    assert.equal(darkBlocks.motion.primary, '#183455');
    assert.equal(highContrast.text, '#000000');
    assert.equal(darkBlocks.text, '#FFFFFF');
    assert.equal(darkBlocks.textField, '#202630');

    const darkGui = Theme.light.set('gui', GUI_DARK);
    assert.equal(darkGui.gui, GUI_DARK);
    assert.equal(darkGui.blocks, BLOCKS_THREE);
    assert.equal(Theme.light.set('blocks', BLOCKS_DARK).set('gui', GUI_DARK).blocks, BLOCKS_DARK);
});
