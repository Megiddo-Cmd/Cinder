import React from 'react';
import PropTypes from 'prop-types';
import {
    DEFAULT_IOS_UI_TREE,
    getIOSUIColorPreview,
    generateSwiftUILayout,
    generateUIKitLayout,
    normalizeIOSUITree,
    parseIOSUIColorValue
} from '../../lib/cinder-ios-ui-tree';
import {translateFunctionName} from '../../lib/cinder-swift-syntax';
import styles from './cinder-ios-ui-builder.css';

const PALETTE = [
    {type: 'vstack', label: 'VStack', container: true},
    {type: 'hstack', label: 'HStack', container: true},
    {type: 'text', label: 'Text', text: 'Label'},
    {type: 'button', label: 'Button', text: 'Tap me'},
    {type: 'textfield', label: 'Text Field', text: 'Enter text'},
    {type: 'toggle', label: 'Toggle', text: 'Enabled'},
    {type: 'image', label: 'SF Symbol', systemName: 'star'},
    {type: 'divider', label: 'Divider'},
    {type: 'spacer', label: 'Spacer'},
    {type: 'stage', label: 'CinderGL Stage'}
];

const CONTAINERS = new Set(['vstack', 'hstack']);
const labelFor = type => PALETTE.find(item => item.type === type)?.label || type;
const containsType = (node, type) => node.type === type || (node.children || []).some(child => containsType(child, type));
const makeId = () => `ui-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const makeNode = paletteItem => ({
    id: makeId(),
    type: paletteItem.type,
    text: paletteItem.text || '',
    systemName: paletteItem.systemName || 'photo',
    children: []
});

const containsNode = (node, id) => node.id === id ||
    (Array.isArray(node.children) && node.children.some(child => containsNode(child, id)));

const findNode = (node, id) => {
    if (node.id === id) return node;
    for (const child of node.children || []) {
        const found = findNode(child, id);
        if (found) return found;
    }
    return null;
};

const appendToContainer = (node, targetId, child) => {
    if (node.id === targetId) {
        if (!CONTAINERS.has(node.type)) return node;
        return {...node, children: [...(node.children || []), child]};
    }
    if (!node.children || node.children.length === 0) return node;
    return {...node, children: node.children.map(existing => appendToContainer(existing, targetId, child))};
};

const detachNode = (node, targetId) => {
    if (!node.children) return {tree: node, detached: null};
    const index = node.children.findIndex(child => child.id === targetId);
    if (index >= 0) {
        const children = node.children.slice();
        const [detached] = children.splice(index, 1);
        return {tree: {...node, children}, detached};
    }
    for (let indexInTree = 0; indexInTree < node.children.length; indexInTree++) {
        const result = detachNode(node.children[indexInTree], targetId);
        if (!result.detached) continue;
        const children = node.children.slice();
        children[indexInTree] = result.tree;
        return {tree: {...node, children}, detached: result.detached};
    }
    return {tree: node, detached: null};
};

const updateText = (node, nodeId, text) => {
    if (node.id === nodeId) return {...node, text};
    if (!node.children) return node;
    return {...node, children: node.children.map(child => updateText(child, nodeId, text))};
};

const updateForegroundColor = (node, nodeId, foregroundColor) => {
    if (node.id === nodeId) return {...node, foregroundColor};
    if (!node.children) return node;
    return {...node, children: node.children.map(child => updateForegroundColor(child, nodeId, foregroundColor))};
};

const removeNode = (node, nodeId) => ({
    ...node,
    children: (node.children || []).filter(child => child.id !== nodeId)
        .map(child => removeNode(child, nodeId))
});

const renderPreviewNode = (node, stageHostRef, productName, previewReady, isRoot = false, glassRendering = false) => {
    const children = (node.children || []).map(child =>
        renderPreviewNode(child, stageHostRef, productName, previewReady)
    );
    if (node.type === 'vstack' || node.type === 'hstack') {
        return (
            <div
                className={`${styles.previewStack} ${node.type === 'hstack' ? styles.previewHorizontal : ''} ${isRoot && glassRendering ? styles.glassSurface : ''}`}
                key={node.id}
            >
                {children}
            </div>
        );
    }
    if (node.type === 'text') {
        return <div className={styles.previewText} key={node.id} style={getIOSUIColorPreview(node.foregroundColor) ? {color: getIOSUIColorPreview(node.foregroundColor)} : undefined}>{node.text || 'Text'}</div>;
    }
    if (node.type === 'button') {
        return <button className={styles.previewButton} key={node.id} style={getIOSUIColorPreview(node.foregroundColor) ? {color: getIOSUIColorPreview(node.foregroundColor)} : undefined} type="button">{node.text || 'Button'}</button>;
    }
    if (node.type === 'textfield') {
        return <input aria-label={node.text || 'Text field'} className={styles.previewButton} key={node.id} placeholder={node.text} />;
    }
    if (node.type === 'toggle') {
        return <label key={node.id}><input type="checkbox" /> {node.text}</label>;
    }
    if (node.type === 'image') {
        return <span aria-label={`SF Symbol ${node.systemName}`} key={node.id}>{'◇ '}{node.systemName}</span>;
    }
    if (node.type === 'divider') return <hr key={node.id} />;
    if (node.type === 'spacer') {
        return <div aria-hidden="true" className={styles.previewSpacer} key={node.id} />;
    }
    if (node.type === 'stage') {
        return (
            <div className={styles.previewStage} key={node.id}>
                <div className={styles.stageCanvasHost} ref={stageHostRef} />
                {!previewReady ? <span className={styles.stageLoading}>{'Preparing CinderGL scene preview…'}</span> : null}
            </div>
        );
    }
    return isRoot ? <div key={node.id}>{productName}</div> : null;
};

const CinderIOSUIBuilder = ({device, framework, locale, onChange, previewReady, productName, stageCanvasHostRef, tree}) => {
    const [functionName, setFunctionName] = React.useState('found_item');
    const [glassRendering, setGlassRendering] = React.useState(false);
    const [foregroundDrafts, setForegroundDrafts] = React.useState({});
    const safeTree = normalizeIOSUITree(tree || DEFAULT_IOS_UI_TREE);
    const hasStage = containsType(safeTree, 'stage');
    const generatedSource = framework === 'uikit' ?
        generateUIKitLayout(safeTree) : generateSwiftUILayout(safeTree);

    const acceptDrop = (event, targetId) => {
        event.preventDefault();
        event.stopPropagation();
        const payload = event.dataTransfer.getData('application/x-cinder-ui-node');
        if (!payload) return;
        let parsed;
        try {
            parsed = JSON.parse(payload);
        } catch (error) {
            return;
        }
        const targetNode = findNode(safeTree, targetId);
        if (!targetNode || !CONTAINERS.has(targetNode.type)) return;
        let candidate = safeTree;
        let draggedNode = null;
        if (parsed.kind === 'palette') {
            const paletteItem = PALETTE.find(item => item.type === parsed.type);
            if (!paletteItem) return;
            draggedNode = makeNode(paletteItem);
        } else if (parsed.kind === 'node') {
            const sourceNode = findNode(safeTree, parsed.id);
            if (!sourceNode || parsed.id === targetId || containsNode(sourceNode, targetId)) return;
            const detached = detachNode(safeTree, parsed.id);
            candidate = detached.tree;
            draggedNode = detached.detached;
        }
        if (!draggedNode) return;
        candidate = appendToContainer(candidate, targetId, draggedNode);
        onChange(normalizeIOSUITree(candidate));
    };

    const renderNode = (node, isRoot = false) => {
        const canNest = CONTAINERS.has(node.type);
        return (
            <div
                className={`${styles.treeNode} ${canNest ? styles.containerNode : styles.leafNode}`}
                key={node.id}
                onDragOver={canNest ? event => event.preventDefault() : undefined}
                onDrop={canNest ? event => acceptDrop(event, node.id) : undefined}
            >
                <div
                    className={`${styles.nodeHeader} ${isRoot ? styles.rootHeader : ''}`}
                    draggable={!isRoot}
                    onDragStart={isRoot ? undefined : event => {
                        event.dataTransfer.effectAllowed = 'move';
                        event.dataTransfer.setData('application/x-cinder-ui-node', JSON.stringify({kind: 'node', id: node.id}));
                    }}
                >
                    <span className={styles.nodeType}>{labelFor(node.type)}</span>
                    {['text', 'button', 'textfield', 'toggle'].includes(node.type) ? (
                        <input
                            aria-label={`${labelFor(node.type)} text`}
                            maxLength="120"
                            onChange={event => onChange(normalizeIOSUITree(updateText(safeTree, node.id, event.target.value)))}
                            onDragStart={event => event.stopPropagation()}
                            value={node.text || ''}
                        />
                    ) : null}
                    {!isRoot ? (
                        <button
                            aria-label={`Remove ${labelFor(node.type)}`}
                            className={styles.removeNode}
                            onClick={() => onChange(normalizeIOSUITree(removeNode(safeTree, node.id)))}
                            onDragStart={event => event.stopPropagation()}
                            type="button"
                        >
                            {'\u00d7'}
                        </button>
                    ) : <span className={styles.rootHint}>{'drop to stack'}</span>}
                </div>
                {['text', 'button'].includes(node.type) ? (() => {
                    const draft = Object.prototype.hasOwnProperty.call(foregroundDrafts, node.id) ? foregroundDrafts[node.id] : (node.foregroundColor || '');
                    const parsedColor = draft ? parseIOSUIColorValue(draft) : {valid: true};
                    return (
                        <div className={styles.nodeProperties}>
                            <label htmlFor={`cinder-foreground-${node.id}`}>{locale && locale.toLowerCase().startsWith('ko') ? '텍스트 색상 값' : 'Text color value'}</label>
                            <input
                                aria-label={`${labelFor(node.type)} text color value`}
                                id={`cinder-foreground-${node.id}`}
                                onChange={event => {
                                    const value = event.target.value;
                                    setForegroundDrafts(current => ({...current, [node.id]: value}));
                                    if (!value.trim() || parseIOSUIColorValue(value).valid) {
                                        onChange(normalizeIOSUITree(updateForegroundColor(safeTree, node.id, value.trim())));
                                    }
                                }}
                                onDragStart={event => event.stopPropagation()}
                                placeholder="Color.red"
                                value={draft}
                            />
                            {!parsedColor.valid ? <small role="status">{parsedColor.error}</small> : null}
                        </div>
                    );
                })() : null}
                {canNest ? (
                    <div className={styles.nodeChildren}>
                        {(node.children || []).map(child => renderNode(child))}
                        <div className={styles.dropHint}>{'Drop a component here'}</div>
                    </div>
                ) : null}
            </div>
        );
    };

    const rootId = safeTree.id;
    return (
        <div className={styles.builder}>
            <div className={styles.builderHeading}>
                <div>
                    <h4>{'iOS UI Builder'}</h4>
                    <p>{locale && locale.toLowerCase().startsWith('ko') ? '스택에 UI 요소를 배치하세요. 함수 식별자는 유지하면서 표시 이름을 사용 언어로 바꿉니다.' : 'Compose UI elements in stacks. Function identifiers stay unchanged while their display labels follow the selected language.'}</p>
                </div>
                <span className={styles.frameworkTag}>{framework === 'uikit' ? 'UIKit' : 'SwiftUI'}</span>
            </div>
            <div className={styles.functionLabelTool}>
                <label htmlFor="cinder-function-name">{locale && locale.toLowerCase().startsWith('ko') ? '함수 이름 미리보기' : 'Function label preview'}</label>
                <input id="cinder-function-name" value={functionName} onChange={event => setFunctionName(event.target.value)} />
                <strong>{translateFunctionName(functionName, locale || 'en')}</strong>
            </div>
            <div className={styles.builderGrid}>
                <section className={styles.editorColumn}>
                    <h5>{'Elements'}</h5>
                    <div className={styles.palette}>
                        {PALETTE.map(item => {
                            const disabled = item.type === 'stage' && hasStage;
                            return (
                                <div
                                    aria-disabled={disabled}
                                    className={`${styles.paletteItem} ${disabled ? styles.paletteItemDisabled : ''}`}
                                    draggable={!disabled}
                                    key={item.type}
                                    title={disabled ? 'Only one CinderGL Stage is allowed' : undefined}
                                    onDragStart={event => {
                                        if (disabled) return;
                                        event.dataTransfer.effectAllowed = 'copy';
                                        event.dataTransfer.setData('application/x-cinder-ui-node', JSON.stringify({kind: 'palette', type: item.type}));
                                    }}
                                >
                                    <span className={styles.paletteHandle}>{'⋮⋮'}</span>
                                    <span>{item.label}</span>
                                    {item.container ? <small>{'container'}</small> : null}
                                </div>
                            );
                        })}
                    </div>
                    <h5>{'Layout blocks'}</h5>
                    <div className={styles.treeRoot}>
                        {renderNode(safeTree, true)}
                    </div>
                </section>
                <section className={styles.previewColumn}>
                    <h5>{'Live layout preview'}</h5>
                    <label className={styles.glassPreviewOption} htmlFor="cinder-ios-glass-preview">
                        <input checked={glassRendering} id="cinder-ios-glass-preview" onChange={event => setGlassRendering(event.target.checked)} type="checkbox" />
                        <span>{locale && locale.toLowerCase().startsWith('ko') ? '유리 렌더링' : 'Glass rendering'}</span>
                        <small>{locale && locale.toLowerCase().startsWith('ko') ? 'ReactBits Glass Surface 스타일 · 미리보기 전용' : 'ReactBits Glass Surface style · preview only'}</small>
                    </label>
                    <div className={`${styles.devicePreview} ${device === 'ipad' ? styles.deviceTablet : ''} ${glassRendering ? styles.devicePreviewGlass : ''}`}>
                        <div className={styles.deviceStatus}>{'9:41'} <span>{'●●● ▰'}</span></div>
                        <div className={styles.deviceContent}>
                            {renderPreviewNode(safeTree, stageCanvasHostRef, productName, previewReady, true, glassRendering)}
                        </div>
                    </div>
                    <label className={styles.sourceLabel} htmlFor="cinder-ios-generated-source">
                        {`Generated ${framework === 'uikit' ? 'UIKit' : 'SwiftUI'} source`}
                    </label>
                    <pre className={styles.sourceCode} id="cinder-ios-generated-source">
                        <code>{generatedSource}</code>
                    </pre>
                </section>
            </div>
            <div
                aria-label="Drop components to add them to the root stack"
                className={styles.rootDropTarget}
                onDragOver={event => event.preventDefault()}
                onDrop={event => acceptDrop(event, rootId)}
            >
                {'Drop here to add to the root stack'}
            </div>
        </div>
    );
};

CinderIOSUIBuilder.propTypes = {
    device: PropTypes.oneOf(['iphone', 'ipad']),
    framework: PropTypes.oneOf(['swiftui', 'uikit']).isRequired,
    locale: PropTypes.string,
    onChange: PropTypes.func.isRequired,
    previewReady: PropTypes.bool,
    productName: PropTypes.string,
    stageCanvasHostRef: PropTypes.func,
    tree: PropTypes.object
};

export default CinderIOSUIBuilder;
