import * as THREE from 'three';
import { clamp } from '../util';

/** 懐中電灯。手動ON/OFF・バッテリー管理・敵が近いときのチラつき */
export class Flashlight {
  light: THREE.SpotLight;
  spill: THREE.PointLight;
  on = false;
  /** 残量 0〜100 */
  battery = 100;
  spares = 1;
  private glitchT = 0;
  private t = 0;
  /** 電池切れで自動交換するときの通知 */
  onAutoReload: () => void = () => {};
  onDead: () => void = () => {};
  private deadNotified = false;
  private target = new THREE.Object3D();
  private dust: THREE.Points;

  constructor(camera: THREE.Camera) {
    this.light = new THREE.SpotLight(0xfff0d8, 0, 34, 0.6, 0.8, 0.42);
    // 壁からの照り返しを表す弱い光（手元がわずかに見える）
    this.spill = new THREE.PointLight(0xd8d0c0, 0, 6.5, 1.3);
    this.spill.position.set(0, -0.1, -0.3);
    camera.add(this.spill);
    this.light.position.set(0.2, -0.2, 0.05);
    this.target.position.set(0, -0.02, -6);
    camera.add(this.light);
    camera.add(this.target);
    this.light.target = this.target;
    // 影：懐中電灯の光で物の影が壁に伸びる（高画質モードのみ）
    this.light.castShadow = true;
    this.light.shadow.mapSize.set(1024, 1024);
    this.light.shadow.camera.near = 0.25;
    this.light.shadow.camera.far = 30;
    this.light.shadow.bias = -0.0012;
    this.light.shadow.normalBias = 0.03;
    this.light.map = cookie();
    this.dust = makeDust();
    camera.add(this.dust);
  }

  setShadows(on: boolean) {
    this.light.castShadow = on;
  }

  toggle(): boolean {
    this.on = !this.on;
    return this.on;
  }

  reload(): boolean {
    if (this.spares <= 0 || this.battery > 90) return false;
    this.spares--;
    this.battery = 100;
    this.deadNotified = false;
    return true;
  }

  glitch(sec: number) {
    this.glitchT = Math.max(this.glitchT, sec);
  }

  update(dt: number, sway: number) {
    this.t += dt;
    if (this.glitchT > 0) this.glitchT -= dt;
    if (this.on && this.battery > 0) {
      this.battery = Math.max(0, this.battery - (100 / 540) * dt); // 約9分で1本
      if (this.battery <= 0) {
        if (this.spares > 0) {
          this.reload();
          this.onAutoReload();
        } else if (!this.deadNotified) {
          this.deadNotified = true;
          this.onDead();
        }
      }
    }
    let v = 0;
    if (this.on) {
      // 電池が切れても、ごく弱い光は残す（完全な詰み防止）
      v = this.battery > 0 ? clamp(0.55 + this.battery / 40, 0.55, 1) : 0.07;
      if (this.battery > 0 && this.battery < 12 && Math.sin(this.t * 23) * Math.sin(this.t * 7.1) > 0.5) v *= 0.4;
      if (this.glitchT > 0) v *= Math.sin(this.t * 61) * Math.sin(this.t * 29) > 0 ? 0.08 : 0.9;
    }
    this.light.intensity = v * 6.2;
    this.spill.intensity = v * 0.4;
    // 光の中を漂うほこり
    const dm = this.dust.material as THREE.PointsMaterial;
    dm.opacity = v * 0.22;
    this.dust.visible = v > 0.05;
    this.dust.rotation.z = this.t * 0.011;
    this.dust.position.y = Math.sin(this.t * 0.13) * 0.05;
    // 手ブレ
    this.target.position.x = Math.sin(this.t * 1.3) * 0.05 + sway * 2;
    this.target.position.y = -0.02 + Math.cos(this.t * 1.7) * 0.04;
  }
}

/** 懐中電灯の光の模様（中心が明るく、同心円状のむらがある） */
function cookie(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, 256, 256);
  const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, '#ffffff');
  gr.addColorStop(0.16, '#f4f0e6');
  gr.addColorStop(0.22, '#bdb8ae');
  gr.addColorStop(0.3, '#d6d1c6');
  gr.addColorStop(0.5, '#8d8980');
  gr.addColorStop(0.56, '#a29d93');
  gr.addColorStop(0.8, '#55524c');
  gr.addColorStop(0.97, '#1c1b19');
  gr.addColorStop(1, '#000000');
  g.fillStyle = gr;
  g.fillRect(0, 0, 256, 256);
  // 反射鏡の傷・フィラメントの影
  g.globalAlpha = 0.035;
  g.strokeStyle = '#000';
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + Math.sin(i * 7.3) * 0.1;
    g.lineWidth = 1 + (i % 3);
    g.beginPath();
    g.moveTo(128 + Math.cos(a) * 30, 128 + Math.sin(a) * 30);
    g.lineTo(128 + Math.cos(a) * 126, 128 + Math.sin(a) * 126);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeDust(): THREE.Points {
  const n = 130;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const z = -0.9 - Math.random() * 5.5;
    const r = Math.sqrt(Math.random()) * (-z) * 0.5;
    const a = Math.random() * Math.PI * 2;
    pos[i * 3] = Math.cos(a) * r + 0.1;
    pos[i * 3 + 1] = Math.sin(a) * r - 0.1;
    pos[i * 3 + 2] = z;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const dc = document.createElement('canvas');
  dc.width = dc.height = 32;
  const dg = dc.getContext('2d')!;
  const gr = dg.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  dg.fillStyle = gr;
  dg.fillRect(0, 0, 32, 32);
  const m = new THREE.PointsMaterial({ color: 0x9c9484, size: 0.009, map: new THREE.CanvasTexture(dc), transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const p = new THREE.Points(g, m);
  p.frustumCulled = false;
  return p;
}
