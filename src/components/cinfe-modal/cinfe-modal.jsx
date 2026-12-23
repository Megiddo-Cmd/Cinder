import React, {useEffect, useRef, useState} from 'react';
import PropTypes from 'prop-types';
import Modal from '../../containers/modal.jsx';
import {
    generateMetal,
    generateVulkanGLSL,
    mergeShaderIR,
    parseMetalSource,
    parseVulkanGLSL,
    projectIRToBlocks,
    setFragmentColor
} from '../../lib/cinfe';
import styles from './cinfe-modal.css';

const vertexExample = `#version 450
layout(location = 0) in vec2 inPosition;
void main() {
    gl_Position = vec4(inPosition, 0.0, 1.0);
}`;
const fragmentExample = `#version 450
layout(location = 0) out vec4 outColor;
void main() {
    outColor = vec4(1.0, 0.25, 0.1, 1.0);
}`;
const metalExample = `#include <metal_stdlib>
using namespace metal;

vertex float4 cinderVertexMain() {
    return float4(0.0, 0.0, 0.0, 1.0);
}

fragment float4 cinderFragmentMain() {
    return float4(1.0, 0.25, 0.1, 1.0);
}
`;

const formatDiagnostic = item => `${item.severity.toUpperCase()} ${item.code} · ${item.line}:${item.column} — ${item.message}`;

const CinFeModal = ({locale, onClose}) => {
    const isKorean = (locale || 'en').toLowerCase().startsWith('ko');
    const [inputLanguage, setInputLanguage] = useState('vulkan-glsl');
    const [stage, setStage] = useState('fragment');
    const [glslSources, setGlslSources] = useState({vertex: vertexExample, fragment: fragmentExample});
    const [metalSource, setMetalSource] = useState(metalExample);
    const [outputLanguage, setOutputLanguage] = useState('metal');
    const [ir, setIR] = useState(null);
    const [parseDiagnostics, setParseDiagnostics] = useState([]);
    const [generationDiagnostics, setGenerationDiagnostics] = useState([]);
    const [generatedCode, setGeneratedCode] = useState('');
    const [parseState, setParseState] = useState('idle');
    const irRef = useRef(null);
    const source = inputLanguage === 'metal' ? metalSource : glslSources[stage];

    useEffect(() => {
        setParseState('parsing');
        setGeneratedCode('');
        setGenerationDiagnostics([]);
        const timer = setTimeout(() => {
            const result = inputLanguage === 'metal' ? parseMetalSource(source) : parseVulkanGLSL(source, stage);
            setParseDiagnostics(result.diagnostics);
            if (!result.ir) {
                setParseState('error');
                return;
            }
            const nextIR = inputLanguage === 'metal' ? result.ir : mergeShaderIR(irRef.current, result.ir);
            irRef.current = nextIR;
            setIR(nextIR);
            setParseState('ready');
        }, 280);
        return () => clearTimeout(timer);
    }, [inputLanguage, source, stage]);

    useEffect(() => {
        if (parseState !== 'ready' || !ir) {
            setGeneratedCode('');
            return;
        }
        const result = outputLanguage === 'metal' ? generateMetal(ir) : generateVulkanGLSL(ir, stage);
        setGeneratedCode(result.code);
        setGenerationDiagnostics(result.diagnostics);
    }, [ir, outputLanguage, parseState, stage]);

    const updateInputLanguage = value => {
        irRef.current = null;
        setIR(null);
        setParseDiagnostics([]);
        setGenerationDiagnostics([]);
        setGeneratedCode('');
        setInputLanguage(value);
        setOutputLanguage(value === 'metal' ? 'metal' : 'metal');
    };

    const updateFragmentColor = colorIndex => event => {
        const shader = ir && ir.shaders.find(item => item.stage === 'fragment');
        const operation = shader && shader.operations.find(item => item.op === 'write-color');
        if (!operation) return;
        const rgba = operation.expression.args.map(item => item.value);
        rgba[colorIndex] = Number(event.target.value);
        const result = setFragmentColor(ir, rgba);
        if (!result.diagnostics.length) {
            irRef.current = result.ir;
            setIR(result.ir);
        }
    };

    const downloadMetal = () => {
        if (!generatedCode) return;
        const extension = outputLanguage === 'metal' ? 'metal' : 'glsl';
        const mimeType = outputLanguage === 'metal' ? 'text/plain' : 'text/x-glsl';
        const url = URL.createObjectURL(new Blob([generatedCode], {type: `${mimeType};charset=utf-8`}));
        const link = document.createElement('a');
        link.href = url;
        link.download = `cinfe-output.${extension}`;
        link.click();
        URL.revokeObjectURL(url);
    };

    const blocks = projectIRToBlocks(ir);
    const allDiagnostics = parseDiagnostics.concat(generationDiagnostics);
    const text = {
        title: isKorean ? 'CinFe · 그래픽 코드 변환기' : 'CinFe · Graphics Code Transformer',
        input: isKorean ? '입력 언어' : 'Input language',
        stage: isKorean ? '셰이더 단계' : 'Shader stage',
        vertex: isKorean ? '정점' : 'Vertex',
        fragment: isKorean ? '프래그먼트' : 'Fragment',
        source: isKorean ? '소스 코드 · 입력 시 자동 파싱' : 'Source code · parsed automatically as you type',
        output: isKorean ? '생성 대상' : 'Generate target',
        visual: isKorean ? '중간 표현 블록' : 'Intermediate-representation blocks',
        generated: isKorean ? '생성 코드' : 'Generated code',
        download: isKorean ? '코드 다운로드' : 'Download code',
        close: isKorean ? '닫기' : 'Close',
        parsing: isKorean ? '구문 분석 중…' : 'Parsing…',
        ready: isKorean ? 'IR 준비됨 · 입력 변경 후 자동 갱신' : 'IR ready · updates automatically when input changes',
        unsupported: isKorean ? '지원되지 않는 구문은 변환하지 않고 진단으로 표시합니다.' : 'Unsupported syntax is reported, never guessed or silently transformed.',
        scope: isKorean ? '현재 범위: 단순 GLSL 450 정점/상수색 프래그먼트 셰이더와 Metal 소스 보존. Vulkan C/C++ 파이프라인, 리소스 바인딩, 렌더 패스, 동기화는 아직 생성하지 않습니다.' : 'Current scope: simple GLSL 450 vertex/constant-color fragment shaders and preserved Metal source. Vulkan C/C++ pipelines, resource bindings, render passes, and synchronization are not generated yet.',
        cinder: isKorean ? 'CinderGL 연동 프로필은 기본값을 표시할 뿐이며, 웹 렌더러가 생성된 Metal을 실행하지 않습니다.' : 'The CinderGL integration profile shows defaults only; the web renderer does not execute generated Metal.'
    };

    return (
        <Modal
            className={styles.modalContent}
            contentLabel={text.title}
            id="cinderCinFeModal"
            onRequestClose={onClose}
        >
            <div className={styles.header}>
                <h2>{text.title}</h2>
                <button aria-label={text.close} className={styles.closeButton} type="button" onClick={onClose}>{'×'}</button>
            </div>
            <div className={styles.body}>
                <div className={styles.toolbar}>
                    <label>{text.input}
                        <select value={inputLanguage} onChange={event => updateInputLanguage(event.target.value)}>
                            <option value="vulkan-glsl">{'Vulkan GLSL 450'}</option>
                            <option value="metal">{'Metal Shading Language'}</option>
                        </select>
                    </label>
                    {inputLanguage === 'vulkan-glsl' ? (
                        <label>{text.stage}
                            <select value={stage} onChange={event => setStage(event.target.value)}>
                                <option value="vertex">{text.vertex}</option>
                                <option value="fragment">{text.fragment}</option>
                            </select>
                        </label>
                    ) : null}
                    <label>{text.output}
                        <select disabled={inputLanguage === 'metal'} value={outputLanguage} onChange={event => setOutputLanguage(event.target.value)}>
                            <option value="metal">{'Metal source'}</option>
                            <option value="vulkan-glsl">{'Vulkan GLSL'}</option>
                        </select>
                    </label>
                    <span aria-live="polite" className={styles.status}>{parseState === 'parsing' ? text.parsing : parseState === 'ready' ? text.ready : parseState === 'error' ? 'Input has errors' : 'Waiting'}</span>
                </div>
                <div className={styles.editorGrid}>
                    <label className={styles.codePanel}>
                        <span>{text.source}</span>
                        <textarea spellCheck="false" value={source} onChange={event => {
                            const value = event.target.value;
                            if (inputLanguage === 'metal') setMetalSource(value);
                            else setGlslSources(previous => ({...previous, [stage]: value}));
                        }} />
                    </label>
                    <section aria-label={text.visual} className={styles.visualPanel}>
                        <h3>{text.visual}</h3>
                        {blocks.length ? blocks.map(block => (
                            <div className={`${styles.block} ${styles[`block${block.category}`] || ''}`} key={block.id}>
                                <strong>{block.label}</strong>
                                {block.category === 'resource' ? <span>{`${block.values.type} · location ${block.values.location}`}</span> : null}
                                {block.editable && block.values.rgba ? (
                                    <div className={styles.colorInputs}>
                                        {block.values.rgba.map((value, index) => (
                                            <label key={index}>{['R', 'G', 'B', 'A'][index]}
                                                <input max="1" min="0" step="0.05" type="number" value={value} onChange={updateFragmentColor(index)} />
                                            </label>
                                        ))}
                                    </div>
                                ) : null}
                            </div>
                        )) : <p>{isKorean ? '입력을 파싱하면 IR 블록이 표시됩니다.' : 'Parse input to see IR blocks.'}</p>}
                    </section>
                    <label className={styles.codePanel}>
                        <span>{text.generated}</span>
                        <textarea readOnly spellCheck="false" value={generatedCode} />
                    </label>
                    <section aria-label="Diagnostics" className={styles.diagnostics}>
                        <h3>{isKorean ? '진단' : 'Diagnostics'}</h3>
                        <p>{text.unsupported}</p>
                        {allDiagnostics.length ? <ul>{allDiagnostics.map((item, index) => <li className={styles[item.severity] || ''} key={`${item.code}-${index}`}>{formatDiagnostic(item)}</li>)}</ul> : <p>{isKorean ? '진단 없음' : 'No diagnostics.'}</p>}
                    </section>
                </div>
                <div className={styles.footer}>
                    <p>{text.scope}<br />{text.cinder}</p>
                    <button className={styles.downloadButton} disabled={!generatedCode || parseState !== 'ready'} type="button" onClick={downloadMetal}>{text.download}</button>
                </div>
            </div>
        </Modal>
    );
};

CinFeModal.propTypes = {
    locale: PropTypes.string,
    onClose: PropTypes.func.isRequired
};

export default CinFeModal;
