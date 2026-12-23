import * as THREE from 'three';

export type Col = [number, number, number];

/**
 * たくさんの箱や板を「1つの形」にまとめる入れ物。
 * 1つにまとめると描画回数（ドローコール）が減り、スマホでも軽く動く。
 */
export class Batch {
  private p: number[] = [];
  private n: number[] = [];
  private u: number[] = [];
  private c: number[] = [];
  private i: number[] = [];

  constructor(public uvScale = 1, public vScale = uvScale) {}

  get empty() {
    return this.i.length === 0;
  }

  private quad(v: number[][], nx: number, ny: number, nz: number, uv: number[][], col: Col) {
    const base = this.p.length / 3;
    for (let k = 0; k < 4; k++) {
      this.p.push(v[k][0], v[k][1], v[k][2]);
      this.n.push(nx, ny, nz);
      this.u.push(uv[k][0], uv[k][1]);
      this.c.push(col[0], col[1], col[2]);
    }
    this.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  /** 軸に沿った箱。cx,cy,cz は中心、sx,sy,sz は大きさ */
  box(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, col: Col = [1, 1, 1]) {
    const x0 = cx - sx / 2, x1 = cx + sx / 2;
    const y0 = cy - sy / 2, y1 = cy + sy / 2;
    const z0 = cz - sz / 2, z1 = cz + sz / 2;
    const s = this.uvScale, t = this.vScale;
    const uvX = (v: number[]) => [v[2] * s, v[1] * t];
    const uvZ = (v: number[]) => [v[0] * s, v[1] * t];
    const uvY = (v: number[]) => [v[0] * s, v[2] * s];
    let v: number[][];
    v = [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]];
    this.quad(v, 1, 0, 0, v.map(uvX), col);
    v = [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]];
    this.quad(v, -1, 0, 0, v.map(uvX), col);
    v = [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
    this.quad(v, 0, 0, 1, v.map(uvZ), col);
    v = [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]];
    this.quad(v, 0, 0, -1, v.map(uvZ), col);
    v = [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]];
    this.quad(v, 0, 1, 0, v.map(uvY), col);
    v = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]];
    this.quad(v, 0, -1, 0, v.map(uvY), col);
  }

  /** 水平な板（床=上向き / 天井=下向き） */
  plane(x0: number, z0: number, x1: number, z1: number, y: number, up: boolean, col: Col = [1, 1, 1]) {
    const s = this.uvScale;
    const v = up
      ? [[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]]
      : [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]];
    this.quad(v, 0, up ? 1 : -1, 0, v.map((q) => [q[0] * s, q[2] * s]), col);
  }

  /** 垂直な板（看板・貼り紙など）。(x,z) 中心、(nx,nz) が板の向き。uv は [u0,v0,u1,v1] */
  sign(x: number, y: number, z: number, w: number, h: number, nx: number, nz: number, uv: number[], col: Col = [1, 1, 1]) {
    // 右方向 = 法線を上から見て90度回したもの
    const rx = nz, rz = -nx;
    const a = [x - (rx * w) / 2, y - h / 2, z - (rz * w) / 2];
    const b = [x + (rx * w) / 2, y - h / 2, z + (rz * w) / 2];
    const c = [b[0], y + h / 2, b[2]];
    const d = [a[0], y + h / 2, a[2]];
    this.quad([a, b, c, d], nx, 0, nz, [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]], col);
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    return g;
  }

  mesh(mat: THREE.Material): THREE.Mesh {
    const m = new THREE.Mesh(this.geometry(), mat);
    m.matrixAutoUpdate = false;
    return m;
  }
}
