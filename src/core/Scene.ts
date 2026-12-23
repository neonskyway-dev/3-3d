import * as THREE from 'three';
import { isTouch } from '../util';
import { PostFX } from './PostFX';

/** 描画の土台。レンダラー（絵を描く係）・シーン（3D空間）・霧・映像効果をまとめる */
export class SceneManager {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  post: PostFX;
  /** 高画質モード（影・光のにじみ）。スマホや動作が重い環境では自動で切れる */
  high = !isTouch;
  /** 影の入・切が変わったときに呼ばれる */
  onQuality: (high: boolean) => void = () => {};
  private maxRatio: number;
  private ratio: number;
  private frames = 0;
  private acc = 0;
  private slow = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.maxRatio = Math.min(window.devicePixelRatio || 1, isTouch ? 1.5 : 1.75);
    this.ratio = this.maxRatio;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = this.high;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene.background = new THREE.Color(0x010203);
    this.scene.fog = new THREE.FogExp2(0x020304, 0.05);
    this.camera = new THREE.PerspectiveCamera(72, 1, 0.06, 70);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);
    this.post = new PostFX(this.renderer, this.scene, this.camera, this.high);
    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 200));
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.post.resize(w, h, this.ratio);
    this.camera.aspect = w / h;
    // 縦持ちのときは視野を広げて見やすくする
    this.camera.fov = w < h ? 86 : 72;
    this.camera.updateProjectionMatrix();
  }

  setHigh(on: boolean) {
    if (this.high === on) return;
    this.high = on;
    this.renderer.shadowMap.enabled = on;
    this.post.setBloom(on);
    this.onQuality(on);
  }

  /** 動きが重いときは解像度を自動で下げ、それでも重ければ影と光のにじみを切る（性能優先） */
  adapt(dt: number) {
    this.frames++;
    this.acc += dt;
    if (this.acc < 2) return;
    const fps = this.frames / this.acc;
    this.frames = 0;
    this.acc = 0;
    if (fps < 34 && this.ratio > 0.7) this.ratio = Math.max(0.7, this.ratio - 0.2);
    else if (fps < 30 && this.high && ++this.slow >= 2) { this.setHigh(false); return; }
    else if (fps > 56 && this.ratio < this.maxRatio) this.ratio = Math.min(this.maxRatio, this.ratio + 0.1);
    else return;
    this.renderer.setPixelRatio(this.ratio);
    this.resize();
  }

  render(dt = 0.016) {
    this.post.render(dt);
  }
}
