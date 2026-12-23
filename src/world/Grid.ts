import { CELL, GRID_H, GRID_W } from './FloorData';
import type { Door } from './Door';

// マス目（グリッド）の情報。衝突判定・見通し判定・敵の経路探索をまとめて担当する。

export interface Collider {
  x0: number; z0: number; x1: number; z1: number;
  kind: 'wall' | 'prop' | 'door';
  active: boolean;
}

export const DIRS = [
  [0, -1], // 0 北
  [1, 0], // 1 東
  [0, 1], // 2 南
  [-1, 0], // 3 西
];

export const EDGE_OPEN = 0, EDGE_WALL = 1, EDGE_DOOR = 2;

export class Grid {
  W = GRID_W;
  H = GRID_H;
  chars: string[];
  edges = new Uint8Array(GRID_W * GRID_H * 4).fill(EDGE_WALL);
  edgeDoor: (Door | null)[] = new Array(GRID_W * GRID_H * 4).fill(null);
  blocked = new Uint8Array(GRID_W * GRID_H);
  private buckets: Collider[][] = [];

  constructor(map: string[]) {
    this.chars = map;
    for (let i = 0; i < this.W * this.H; i++) this.buckets.push([]);
  }

  idx(cx: number, cz: number) { return cz * this.W + cx; }
  inside(cx: number, cz: number) { return cx >= 0 && cz >= 0 && cx < this.W && cz < this.H; }
  rawChar(cx: number, cz: number): string { return this.inside(cx, cz) ? this.chars[cz][cx] : '#'; }

  /** そのマスが属する部屋の文字（小文字）。壁の中なら null */
  region(cx: number, cz: number): string | null {
    const ch = this.rawChar(cx, cz);
    if (ch === '#') return null;
    if (ch === ':') return '.';
    return ch.toLowerCase();
  }
  regionAt(x: number, z: number): string | null {
    return this.region(Math.floor(x / CELL), Math.floor(z / CELL));
  }
  cellOf(x: number, z: number): number {
    return this.idx(Math.floor(x / CELL), Math.floor(z / CELL));
  }
  walkable(cx: number, cz: number) {
    return this.inside(cx, cz) && this.rawChar(cx, cz) !== '#' && !this.blocked[this.idx(cx, cz)];
  }
  center(cell: number): [number, number] {
    return [((cell % this.W) + 0.5) * CELL, (Math.floor(cell / this.W) + 0.5) * CELL];
  }

  addCollider(c: Collider) {
    const a = Math.max(0, Math.floor((c.x0 - 0.5) / CELL)), b = Math.min(this.W - 1, Math.floor((c.x1 + 0.5) / CELL));
    const d = Math.max(0, Math.floor((c.z0 - 0.5) / CELL)), e = Math.min(this.H - 1, Math.floor((c.z1 + 0.5) / CELL));
    for (let z = d; z <= e; z++) for (let x = a; x <= b; x++) this.buckets[this.idx(x, z)].push(c);
    return c;
  }

  /** 円（半径r）を壁や家具から押し出す。戻り値は補正後の位置 */
  resolve(x: number, z: number, r: number, props = true): [number, number] {
    for (let iter = 0; iter < 3; iter++) {
      const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
      if (!this.inside(cx, cz)) break;
      const list = this.buckets[this.idx(cx, cz)];
      let moved = false;
      for (const c of list) {
        if (!c.active || (!props && c.kind === 'prop')) continue;
        const px = Math.max(c.x0, Math.min(x, c.x1));
        const pz = Math.max(c.z0, Math.min(z, c.z1));
        let dx = x - px, dz = z - pz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2);
          x = px + (dx / d) * r;
          z = pz + (dz / d) * r;
        } else {
          // 中に入り込んだ場合は一番近い面から出す
          const l = x - c.x0, rr = c.x1 - x, t = z - c.z0, b = c.z1 - z;
          const m = Math.min(l, rr, t, b);
          if (m === l) x = c.x0 - r;
          else if (m === rr) x = c.x1 + r;
          else if (m === t) z = c.z0 - r;
          else z = c.z1 + r;
        }
        moved = true;
      }
      if (!moved) break;
    }
    return [x, z];
  }

  /** 点が壁・閉じたドアの中にあるか */
  pointBlocked(x: number, z: number): boolean {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    if (!this.inside(cx, cz)) return true;
    for (const c of this.buckets[this.idx(cx, cz)]) {
      if (!c.active || c.kind === 'prop') continue;
      if (x >= c.x0 && x <= c.x1 && z >= c.z0 && z <= c.z1) return true;
    }
    return false;
  }

  /** 2点の間に壁がなく、見通せるか（Line Of Sight） */
  los(ax: number, az: number, bx: number, bz: number): boolean {
    const dx = bx - ax, dz = bz - az;
    const d = Math.hypot(dx, dz);
    const n = Math.ceil(d / 0.25);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      if (this.pointBlocked(ax + dx * t, az + dz * t)) return false;
    }
    return true;
  }

  /** マス a から dir 方向へ進めるか。ドアは「鍵がなければ通れる」扱い */
  canStep(cell: number, dir: number, throughDoors: boolean): boolean {
    const e = this.edges[cell * 4 + dir];
    if (e === EDGE_WALL) return false;
    const cx = (cell % this.W) + DIRS[dir][0], cz = Math.floor(cell / this.W) + DIRS[dir][1];
    if (!this.walkable(cx, cz)) return false;
    if (e === EDGE_DOOR) {
      const d = this.edgeDoor[cell * 4 + dir]!;
      if (d.open) return true;
      return throughDoors && !d.locked;
    }
    return true;
  }

  /** 幅優先探索による経路。戻り値はマス番号の配列（開始マスは含まない）。なければ null */
  findPath(from: number, to: number, throughDoors = true): number[] | null {
    if (from === to) return [];
    const prev = new Int32Array(this.W * this.H).fill(-1);
    const q = [from];
    prev[from] = from;
    for (let h = 0; h < q.length; h++) {
      const c = q[h];
      if (c === to) break;
      for (let d = 0; d < 4; d++) {
        if (!this.canStep(c, d, throughDoors)) continue;
        const n = c + DIRS[d][0] + DIRS[d][1] * this.W;
        if (prev[n] !== -1) continue;
        prev[n] = c;
        q.push(n);
      }
    }
    if (prev[to] === -1) return null;
    const path: number[] = [];
    for (let c = to; c !== from; c = prev[c]) path.push(c);
    return path.reverse();
  }

  /** 開始マスからの歩数マップ（敵の出現位置選びに使う） */
  distMap(from: number, throughDoors = true): Int16Array {
    const dist = new Int16Array(this.W * this.H).fill(-1);
    const q = [from];
    dist[from] = 0;
    for (let h = 0; h < q.length; h++) {
      const c = q[h];
      for (let d = 0; d < 4; d++) {
        if (!this.canStep(c, d, throughDoors)) continue;
        const n = c + DIRS[d][0] + DIRS[d][1] * this.W;
        if (dist[n] !== -1) continue;
        dist[n] = dist[c] + 1;
        q.push(n);
      }
    }
    return dist;
  }
}
