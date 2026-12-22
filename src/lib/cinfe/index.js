const supportedTypes = new Set(['float', 'vec2', 'vec3', 'vec4']);
const metalType = type => type === 'float' ? 'float' : type.replace(/^vec/, 'float');
const glslType = type => type === 'float' ? 'float' : type.replace(/^float/, 'vec');

const diagnostic = (severity, code, message, token = null) => ({
    severity,
    code,
    message,
    line: token ? token.line : 1,
    column: token ? token.column : 1
});

const createPortableIR = (shader, sourceLanguage = 'vulkan-glsl') => ({
    schemaVersion: 1,
    origin: {api: 'vulkan', language: sourceLanguage},
    shaders: [shader],
    resources: [],
    pipeline: {
        topology: 'triangle-list',
        colorFormat: 'rgba8unorm',
        assumptions: [
            'Vertex layout and draw topology are Cinder profile defaults, not inferred from Vulkan host code.',
            'Render-pass attachments, raster state, synchronization, and descriptor layouts are not represented unless explicitly supported.'
        ]
    },
    apiSpecific: {vulkanHostOperations: []}
});

/** Tokenize shader text without rewriting or evaluating it. */
export const tokenizeShader = source => {
    const tokens = [];
    const diagnostics = [];
    let i = 0;
    let line = 1;
    let column = 1;
    const advance = char => {
        if (char === '\n') {
            line += 1;
            column = 1;
        } else {
            column += 1;
        }
        i += 1;
    };
    while (i < source.length) {
        const char = source[i];
        if (/\s/.test(char)) {
            advance(char);
            continue;
        }
        if (char === '/' && source[i + 1] === '/') {
            while (i < source.length && source[i] !== '\n') advance(source[i]);
            continue;
        }
        if (char === '/' && source[i + 1] === '*') {
            const start = {line, column};
            advance('/');
            advance('*');
            let closed = false;
            while (i < source.length) {
                if (source[i] === '*' && source[i + 1] === '/') {
                    advance('*');
                    advance('/');
                    closed = true;
                    break;
                }
                advance(source[i]);
            }
            if (!closed) diagnostics.push(diagnostic('error', 'unterminated-comment', 'Block comment is not closed.', start));
            continue;
        }
        if (char === '#') {
            while (i < source.length && source[i] !== '\n') advance(source[i]);
            continue;
        }
        const tokenLine = line;
        const tokenColumn = column;
        const rest = source.slice(i);
        const identifier = /^[A-Za-z_][A-Za-z0-9_]*/.exec(rest);
        if (identifier) {
            tokens.push({kind: 'identifier', value: identifier[0], line, column});
            for (const c of identifier[0]) advance(c);
            continue;
        }
        const number = /^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?[fF]?/.exec(rest);
        if (number) {
            tokens.push({kind: 'number', value: number[0], line, column});
            for (const c of number[0]) advance(c);
            continue;
        }
        if ('{}()[],;=.+-*/'.includes(char)) {
            tokens.push({kind: 'symbol', value: char, line, column});
            advance(char);
            continue;
        }
        diagnostics.push(diagnostic('error', 'invalid-character', `Unsupported character '${char}'.`, {line: tokenLine, column: tokenColumn}));
        advance(char);
    }
    return {tokens, diagnostics};
};

class TokenReader {
    constructor (tokens) {
        this.tokens = tokens;
        this.index = 0;
    }
    peek (offset = 0) {
        return this.tokens[this.index + offset] || null;
    }
    take () {
        const result = this.peek();
        if (result) this.index += 1;
        return result;
    }
    accept (value) {
        if (this.peek() && this.peek().value === value) return this.take();
        return null;
    }
    expect (value, diagnostics) {
        const token = this.accept(value);
        if (!token) diagnostics.push(diagnostic('error', 'unexpected-token', `Expected '${value}'.`, this.peek()));
        return token;
    }
}

const parseExpression = (reader, diagnostics) => {
    const token = reader.take();
    if (!token) {
        diagnostics.push(diagnostic('error', 'missing-expression', 'Expected an expression.'));
        return null;
    }
    if (token.value === '-') {
        const next = reader.take();
        if (!next || next.kind !== 'number') {
            diagnostics.push(diagnostic('error', 'unsupported-unary-expression', 'Only signed numeric literals are supported.', token));
            return null;
        }
        return {kind: 'literal', value: -Number(next.value.replace(/[fF]$/, ''))};
    }
    if (token.kind === 'number') {
        const value = Number(token.value.replace(/[fF]$/, ''));
        if (!Number.isFinite(value)) {
            diagnostics.push(diagnostic('error', 'invalid-number', 'Non-finite numeric literals are not supported.', token));
            return null;
        }
        return {kind: 'literal', value};
    }
    if (token.kind !== 'identifier') {
        diagnostics.push(diagnostic('error', 'unsupported-expression', `Unsupported expression '${token.value}'.`, token));
        return null;
    }
    if (supportedTypes.has(token.value) && reader.accept('(')) {
        const args = [];
        if (!reader.accept(')')) {
            do {
                const arg = parseExpression(reader, diagnostics);
                if (arg) args.push(arg);
            } while (reader.accept(','));
            reader.expect(')', diagnostics);
        }
        return {kind: 'constructor', type: token.value, args};
    }
    return {kind: 'identifier', name: token.value};
};

const parseLayout = (reader, diagnostics) => {
    const layoutToken = reader.take();
    reader.expect('(', diagnostics);
    let location = null;
    while (reader.peek() && reader.peek().value !== ')') {
        const key = reader.take();
        if (!key) break;
        if (key.value === 'location' && reader.accept('=')) {
            const value = reader.take();
            if (!value || value.kind !== 'number' || !Number.isInteger(Number(value.value))) {
                diagnostics.push(diagnostic('error', 'invalid-location', 'layout(location=...) must use a non-negative integer.', value || key));
            } else {
                location = Number(value.value);
            }
        } else {
            diagnostics.push(diagnostic('error', 'unsupported-layout', `GLSL layout qualifier '${key.value}' is not supported by this CinFe subset.`, key));
            while (reader.peek() && reader.peek().value !== ')' && reader.peek().value !== ',') reader.take();
        }
        if (!reader.accept(',')) break;
    }
    reader.expect(')', diagnostics);
    if (location === null) diagnostics.push(diagnostic('error', 'missing-location', 'Every supported stage input/output must declare layout(location=...).', layoutToken));
    return location;
};

const parseGlslDeclarations = (reader, diagnostics) => {
    const declarations = [];
    while (reader.peek() && reader.peek().value !== 'void') {
        let location = null;
        if (reader.peek().value === 'layout') location = parseLayout(reader, diagnostics);
        const qualifier = reader.take();
        if (!qualifier || !['in', 'out'].includes(qualifier.value)) {
            diagnostics.push(diagnostic('error', 'unsupported-top-level', `Only layout-qualified in/out declarations and main() are supported; found '${qualifier ? qualifier.value : 'end of input'}'.`, qualifier));
            break;
        }
        const typeToken = reader.take();
        const nameToken = reader.take();
        if (!typeToken || !supportedTypes.has(typeToken.value) || !nameToken || nameToken.kind !== 'identifier') {
            diagnostics.push(diagnostic('error', 'unsupported-declaration', 'Only float/vec2/vec3/vec4 stage variables are supported.', typeToken || qualifier));
            break;
        }
        reader.expect(';', diagnostics);
        declarations.push({direction: qualifier.value, type: typeToken.value, name: nameToken.value, location});
    }
    return declarations;
};

const parseMain = (reader, diagnostics) => {
    const voidToken = reader.take();
    reader.expect('main', diagnostics);
    reader.expect('(', diagnostics);
    reader.expect(')', diagnostics);
    reader.expect('{', diagnostics);
    const assignments = [];
    while (reader.peek() && reader.peek().value !== '}') {
        const left = reader.take();
        if (!left || left.kind !== 'identifier') {
            diagnostics.push(diagnostic('error', 'unsupported-statement', 'Only simple assignments in main() are supported.', left));
            break;
        }
        reader.expect('=', diagnostics);
        const expression = parseExpression(reader, diagnostics);
        reader.expect(';', diagnostics);
        assignments.push({target: left.value, expression});
    }
    reader.expect('}', diagnostics);
    if (reader.peek()) diagnostics.push(diagnostic('error', 'unsupported-function', 'Additional functions or trailing declarations are outside the current supported subset.', reader.peek()));
    return {token: voidToken, assignments};
};

const visitIdentifiers = (expression, visit) => {
    if (!expression) return;
    if (expression.kind === 'identifier') visit(expression.name);
    if (expression.kind === 'constructor') expression.args.forEach(arg => visitIdentifiers(arg, visit));
};

const expressionWidth = (expression, inputTypes) => {
    if (!expression) return null;
    if (expression.kind === 'literal') return 1;
    if (expression.kind === 'identifier') {
        const type = inputTypes.get(expression.name);
        return type ? (type === 'float' ? 1 : Number(type.slice(3))) : null;
    }
    if (expression.kind === 'constructor') {
        const actualWidth = expression.args.reduce((width, arg) => {
            const componentWidth = expressionWidth(arg, inputTypes);
            return width === null || componentWidth === null ? null : width + componentWidth;
        }, 0);
        const expectedWidth = expression.type === 'float' ? 1 : Number(expression.type.slice(3));
        return actualWidth === expectedWidth ? expectedWidth : null;
    }
    return null;
};

const validateConstructorWidths = (expression, inputTypes, diagnostics) => {
    if (!expression || expression.kind !== 'constructor') return;
    const expectedWidth = expression.type === 'float' ? 1 : Number(expression.type.slice(3));
    const actualWidth = expression.args.reduce((width, arg) => {
        const componentWidth = expressionWidth(arg, inputTypes);
        return width === null || componentWidth === null ? null : width + componentWidth;
    }, 0);
    if (actualWidth !== expectedWidth) {
        diagnostics.push(diagnostic('error', 'vector-width-mismatch', `${expression.type} requires ${expectedWidth} component(s); supplied component widths do not match.`));
    }
    expression.args.forEach(arg => validateConstructorWidths(arg, inputTypes, diagnostics));
};

/** Parse a deliberately limited Vulkan-oriented GLSL 450 shader into CinFe IR. */
export const parseVulkanGLSL = (source, stage = 'fragment') => {
    const diagnostics = [];
    if (!['vertex', 'fragment'].includes(stage)) {
        diagnostics.push(diagnostic('error', 'unsupported-stage', `Shader stage '${stage}' is not supported.`));
        return {ir: null, diagnostics};
    }
    const version = /^\s*#version\s+(\d+)/m.exec(source);
    if (version && Number(version[1]) !== 450) {
        diagnostics.push(diagnostic('error', 'unsupported-glsl-version', `GLSL ${version[1]} is not in the supported Vulkan GLSL 450 subset.`));
    }
    const lexical = tokenizeShader(source);
    diagnostics.push(...lexical.diagnostics);
    const reader = new TokenReader(lexical.tokens);
    const declarations = parseGlslDeclarations(reader, diagnostics);
    const main = parseMain(reader, diagnostics);
    const inputs = declarations.filter(item => item.direction === 'in');
    const outputs = declarations.filter(item => item.direction === 'out');
    const inputTypes = new Map(inputs.map(item => [item.name, item.type]));
    const assignment = stage === 'vertex' ? main.assignments.find(item => item.target === 'gl_Position') : outputs.length === 1 ? main.assignments.find(item => item.target === outputs[0].name) : null;
    if (stage === 'vertex' && !assignment) diagnostics.push(diagnostic('error', 'missing-position', 'Vertex shader must assign gl_Position exactly once.'));
    if (stage === 'fragment' && outputs.length !== 1) diagnostics.push(diagnostic('error', 'fragment-output-count', 'Fragment subset requires exactly one location-qualified output.'));
    if (stage === 'fragment' && outputs[0] && outputs[0].type !== 'vec4') diagnostics.push(diagnostic('error', 'fragment-output-type', 'The supported fragment output type is vec4.'));
    if (stage === 'fragment' && outputs[0] && outputs[0].location !== 0) diagnostics.push(diagnostic('error', 'fragment-output-location', 'The supported fragment output location is 0.'));
    if (main.assignments.length !== 1) diagnostics.push(diagnostic('error', 'assignment-count', `The ${stage} subset supports exactly one output assignment in main().`));
    if (assignment && assignment.expression) {
        if (stage === 'vertex' && (assignment.expression.kind !== 'constructor' || assignment.expression.type !== 'vec4')) {
            diagnostics.push(diagnostic('error', 'position-expression', 'Vertex gl_Position must be a vec4 constructor in the supported subset.'));
        }
        if (stage === 'fragment' && (assignment.expression.kind !== 'constructor' || assignment.expression.type !== 'vec4' || assignment.expression.args.some(arg => arg.kind !== 'literal'))) {
            diagnostics.push(diagnostic('error', 'fragment-expression', 'Fragment output currently supports a vec4 made only from numeric literals.'));
        }
        const inputNames = new Set(inputs.map(item => item.name));
        validateConstructorWidths(assignment.expression, inputTypes, diagnostics);
        visitIdentifiers(assignment.expression, name => {
            if (name !== 'gl_Position' && !inputNames.has(name)) diagnostics.push(diagnostic('error', 'unknown-identifier', `Identifier '${name}' is not a declared stage input.`, null));
        });
    }
    for (const statement of main.assignments) {
        if (stage === 'vertex' && statement.target !== 'gl_Position') diagnostics.push(diagnostic('error', 'unsupported-vertex-output', `Vertex output '${statement.target}' is not supported; inter-stage varyings are not yet modeled.`));
        if (stage === 'fragment' && outputs[0] && statement.target !== outputs[0].name) diagnostics.push(diagnostic('error', 'unsupported-fragment-output', `Fragment output '${statement.target}' does not match the declared output.`));
    }
    if (diagnostics.some(item => item.severity === 'error')) return {ir: null, diagnostics};
    const shader = {
        stage,
        language: 'glsl450',
        inputs,
        outputs,
        operations: stage === 'vertex' ? [{op: 'write-position', expression: assignment.expression}] : [{op: 'write-color', location: outputs[0].location, expression: assignment.expression}]
    };
    const ir = createPortableIR(shader);
    ir.origin.stage = stage;
    return {ir, diagnostics};
};

/** Normalize Metal source as an explicit Metal-only snippet; it is never guessed into portable IR. */
export const parseMetalSource = source => {
    const lexical = tokenizeShader(source);
    const diagnostics = [...lexical.diagnostics];
    const tokens = lexical.tokens;
    const shaders = [];
    let braceDepth = 0;
    for (let i = 0; i < tokens.length; i += 1) {
        const token = tokens[i];
        if (token.value === '{') braceDepth += 1;
        if (token.value === '}') {
            braceDepth -= 1;
            if (braceDepth < 0) diagnostics.push(diagnostic('error', 'unbalanced-brace', 'Unexpected closing brace.', token));
        }
        if (braceDepth === 0 && ['vertex', 'fragment', 'kernel'].includes(token.value)) {
            const stage = token.value;
            const next = tokens[i + 1];
            const name = tokens[i + 2];
            if (next && name && name.kind === 'identifier' && tokens[i + 3] && tokens[i + 3].value === '(') {
                shaders.push({stage, language: 'metal-msl', entryPoint: name.value, apiSpecific: true});
            }
        }
    }
    if (braceDepth !== 0) diagnostics.push(diagnostic('error', 'unbalanced-brace', 'Metal source has unbalanced braces.'));
    if (!shaders.length) diagnostics.push(diagnostic('error', 'metal-entrypoint-missing', 'No top-level Metal vertex, fragment, or kernel entry point was found.'));
    if (diagnostics.some(item => item.severity === 'error')) return {ir: null, diagnostics};
    const ir = {
        schemaVersion: 1,
        origin: {api: 'metal', language: 'metal-msl'},
        shaders,
        resources: [],
        pipeline: null,
        apiSpecific: {metalSourceSnippet: source, portability: 'metal-only'}
    };
    diagnostics.push(diagnostic('info', 'metal-source-preserved', 'Metal entry points are inventoried and preserved verbatim as API-specific source; they are not claimed to be translated into Vulkan IR.'));
    return {ir, diagnostics};
};

const emitExpression = (expression, variablePrefix = 'in.') => {
    if (expression.kind === 'literal') return Number(expression.value).toString();
    if (expression.kind === 'identifier') return `${variablePrefix}${expression.name}`;
    if (expression.kind === 'constructor') return `${metalType(expression.type)}(${expression.args.map(arg => emitExpression(arg, variablePrefix)).join(', ')})`;
    throw new Error(`Unknown CinFe expression node '${expression.kind}'.`);
};

const emitGLSLExpression = expression => {
    if (expression.kind === 'literal') return Number(expression.value).toString();
    if (expression.kind === 'identifier') return expression.name;
    if (expression.kind === 'constructor') return `${glslType(expression.type)}(${expression.args.map(emitGLSLExpression).join(', ')})`;
    throw new Error(`Unknown CinFe expression node '${expression.kind}'.`);
};

/** Generate native Metal Shading Language from portable shader IR only. */
export const generateMetal = ir => {
    if (!ir || ir.schemaVersion !== 1) return {code: '', diagnostics: [diagnostic('error', 'invalid-ir', 'CinFe IR version 1 is required.')]};
    if (ir.origin.api === 'metal' && ir.apiSpecific && ir.apiSpecific.metalSourceSnippet) {
        return {code: ir.apiSpecific.metalSourceSnippet, diagnostics: [diagnostic('info', 'metal-source-preserved', 'Original Metal source is returned unchanged; no Vulkan-to-Metal transformation was performed.')]};
    }
    const diagnostics = [];
    const functions = [];
    const vertex = ir.shaders.find(shader => shader.stage === 'vertex');
    const fragment = ir.shaders.find(shader => shader.stage === 'fragment');
    if (!vertex && !fragment) return {code: '', diagnostics: [diagnostic('error', 'no-shaders', 'No supported shader stages are available for Metal generation.')]};
    if (vertex) {
        const fields = vertex.inputs.map(input => `    ${metalType(input.type)} ${input.name} [[attribute(${input.location})]];`).join('\n');
        functions.push(`struct CinFeVertexIn {\n${fields}\n};\n\nstruct CinFeVertexOut {\n    float4 position [[position]];\n};\n\nvertex CinFeVertexOut cinderVertexMain(CinFeVertexIn in [[stage_in]]) {\n    CinFeVertexOut out;\n    out.position = ${emitExpression(vertex.operations[0].expression)};\n    return out;\n}`);
    } else {
        diagnostics.push(diagnostic('warning', 'missing-vertex-stage', 'Metal output contains no vertex entry point because the IR has no vertex stage.'));
    }
    if (fragment) {
        functions.push(`fragment float4 cinderFragmentMain() {\n    return ${emitExpression(fragment.operations[0].expression, '')};\n}`);
    } else {
        diagnostics.push(diagnostic('warning', 'missing-fragment-stage', 'Metal output contains no fragment entry point because the IR has no fragment stage.'));
    }
    diagnostics.push(diagnostic('warning', 'pipeline-state-not-inferred', 'CinFe generated shader functions only. Vulkan host API pipeline state, render-pass attachments, resources, and synchronization are not inferred from shader source.'));
    const code = `#include <metal_stdlib>\nusing namespace metal;\n\n${functions.join('\n\n')}\n`;
    return {code, diagnostics};
};

/** Generate Vulkan-compatible GLSL for the same restricted shader IR. */
export const generateVulkanGLSL = (ir, stage) => {
    if (!ir || ir.schemaVersion !== 1 || ir.origin.api !== 'vulkan') return {code: '', diagnostics: [diagnostic('error', 'not-portable-ir', 'Only portable Vulkan-oriented IR can generate GLSL in this version.')]};
    const shader = ir.shaders.find(item => item.stage === stage);
    if (!shader) return {code: '', diagnostics: [diagnostic('error', 'missing-stage', `IR has no ${stage} stage.`)]};
    const declarations = shader.inputs.map(input => `layout(location = ${input.location}) in ${input.type} ${input.name};`);
    if (stage === 'fragment') declarations.push(`layout(location = ${shader.outputs[0].location}) out vec4 ${shader.outputs[0].name};`);
    const operation = shader.operations[0];
    const target = stage === 'vertex' ? 'gl_Position' : shader.outputs[0].name;
    return {
        code: `#version 450\n${declarations.join('\n')}\n\nvoid main() {\n    ${target} = ${emitGLSLExpression(operation.expression)};\n}\n`,
        diagnostics: [diagnostic('warning', 'host-vulkan-not-generated', 'This output is a Vulkan GLSL shader, not Vulkan C/C++ host code. Pipeline creation, resource binding, command buffers, and synchronization are outside the supported subset.')]
    };
};

/** Map IR structures to editable, Scratch-inspired visual block descriptors. */
export const projectIRToBlocks = ir => {
    if (!ir || !Array.isArray(ir.shaders)) return [];
    const blocks = [];
    if (ir.pipeline) blocks.push({id: 'pipeline', category: 'pipeline', label: 'CinderGL render pipeline', values: {...ir.pipeline}, editable: false});
    for (const shader of ir.shaders) {
        blocks.push({
            id: `shader-${shader.stage}`,
            category: 'shader',
            label: `${shader.stage[0].toUpperCase()}${shader.stage.slice(1)} shader`,
            values: {stage: shader.stage, language: shader.language},
            editable: false
        });
        for (const input of shader.inputs || []) blocks.push({
            id: `input-${shader.stage}-${input.name}`,
            category: 'resource',
            label: `Attribute · ${input.name}`,
            values: {type: input.type, location: input.location},
            editable: false
        });
        for (const operation of shader.operations || []) {
            const editableColor = operation.op === 'write-color' && operation.expression.kind === 'constructor' && operation.expression.args.every(arg => arg.kind === 'literal');
            blocks.push({
                id: `operation-${shader.stage}-${operation.op}`,
                category: 'operation',
                label: operation.op === 'write-position' ? 'Write clip-space position' : `Write color · location ${operation.location}`,
                values: editableColor ? {rgba: operation.expression.args.map(arg => arg.value)} : {},
                editable: editableColor,
                stage: shader.stage
            });
        }
    }
    if (ir.apiSpecific && ir.apiSpecific.portability === 'metal-only') blocks.push({id: 'metal-snippet', category: 'api-specific', label: 'Metal-only source snippet', values: {portability: 'not portable'}, editable: false});
    return blocks;
};

/** Edit a constant fragment color in place while retaining a JSON-compatible IR. */
export const setFragmentColor = (ir, rgba) => {
    if (!ir || !Array.isArray(rgba) || rgba.length !== 4 || rgba.some(value => !Number.isFinite(Number(value)))) return {ir, diagnostics: [diagnostic('error', 'invalid-color', 'A fragment color must have four finite numeric components.')]};
    const next = JSON.parse(JSON.stringify(ir));
    const shader = next.shaders.find(item => item.stage === 'fragment');
    const operation = shader && shader.operations.find(item => item.op === 'write-color');
    if (!operation || operation.expression.kind !== 'constructor' || operation.expression.args.some(arg => arg.kind !== 'literal')) return {ir, diagnostics: [diagnostic('error', 'color-not-editable', 'This fragment output is not a constant vec4 block and cannot be edited by the visual block editor.')]};
    operation.expression.args = rgba.map(value => ({kind: 'literal', value: Number(value)}));
    return {ir: next, diagnostics: []};
};

export const mergeShaderIR = (current, incoming) => {
    if (!incoming || !incoming.shaders || !incoming.shaders.length) return current;
    if (!current || current.schemaVersion !== 1 || current.origin.api !== incoming.origin.api || current.apiSpecific && current.apiSpecific.metalSourceSnippet) return incoming;
    const byStage = new Map(current.shaders.map(shader => [shader.stage, shader]));
    for (const shader of incoming.shaders) byStage.set(shader.stage, shader);
    return {...current, shaders: Array.from(byStage.values()).sort((a, b) => a.stage.localeCompare(b.stage))};
};
