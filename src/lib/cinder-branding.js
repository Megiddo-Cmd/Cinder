import brand from './brand.js';

const {APP_NAME} = brand;

// Only UI copy is rebranded. Dependency identifiers, service URLs and legal notices are not.
const brandUiMessage = message => {
    if (typeof message !== 'string') return message;
    return message.replace(/https?:\/\/[^\s<>"']+|TurboWarp/gi, match => (
        /^https?:\/\//i.test(match) ? match : APP_NAME
    ));
};

const brandUiMessages = messages => {
    for (const id of Object.keys(messages)) {
        messages[id] = brandUiMessage(messages[id]);
    }
    return messages;
};

export {brandUiMessage, brandUiMessages};
