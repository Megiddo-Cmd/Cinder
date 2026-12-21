import musicIcon from './high-contrast-media/extensions/musicIcon.svg';
import penIcon from './high-contrast-media/extensions/penIcon.svg';
import text2speechIcon from './high-contrast-media/extensions/text2speechIcon.svg';
import translateIcon from './high-contrast-media/extensions/translateIcon.svg';
import videoSensingIcon from './high-contrast-media/extensions/videoSensingIcon.svg';
import {hex2hsv, hsv2hex} from '../../tw-color-utils';

const blockColors = {
    motion: {primary: '#7DB7FF', secondary: '#B5D8FF', tertiary: '#1B5DBD', quaternary: '#E1EEFF'},
    looks: {primary: '#AE8AFF', secondary: '#D2BFFF', tertiary: '#6840B3', quaternary: '#EEE8FF'},
    sounds: {primary: '#EFA0EA', secondary: '#F7CAF4', tertiary: '#A528A5', quaternary: '#FFE8FC'},
    control: {primary: '#FFC05C', secondary: '#FFDEA1', tertiary: '#A86400', quaternary: '#FFF0CF'},
    event: {primary: '#FFE066', secondary: '#FFF0A6', tertiary: '#806000', quaternary: '#FFF8D6'},
    sensing: {primary: '#86D0F2', secondary: '#B8E7F7', tertiary: '#1D6787', quaternary: '#DCF4FB'},
    pen: {primary: '#5DECC0', secondary: '#AAFAE3', tertiary: '#0A795A', quaternary: '#D8FFF1'},
    operators: {primary: '#92E58A', secondary: '#CCF5C6', tertiary: '#2B7927', quaternary: '#E8FFE3'},
    data: {primary: '#FFB76D', secondary: '#FFDDB4', tertiary: '#A85100', quaternary: '#FFF0DC'},
    // This is not a new category, but rather for differentiation between lists and scalar variables.
    data_lists: {primary: '#FF987A', secondary: '#FFD0C1', tertiary: '#A33C1D', quaternary: '#FFEBE4'},
    more: {primary: '#FFB347', secondary: '#FFE0B3', tertiary: '#995500', quaternary: '#FFF2DF'},
    addons: {primary: '#66E8DC', secondary: '#B1F4ED', tertiary: '#08766D', quaternary: '#DDFBF7'},
    text: '#000000',
    textFieldText: '#000000',
    toolboxText: '#000000',
    blackText: '#000000',
    toolboxHover: '#1B5DBD',
    insertionMarker: '#000000',
    insertionMarkerOpacity: 0.3,
    fieldShadow: 'rgba(255, 255, 255, 0.5)',
    dragShadowOpacity: 0.72,
    menuHover: 'rgba(0, 0, 0, 0.18)'
};

const extensions = {
    music: {blockIconURI: musicIcon},
    pen: {blockIconURI: penIcon},
    text2speech: {blockIconURI: text2speechIcon},
    translate: {blockIconURI: translateIcon},
    videoSensing: {blockIconURI: videoSensingIcon}
};

const clamp = (value, lower, upper) => Math.max(lower, Math.min(upper, value));

const customExtensionColors = {
    primary: primary => {
        const hsv = hex2hsv(primary);
        hsv[1] = clamp(hsv[1] - 20, 0, 50);
        hsv[2] = clamp(hsv[2] + 20, 80, 100);
        return hsv2hex(hsv);
    },
    secondary: primary => {
        const hsv = hex2hsv(primary);
        hsv[1] = clamp(hsv[1] - 40, 0, 50);
        hsv[2] = clamp(hsv[2] + 20, 80, 100);
        return hsv2hex(hsv);
    },
    tertiary: primary => {
        const hsv = hex2hsv(primary);
        hsv[2] = clamp(hsv[2] - 20, 0, 100);
        return hsv2hex(hsv);
    },
    quaternary: primary => {
        const hsv = hex2hsv(primary);
        hsv[1] = clamp(hsv[1] - 60, 0, 100);
        hsv[2] = clamp(hsv[2] + 20, 90, 100);
        return hsv2hex(hsv);
    },
    categoryIconBackground: primary => customExtensionColors.primary(primary),
    categoryIconBorder: primary => customExtensionColors.tertiary(primary)
};

export {
    blockColors,
    extensions,
    customExtensionColors
};
