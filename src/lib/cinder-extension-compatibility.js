export const XCODE_SOURCE_LANGUAGES = Object.freeze(['c', 'cpp', 'objc', 'swift']);

export const filterExtensionsByLanguage = (extensions, language = 'c') => {
    const activeLanguage = XCODE_SOURCE_LANGUAGES.includes(language) ? language : 'c';
    return (Array.isArray(extensions) ? extensions : []).filter(extension => {
        if (!extension || typeof extension !== 'object' || !Array.isArray(extension.supportedXcodeLanguages)) {
            return true;
        }
        return extension.supportedXcodeLanguages.includes(activeLanguage);
    });
};

export const filterExtensionCategoriesByLanguage = (categories, extensions, language = 'c') => {
    const definitions = Array.isArray(extensions) ? extensions : [];
    const knownIds = new Set(definitions.map(extension => extension && extension.extensionId).filter(Boolean));
    const allowedIds = new Set(filterExtensionsByLanguage(definitions, language)
        .map(extension => extension && extension.extensionId).filter(Boolean));
    return (Array.isArray(categories) ? categories : []).filter(category =>
        !category || !knownIds.has(category.id) || allowedIds.has(category.id)
    );
};
