import * as THREE from 'three';
import type { Floor, Fixture } from './Floor';

// 天井の蛍光灯の管理。
// 本物の光源（PointLight）は重いので数個だけ用意し、
// プレイヤーに近い「点いている蛍光灯」へ使い回す。

export class Lighting {
  private pool: THREE.PointLight[] = [];
  private assign: (Fixture | null)[] = [];
  private timer = 0;
  private time = 0;
  /** 停電の残り秒数 */
  blackoutT = 0;
  /** 敵が近いときの乱れ（0〜1） */
  disturb = 0;
  /** 地下の電源復旧などで全灯を強制的に点ける階 */
  powered = new Set<number>();
  hemi: THREE.HemisphereLight;

  constructor(scene: THREE.Scene, count: number) {
    this.hemi = new THREE.HemisphereLight(0x39414f, 0x0c0a08, 0.5);
    scene.add(this.hemi);
    for (let i = 0; i < count; i++) {
      const l = new THREE.PointLight(0xcfe0d2, 0, 11, 1.6);
      l.position.set(0, 2.6, 0);
      scene.add(l);
      this.pool.push(l);
      this.assign.push(null);
    }
  }

  blackout(sec: number) {
    this.blackoutT = Math.max(this.blackoutT, sec);
  }

  private levelOf(f: Fixture, floor: Floor, t: number): number {
    let mode = f.mode;
    if (this.powered.has(floor.def.id) && mode === 'off' && f.seed % 3 < 1.6) mode = f.seed % 2 < 1 ? 'on' : 'flicker';
    if (mode === 'off') return 0;
    if (this.blackoutT > 0) return 0;
    let v = 1;
    if (mode === 'flicker') {
      const a = Math.sin(t * 13 + f.seed * 7) * Math.sin(t * 5.3 + f.seed * 3) * Math.sin(t * 1.7 + f.seed);
      v = a > 0.25 ? 0.05 : a > 0.1 ? 0.5 : 1;
      if (Math.sin(t * 0.31 + f.seed * 2) > 0.8) v = 0;
    } else {
      v = 0.82 + Math.sin(t * 47 + f.seed) * 0.05;
    }
    if (this.disturb > 0.05) {
      const n = Math.sin(t * 31 + f.seed * 11) * Math.sin(t * 17.7 + f.seed * 5);
      if (n > 0.3 - this.disturb * 0.6) v *= 0.1;
    }
    return v;
  }

  update(dt: number, floor: Floor | null, px: number, pz: number) {
    this.time += dt;
    if (this.blackoutT > 0) this.blackoutT -= dt;
    if (!floor) return;
    const t = this.time;
    for (const f of floor.fixtures) {
      const dx = f.x - px, dz = f.z - pz;
      if (dx * dx + dz * dz > 900) continue;
      const v = this.levelOf(f, floor, t);
      if (v !== f.level && f.mesh) {
        f.level = v;
        (f.mesh.material as THREE.MeshBasicMaterial).color.setRGB(0.05 + v * 0.85, 0.055 + v * 0.95, 0.05 + v * 0.86);
      }
    }
    // 光源の割り当て（0.4秒ごと）
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = 0.4;
      const lit = floor.fixtures
        .filter((f) => f.mode !== 'off' || this.powered.has(floor.def.id))
        .map((f) => ({ f, d: (f.x - px) ** 2 + (f.z - pz) ** 2 }))
        .sort((a, b) => a.d - b.d);
      for (let i = 0; i < this.pool.length; i++) {
        const f = lit[i]?.f ?? null;
        this.assign[i] = f && lit[i].d < 500 ? f : null;
        if (this.assign[i]) this.pool[i].position.set(f!.x, 2.55, f!.z);
      }
    }
    for (let i = 0; i < this.pool.length; i++) {
      const f = this.assign[i];
      this.pool[i].intensity = f ? f.level * 7.5 : 0;
    }
  }
}
