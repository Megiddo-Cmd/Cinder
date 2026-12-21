const WIDTH = 480;
const HEIGHT = 360;
const GPU_COPY_DST = 8;
const GPU_VERTEX = 32;
const GPU_UNIFORM = 64;
const GPU_TEXTURE_BINDING = 4;
const GPU_TEXTURE_COPY_DST = 2;
const glStates = new WeakMap();
const gpuStates = new WeakMap();
const gpuPending = new WeakMap();

const getDimensions = (sprite, image) => {
    const resolution = Number(sprite.costumes[sprite.costumeIndex] &&
        sprite.costumes[sprite.costumeIndex].bitmapResolution) || 1;
    const size = Math.max(0, Number(sprite.size) || 0) / 100;
    return {width: image.naturalWidth / resolution * size, height: image.naturalHeight / resolution * size};
};

const spriteVertices = (sprite, image, flipUv = false) => {
    const {width, height} = getDimensions(sprite, image);
    const costume = sprite.costumes[sprite.costumeIndex];
    if (!width || !height || !costume) return null;
    const resolution = Number(costume.bitmapResolution) || 1;
    const centerX = costume.rotationCenterX === null || costume.rotationCenterX === undefined ?
        image.naturalWidth / (2 * resolution) : Number(costume.rotationCenterX);
    const centerY = costume.rotationCenterY === null || costume.rotationCenterY === undefined ?
        image.naturalHeight / (2 * resolution) : Number(costume.rotationCenterY);
    const rotation = sprite.rotationStyle === "don't rotate" ? 0 :
        (Number(sprite.direction) - 90) * Math.PI / 180;
    const cos = Math.cos(rotation);
    const sin = Math.sin(rotation);
    const originX = WIDTH / 2 + Number(sprite.x || 0);
    const originY = HEIGHT / 2 - Number(sprite.y || 0);
    const left = -centerX * (Number(sprite.size) || 0) / 100;
    const top = -centerY * (Number(sprite.size) || 0) / 100;
    const right = left + width;
    const bottom = top + height;
    const uvLeft = flipUv ? 1 : 0;
    const uvRight = flipUv ? 0 : 1;
    const point = (x, y, u, v) => [originX + x * cos - y * sin, originY + x * sin + y * cos, u, v];
    const tl = point(left, top, uvLeft, 0);
    const tr = point(right, top, uvRight, 0);
    const bl = point(left, bottom, uvLeft, 1);
    const br = point(right, bottom, uvRight, 1);
    return new Float32Array([...tl, ...tr, ...bl, ...bl, ...tr, ...br]);
};

const sceneItems = (stage, sprites) => {
    const items = [];
    const backdrop = stage && stage.costumes[stage.costumeIndex];
    if (backdrop && backdrop.image) items.push({image: backdrop.image, backdrop: true});
    Array.from(sprites.values())
        .sort((left, right) => left.layerOrder - right.layerOrder)
        .forEach(sprite => {
            if (!sprite.visible) return;
            const costume = sprite.costumes[sprite.costumeIndex];
            if (!costume || !costume.image) return;
            items.push({image: costume.image, sprite});
        });
    return items;
};

const shader = (gl, type, source) => {
    const result = gl.createShader(type);
    gl.shaderSource(result, source);
    gl.compileShader(result);
    if (!gl.getShaderParameter(result, gl.COMPILE_STATUS)) {
        const message = gl.getShaderInfoLog(result) || 'WebGL2 shader compilation failed.';
        gl.deleteShader(result);
        throw new Error(message);
    }
    return result;
};

const initGL = gl => {
    const vertex = shader(gl, gl.VERTEX_SHADER, `#version 300 es
        in vec2 a_position;
        in vec2 a_uv;
        uniform vec2 u_resolution;
        out vec2 v_uv;
        void main() {
            vec2 clip = vec2(a_position.x / u_resolution.x * 2.0 - 1.0,
                1.0 - a_position.y / u_resolution.y * 2.0);
            gl_Position = vec4(clip, 0.0, 1.0);
            v_uv = a_uv;
        }`);
    const fragment = shader(gl, gl.FRAGMENT_SHADER, `#version 300 es
        precision mediump float;
        in vec2 v_uv;
        uniform sampler2D u_texture;
        uniform float u_alpha;
        uniform float u_hue;
        uniform float u_brightness;
        out vec4 outColor;
        vec3 hueRotate(vec3 c, float a) {
            float y = dot(c, vec3(0.299, 0.587, 0.114));
            float i = dot(c, vec3(0.596, -0.275, -0.321));
            float q = dot(c, vec3(0.212, -0.523, 0.311));
            float co = cos(a), si = sin(a);
            float i0 = i, q0 = q;
            i = i0 * co - q0 * si;
            q = i0 * si + q0 * co;
            return clamp(vec3(y + 0.956 * i + 0.621 * q,
                y - 0.272 * i - 0.647 * q, y - 1.106 * i + 1.703 * q), 0.0, 1.0);
        }
        void main() {
            vec4 texel = texture(u_texture, v_uv);
            vec3 rgb = hueRotate(texel.rgb, u_hue);
            rgb = clamp((rgb - 0.5) * u_brightness + 0.5, 0.0, 1.0);
            outColor = vec4(rgb, texel.a * u_alpha);
        }`);
    const program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(program) || 'WebGL2 program link failed.');
    }
    const buffer = gl.createBuffer();
    const locations = {
        position: gl.getAttribLocation(program, 'a_position'),
        uv: gl.getAttribLocation(program, 'a_uv'),
        resolution: gl.getUniformLocation(program, 'u_resolution'),
        texture: gl.getUniformLocation(program, 'u_texture'),
        alpha: gl.getUniformLocation(program, 'u_alpha'),
        hue: gl.getUniformLocation(program, 'u_hue'),
        brightness: gl.getUniformLocation(program, 'u_brightness')
    };
    return {program, buffer, locations, textures: new WeakMap()};
};

const glDraw = (gl, state, image, vertices, effect = {}) => {
    if (!image || !vertices) return;
    let texture = state.textures.get(image);
    if (!texture) {
        texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        state.textures.set(image, texture);
    } else {
        gl.bindTexture(gl.TEXTURE_2D, texture);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, state.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(state.locations.position);
    gl.vertexAttribPointer(state.locations.position, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(state.locations.uv);
    gl.vertexAttribPointer(state.locations.uv, 2, gl.FLOAT, false, 16, 8);
    gl.uniform1f(state.locations.alpha, effect.alpha === undefined ? 1 : effect.alpha);
    gl.uniform1f(state.locations.hue, (Number(effect.hue) || 0) * Math.PI / 100);
    gl.uniform1f(state.locations.brightness, Math.max(0, 1 + (Number(effect.brightness) || 0) / 100));
    gl.drawArrays(gl.TRIANGLES, 0, 6);
};

const renderWebGL2 = (surface, stage, sprites) => {
    const gl = surface.ensureCanvas(WIDTH, HEIGHT, 'webgl2');
    if (!gl) return false;
    let state = glStates.get(gl);
    try {
        if (!state) {
            state = initGL(gl);
            glStates.set(gl, state);
        }
        gl.viewport(0, 0, WIDTH, HEIGHT);
        gl.clearColor(1, 1, 1, 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(state.program);
        gl.bindBuffer(gl.ARRAY_BUFFER, state.buffer);
        gl.uniform2f(state.locations.resolution, WIDTH, HEIGHT);
        gl.uniform1i(state.locations.texture, 0);
        gl.activeTexture(gl.TEXTURE0);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        sceneItems(stage, sprites).forEach(item => {
            if (item.backdrop) {
                const vertices = new Float32Array([0, 0, 0, 0, WIDTH, 0, 1, 0, 0, HEIGHT, 0, 1,
                    0, HEIGHT, 0, 1, WIDTH, 0, 1, 0, WIDTH, HEIGHT, 1, 1]);
                glDraw(gl, state, item.image, vertices);
                return;
            }
            const sprite = item.sprite;
            const ghost = Math.max(0, Math.min(100, Number(sprite.effects.ghost) || 0));
            const flip = sprite.rotationStyle === 'left-right' && sprite.direction < 0;
            glDraw(gl, state, item.image, spriteVertices(sprite, item.image, flip), {
                alpha: 1 - ghost / 100,
                hue: Number(sprite.effects.color) || 0,
                brightness: Number(sprite.effects.brightness) || 0
            });
        });
        return true;
    } catch (error) {
        if (typeof console !== 'undefined' && console.warn) console.warn('CinderGL WebGL2 backend failed:', error);
        return false;
    }
};

const WGSL = `
struct Params { resolution: vec2<f32>, alpha: f32, hue: f32, brightness: f32, pad0: f32, pad1: f32, pad2: f32 };
@group(0) @binding(0) var imageSampler: sampler;
@group(0) @binding(1) var imageTexture: texture_2d<f32>;
@group(0) @binding(2) var<uniform> params: Params;
struct VertexOut { @builtin(position) position: vec4<f32>, @location(0) uv: vec2<f32> };
@vertex fn vertexMain(@location(0) position: vec2<f32>, @location(1) uv: vec2<f32>) -> VertexOut {
    var out: VertexOut;
    out.position = vec4<f32>(position.x / params.resolution.x * 2.0 - 1.0,
        1.0 - position.y / params.resolution.y * 2.0, 0.0, 1.0);
    out.uv = uv;
    return out;
}
fn hueRotate(c: vec3<f32>, a: f32) -> vec3<f32> {
    let y = dot(c, vec3<f32>(0.299, 0.587, 0.114));
    let i0 = dot(c, vec3<f32>(0.596, -0.275, -0.321));
    let q0 = dot(c, vec3<f32>(0.212, -0.523, 0.311));
    let i = i0 * cos(a) - q0 * sin(a);
    let q = i0 * sin(a) + q0 * cos(a);
    return clamp(vec3<f32>(y + 0.956 * i + 0.621 * q,
        y - 0.272 * i - 0.647 * q, y - 1.106 * i + 1.703 * q), vec3<f32>(0.0), vec3<f32>(1.0));
}
@fragment fn fragmentMain(input: VertexOut) -> @location(0) vec4<f32> {
    let texel = textureSample(imageTexture, imageSampler, input.uv);
    let rgb = clamp((hueRotate(texel.rgb, params.hue) - vec3<f32>(0.5)) * params.brightness + vec3<f32>(0.5), vec3<f32>(0.0), vec3<f32>(1.0));
    return vec4<f32>(rgb, texel.a * params.alpha);
}
`;

const initGPU = async surface => {
    if (typeof navigator === 'undefined' || !navigator.gpu) return null;
    const context = surface.ensureCanvas(WIDTH, HEIGHT, 'webgpu');
    if (!context) return null;
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) return null;
    const device = await adapter.requestDevice();
    const format = navigator.gpu.getPreferredCanvasFormat();
    context.configure({device, format, alphaMode: 'premultiplied'});
    const module = device.createShaderModule({code: WGSL});
    const pipeline = device.createRenderPipeline({
        layout: 'auto',
        vertex: {module, entryPoint: 'vertexMain', buffers: [{
            arrayStride: 16,
            attributes: [{shaderLocation: 0, offset: 0, format: 'float32x2'},
                {shaderLocation: 1, offset: 8, format: 'float32x2'}]
        }]},
        fragment: {module, entryPoint: 'fragmentMain', targets: [{format, blend: {
            color: {srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha', operation: 'add'},
            alpha: {srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add'}
        }}]},
        primitive: {topology: 'triangle-list'}
    });
    return {context, device, pipeline, sampler: device.createSampler({magFilter: 'linear', minFilter: 'linear'}), textures: new WeakMap()};
};

const gpuTexture = (state, image) => {
    let texture = state.textures.get(image);
    if (texture) return texture;
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    texture = state.device.createTexture({size: [width, height, 1], format: 'rgba8unorm', usage: GPU_TEXTURE_BINDING | GPU_TEXTURE_COPY_DST});
    state.device.queue.copyExternalImageToTexture({source: image}, {texture}, [width, height]);
    state.textures.set(image, texture);
    return texture;
};

const renderWebGPU = async (surface, stage, sprites) => {
    try {
        let context = surface.ensureCanvas(WIDTH, HEIGHT, 'webgpu');
        if (!context) return false;
        let state = gpuStates.get(context);
        if (!state) {
            let pending = gpuPending.get(context);
            if (!pending) {
                pending = initGPU(surface);
                gpuPending.set(context, pending);
            }
            state = await pending;
            if (!state) return false;
            gpuStates.set(state.context, state);
            gpuPending.delete(context);
            context = state.context;
        }
        const device = state.device;
        const encoder = device.createCommandEncoder();
        const pass = encoder.beginRenderPass({colorAttachments: [{
            view: context.getCurrentTexture().createView(),
            clearValue: {r: 1, g: 1, b: 1, a: 1},
            loadOp: 'clear',
            storeOp: 'store'
        }]});
        pass.setPipeline(state.pipeline);
        const transientBuffers = [];
        sceneItems(stage, sprites).forEach(item => {
            let vertices;
            let effect = {};
            if (item.backdrop) {
                vertices = new Float32Array([0, 0, 0, 0, WIDTH, 0, 1, 0, 0, HEIGHT, 0, 1,
                    0, HEIGHT, 0, 1, WIDTH, 0, 1, 0, WIDTH, HEIGHT, 1, 1]);
            } else {
                const sprite = item.sprite;
                const ghost = Math.max(0, Math.min(100, Number(sprite.effects.ghost) || 0));
                vertices = spriteVertices(sprite, item.image, sprite.rotationStyle === 'left-right' && sprite.direction < 0);
                effect = {alpha: 1 - ghost / 100, hue: Number(sprite.effects.color) || 0,
                    brightness: Math.max(0, 1 + (Number(sprite.effects.brightness) || 0) / 100)};
            }
            if (!vertices) return;
            const vertexBuffer = device.createBuffer({size: vertices.byteLength, usage: GPU_VERTEX | GPU_COPY_DST});
            device.queue.writeBuffer(vertexBuffer, 0, vertices);
            const uniformBuffer = device.createBuffer({size: 32, usage: GPU_UNIFORM | GPU_COPY_DST});
            device.queue.writeBuffer(uniformBuffer, 0, new Float32Array([WIDTH, HEIGHT,
                effect.alpha === undefined ? 1 : effect.alpha,
                (Number(effect.hue) || 0) * Math.PI / 100,
                effect.brightness === undefined ? 1 : effect.brightness, 0, 0, 0]));
            const bindGroup = device.createBindGroup({layout: state.pipeline.getBindGroupLayout(0), entries: [
                {binding: 0, resource: state.sampler},
                {binding: 1, resource: gpuTexture(state, item.image).createView()},
                {binding: 2, resource: {buffer: uniformBuffer}}
            ]});
            pass.setVertexBuffer(0, vertexBuffer);
            pass.setBindGroup(0, bindGroup);
            pass.draw(6);
            transientBuffers.push(vertexBuffer, uniformBuffer);
        });
        pass.end();
        device.queue.submit([encoder.finish()]);
        device.queue.onSubmittedWorkDone().then(() => transientBuffers.forEach(buffer => buffer.destroy()));
        return true;
    } catch (error) {
        if (typeof console !== 'undefined' && console.warn) console.warn('CinderGL WebGPU backend failed:', error);
        return false;
    }
};

module.exports = {renderWebGL2, renderWebGPU};
