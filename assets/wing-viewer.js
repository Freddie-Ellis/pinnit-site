/* Interactive 3D view of the RL gust control UAV, from the RANS angle-of-attack sweep.

   Wall Cp on the wing, and the velocity magnitude |U| on two cross-flow planes (through the wing and just behind it),
   for α = 0–25° at zero sideslip. Drag to turn it; the slider sets α, and between the solved angles the colours are
   blended linearly. When nobody is touching it, α sweeps slowly up and down.

   Data: assets/data/rlgc-wing.js (window.RLGC_WING), built by tools/build_rlgc_wing.py.
   Plain WebGL 1, no libraries. If WebGL is missing, the page keeps the still render underneath.

   Markup it expects (ids are set by data-* attributes on the canvas):
     <canvas data-wing data-alpha="#id" data-readout="#id" data-play="#id" data-field="#id" data-taps="#id">
   The taps (window.RLGC_WING.taps, the confirmed 48-tap layout) are drawn as dots when the taps box is ticked.

   Every canvas[data-wing] on the page gets its own viewer. A canvas with data-story has no auto sweep; the page drives
   it through canvas.wing.go({ alpha, view: { yaw, pitch, dist }, field, taps }), and it eases to each new state.
   taps is how many to show, in group order (actuator-observable, then along the vortex, then greedy).
*/
(function () {
  "use strict";
  const TAP_ORDER = ["actuator", "LEV", "greedy"];
  const EASE_PER_S = 3.2;             // story mode: fraction of the way to the target per second, roughly

function initWing(canvas) {

  // ---- settings ----
  const SWEEP_DEG_PER_S = 2.2;        // auto sweep speed
  const RESUME_AFTER_MS = 6000;       // idle time before the auto sweep starts again
  const START_ALPHA = 15;
  const START_VIEW = { yaw: -2.35, pitch: 0.42, dist: 1.5 };   // camera orbit (rad, rad, m) around the wing centre
  const FOV = 0.62;                   // vertical field of view (rad)
  const FIELD_LO = 2, FIELD_HI = 20;  // |U| colour range (m/s), as in tools/render_rlgc_cfd.py
  const DEFICIT_MIN = 3;              // a plane is clear until |U| is this far below U_inf (m/s), which hides the thin
                                      // boundary layer and leaves the vortex cores and the separated flow
  const DEFICIT_SCALE = 12;           // ...and opaque once it is this much further below
  // wall Cp: matplotlib coolwarm reversed, so suction is red
  const CP_STOPS = [[0, [180, 4, 38]], [0.25, [244, 154, 123]], [0.5, [221, 221, 221]], [0.75, [141, 176, 254]], [1, [59, 76, 192]]];
  // |U| on the planes: slow (light) to free stream (deep blue)
  const TAP_COLOURS = { actuator: [226, 80, 31], LEV: [31, 111, 209], greedy: [27, 138, 90] };   // as on the tap map
  const U_STOPS = [[0, [230, 244, 255]], [0.5, [90, 176, 255]], [1, [29, 79, 138]]];

  const D = window.RLGC_WING;
  const story = "story" in canvas.dataset;
  if (!canvas || !D) return;
  const gl = canvas.getContext("webgl", { antialias: true, alpha: true, premultipliedAlpha: false });
  if (!gl) return;
  canvas.classList.add("live");       // the CSS hides the fallback image once this is set

  const $ = (sel) => (sel ? document.querySelector(sel) : null);
  const slider = $(canvas.dataset.alpha), readout = $(canvas.dataset.readout);
  const playBtn = $(canvas.dataset.play), fieldBox = $(canvas.dataset.field), tapsBox = $(canvas.dataset.taps);
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---- data ----
  function decode(b64, Type) {
    const bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Type(bytes.buffer);
  }
  // the packed forms written by tools/build_rlgc_wing.py (pack_positions, pack_triangles, pack_scalars)
  function words(b64) {                   // 16-bit values, stored as all the low bytes and then all the high bytes
    const u = decode(b64, Uint8Array), n = u.length / 2, out = new Uint16Array(n);
    for (let i = 0; i < n; i++) out[i] = u[i] | (u[n + i] << 8);
    return out;
  }
  function positions({ lo, span, q }) {   // every x, then y, then z, as fractions of span above lo
    const w = words(q), n = w.length / 3, out = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) out[3 * i + k] = lo[k] + w[k * n + i] / 65535 * span;
    return out;
  }
  function triangles(b64) {               // first corners as steps from the triangle before, the others from the first
    const w = words(b64), n = w.length / 3, out = new Uint16Array(3 * n);
    for (let i = 0, a = 0; i < n; i++) { a += w[i]; out[3 * i] = a; out[3 * i + 1] = a + w[n + i]; out[3 * i + 2] = a + w[2 * n + i]; }
    return out;
  }
  function scalars(b64, nVerts) {         // each angle's bytes as the change from the angle before
    const u = decode(b64, Uint8Array);
    for (let i = nVerts; i < u.length; i++) u[i] += u[i - nVerts];
    return u;
  }
  const nA = D.alphas.length;

  // ---- GL helpers ----
  function shader(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  function program(vs, fs) {
    const p = gl.createProgram();
    gl.attachShader(p, shader(gl.VERTEX_SHADER, vs)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    return p;
  }
  function buffer(data, target = gl.ARRAY_BUFFER, usage = gl.STATIC_DRAW) {
    const b = gl.createBuffer();
    gl.bindBuffer(target, b); gl.bufferData(target, data, usage);
    return b;
  }
  function rampTexture(stops) {
    const px = new Uint8Array(256 * 4);
    for (let i = 0; i < 256; i++) {
      const t = i / 255;
      let k = 0;
      while (k < stops.length - 2 && t > stops[k + 1][0]) k++;
      const [t0, c0] = stops[k], [t1, c1] = stops[k + 1], f = (t - t0) / (t1 - t0);
      for (let j = 0; j < 3; j++) px[i * 4 + j] = Math.round(c0[j] + (c1[j] - c0[j]) * f);
      px[i * 4 + 3] = 255;
    }
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  // ---- shaders ----
  // a scalar per vertex at two neighbouring solved angles (a, b), mixed by u_mix
  const WING_VS = `
    attribute vec3 a_pos; attribute vec3 a_nrm; attribute float a_va; attribute float a_vb;
    uniform mat4 u_mvp; uniform float u_mix;
    varying vec3 v_nrm; varying float v_s; varying vec3 v_pos;
    void main(){ v_nrm = a_nrm; v_pos = a_pos; v_s = mix(a_va, a_vb, u_mix); gl_Position = u_mvp * vec4(a_pos, 1.0); }`;
  const WING_FS = `
    precision mediump float;
    uniform sampler2D u_ramp; uniform vec3 u_light; uniform vec3 u_eye;
    varying vec3 v_nrm; varying float v_s; varying vec3 v_pos;
    void main(){
      vec3 n = normalize(v_nrm);
      vec3 v = normalize(u_eye - v_pos);
      if (dot(n, v) < 0.0) n = -n;                          // light both sides of thin surfaces
      float diff = max(dot(n, u_light), 0.0);
      float spec = pow(max(dot(reflect(-u_light, n), v), 0.0), 32.0) * 0.18;
      vec3 c = texture2D(u_ramp, vec2(v_s, 0.5)).rgb;
      gl_FragColor = vec4(c * (0.5 + 0.55 * diff) + spec, 1.0);
    }`;
  const FIELD_VS = `
    attribute vec3 a_pos; attribute float a_va; attribute float a_vb;
    uniform mat4 u_mvp; uniform float u_mix;
    varying float v_s;
    void main(){ v_s = mix(a_va, a_vb, u_mix); gl_Position = u_mvp * vec4(a_pos, 1.0); }`;
  const FIELD_FS = `
    precision mediump float;
    uniform sampler2D u_ramp; uniform float u_umax, u_lo, u_hi, u_inf, u_dmin, u_def, u_fade;
    varying float v_s;
    void main(){
      float u = v_s * u_umax;
      vec3 c = texture2D(u_ramp, vec2(clamp((u - u_lo) / (u_hi - u_lo), 0.0, 1.0), 0.5)).rgb;
      float a = pow(clamp((u_inf - u - u_dmin) / u_def, 0.0, 1.0), 1.2) * 0.9 * u_fade;
      gl_FragColor = vec4(c, a);
    }`;

  const TAP_VS = `
    attribute vec3 a_pos; attribute vec3 a_col; uniform mat4 u_mvp; uniform float u_size; varying vec3 v_col;
    void main(){ v_col = a_col; gl_Position = u_mvp * vec4(a_pos, 1.0); gl_PointSize = u_size; }`;
  const TAP_FS = `
    precision mediump float; varying vec3 v_col;
    void main(){
      float r = length(gl_PointCoord - 0.5) * 2.0;
      if (r > 1.0) discard;
      gl_FragColor = vec4(r > 0.62 ? vec3(1.0) : v_col, 1.0);        // a white ring around each dot
    }`;

  const wingProg = program(WING_VS, WING_FS), fieldProg = program(FIELD_VS, FIELD_FS), tapProg = program(TAP_VS, TAP_FS);
  const cpRamp = rampTexture(CP_STOPS), uRamp = rampTexture(U_STOPS);

  // a mesh with one scalar per vertex per angle; the two current angles are re-uploaded when α crosses a solved angle
  function makeMesh(positions, indices, scalars, nVerts, normals) {
    const m = {
      nIdx: indices.length,
      pos: buffer(positions),
      nrm: normals ? buffer(normals) : null,
      idx: buffer(indices, gl.ELEMENT_ARRAY_BUFFER),
      va: buffer(new Uint8Array(nVerts), gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW),
      vb: buffer(new Uint8Array(nVerts), gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW),
      scalars, nVerts, loaded: -1,
    };
    m.load = (i) => {
      if (m.loaded === i) return;
      const j = Math.min(i + 1, nA - 1);
      gl.bindBuffer(gl.ARRAY_BUFFER, m.va); gl.bufferSubData(gl.ARRAY_BUFFER, 0, scalars.subarray(i * nVerts, (i + 1) * nVerts));
      gl.bindBuffer(gl.ARRAY_BUFFER, m.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, scalars.subarray(j * nVerts, (j + 1) * nVerts));
      m.loaded = i;
    };
    // bounds, for the camera target
    let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < positions.length; i += 3) for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k], positions[i + k]); hi[k] = Math.max(hi[k], positions[i + k]);
    }
    m.centre = lo.map((v, k) => (v + hi[k]) / 2);
    return m;
  }

  // unpacked once for every viewer on the page; the packed text is then dropped to free its memory
  if (!D.unpacked) {
    const unpack = (m, name) => {
      const arrays = [positions(m.positions), triangles(m.indices), scalars(m[name], m.nVerts), m.nVerts];
      if (m.normals) arrays.push(decode(m.normals, Int8Array));
      m.positions = m.indices = m.normals = m[name] = null;
      return arrays;
    };
    D.unpacked = { wing: unpack(D, "cp"), planes: D.slices.map((s) => unpack(s, "umag")) };
  }
  const wing = makeMesh(...D.unpacked.wing);
  const planes = D.unpacked.planes.map((p) => makeMesh(...p));

  // sorted by group, so the first n are always whole groups in TAP_ORDER (the story reveals them group by group)
  const tapList = D.taps ? D.taps.list.slice().sort((a, b) => TAP_ORDER.indexOf(a.group) - TAP_ORDER.indexOf(b.group)) : [];
  const taps = D.taps ? {
    n: tapList.length,
    pos: buffer(new Float32Array(tapList.flatMap((t) => t.p))),
    col: buffer(new Float32Array(tapList.flatMap((t) => TAP_COLOURS[t.group].map((c) => c / 255)))),
  } : null;

  function bindAttr(prog, name, buf, size, type, normalised) {
    const loc = gl.getAttribLocation(prog, name);
    if (loc < 0) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, type, normalised, 0, 0);
  }

  // ---- camera ----
  function perspective(fovy, aspect, near, far) {
    const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
  }
  function lookAt(eye, at, up) {
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const norm = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const z = norm(sub(eye, at)), x = norm(cross(up, z)), y = cross(z, x);
    return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1];
  }
  function mul(a, b) {   // column-major 4x4: a * b
    const r = new Array(16);
    for (let c = 0; c < 4; c++) for (let rI = 0; rI < 4; rI++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + rI] * b[c * 4 + k];
      r[c * 4 + rI] = s;
    }
    return r;
  }

  // ---- state ----
  const view = { ...START_VIEW };
  // the sweep starts on load even with reduced motion set (Freddie asked for it to start straight away; Pause stops it)
  let alpha = START_ALPHA, playing = !story, sweepDir = 1, showField = !story, fieldFade = story ? 0 : 1, showTaps = false;
  let target = null, tapShown = 0;          // story mode only
  let lastInput = -Infinity, visible = true, frameQueued = false, lastT = 0;

  function setAlpha(a, fromSlider) {
    alpha = Math.min(Math.max(a, D.alphas[0]), D.alphas[nA - 1]);
    if (slider && !fromSlider) slider.value = alpha.toFixed(1);
    if (readout) readout.textContent = alpha.toFixed(1).padStart(4, "\u2007") + "°";
  }
  function setPlaying(p) {
    playing = p;
    if (playBtn) { playBtn.setAttribute("aria-pressed", String(p)); playBtn.textContent = p ? "Pause" : "Play"; }
  }

  // ---- draw ----
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  }

  function draw() {
    resize();
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const c = wing.centre;
    const eye = [c[0] + view.dist * Math.cos(view.pitch) * Math.cos(view.yaw),
                 c[1] + view.dist * Math.cos(view.pitch) * Math.sin(view.yaw),
                 c[2] + view.dist * Math.sin(view.pitch)];
    const aspect = canvas.width / Math.max(canvas.height, 1);
    const mvp = mul(perspective(FOV, aspect, 0.05, 10), lookAt(eye, c, [0, 0, 1]));
    const light = (() => { const l = [-0.4, -0.5, 0.9], n = Math.hypot(...l); return l.map((x) => x / n); })();

    const pos = (alpha - D.alphas[0]) / (D.alphas[1] - D.alphas[0]);
    const i = Math.min(Math.floor(pos), nA - 2), mix = pos - i;

    // wing
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 2);   // push the skin back a little so taps on it win the depth test
    gl.useProgram(wingProg);
    wing.load(i);
    bindAttr(wingProg, "a_pos", wing.pos, 3, gl.FLOAT, false);
    bindAttr(wingProg, "a_nrm", wing.nrm, 3, gl.BYTE, true);
    bindAttr(wingProg, "a_va", wing.va, 1, gl.UNSIGNED_BYTE, true);
    bindAttr(wingProg, "a_vb", wing.vb, 1, gl.UNSIGNED_BYTE, true);
    gl.uniformMatrix4fv(gl.getUniformLocation(wingProg, "u_mvp"), false, mvp);
    gl.uniform1f(gl.getUniformLocation(wingProg, "u_mix"), mix);
    gl.uniform3fv(gl.getUniformLocation(wingProg, "u_light"), light);
    gl.uniform3fv(gl.getUniformLocation(wingProg, "u_eye"), eye);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, cpRamp);
    gl.uniform1i(gl.getUniformLocation(wingProg, "u_ramp"), 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, wing.idx);
    gl.drawElements(gl.TRIANGLES, wing.nIdx, gl.UNSIGNED_SHORT, 0);
    gl.disableVertexAttribArray(gl.getAttribLocation(wingProg, "a_nrm"));
    gl.disable(gl.POLYGON_OFFSET_FILL);

    // taps: dots on the skin, hidden where the wing is in front
    const nTaps = showTaps ? taps.n : Math.round(tapShown);
    if (taps && nTaps > 0) {
      gl.useProgram(tapProg);
      bindAttr(tapProg, "a_pos", taps.pos, 3, gl.FLOAT, false);
      bindAttr(tapProg, "a_col", taps.col, 3, gl.FLOAT, false);
      gl.uniformMatrix4fv(gl.getUniformLocation(tapProg, "u_mvp"), false, mvp);
      gl.uniform1f(gl.getUniformLocation(tapProg, "u_size"), 9 * Math.min(window.devicePixelRatio || 1, 2));
      gl.drawArrays(gl.POINTS, 0, nTaps);
      gl.disableVertexAttribArray(gl.getAttribLocation(tapProg, "a_col"));
    }

    // planes: see-through, far one first, no depth writes so they never hide each other
    if (fieldFade > 0.01) {
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      gl.useProgram(fieldProg);
      gl.uniformMatrix4fv(gl.getUniformLocation(fieldProg, "u_mvp"), false, mvp);
      gl.uniform1f(gl.getUniformLocation(fieldProg, "u_mix"), mix);
      gl.uniform1f(gl.getUniformLocation(fieldProg, "u_umax"), D.uMax);
      gl.uniform1f(gl.getUniformLocation(fieldProg, "u_lo"), FIELD_LO);
      gl.uniform1f(gl.getUniformLocation(fieldProg, "u_hi"), FIELD_HI);
      gl.uniform1f(gl.getUniformLocation(fieldProg, "u_inf"), D.uInf);
      gl.uniform1f(gl.getUniformLocation(fieldProg, "u_dmin"), DEFICIT_MIN);
      gl.uniform1f(gl.getUniformLocation(fieldProg, "u_def"), DEFICIT_SCALE);
      gl.uniform1f(gl.getUniformLocation(fieldProg, "u_fade"), fieldFade);
      gl.bindTexture(gl.TEXTURE_2D, uRamp);
      gl.uniform1i(gl.getUniformLocation(fieldProg, "u_ramp"), 0);
      const order = planes.slice().sort((a, b) =>
        Math.hypot(...b.centre.map((v, k) => v - eye[k])) - Math.hypot(...a.centre.map((v, k) => v - eye[k])));
      for (const p of order) {
        p.load(i);
        bindAttr(fieldProg, "a_pos", p.pos, 3, gl.FLOAT, false);
        bindAttr(fieldProg, "a_va", p.va, 1, gl.UNSIGNED_BYTE, true);
        bindAttr(fieldProg, "a_vb", p.vb, 1, gl.UNSIGNED_BYTE, true);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, p.idx);
        gl.drawElements(gl.TRIANGLES, p.nIdx, gl.UNSIGNED_SHORT, 0);
      }
    }
  }

  // ---- loop: runs only while something moves and the canvas is on screen ----
  function frame() {
    frameQueued = false;
    const t = performance.now();           // same clock as lastInput
    if (!lastT) lastT = t;
    const dt = Math.min((t - lastT) / 1000, 0.1);
    lastT = t;
    let moving = false;
    if (playing && t - lastInput > RESUME_AFTER_MS) {
      let a = alpha + sweepDir * SWEEP_DEG_PER_S * dt;
      if (a >= D.alphas[nA - 1]) { a = D.alphas[nA - 1]; sweepDir = -1; }
      if (a <= D.alphas[0]) { a = D.alphas[0]; sweepDir = 1; }
      setAlpha(a);
      moving = true;
    }
    if (target) moving = easeToTarget(dt) || moving;
    const fieldTo = showField ? 1 : 0;
    if (Math.abs(fieldFade - fieldTo) > 0.005) { fieldFade += (fieldTo - fieldFade) * Math.min(dt * 8, 1); moving = true; }
    try { draw(); }
    finally { if ((moving || playing) && visible) queue(); }   // an error in one frame must not stop the loop
  }
  // story mode: ease the camera, α and the tap count towards the step's state; true while still moving
  function easeToTarget(dt) {
    const k = 1 - Math.exp(-EASE_PER_S * dt);
    let still = true;
    const step = (cur, to, eps) => { const d = to - cur; if (Math.abs(d) < eps) return to; still = false; return cur + d * k; };
    if (target.view && !drag) {
      let dy = target.view.yaw - view.yaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));              // turn the short way round
      view.yaw = step(view.yaw, view.yaw + dy, 0.002);
      view.pitch = step(view.pitch, target.view.pitch, 0.002);
      view.dist = step(view.dist, target.view.dist, 0.002);
    }
    if (target.alpha != null) setAlpha(step(alpha, target.alpha, 0.02));
    if (target.taps != null) tapShown = step(tapShown, target.taps, 0.3);
    return !still;
  }
  function go(t) {
    target = { ...target, ...t };
    if (t.field != null) showField = !!t.field;
    redraw();
  }

  function queue() {
    if (!frameQueued) { frameQueued = true; requestAnimationFrame(frame); }
  }
  // restart the clock only when the loop was idle: resetting it on every call (a scroll fires many) would make each
  // frame's dt zero, and the story's easing would never get anywhere
  const redraw = () => { if (!frameQueued) lastT = 0; queue(); };

  // ---- input ----
  let drag = null;
  canvas.addEventListener("pointerdown", (e) => {
    drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add("dragging");
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const s = 4 / Math.max(canvas.clientWidth, 400);
    view.yaw -= (e.clientX - drag.x) * s;
    if (e.pointerType === "mouse") view.pitch = Math.min(1.4, Math.max(-1.4, view.pitch + (e.clientY - drag.y) * s));
    drag.x = e.clientX; drag.y = e.clientY;
    redraw();                              // rotating leaves the α sweep running; only the slider holds it
  });
  const endDrag = () => { drag = null; canvas.classList.remove("dragging"); };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);
  canvas.addEventListener("dblclick", () => { Object.assign(view, START_VIEW); redraw(); });

  if (slider) slider.addEventListener("input", () => { setAlpha(parseFloat(slider.value), true); lastInput = performance.now(); redraw(); });
  if (playBtn) playBtn.addEventListener("click", () => { setPlaying(!playing); lastInput = -Infinity; redraw(); });
  if (fieldBox) fieldBox.addEventListener("change", () => { showField = fieldBox.checked; redraw(); });
  if (tapsBox) { showTaps = tapsBox.checked; tapsBox.addEventListener("change", () => { showTaps = tapsBox.checked; redraw(); }); }
  window.addEventListener("resize", redraw);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) redraw(); }).observe(canvas);

  setAlpha(START_ALPHA);
  setPlaying(playing);
  redraw();
  window.addEventListener("load", redraw);        // again once layout has settled
  window.addEventListener("pageshow", redraw);
  canvas.wing = { go, alpha: () => alpha, setAlpha: (a) => { setAlpha(a); if (target) target.alpha = a; redraw(); } };
}

  document.querySelectorAll("canvas[data-wing]").forEach((c) => {
    try { initWing(c); } catch (e) { console.error(e); }      // one viewer failing must not stop the others
  });
})();
