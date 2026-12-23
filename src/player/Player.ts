import type { Controls } from './Controls';
import type { Grid } from '../world/Grid';
import type { HideSpot } from '../world/Rooms';
import { clamp, lerp } from '../util';

export const PLAYER_R = 0.3;
const WALK = 2.5, RUN = 4.9, CROUCH = 1.25;
const EYE = 1.62, EYE_CROUCH = 0.95;

/** プレイヤー（主人公）の位置・向き・移動 */
export class Player {
  x = 0;
  z = 0;
  yaw = 0; // 左右の向き（ラジアン）
  pitch = 0; // 上下の向き
  vx = 0;
  vz = 0;
  crouching = false;
  eye = EYE;
  hidden: HideSpot | null = null;
  private hideYaw = 0;
  /** 歩いた距離（足音と画面の揺れ用） */
  private stride = 0;
  bob = 0;
  lean = 0;
  speed = 0;
  running = false;
  /** 一歩ごとに呼ばれる。loud = 音の大きさ(0〜1) */
  onStep: (loud: number) => void = () => {};

  place(x: number, z: number, yaw: number) {
    this.x = x; this.z = z; this.yaw = yaw; this.pitch = 0;
    this.vx = this.vz = 0;
    this.hidden = null;
  }

  get dirX() { return -Math.sin(this.yaw); }
  get dirZ() { return -Math.cos(this.yaw); }

  hide(h: HideSpot) {
    this.hidden = h;
    this.hideYaw = Math.atan2(-h.fx, -h.fz);
    this.yaw = this.hideYaw;
    this.pitch = 0;
    this.vx = this.vz = 0;
    this.speed = 0;
  }
  unhide(grid: Grid) {
    const h = this.hidden;
    if (!h) return;
    this.hidden = null;
    [this.x, this.z] = grid.resolve(h.x + h.fx * 0.75, h.z + h.fz * 0.75, PLAYER_R);
  }

  update(dt: number, c: Controls, grid: Grid) {
    // 視点
    this.yaw -= c.lookDX;
    this.pitch = clamp(this.pitch - c.lookDY, -1.45, 1.45);
    c.lookDX = c.lookDY = 0;

    if (this.hidden) {
      // 隠れている間は少しだけ見回せる
      let d = this.yaw - this.hideYaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.yaw = this.hideYaw + clamp(d, -0.6, 0.6);
      this.pitch = clamp(this.pitch, -0.4, 0.4);
      this.eye = lerp(this.eye, 1.5, Math.min(1, dt * 8));
      this.speed = 0;
      this.bob *= 0.8;
      return;
    }

    if (c.consume('crouch')) this.crouching = !this.crouching;
    const moving = Math.abs(c.moveX) + Math.abs(c.moveY) > 0.05;
    this.running = c.run && !this.crouching && c.moveY > 0.3;
    const max = this.crouching ? CROUCH : this.running ? RUN : WALK;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    // 前 = (-sin, -cos)、右 = (cos, -sin)
    const tx = (-sin * c.moveY + cos * c.moveX) * max;
    const tz = (-cos * c.moveY - sin * c.moveX) * max;
    const k = Math.min(1, dt * (moving ? 9 : 12));
    this.vx = lerp(this.vx, tx, k);
    this.vz = lerp(this.vz, tz, k);

    const ox = this.x, oz = this.z;
    // 速くてもすり抜けないよう、細かく分けて動かす
    const dist = Math.hypot(this.vx, this.vz) * dt;
    const steps = Math.max(1, Math.ceil(dist / 0.12));
    for (let i = 0; i < steps; i++) {
      const nx = this.x + (this.vx * dt) / steps, nz = this.z + (this.vz * dt) / steps;
      [this.x, this.z] = grid.resolve(nx, nz, PLAYER_R);
    }
    // 万一、壁の外へ出たら戻す（床から落ちない保証）
    if (grid.regionAt(this.x, this.z) === null) { this.x = ox; this.z = oz; }
    const moved = Math.hypot(this.x - ox, this.z - oz);
    this.speed = moved / Math.max(dt, 1e-4);

    // 足音と画面の揺れ
    this.stride += moved;
    const stepLen = this.crouching ? 0.55 : this.running ? 1.05 : 0.78;
    if (this.stride > stepLen) {
      this.stride = 0;
      this.onStep(this.crouching ? 0.12 : this.running ? 1 : 0.45);
    }
    const phase = (this.stride / stepLen) * Math.PI;
    const amp = this.speed > 0.3 ? (this.running ? 0.055 : this.crouching ? 0.02 : 0.032) : 0;
    this.bob = lerp(this.bob, -Math.sin(phase) * amp, Math.min(1, dt * 14));
    this.lean = lerp(this.lean, -c.moveX * 0.012 * (this.speed > 0.3 ? 1 : 0), Math.min(1, dt * 6));
    this.eye = lerp(this.eye, this.crouching ? EYE_CROUCH : EYE, Math.min(1, dt * 9));
  }
}
