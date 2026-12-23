import test from 'node:test';
import assert from 'node:assert/strict';
import {
    generateMetal,
    generateVulkanGLSL,
    mergeShaderIR,
    parseMetalSource,
    parseVulkanGLSL,
    projectIRToBlocks,
    setFragmentColor,
    tokenizeShader
} from '../../src/lib/cinfe/index.js';

const vertexSource = `#version 450
layout(location = 0) in vec2 inPosition;
void main() {
    gl_Position = vec4(inPosition, 0.0, 1.0);
}`;
const fragmentSource = `#version 450
layout(location = 0) out vec4 outColor;
void main() {
    outColor = vec4(1.0, 0.25, 0.1, 1.0);
}`;

test('shader tokenizer ignores comments and preserves source locations', () => {
    const result = tokenizeShader('// comment\nvec4 color; /* tail */');
    assert.equal(result.diagnostics.length, 0);
    assert.equal(result.tokens[0].value, 'vec4');
    assert.deepEqual([result.tokens[0].line, result.tokens[0].column], [2, 1]);
    assert.equal(result.tokens[2].value, ';');
});

test('Vulkan GLSL vertex subset normalizes into typed position IR', () => {
    const result = parseVulkanGLSL(vertexSource, 'vertex');
    assert.ok(result.ir);
    assert.equal(result.ir.schemaVersion, 1);
    assert.equal(result.ir.shaders[0].operations[0].op, 'write-position');
    assert.equal(result.ir.shaders[0].inputs[0].location, 0);
});

test('Vulkan GLSL fragment subset normalizes a constant vec4 output', () => {
    const result = parseVulkanGLSL(fragmentSource, 'fragment');
    assert.ok(result.ir);
    assert.deepEqual(result.ir.shaders[0].operations[0].expression.args.map(arg => arg.value), [1, 0.25, 0.1, 1]);
});

test('unsupported Vulkan host resource/layout constructs fail with diagnostics instead of being guessed', () => {
    const source = '#version 450\nlayout(set = 0, binding = 1) uniform sampler2D image;\nvoid main() { outColor = vec4(1.0, 0.0, 0.0, 1.0); }';
    const result = parseVulkanGLSL(source, 'fragment');
    assert.equal(result.ir, null);
    assert.ok(result.diagnostics.some(item => item.code === 'unsupported-layout'));
});

test('IR from vertex and fragment stages generates native Metal shader functions', () => {
    const vertex = parseVulkanGLSL(vertexSource, 'vertex');
    const fragment = parseVulkanGLSL(fragmentSource, 'fragment');
    const ir = mergeShaderIR(vertex.ir, fragment.ir);
    const result = generateMetal(ir);
    assert.match(result.code, /#include <metal_stdlib>/);
    assert.match(result.code, /vertex CinFeVertexOut cinderVertexMain/);
    assert.match(result.code, /float2 inPosition \[\[attribute\(0\)\]\]/);
    assert.match(result.code, /fragment float4 cinderFragmentMain/);
    assert.ok(result.diagnostics.some(item => item.code === 'pipeline-state-not-inferred'));
});

test('portable IR can regenerate a Vulkan GLSL shader with an explicit host-code limitation', () => {
    const parsed = parseVulkanGLSL(fragmentSource, 'fragment');
    const result = generateVulkanGLSL(parsed.ir, 'fragment');
    assert.match(result.code, /#version 450/);
    assert.match(result.code, /outColor = vec4\(1, 0.25, 0.1, 1\);/);
    assert.ok(result.diagnostics.some(item => item.code === 'host-vulkan-not-generated'));
});

test('Metal source is inventoried and emitted byte-for-byte without a false portability claim', () => {
    const metal = 'using namespace metal;\nvertex float4 vmain(uint id [[vertex_id]]) { return float4(0.0); }\nfragment float4 fmain() { return float4(1.0); }';
    const parsed = parseMetalSource(metal);
    assert.ok(parsed.ir);
    assert.equal(parsed.ir.apiSpecific.portability, 'metal-only');
    assert.equal(generateMetal(parsed.ir).code, metal);
    assert.ok(parsed.diagnostics.some(item => item.code === 'metal-source-preserved'));
    assert.equal(generateVulkanGLSL(parsed.ir, 'vertex').code, '');
});

test('visual IR blocks expose constant fragment color editing and generated code reflects edits', () => {
    const parsed = parseVulkanGLSL(fragmentSource, 'fragment');
    const block = projectIRToBlocks(parsed.ir).find(item => item.id === 'operation-fragment-write-color');
    assert.equal(block.editable, true);
    const edited = setFragmentColor(parsed.ir, [0.2, 0.4, 0.6, 1]);
    assert.equal(edited.diagnostics.length, 0);
    assert.match(generateMetal(edited.ir).code, /float4\(0.2, 0.4, 0.6, 1\)/);
});

test('malformed braces and non-supported main statements are rejected', () => {
    const broken = parseMetalSource('vertex float4 main() { return float4(0.0);');
    assert.equal(broken.ir, null);
    assert.ok(broken.diagnostics.some(item => item.code === 'unbalanced-brace'));
    const unsupported = parseVulkanGLSL('#version 450\nlayout(location=0) out vec4 color;\nvoid main(){ color = texture(tex, uv); }', 'fragment');
    assert.equal(unsupported.ir, null);
    assert.ok(unsupported.diagnostics.some(item => item.severity === 'error'));
});
