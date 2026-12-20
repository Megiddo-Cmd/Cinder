import {generateCSourceFromVM} from './cinder-c-generator';

export const CB1_FORMAT = 'cb1';
export const CB1_VERSION = '1.0.0';

export const normalizeCustomHeaders = customHeaders => {
    if (customHeaders === undefined || customHeaders === null) {
        return [];
    }
    if (Array.isArray(customHeaders)) {
        return customHeaders.map(h => {
            if (!h || typeof h !== 'object' || typeof h.filename !== 'string' || !h.filename.trim()) {
                throw new Error('Invalid .cb1 file: each customHeaders entry must have a filename string.');
            }
            return {
                filename: h.filename.trim(),
                content: typeof h.content === 'string' ? h.content : String(h.content ?? '')
            };
        });
    }
    if (typeof customHeaders === 'object') {
        return Object.entries(customHeaders).map(([key, value]) => {
            if (value && typeof value === 'object' && typeof value.content === 'string') {
                const filename = (typeof value.filename === 'string' && value.filename.trim()) ?
                    value.filename.trim() : String(key).trim();
                if (!filename) {
                    throw new Error('Invalid .cb1 file: customHeaders entry has an empty filename.');
                }
                return {filename, content: value.content};
            }
            const filename = String(key).trim();
            if (!filename) {
                throw new Error('Invalid .cb1 file: customHeaders entry has an empty filename.');
            }
            return {
                filename,
                content: typeof value === 'string' ? value : String(value ?? '')
            };
        });
    }
    throw new Error('Invalid .cb1 file: customHeaders must be an array or object.');
};

export const serializeCb1Project = ({
    vm,
    workspace = null,
    language = 'en',
    customHeaders = [],
    sb3Base64 = null
}) => {
    const ScratchBlocks = typeof window !== 'undefined' ? window.ScratchBlocks : null;
    let workspaceXml = '';
    if (workspace && ScratchBlocks && ScratchBlocks.Xml) {
        workspaceXml = ScratchBlocks.Xml.domToText(ScratchBlocks.Xml.workspaceToDom(workspace));
    }

    const headers = normalizeCustomHeaders(customHeaders);

    return JSON.stringify({
        format: CB1_FORMAT,
        cinderVersion: CB1_VERSION,
        language: String(language || 'en'),
        workspace: {
            xml: workspaceXml,
            projectJson: vm ? vm.toJSON() : null,
            sb3Base64: sb3Base64 || null
        },
        customHeaders: headers,
        generatedCode: vm ? generateCSourceFromVM(vm) : ''
    }, null, 2);
};

export const parseAndValidateCb1 = rawText => {
    let parsed;
    try {
        parsed = JSON.parse(rawText);
    } catch {
        throw new Error('Invalid .cb1 file: malformed JSON.');
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Invalid .cb1 file: root must be a JSON object.');
    }
    if (parsed.format !== CB1_FORMAT) {
        throw new Error(`Unsupported project format "${parsed.format}". Expected "${CB1_FORMAT}".`);
    }
    if (typeof parsed.cinderVersion !== 'string' || !/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(parsed.cinderVersion.trim())) {
        throw new Error('Invalid .cb1 file: missing or invalid cinderVersion.');
    }
    if (!parsed.workspace || typeof parsed.workspace !== 'object') {
        throw new Error('Invalid .cb1 file: missing workspace state.');
    }

    const normalizedHeaders = normalizeCustomHeaders(parsed.customHeaders);

    return {
        ...parsed,
        format: CB1_FORMAT,
        cinderVersion: parsed.cinderVersion.trim(),
        language: typeof parsed.language === 'string' && parsed.language ? parsed.language : 'en',
        customHeaders: normalizedHeaders,
        generatedCode: typeof parsed.generatedCode === 'string' ? parsed.generatedCode : ''
    };
};

export const uint8ArrayToBase64 = bytes => {
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
};

export const base64ToUint8Array = base64 => {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
};
