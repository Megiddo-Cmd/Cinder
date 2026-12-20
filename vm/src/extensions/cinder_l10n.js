const formatMessage = require('format-message');

const getLocale = () => {
    const setup = formatMessage.setup();
    return (setup && setup.locale ? setup.locale : 'en').toLowerCase();
};

const cinderMsg = translations => {
    const locale = getLocale();
    const base = locale.split('-')[0];
    return translations[locale] || translations[base] || translations.en;
};

module.exports = {
    cinderMsg
};
