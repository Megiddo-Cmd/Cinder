import {hex2hsv, hsv2hex} from '../../tw-color-utils';

const blockColors = {
    motion: {primary: '#183455', secondary: '#10263F', tertiary: '#8DBAFF', quaternary: '#244A73'},
    looks: {primary: '#352653', secondary: '#25183D', tertiary: '#C0A0FF', quaternary: '#49356E'},
    sounds: {primary: '#3B1F3B', secondary: '#29162B', tertiary: '#F29CF2', quaternary: '#542C55'},
    control: {primary: '#49300F', secondary: '#302008', tertiary: '#FFC266', quaternary: '#624316'},
    event: {primary: '#4A3C0C', secondary: '#302707', tertiary: '#FFE066', quaternary: '#645311'},
    sensing: {primary: '#1A3B4A', secondary: '#102A36', tertiary: '#8CD4F2', quaternary: '#28596D'},
    pen: {primary: '#104333', secondary: '#0A2F24', tertiary: '#5CF0BF', quaternary: '#195942'},
    operators: {primary: '#254324', secondary: '#172F17', tertiary: '#93E793', quaternary: '#345D32'},
    data: {primary: '#4A2A0D', secondary: '#30200A', tertiary: '#FFB366', quaternary: '#633B16'},
    // This is not a new category, but rather for differentiation between lists and scalar variables.
    data_lists: {primary: '#4A2617', secondary: '#301A11', tertiary: '#FF9C70', quaternary: '#633621'},
    more: {primary: '#4A2A0D', secondary: '#30200A', tertiary: '#FFB366', quaternary: '#633B16'},
    addons: {primary: '#12423F', secondary: '#0B2E2C', tertiary: '#68EEE2', quaternary: '#1C5B57'},
    text: '#FFFFFF',
    textFieldText: '#FFFFFF',
    textField: '#202630',
    menuHover: 'rgba(255, 255, 255, 0.24)'
};

const extensions = {};

const customExtensionColors = {
    primary: primary => {
        const hsv = hex2hsv(primary);
        hsv[2] = Math.max(hsv[2] - 70, 20);
        return hsv2hex(hsv);
    },
    secondary: () => '#30343D',
    tertiary: primary => primary,
    quaternary: primary => {
        const hsv = hex2hsv(primary);
        hsv[2] = Math.max(hsv[2] - 58, 15);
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
