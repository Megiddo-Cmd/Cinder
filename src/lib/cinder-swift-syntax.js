const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;
export const SWIFT_ALLOWED_VALUE_PATHS = Object.freeze([
    'Color.red', 'Color.blue', 'Color.green', 'Color.black', 'Color.white', 'Color.primary', 'Color.secondary', 'Color.orange', 'Color.purple', 'Color.accentColor',
    'Font.largeTitle', 'Font.title', 'Font.headline', 'Font.subheadline', 'Font.body', 'Font.callout', 'Font.footnote', 'Font.caption', 'Font.caption2',
    'Date.now', 'UIColor.systemRed', 'UIColor.systemBlue', 'UIColor.systemGreen', 'UIColor.label', 'UIColor.secondaryLabel',
    'UIFont.TextStyle.body', 'UIFont.TextStyle.headline', 'UIStackView.Alignment.fill', 'UIStackView.Alignment.center', 'UIStackView.Alignment.top', 'UIStackView.Alignment.bottom'
]);
const ALLOWED_VALUE_PATHS = new Set(SWIFT_ALLOWED_VALUE_PATHS);

/**
 * Parse a deliberately small Swift value-expression subset without evaluating it.
 * Supports strings, numeric/boolean/nil literals, identifiers and dotted members.
 * Function calls, operators, interpolation and arbitrary Swift statements are rejected.
 */
export const parseSwiftValueExpression = input => {
    const source = String(input || '').trim();
    if (!source || source.length > 256) return {valid: false, error: 'Value must be 1–256 characters.'};
    if (source === 'true' || source === 'false') return {valid: true, ast: {type: 'boolean', value: source === 'true'}};
    if (source === 'nil') return {valid: true, ast: {type: 'nil'}};
    if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(source)) {
        const value = Number(source);
        if (!Number.isFinite(value)) return {valid: false, error: 'Numeric value must be finite.'};
        return {valid: true, ast: {type: 'number', value}};
    }
    if (source.startsWith('"')) {
        try {
            const value = JSON.parse(source);
            if (typeof value === 'string') return {valid: true, ast: {type: 'string', value}};
        } catch (error) {
            return {valid: false, error: 'String value has invalid escaping.'};
        }
        return {valid: false, error: 'Expected a quoted string literal.'};
    }
    const parts = source.split('.');
    if (parts.length > 1 && parts.every(part => IDENTIFIER.test(part))) {
        if (!ALLOWED_VALUE_PATHS.has(parts.join('.'))) return {valid: false, error: `Unrecognized Swift member path: ${source}`};
        return {valid: true, ast: {type: 'member', parts}};
    }
    if (IDENTIFIER.test(source)) return {valid: true, ast: {type: 'identifier', name: source}};
    return {valid: false, error: 'Only literals, identifiers, and dotted property names are supported; calls and operators are not allowed.'};
};

/** Emit only an already-parsed safe Swift expression. */
export const generateSwiftValueExpression = ast => {
    if (!ast || typeof ast !== 'object') throw new Error('Invalid Swift value AST.');
    if (ast.type === 'boolean') return ast.value ? 'true' : 'false';
    if (ast.type === 'nil') return 'nil';
    if (ast.type === 'number' && Number.isFinite(ast.value)) return String(ast.value);
    if (ast.type === 'string' && typeof ast.value === 'string') return JSON.stringify(ast.value);
    if (ast.type === 'identifier' && IDENTIFIER.test(ast.name)) return ast.name;
    if (ast.type === 'member' && Array.isArray(ast.parts) && ast.parts.length > 1 && ast.parts.every(part => IDENTIFIER.test(part))) return ast.parts.join('.');
    throw new Error('Unsupported Swift value AST.');
};

const WORDS = Object.freeze({
    en: Object.freeze({found_item: 'Find item', find: 'Find', found: 'Find', search: 'Search', get: 'Get', fetch: 'Fetch', set: 'Set', create: 'Create', make: 'Make', delete: 'Delete', remove: 'Remove', update: 'Update', item: 'item', value: 'value', user: 'user', file: 'file', project: 'project', sprite: 'sprite', stage: 'stage'}),
    ko: Object.freeze({found_item: '항목 검색', find: '검색', found: '검색', search: '검색', get: '가져오기', fetch: '불러오기', set: '설정', create: '만들기', make: '만들기', delete: '삭제', remove: '제거', update: '업데이트', item: '항목', value: '값', user: '사용자', file: '파일', project: '프로젝트', sprite: '스프라이트', stage: '무대'}),
    zh: Object.freeze({found_item: '查找项目', find: '查找', found: '查找', search: '搜索', get: '获取', fetch: '载入', set: '设置', create: '创建', make: '创建', delete: '删除', remove: '移除', update: '更新', item: '项目', value: '值', user: '用户', file: '文件', project: '项目', sprite: '角色', stage: '舞台'}),
    hi: Object.freeze({found_item: 'आइटम खोजें', find: 'खोजें', found: 'खोजें', search: 'खोजें', get: 'प्राप्त करें', fetch: 'लोड करें', set: 'सेट करें', create: 'बनाएँ', make: 'बनाएँ', delete: 'हटाएँ', remove: 'निकालें', update: 'अपडेट करें', item: 'आइटम', value: 'मान', user: 'उपयोगकर्ता', file: 'फ़ाइल', project: 'प्रोजेक्ट', sprite: 'स्प्राइट', stage: 'स्टेज'}),
    es: Object.freeze({found_item: 'Buscar elemento', find: 'Buscar', found: 'Buscar', search: 'Buscar', get: 'Obtener', fetch: 'Cargar', set: 'Establecer', create: 'Crear', make: 'Crear', delete: 'Eliminar', remove: 'Quitar', update: 'Actualizar', item: 'elemento', value: 'valor', user: 'usuario', file: 'archivo', project: 'proyecto', sprite: 'objeto', stage: 'escenario'}),
    fr: Object.freeze({found_item: 'Rechercher un élément', find: 'Rechercher', found: 'Rechercher', search: 'Rechercher', get: 'Obtenir', fetch: 'Charger', set: 'Définir', create: 'Créer', make: 'Créer', delete: 'Supprimer', remove: 'Retirer', update: 'Mettre à jour', item: 'élément', value: 'valeur', user: 'utilisateur', file: 'fichier', project: 'projet', sprite: 'sprite', stage: 'scène'}),
    de: Object.freeze({found_item: 'Element suchen', find: 'Suchen', found: 'Suchen', search: 'Suchen', get: 'Abrufen', fetch: 'Laden', set: 'Festlegen', create: 'Erstellen', make: 'Erstellen', delete: 'Löschen', remove: 'Entfernen', update: 'Aktualisieren', item: 'Element', value: 'Wert', user: 'Benutzer', file: 'Datei', project: 'Projekt', sprite: 'Sprite', stage: 'Bühne'}),
    ja: Object.freeze({found_item: '項目を検索', find: '検索', found: '検索', search: '検索', get: '取得', fetch: '読み込む', set: '設定', create: '作成', make: '作成', delete: '削除', remove: '削除', update: '更新', item: '項目', value: '値', user: 'ユーザー', file: 'ファイル', project: 'プロジェクト', sprite: 'スプライト', stage: 'ステージ'})
});

/** Localize a function identifier for display only; the source identifier is unchanged. */
export const translateFunctionName = (identifier, locale = 'en') => {
    const sourceName = String(identifier || '').trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(sourceName)) return sourceName;
    const localeCode = String(locale).toLowerCase();
    const language = Object.keys(WORDS).find(code => localeCode.startsWith(code)) || 'en';
    const words = WORDS[language];
    const canonical = sourceName.toLowerCase();
    if (words[canonical]) return words[canonical];
    const segments = sourceName.replace(/([a-z0-9])([A-Z])/g, '$1_$2').split(/_+/).filter(Boolean);
    if (!segments.length) return sourceName;
    const translated = segments.map(segment => words[segment.toLowerCase()] || segment);
    return translated.join(' ');
};
