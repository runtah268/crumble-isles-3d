// R2: raw WebGL 1 — no Three.js, no framework, every shader written for this game. The renderer
// draws the gradient sky (fading to night, and to red on a swarm night), the isle's chunk meshes,
// a drifting cloud layer, the targeted block's wireframe, blocky debris and the glowing Mites, drawn
// last so the isle and clouds can never hide one through the night.
import { CHUNK, DAWN_PALETTE, NIGHT_PALETTE, PALETTE, STORM_PALETTE, SWARM_PALETTE } from './config.js';
import { buildChunkMesh } from './mesher.js';
import { buildCloudMesh, cloudTint } from './clouds.js';
import { makeAtlas } from './textures.js';
import { lookAt, mat4, perspective } from './mat4.js';

const CHUNK_VS = `
attribute vec3 aPos;
attribute vec2 aUV;
attribute float aShade;
uniform mat4 uProj;
uniform mat4 uView;
uniform vec3 uOffset;
varying vec2 vUV;
varying float vShade;
varying float vDist;
void main() {
  vec4 world = vec4(aPos + uOffset, 1.0);
  vec4 view = uView * world;
  vDist = length(view.xyz);
  vUV = aUV;
  vShade = aShade;
  gl_Position = uProj * view;
}`;

const CHUNK_FS = `
precision mediump float;
uniform sampler2D uTex;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uAlpha;
uniform vec3 uTint;
varying vec2 vUV;
varying float vShade;
varying float vDist;
void main() {
  vec4 texel = texture2D(uTex, vUV);
  vec3 lit = texel.rgb * vShade * uTint;
  float fog = 1.0 - exp(-pow(vDist * uFogDensity, 2.0));
  lit = mix(lit, uFogColor, clamp(fog, 0.0, 1.0));
  gl_FragColor = vec4(lit, texel.a * uAlpha);
}`;

const SKY_VS = `
attribute vec2 aNdc;
varying vec2 vNdc;
void main() {
  vNdc = aNdc;
  gl_Position = vec4(aNdc, 0.999999, 1.0);
}`;

const SKY_FS = `
precision mediump float;
varying vec2 vNdc;
uniform vec3 uForward;
uniform vec3 uRight;
uniform vec3 uUp;
uniform float uTan;
uniform float uAspect;
uniform vec3 uZenith;
uniform vec3 uSky;
uniform vec3 uHorizon;
uniform vec3 uVoid;
uniform vec3 uSun;
uniform float uTime;
uniform float uNight;
void main() {
  vec3 ray = normalize(uForward + uRight * (vNdc.x * uTan * uAspect) + uUp * (vNdc.y * uTan));
  float h = ray.y;
  vec3 upper = mix(uHorizon, uSky, smoothstep(0.0, 0.38, h));
  upper = mix(upper, uZenith, smoothstep(0.3, 0.95, h));
  vec3 lower = mix(uHorizon, uVoid, smoothstep(0.0, 0.38, -h));
  vec3 col = h > 0.0 ? upper : lower;

  float sun = max(dot(ray, uSun), 0.0);
  float daylight = 1.0 - uNight * 0.94;
  col += vec3(1.0, 0.66, 0.4) * pow(sun, 18.0) * 0.5 * daylight;
  col += vec3(1.0, 0.9, 0.7) * pow(sun, 700.0) * 0.9 * daylight;
  col += vec3(1.0, 0.55, 0.35) * exp(-abs(h) * 22.0) * 0.14 * daylight;

  // A few slow stars high up, so the sunset has depth.
  vec3 cell = floor(ray * 220.0);
  float star = fract(sin(dot(cell, vec3(12.9898, 78.233, 45.164))) * 43758.5453);
  float twinkle = 0.5 + 0.5 * sin(uTime * 1.7 + star * 40.0);
  col += vec3(0.8, 0.85, 1.0) * step(0.9985, star) * smoothstep(0.2, 0.72, h) * (0.4 + uNight * 0.9) * twinkle;

  gl_FragColor = vec4(col, 1.0);
}`;

const LINE_VS = `
attribute vec3 aPos;
uniform mat4 uProj;
uniform mat4 uView;
void main() { gl_Position = uProj * uView * vec4(aPos, 1.0); }`;

const LINE_FS = `
precision mediump float;
uniform vec4 uColor;
void main() { gl_FragColor = uColor; }`;

const PART_VS = `
attribute vec3 aPos;
attribute vec2 aCorner;
attribute float aSize;
attribute vec3 aColor;
uniform mat4 uProj;
uniform mat4 uView;
uniform vec3 uRight;
uniform vec3 uUp;
varying vec2 vCorner;
varying vec3 vColor;
varying float vDist;
void main() {
  vec3 world = aPos + (uRight * aCorner.x + uUp * aCorner.y) * aSize;
  vec4 view = uView * vec4(world, 1.0);
  vCorner = aCorner;
  vColor = aColor;
  vDist = length(view.xyz);
  gl_Position = uProj * view;
}`;

const PART_FS = `
precision mediump float;
varying vec2 vCorner;
varying vec3 vColor;
varying float vDist;
uniform vec3 uFogColor;
uniform float uFogDensity;
void main() {
  if (length(vCorner) > 1.0) discard;
  float fog = 1.0 - exp(-pow(vDist * uFogDensity, 2.0));
  gl_FragColor = vec4(mix(vColor, uFogColor, clamp(fog, 0.0, 1.0)), 1.0);
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(`shader: ${gl.getShaderInfoLog(shader)}`);
  }
  return shader;
}

function program(gl, vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`link: ${gl.getProgramInfoLog(p)}`);
  return p;
}


/** R2: a colour lerp and the sky palette for the current night level (0 day, 1 deep night). */
function mixColor(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function skyColors(sky) {
  const night = Math.max(0, Math.min(1, sky?.night ?? 0));
  const swarm = night * Math.max(0, Math.min(1, sky?.swarm ?? 0));
  // R3: the storm front is mixed in last, over whatever the day or night palette is doing.
  const storm = Math.max(0, Math.min(1, sky?.storm ?? 0));
  // R4: golden dawn is mixed over everything else, for the first seconds of a day.
  const dawn = Math.max(0, Math.min(1, sky?.dawn ?? 0));
  const out = {};
  for (const key of ['zenith', 'sky', 'horizon', 'void', 'fog']) {
    const base = PALETTE[key];
    const dusk = NIGHT_PALETTE[key];
    const red = SWARM_PALETTE[key];
    const grey = STORM_PALETTE[key];
    const gold = DAWN_PALETTE[key];
    out[key] = mixColor(mixColor(mixColor(mixColor(base, dusk, night), red, swarm), grey, storm), gold, dawn);
  }
  out.night = night;
  out.storm = storm;
  out.dawn = dawn;
  return out;
}
const SKY_SUN = (() => {
  const v = [-0.62, 0.11, -0.78];
  const len = Math.hypot(...v);
  return v.map((n) => n / len);
})();

export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl', {
    antialias: true, alpha: false, depth: true, powerPreference: 'high-performance',
  });
  if (!gl) throw new Error('WebGL is not available in this browser.');

  const chunkProg = program(gl, CHUNK_VS, CHUNK_FS);
  const skyProg = program(gl, SKY_VS, SKY_FS);
  const lineProg = program(gl, LINE_VS, LINE_FS);
  const partProg = program(gl, PART_VS, PART_FS);

  const chunkLoc = {
    pos: gl.getAttribLocation(chunkProg, 'aPos'),
    uv: gl.getAttribLocation(chunkProg, 'aUV'),
    shade: gl.getAttribLocation(chunkProg, 'aShade'),
    proj: gl.getUniformLocation(chunkProg, 'uProj'),
    view: gl.getUniformLocation(chunkProg, 'uView'),
    offset: gl.getUniformLocation(chunkProg, 'uOffset'),
    fog: gl.getUniformLocation(chunkProg, 'uFogColor'),
    fogDensity: gl.getUniformLocation(chunkProg, 'uFogDensity'),
    alpha: gl.getUniformLocation(chunkProg, 'uAlpha'),
    tint: gl.getUniformLocation(chunkProg, 'uTint'),
    tex: gl.getUniformLocation(chunkProg, 'uTex'),
  };
  const skyLoc = {
    ndc: gl.getAttribLocation(skyProg, 'aNdc'),
    forward: gl.getUniformLocation(skyProg, 'uForward'),
    right: gl.getUniformLocation(skyProg, 'uRight'),
    up: gl.getUniformLocation(skyProg, 'uUp'),
    tan: gl.getUniformLocation(skyProg, 'uTan'),
    aspect: gl.getUniformLocation(skyProg, 'uAspect'),
    zenith: gl.getUniformLocation(skyProg, 'uZenith'),
    sky: gl.getUniformLocation(skyProg, 'uSky'),
    horizon: gl.getUniformLocation(skyProg, 'uHorizon'),
    voidColor: gl.getUniformLocation(skyProg, 'uVoid'),
    sun: gl.getUniformLocation(skyProg, 'uSun'),
    time: gl.getUniformLocation(skyProg, 'uTime'),
    night: gl.getUniformLocation(skyProg, 'uNight'),
  };
  const lineLoc = {
    pos: gl.getAttribLocation(lineProg, 'aPos'),
    proj: gl.getUniformLocation(lineProg, 'uProj'),
    view: gl.getUniformLocation(lineProg, 'uView'),
    color: gl.getUniformLocation(lineProg, 'uColor'),
  };
  const partLoc = {
    pos: gl.getAttribLocation(partProg, 'aPos'),
    corner: gl.getAttribLocation(partProg, 'aCorner'),
    size: gl.getAttribLocation(partProg, 'aSize'),
    color: gl.getAttribLocation(partProg, 'aColor'),
    proj: gl.getUniformLocation(partProg, 'uProj'),
    view: gl.getUniformLocation(partProg, 'uView'),
    right: gl.getUniformLocation(partProg, 'uRight'),
    up: gl.getUniformLocation(partProg, 'uUp'),
    fog: gl.getUniformLocation(partProg, 'uFogColor'),
    fogDensity: gl.getUniformLocation(partProg, 'uFogDensity'),
  };

  const atlas = makeAtlas();
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, atlas.size, atlas.size, 0, gl.RGBA, gl.UNSIGNED_BYTE, atlas.data);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const skyBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, skyBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

  const lineBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, lineBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(24 * 3), gl.DYNAMIC_DRAW);

  const partBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, partBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(6 * 9 * 320), gl.DYNAMIC_DRAW);

  const proj = mat4();
  const view = mat4();
  let chunkMeshes = [];
  let chunkCols = 0;
  let chunkRows = 0;
  let cloudMesh = null;
  let world = null;
  const dirty = new Set();
  const width = { value: 1 };
  const height = { value: 1 };

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    width.value = w;
    height.value = h;
    gl.viewport(0, 0, w, h);
  }

  function uploadChunk(data) {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return { buffer, count: data.length / 6 };
  }

  function setWorld(nextWorld) {
    world = nextWorld;
    chunkCols = Math.ceil(world.W / CHUNK);
    chunkRows = Math.ceil(world.D / CHUNK);
    for (const mesh of chunkMeshes) if (mesh) gl.deleteBuffer(mesh.buffer);
    chunkMeshes = new Array(chunkCols * chunkRows);
    for (let cz = 0; cz < chunkRows; cz += 1) {
      for (let cx = 0; cx < chunkCols; cx += 1) {
        chunkMeshes[cz * chunkCols + cx] = uploadChunk(buildChunkMesh(world, cx, cz, atlas.byIndex));
      }
    }
    if (cloudMesh) gl.deleteBuffer(cloudMesh.buffer);
    cloudMesh = uploadChunk(buildCloudMesh(atlas.uv, world.seed));
    dirty.clear();
  }

  /** Mark the chunk under an edited block dirty, plus a neighbour when it sits on a seam. */
  function markDirty(x, y, z) {
    const cx = Math.floor(x / CHUNK);
    const cz = Math.floor(z / CHUNK);
    if (cx >= 0 && cz >= 0 && cx < chunkCols && cz < chunkRows) dirty.add(cz * chunkCols + cx);
    if (x % CHUNK === 0 && cx > 0) dirty.add(cz * chunkCols + cx - 1);
    if (x % CHUNK === CHUNK - 1 && cx < chunkCols - 1) dirty.add(cz * chunkCols + cx + 1);
    if (z % CHUNK === 0 && cz > 0) dirty.add((cz - 1) * chunkCols + cx);
    if (z % CHUNK === CHUNK - 1 && cz < chunkRows - 1) dirty.add((cz + 1) * chunkCols + cx);
  }

  function rebuildDirty() {
    if (!world || dirty.size === 0) return;
    for (const i of dirty) {
      const cx = i % chunkCols;
      const cz = Math.floor(i / chunkCols);
      const old = chunkMeshes[i];
      if (old) gl.deleteBuffer(old.buffer);
      chunkMeshes[i] = uploadChunk(buildChunkMesh(world, cx, cz, atlas.byIndex));
    }
    dirty.clear();
  }

  function cameraBasis(camera) {
    const cp = Math.cos(camera.pitch);
    const forward = [Math.sin(camera.yaw) * cp, Math.sin(camera.pitch), -Math.cos(camera.yaw) * cp];
    const right = [Math.cos(camera.yaw), 0, Math.sin(camera.yaw)];
    const up = [
      right[1] * forward[2] - right[2] * forward[1],
      right[2] * forward[0] - right[0] * forward[2],
      right[0] * forward[1] - right[1] * forward[0],
    ];
    return { forward, right, up };
  }

  function drawSky(camera, time, colors) {
    const { forward, right, up } = cameraBasis(camera);
    gl.useProgram(skyProg);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.bindBuffer(gl.ARRAY_BUFFER, skyBuffer);
    gl.enableVertexAttribArray(skyLoc.ndc);
    gl.vertexAttribPointer(skyLoc.ndc, 2, gl.FLOAT, false, 0, 0);
    gl.uniform3fv(skyLoc.forward, forward);
    gl.uniform3fv(skyLoc.right, right);
    gl.uniform3fv(skyLoc.up, up);
    gl.uniform1f(skyLoc.tan, Math.tan(camera.fov / 2));
    gl.uniform1f(skyLoc.aspect, width.value / height.value);
    gl.uniform3fv(skyLoc.zenith, colors.zenith);
    gl.uniform3fv(skyLoc.sky, colors.sky);
    gl.uniform3fv(skyLoc.horizon, colors.horizon);
    gl.uniform3fv(skyLoc.voidColor, colors.void);
    gl.uniform3fv(skyLoc.sun, SKY_SUN);
    gl.uniform1f(skyLoc.time, time);
    gl.uniform1f(skyLoc.night, colors.night);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true);
  }

  function bindChunkAttribs() {
    gl.enableVertexAttribArray(chunkLoc.pos);
    gl.enableVertexAttribArray(chunkLoc.uv);
    gl.enableVertexAttribArray(chunkLoc.shade);
    gl.vertexAttribPointer(chunkLoc.pos, 3, gl.FLOAT, false, 24, 0);
    gl.vertexAttribPointer(chunkLoc.uv, 2, gl.FLOAT, false, 24, 12);
    gl.vertexAttribPointer(chunkLoc.shade, 1, gl.FLOAT, false, 24, 20);
  }

  function drawChunks(camera, projector, viewer, colors) {
    gl.useProgram(chunkProg);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.uniformMatrix4fv(chunkLoc.proj, false, projector);
    gl.uniformMatrix4fv(chunkLoc.view, false, viewer);
    gl.uniform3f(chunkLoc.offset, 0, 0, 0);
    gl.uniform3fv(chunkLoc.fog, colors.fog);
    gl.uniform1f(chunkLoc.fogDensity, 0.0042);
    gl.uniform1f(chunkLoc.alpha, 1);
    // R3: a storm front dims and cools the isle itself, not just the sky, so the weather reads.
    const storm = colors.storm ?? 0;
    const dim = 1 - storm * 0.46;
    gl.uniform3fv(chunkLoc.tint, [dim * 0.94, dim * 0.98, Math.min(1, dim * 1.08)]);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(chunkLoc.tex, 0);
    for (const mesh of chunkMeshes) {
      if (!mesh || mesh.count === 0) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
      bindChunkAttribs();
      gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    }
  }

  function drawClouds(camera, projector, viewer, time, colors) {
    if (!cloudMesh) return;
    gl.useProgram(chunkProg);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.uniformMatrix4fv(chunkLoc.proj, false, projector);
    gl.uniformMatrix4fv(chunkLoc.view, false, viewer);
    gl.uniform3f(chunkLoc.offset, (time * 0.65) % 240, 0, 0);
    gl.uniform1f(chunkLoc.alpha, 0.72);
    gl.uniform3fv(chunkLoc.tint, cloudTint(Math.max(colors.night, (colors.storm ?? 0) * 0.85)));
    gl.bindBuffer(gl.ARRAY_BUFFER, cloudMesh.buffer);
    bindChunkAttribs();
    gl.drawArrays(gl.TRIANGLES, 0, cloudMesh.count);
    gl.depthMask(true);
  }

  function drawHighlight(target, projector, viewer, time) {
    if (!target) return;
    const e = 0.004;
    const x0 = target.x - e;
    const y0 = target.y - e;
    const z0 = target.z - e;
    const x1 = target.x + 1 + e;
    const y1 = target.y + 1 + e;
    const z1 = target.z + 1 + e;
    const edges = [
      [x0, y0, z0, x1, y0, z0], [x1, y0, z0, x1, y0, z1], [x1, y0, z1, x0, y0, z1], [x0, y0, z1, x0, y0, z0],
      [x0, y1, z0, x1, y1, z0], [x1, y1, z0, x1, y1, z1], [x1, y1, z1, x0, y1, z1], [x0, y1, z1, x0, y1, z0],
      [x0, y0, z0, x0, y1, z0], [x1, y0, z0, x1, y1, z0], [x1, y0, z1, x1, y1, z1], [x0, y0, z1, x0, y1, z1],
    ];
    const data = new Float32Array(72);
    edges.forEach((edge, i) => data.set(edge, i * 6));

    gl.useProgram(lineProg);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.bindBuffer(gl.ARRAY_BUFFER, lineBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
    gl.enableVertexAttribArray(lineLoc.pos);
    gl.vertexAttribPointer(lineLoc.pos, 3, gl.FLOAT, false, 0, 0);
    gl.uniformMatrix4fv(lineLoc.proj, false, projector);
    gl.uniformMatrix4fv(lineLoc.view, false, viewer);
    const pulse = 0.65 + 0.35 * Math.sin(time * 6);
    gl.uniform4f(lineLoc.color, 1, 0.94, 0.72, pulse);
    gl.drawArrays(gl.LINES, 0, 24);
  }

  function drawParticles(particles, projector, viewer, right, up, colors) {
    if (!particles || particles.length === 0) return;
    const max = Math.min(particles.length, 320);
    const data = new Float32Array(max * 54);
    let o = 0;
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
    for (let i = 0; i < max; i += 1) {
      const p = particles[i];
      const fade = Math.min(1, p.life / 0.45);
      const size = p.size * (0.55 + 0.45 * fade);
      for (const [cx, cy] of corners) {
        data[o] = p.x; data[o + 1] = p.y; data[o + 2] = p.z;
        data[o + 3] = cx; data[o + 4] = cy;
        data[o + 5] = size;
        data[o + 6] = p.color[0]; data[o + 7] = p.color[1]; data[o + 8] = p.color[2];
        o += 9;
      }
    }
    gl.useProgram(partProg);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.bindBuffer(gl.ARRAY_BUFFER, partBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
    const stride = 36;
    gl.enableVertexAttribArray(partLoc.pos);
    gl.enableVertexAttribArray(partLoc.corner);
    gl.enableVertexAttribArray(partLoc.size);
    gl.enableVertexAttribArray(partLoc.color);
    gl.vertexAttribPointer(partLoc.pos, 3, gl.FLOAT, false, stride, 0);
    gl.vertexAttribPointer(partLoc.corner, 2, gl.FLOAT, false, stride, 12);
    gl.vertexAttribPointer(partLoc.size, 1, gl.FLOAT, false, stride, 20);
    gl.vertexAttribPointer(partLoc.color, 3, gl.FLOAT, false, stride, 24);
    gl.uniformMatrix4fv(partLoc.proj, false, projector);
    gl.uniformMatrix4fv(partLoc.view, false, viewer);
    gl.uniform3fv(partLoc.right, right);
    gl.uniform3fv(partLoc.up, up);
    gl.uniform3fv(partLoc.fog, colors.fog);
    gl.uniform1f(partLoc.fogDensity, 0.0042);
    gl.drawArrays(gl.TRIANGLES, 0, max * 6);
    gl.depthMask(true);
  }

  /**
   * R2: Night Mites as glowing embers — a dark outer disc and a bright core each, bobbing over the
   * surface. Brutes read bigger and redder, so a swarm is legible at a glance.
   */
  function drawMites(mites, projector, viewer, right, up, time, colors) {
    if (!mites || mites.length === 0) return;
    const max = Math.min(mites.length, 24);
    const data = new Float32Array(max * 12 * 9);
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
    let o = 0;
    const push = (x, y, z, size, color) => {
      for (const [cx, cy] of corners) {
        data[o] = x; data[o + 1] = y; data[o + 2] = z;
        data[o + 3] = cx; data[o + 4] = cy;
        data[o + 5] = size;
        data[o + 6] = color[0]; data[o + 7] = color[1]; data[o + 8] = color[2];
        o += 9;
      }
    };
    for (let i = 0; i < max; i += 1) {
      const m = mites[i];
      const bob = Math.sin(time * 5 + (m.phase ?? i)) * 0.07;
      const size = m.brute ? 0.62 : 0.4;
      const y = m.y + (m.brute ? 0.8 : 0.42) + bob;
      push(m.x, y, m.z, size, m.brute ? [0.62, 0.09, 0.05] : [0.55, 0.16, 0.03]);
      push(m.x, y, m.z, size * 0.52, m.brute ? [1, 0.36, 0.18] : [1, 0.66, 0.22]);
      push(m.x, y, m.z, size * 0.24, [1, 0.96, 0.8]);
    }
    gl.useProgram(partProg);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.depthMask(false);
    gl.bindBuffer(gl.ARRAY_BUFFER, partBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
    const stride = 36;
    gl.enableVertexAttribArray(partLoc.pos);
    gl.enableVertexAttribArray(partLoc.corner);
    gl.enableVertexAttribArray(partLoc.size);
    gl.enableVertexAttribArray(partLoc.color);
    gl.vertexAttribPointer(partLoc.pos, 3, gl.FLOAT, false, stride, 0);
    gl.vertexAttribPointer(partLoc.corner, 2, gl.FLOAT, false, stride, 12);
    gl.vertexAttribPointer(partLoc.size, 1, gl.FLOAT, false, stride, 20);
    gl.vertexAttribPointer(partLoc.color, 3, gl.FLOAT, false, stride, 24);
    gl.uniformMatrix4fv(partLoc.proj, false, projector);
    gl.uniformMatrix4fv(partLoc.view, false, viewer);
    gl.uniform3fv(partLoc.right, right);
    gl.uniform3fv(partLoc.up, up);
    gl.uniform3fv(partLoc.fog, colors.fog);
    gl.uniform1f(partLoc.fogDensity, 0.0042);
    gl.drawArrays(gl.TRIANGLES, 0, max * 18);
    gl.depthMask(true);
  }

  function draw(state) {
    resize();
    const { camera, time, particles, target, mites, sky } = state;
    const colors = skyColors(sky);
    gl.clearColor(colors.void[0], colors.void[1], colors.void[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    drawSky(camera, time, colors);

    perspective(proj, camera.fov, width.value / height.value, 0.08, 420);
    const basis = cameraBasis(camera);
    lookAt(view, camera.eye, basis.forward, [0, 1, 0]);

    rebuildDirty();
    drawChunks(camera, proj, view, colors);
    drawClouds(camera, proj, view, time, colors);
    drawHighlight(target, proj, view, time);
    drawParticles(particles, proj, view, basis.right, basis.up, colors);
    drawMites(mites, proj, view, basis.right, basis.up, time, colors);
  }

  return {
    resize,
    setWorld,
    markDirty,
    rebuildDirty,
    draw,
    get gl() { return gl; },
  };
}
