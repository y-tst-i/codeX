import { VERT, VERT_QUAD, fxSource, genSource, trSource } from "./glsl";

export interface Target { tex: WebGLTexture; fbo: WebGLFramebuffer; w: number; h: number; float: boolean }
type U = number | number[] | WebGLTexture | { int: number };

/** WebGL2 の薄い包み。シェーダーの用意・描く先の使い回し・合成だけを受け持つ */
export class GL {
  readonly gl: WebGL2RenderingContext;
  private progs = new Map<string, { p: WebGLProgram; loc: Map<string, WebGLUniformLocation | null> }>();
  private pool: Target[] = [];
  private canvasTex = new Map<string, { tex: WebGLTexture; w: number; h: number }>();
  private vao: WebGLVertexArrayObject;
  floatOk: boolean;
  time = 0; seed = 1;

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("このブラウザは WebGL2 に対応していません。最新の Chrome か Edge を使ってください。");
    this.gl = gl;
    this.floatOk = !!gl.getExtension("EXT_color_buffer_float") || !!gl.getExtension("EXT_color_buffer_half_float");
    gl.getExtension("OES_texture_float_linear");
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    gl.disable(gl.DEPTH_TEST);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  }

  private prog(key: string): { p: WebGLProgram; loc: Map<string, WebGLUniformLocation | null> } {
    let e = this.progs.get(key);
    if (e) return e;
    const gl = this.gl;
    const [kind, name] = key.split(":") as [string, string];
    const vs = kind === "quad" ? VERT_QUAD : VERT;
    const fs = kind === "gen" ? genSource(name) : kind === "tr" ? trSource(name) : fxSource(name);
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(`シェーダー ${key}: ${gl.getShaderInfoLog(s)}`);
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`シェーダー ${key}: ${gl.getProgramInfoLog(p)}`);
    e = { p, loc: new Map() };
    this.progs.set(key, e);
    return e;
  }
  /** すべてのシェーダーが通るかを確かめる（テスト用） */
  compileAll(keys: string[]): void { for (const k of keys) this.prog(k); }

  target(w: number, h: number, float = false): Target {
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    const i = this.pool.findIndex((x) => x.w === w && x.h === h && x.float === float);
    const gl = this.gl;
    let r: Target;
    if (i >= 0) r = this.pool.splice(i, 1)[0]!;
    else {
      const tex = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      if (float && this.floatOk) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      this.params();
      const fbo = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      r = { tex, fbo, w, h, float };
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, r.fbo);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    return r;
  }
  free(...t: (Target | null | undefined)[]): void {
    for (const x of t) if (x && !this.pool.includes(x)) this.pool.push(x);
    while (this.pool.length > 14) { const x = this.pool.shift()!; this.gl.deleteTexture(x.tex); this.gl.deleteFramebuffer(x.fbo); }
  }
  private params(): void {
    const gl = this.gl;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  private aniso: { e: EXT_texture_filter_anisotropic; n: number } | null | undefined;
  /** 斜めの板が遠くでざらつかないように、縮めた絵を用意する。戻す時は off */
  mip(tex: WebGLTexture, on: boolean): void {
    const gl = this.gl; if (this.aniso === undefined) { const e = gl.getExtension("EXT_texture_filter_anisotropic"); this.aniso = e ? { e, n: Math.min(8, gl.getParameter(e.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number) } : null; }
    gl.bindTexture(gl.TEXTURE_2D, tex); if (on) gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, on ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); if (this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.e.TEXTURE_MAX_ANISOTROPY_EXT, on ? this.aniso.n : 1);
  }
  upload(key: string, src: HTMLCanvasElement, mip = false): WebGLTexture {
    const gl = this.gl;
    let e = this.canvasTex.get(key);
    if (!e) { e = { tex: gl.createTexture()!, w: 0, h: 0 }; this.canvasTex.set(key, e); gl.bindTexture(gl.TEXTURE_2D, e.tex); this.params(); }
    gl.bindTexture(gl.TEXTURE_2D, e.tex);
    if (e.w === src.width && e.h === src.height) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, src);
    else { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src); e.w = src.width; e.h = src.height; }
    if (mip) this.mip(e.tex, true);
    return e.tex;
  }

  private held = new Map<object, { tex: WebGLTexture; px: number }>(); private heldPx = 0;
  /** 中身が変わらない絵を GPU に置いたままにする。key が同じ間は送り直さない */
  keep(key: object, src: () => HTMLCanvasElement | null, fresh = false): { tex: WebGLTexture; w: number; h: number } | null {
    const gl = this.gl; let e = this.held.get(key) as { tex: WebGLTexture; px: number; w: number; h: number } | undefined;
    if (e && !fresh) { this.held.delete(key); this.held.set(key, e); return e; }
    const c = src(); if (!c) return null; if (!e) { e = { tex: gl.createTexture()!, px: 0, w: 0, h: 0 }; gl.bindTexture(gl.TEXTURE_2D, e.tex); this.params(); } else { this.held.delete(key); gl.bindTexture(gl.TEXTURE_2D, e.tex); }
    if (e.w === c.width && e.h === c.height) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, c); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c);
    this.heldPx += c.width * c.height - e.px; e.px = c.width * c.height; e.w = c.width; e.h = c.height; this.mip(e.tex, true); this.held.set(key, e);
    while (this.heldPx > 7e7 && this.held.size > 1) { const [k, v] = this.held.entries().next().value!; this.held.delete(k); this.heldPx -= v.px; gl.deleteTexture(v.tex); } return e;
  }

  /** mix: "over"=上に重ねる "add"=足す "none"=上書き */
  draw(key: string, dst: Target | null, u: Record<string, U>, mix: "none" | "over" | "add" = "none", quad = false): void {
    const gl = this.gl, { p, loc } = this.prog(key);
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.fbo : null);
    const W = dst ? dst.w : this.canvas.width, H = dst ? dst.h : this.canvas.height;
    gl.viewport(0, 0, W, H);
    gl.useProgram(p);
    if (mix === "none") gl.disable(gl.BLEND);
    else { gl.enable(gl.BLEND); if (mix === "over") gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); else gl.blendFunc(gl.ONE, gl.ONE); }
    const L = (n: string) => { let x = loc.get(n); if (x === undefined) loc.set(n, (x = gl.getUniformLocation(p, n))); return x; };
    gl.uniform2f(L("res"), W, H); gl.uniform1f(L("t"), this.time); gl.uniform1f(L("seed"), this.seed); gl.uniform2f(L("px"), 1 / W, 1 / H);
    let unit = 0;
    for (const n in u) {
      const v = u[n]!, l = L(n);
      if (!l) continue;
      if (typeof v === "number") gl.uniform1f(l, v);
      else if (Array.isArray(v)) { if (v.length === 2) gl.uniform2fv(l, v); else if (v.length === 3) gl.uniform3fv(l, v); else if (v.length === 4) gl.uniform4fv(l, v); else gl.uniformMatrix4fv(l, false, v); }
      else if ("int" in v && typeof (v as { int: number }).int === "number") gl.uniform1i(l, (v as { int: number }).int);
      else { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v as WebGLTexture); gl.uniform1i(l, unit++); }
    }
    gl.drawArrays(quad ? gl.TRIANGLE_STRIP : gl.TRIANGLES, 0, quad ? 4 : 3);
    gl.activeTexture(gl.TEXTURE0);
  }
  dispose(): void {
    for (const x of this.pool) { this.gl.deleteTexture(x.tex); this.gl.deleteFramebuffer(x.fbo); }
    this.pool = [];
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
