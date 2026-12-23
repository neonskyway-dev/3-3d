import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

// 画面全体にかける映像効果（ポストプロセス）。
// 光のにじみ・フィルムの粒子・周辺の暗さ・色ずれを足して、ビデオ映像のような質感にする。

const FilmShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uFear: { value: 0 },
    uGrain: { value: 0.04 },
    uAspect: { value: 1 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime, uFear, uGrain, uAspect;
    varying vec2 vUv;
    float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    void main() {
      vec2 c = vUv - 0.5;
      float r2 = dot(c, c);
      // レンズのわずかな歪み
      vec2 uv = 0.5 + c * (1.0 + r2 * 0.045);
      // 色ずれ（恐怖が強いほど大きい）
      vec2 off = c * (0.0022 + uFear * 0.007) * (0.4 + r2 * 3.0);
      // 恐怖時：映像が横にぶれる
      float tear = step(0.985 - uFear * 0.05, hash(vec2(floor(uv.y * 90.0), floor(uTime * 24.0)))) * uFear;
      uv.x += tear * 0.012 * (hash(vec2(uTime, uv.y)) - 0.5);
      vec3 col;
      col.r = texture2D(tDiffuse, uv + off).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - off).b;
      // 色調：わずかに彩度を落とし、暗部を青緑に寄せる
      float l = dot(col, vec3(0.3, 0.59, 0.11));
      col = mix(vec3(l), col, 0.86 - uFear * 0.3);
      col *= vec3(0.97, 1.0, 0.98);
      col += vec3(0.0, 0.004, 0.007) * (1.0 - l);
      // 周辺減光
      vec2 v = c * vec2(1.0, 1.0 / max(uAspect, 1.0) * 1.25);
      float vig = smoothstep(0.82, 0.22, length(v) * (1.0 + uFear * 0.25 * (0.8 + 0.2 * sin(uTime * 7.0))));
      col *= mix(0.22, 1.0, vig);
      // フィルムの粒子（暗い所ほど目立つ）
      float g = hash(uv * vec2(1920.0, 1080.0) + fract(uTime) * 61.0) - 0.5;
      col += g * (uGrain + uFear * 0.05) * (1.15 - l * 0.7);
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }`,
};

export class PostFX {
  composer: EffectComposer;
  private film: ShaderPass;
  private bloom: UnrealBloomPass | null = null;
  fear = 0;

  constructor(private renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, high: boolean) {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: high ? 4 : 0 });
    this.composer = new EffectComposer(renderer, rt);
    this.composer.addPass(new RenderPass(scene, camera));
    if (high) {
      this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.32, 0.55, 0.92);
      this.composer.addPass(this.bloom);
    }
    this.composer.addPass(new OutputPass());
    this.film = new ShaderPass(FilmShader);
    this.composer.addPass(this.film);
  }

  setBloom(on: boolean) {
    if (this.bloom) this.bloom.enabled = on;
  }

  resize(w: number, h: number, ratio: number) {
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(w, h);
    this.film.uniforms.uAspect.value = w / h;
  }

  render(dt: number) {
    const u = this.film.uniforms;
    u.uTime.value = (u.uTime.value + dt) % 1000;
    u.uFear.value += (this.fear - u.uFear.value) * Math.min(1, dt * 4);
    this.composer.render(dt);
  }
}
