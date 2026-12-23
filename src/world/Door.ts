import * as THREE from 'three';
import type { LockDef } from './FloorData';
import type { Collider } from './Grid';

/** 引き戸（日本の病院でよく使われる横にすべるドア） */
export class Door {
  open = false;
  locked = false;
  /** 一度でも調べて「鍵がかかっている」と分かったか（マップ表示用） */
  known = false;
  private t = 0; // 0=閉 1=開
  mesh: THREE.Mesh;

  constructor(
    public id: string,
    public x: number,
    public z: number,
    /** 壁が伸びている方向。'x' なら東西に伸びる壁 */
    public axis: 'x' | 'z',
    private slide: number,
    public lock: LockDef | null,
    public roomCh: string,
    public roomName: string,
    public collider: Collider,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    /** 部屋側の向き（ドアから部屋の中への単位ベクトル） */
    public inX: number,
    public inZ: number
  ) {
    this.locked = !!lock;
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.rotation.y = axis === 'x' ? 0 : Math.PI / 2;
    this.apply();
  }

  private apply() {
    const off = this.t * 0.96 * this.slide;
    const side = 0.11;
    this.mesh.position.set(
      this.x + (this.axis === 'x' ? off : this.inX * side),
      1.05,
      this.z + (this.axis === 'z' ? off : this.inZ * side)
    );
  }

  setOpen(v: boolean, instant = false) {
    this.open = v;
    this.collider.active = !v;
    if (instant) {
      this.t = v ? 1 : 0;
      this.apply();
    }
  }

  update(dt: number) {
    const target = this.open ? 1 : 0;
    if (this.t === target) return;
    const d = target - this.t;
    const step = dt * 2.2;
    this.t = Math.abs(d) <= step ? target : this.t + Math.sign(d) * step;
    this.apply();
  }
}
