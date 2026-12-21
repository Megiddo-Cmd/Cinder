export const CINDER_IOS_UI_NODE_KINDS = Object.freeze(['vstack', 'hstack', 'text', 'button', 'spacer', 'stage']);
export const CINDER_IOS_UI_MAX_NODES = 100;
export const CINDER_IOS_UI_MAX_DEPTH = 12;
export const CINDER_IOS_UI_MAX_TEXT_LENGTH = 500;

export const DEFAULT_IOS_UI_TREE = Object.freeze({
    id: 'root',
    type: 'vstack',
    children: Object.freeze([
        Object.freeze({id: 'title', type: 'text', text: 'Cinder'}),
        Object.freeze({id: 'stage', type: 'stage'}),
        Object.freeze({id: 'caption', type: 'text', text: 'CinderGL software-rendered stage'})
    ])
});
export const DEFAULT_CINDER_IOS_UI_TREE = DEFAULT_IOS_UI_TREE;

export const createDefaultIOSUITree = (title = 'Cinder') => ({
    id: 'root',
    type: 'vstack',
    children: [
        {id: 'title', type: 'text', text: title},
        {id: 'stage', type: 'stage'},
        {id: 'caption', type: 'text', text: 'CinderGL software-rendered stage'}
    ]
});
export const createDefaultCinderIOSUITree = createDefaultIOSUITree;

const isContainer = type => type === 'vstack' || type === 'hstack';
const isPlainObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const allowedKeys = type => isContainer(type) ? ['id', 'type', 'children'] : (type === 'text' || type === 'button' ? ['id', 'type', 'text'] : ['id', 'type']);
const fallbackTree = () => createDefaultIOSUITree();
const validID = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value);

/** Validate the complete tree grammar without emitting or executing any supplied source. */
export const validateIOSUITree = tree => {
    const errors = [];
    const ids = new Set();
    let count = 0;
    let stageSeen = false;
    const visit = (node, depth, path) => {
        if (!isPlainObject(node)) {
            errors.push(`${path} must be a node object`);
            return;
        }
        count += 1;
        if (count > CINDER_IOS_UI_MAX_NODES) {
            errors.push(`Tree exceeds ${CINDER_IOS_UI_MAX_NODES} nodes`);
            return;
        }
        if (depth > CINDER_IOS_UI_MAX_DEPTH) {
            errors.push(`Tree exceeds depth ${CINDER_IOS_UI_MAX_DEPTH}`);
            return;
        }
        const type = node.type;
        if (!CINDER_IOS_UI_NODE_KINDS.includes(type)) {
            errors.push(`${path} has unsupported node type`);
            return;
        }
        if (type === 'stage') {
            if (stageSeen) errors.push(`${path} duplicates the CinderGL Stage node`);
            stageSeen = true;
        }
        for (const key of Object.keys(node)) {
            if (!allowedKeys(type).includes(key)) errors.push(`${path} has unsupported property ${key}`);
        }
        if (!validID(node.id)) errors.push(`${path}.id must be a safe identifier`);
        else if (ids.has(node.id)) errors.push(`${path}.id must be unique`);
        else ids.add(node.id);
        if (isContainer(type)) {
            if (!Array.isArray(node.children)) {
                errors.push(`${path}.children must be an array`);
                return;
            }
            node.children.forEach((child, index) => visit(child, depth + 1, `${path}.children[${index}]`));
        } else if (type === 'text' || type === 'button') {
            if (typeof node.text !== 'string') errors.push(`${path}.text must be a string`);
            else if (Array.from(node.text).length > CINDER_IOS_UI_MAX_TEXT_LENGTH) errors.push(`${path}.text exceeds ${CINDER_IOS_UI_MAX_TEXT_LENGTH} characters`);
        }
    };
    visit(tree, 1, 'root');
    if (!tree || tree.type !== 'vstack') errors.push('Root node must be a vstack');
    return {valid: errors.length === 0, errors};
};
export const validateCinderIOSUITree = validateIOSUITree;

/** Copy only grammar-approved fields; malformed nodes are dropped and unsafe roots use the default tree. */
export const normalizeIOSUITree = tree => {
    if (!isPlainObject(tree) || !CINDER_IOS_UI_NODE_KINDS.includes(tree.type)) return fallbackTree();
    let remaining = CINDER_IOS_UI_MAX_NODES;
    let generatedID = 0;
    const usedIDs = new Set();
    let stageSeen = false;
    const nextID = () => {
        let candidate;
        do {
            generatedID += 1;
            candidate = `node-${generatedID}`;
        } while (usedIDs.has(candidate));
        usedIDs.add(candidate);
        return candidate;
    };
    const normalize = (node, depth, isRoot = false) => {
        if (!remaining || depth > CINDER_IOS_UI_MAX_DEPTH || !isPlainObject(node) || !CINDER_IOS_UI_NODE_KINDS.includes(node.type)) return null;
        if (node.type === 'stage') {
            if (stageSeen) return null;
            stageSeen = true;
        }
        remaining -= 1;
        let id = validID(node.id) && !usedIDs.has(node.id) ? node.id : nextID();
        usedIDs.add(id);
        let type = node.type;
        let children = [];
        if (isRoot && type !== 'vstack') {
            type = 'vstack';
            if (node.type === 'hstack') {
                const nested = normalize({...node, id: nextID()}, depth + 1);
                if (nested) children.push(nested);
            }
        } else if (isContainer(type)) {
            const sourceChildren = Array.isArray(node.children) ? node.children : [];
            for (const child of sourceChildren) {
                if (!remaining) break;
                const normalized = normalize(child, depth + 1);
                if (normalized) children.push(normalized);
            }
        }
        if (isContainer(type)) return {id, type, children};
        if (type === 'text' || type === 'button') {
            const text = typeof node.text === 'string' ? Array.from(node.text).slice(0, CINDER_IOS_UI_MAX_TEXT_LENGTH).join('') : '';
            return {id, type, text};
        }
        return {id, type};
    };
    let normalized;
    if (tree.type === 'hstack') {
        remaining -= 1;
        let wrapperID = 'root';
        if (tree.id === wrapperID) wrapperID = 'root-wrapper';
        usedIDs.add(wrapperID);
        const nestedStack = normalize(tree, 2);
        normalized = {id: wrapperID, type: 'vstack', children: nestedStack ? [nestedStack] : []};
    } else if (tree.type === 'vstack') normalized = normalize(tree, 1, true);
    else normalized = fallbackTree();
    if (!normalized || normalized.type !== 'vstack') normalized = fallbackTree();
    return normalized;
};
export const normalizeCinderIOSUITree = normalizeIOSUITree;

/** Encode user text as a Swift string literal; user text can never become Swift syntax. */
export const swiftStringLiteral = value => {
    let result = '"';
    for (const character of String(value)) {
        const codePoint = character.codePointAt(0);
        if (character === '"') result += '\\"';
        else if (character === '\\') result += '\\\\';
        else if (character === '\n') result += '\\n';
        else if (character === '\r') result += '\\r';
        else if (character === '\t') result += '\\t';
        else if (codePoint >= 0xd800 && codePoint <= 0xdfff) result += '\ufffd';
        else if (codePoint < 0x20 || (codePoint >= 0x7f && codePoint <= 0x9f) || codePoint === 0x2028 || codePoint === 0x2029) result += `\\u{${codePoint.toString(16)}}`;
        else result += character;
    }
    return `${result}"`;
};

/** Return a SwiftUI view expression for a normalized (or safely normalized) layout tree. */
export const generateSwiftUILayout = tree => {
    const render = node => {
        if (isContainer(node.type)) {
            const view = node.type === 'vstack' ? 'VStack' : 'HStack';
            return `${view}(alignment: .center, spacing: 12) {\n${node.children.map(child => `    ${render(child).replace(/\n/g, '\n    ')}`).join('\n')}\n}`;
        }
        if (node.type === 'text') return `Text(${swiftStringLiteral(node.text)}).fixedSize(horizontal: false, vertical: true)`;
        if (node.type === 'button') return `Button(${swiftStringLiteral(node.text)}, action: {}) { Text(${swiftStringLiteral(node.text)}) }.buttonStyle(.bordered)`;
        if (node.type === 'spacer') return 'Spacer(minLength: 12)';
        return 'TimelineView(.periodic(from: .now, by: 1.0 / 30.0)) { _ in if let frame = CinderFrame.image() { Image(uiImage: frame).resizable().aspectRatio(contentMode: .fit) } else { Color.white } }.aspectRatio(4.0 / 3.0, contentMode: .fit).clipShape(RoundedRectangle(cornerRadius: 12))';
    };
    return render(normalizeIOSUITree(tree));
};
export const generateSwiftUIView = generateSwiftUILayout;

/** Generate UIKit view-building statements and stage image-view tracking from the layout tree. */
export const generateUIKitLayout = tree => {
    let nextID = 0;
    const stageNames = [];
    const lines = [];
    const build = (node, parentType = null) => {
        const name = `cinderNode${nextID++}`;
        const indent = '        ';
        if (isContainer(node.type)) {
            lines.push(`${indent}let ${name} = UIStackView()`);
            lines.push(`${indent}${name}.axis = .${node.type === 'vstack' ? 'vertical' : 'horizontal'}`);
            lines.push(`${indent}${name}.alignment = .fill`);
            lines.push(`${indent}${name}.distribution = .fill`);
            lines.push(`${indent}${name}.spacing = 12`);
            for (const child of node.children) {
                const childName = build(child, node.type);
                lines.push(`${indent}${name}.addArrangedSubview(${childName})`);
            }
        } else if (node.type === 'text') {
            lines.push(`${indent}let ${name} = UILabel()`);
            lines.push(`${indent}${name}.text = ${swiftStringLiteral(node.text)}`);
            lines.push(`${indent}${name}.numberOfLines = 0`);
            lines.push(`${indent}${name}.textAlignment = .center`);
        } else if (node.type === 'button') {
            lines.push(`${indent}let ${name} = UIButton(type: .system)`);
            lines.push(`${indent}${name}.setTitle(${swiftStringLiteral(node.text)}, for: .normal)`);
        } else if (node.type === 'spacer') {
            lines.push(`${indent}let ${name} = UIView()`);
            const dimension = parentType === 'hstack' ? 'widthAnchor' : 'heightAnchor';
            lines.push(`${indent}${name}.${dimension}.constraint(equalToConstant: 12).isActive = true`);
        } else {
            lines.push(`${indent}let ${name} = UIImageView()`);
            lines.push(`${indent}${name}.contentMode = .scaleAspectFit`);
            lines.push(`${indent}${name}.clipsToBounds = true`);
            lines.push(`${indent}${name}.layer.cornerRadius = 12`);
            lines.push(`${indent}${name}.heightAnchor.constraint(equalTo: ${name}.widthAnchor, multiplier: 0.75).isActive = true`);
            stageNames.push(name);
        }
        lines.push(`${indent}${name}.translatesAutoresizingMaskIntoConstraints = false`);
        return name;
    };
    const rootName = build(normalizeIOSUITree(tree));
    lines.push(`        ${rootName}.translatesAutoresizingMaskIntoConstraints = false`);
    lines.push(`        view.addSubview(${rootName})`);
    lines.push(`        NSLayoutConstraint.activate([`);
    lines.push(`            ${rootName}.leadingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.leadingAnchor, constant: 16),`);
    lines.push(`            ${rootName}.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor, constant: -16),`);
    lines.push(`            ${rootName}.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 16),`);
    lines.push(`            ${rootName}.bottomAnchor.constraint(lessThanOrEqualTo: view.safeAreaLayoutGuide.bottomAnchor, constant: -16)`);
    lines.push(`        ])`);
    lines.push(`        stageImageViews = [${stageNames.join(', ')}]`);
    return lines.join('\n');
};
