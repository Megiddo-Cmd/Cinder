const HEADER_EXTENSION_MAP = {
    sdl: 'sdl',
    sdl2: 'sdl',
    raylib: 'raylib',
    cinder_gl: 'cinder-gl',
    cindergl: 'cinder-gl',
    stdio: 'stdio',
    stdlib: 'stdlib'
};

export const parseCinderHeaderExtensionId = rawHeader => {
    if (!rawHeader) return null;
    const cleaned = String(rawHeader)
        .trim()
        .replace(/^[<"]+|[>"]+$/g, '')
        .trim();
    if (!cleaned) return null;

    const baseName = cleaned.split(/[\\/]/).pop() || '';
    const normalized = baseName.replace(/\.(h|hpp)$/i, '').toLowerCase();
    return HEADER_EXTENSION_MAP[normalized] || null;
};

export const extractHeaderFromIncludeBlock = block => {
    if (!block) return '';
    const directField = typeof block.getFieldValue === 'function' ? block.getFieldValue('HEADER') : null;
    if (directField) return directField;

    const input = typeof block.getInput === 'function' ? block.getInput('HEADER') : null;
    const targetBlock = input && input.connection && input.connection.targetBlock();
    if (!targetBlock) return '';

    if (typeof targetBlock.getFieldValue === 'function') {
        const value = targetBlock.getFieldValue('TEXT') || targetBlock.getFieldValue('HEADER');
        if (value) return value;
    }

    if (targetBlock.type && targetBlock.type.startsWith('cindercustomheaders_token_')) {
        const firstRow = targetBlock.inputList && targetBlock.inputList[0] && targetBlock.inputList[0].fieldRow;
        const label = firstRow && firstRow[0] && typeof firstRow[0].getText === 'function' ?
            firstRow[0].getText() : '';
        if (label) return label.trim();
    }

    return '';
};
