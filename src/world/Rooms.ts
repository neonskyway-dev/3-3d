import { Batch, Col } from './Batch';
import { CELL, RoomDef, RoomType, WALL_H } from './FloorData';
import { DIRS, EDGE_DOOR, EDGE_WALL, Grid } from './Grid';
import type { Door } from './Door';

// 部屋の種類ごとに、家具（ベッド・机・棚・ロッカーなど）を自動で並べる。
// 家具はすべて「箱の組み合わせ」で作った仮モデル。
// 将来 GLB モデルに差し替える場合は、この PROPS の中身だけを置き換えればよい。

export interface RoomInfo {
  ch: string;
  def: RoomDef;
  cells: number[];
  x0: number; x1: number; z0: number; z1: number;
  doors: Door[];
  slots: [number, number, number][];
  floorSlots: [number, number, number][];
}

export interface Interactable {
  id: string;
  kind: string;
  x: number; y: number; z: number;
  range?: number;
  noLos?: boolean;
  data?: any;
  enabled: boolean;
}

export interface HideSpot { x: number; z: number; fx: number; fz: number; }

export interface FurnishCtx {
  floorId: number;
  grid: Grid;
  props: Batch;
  glow: Batch;
  rng: () => number;
  collide(x0: number, z0: number, x1: number, z1: number): void;
  interact(it: Interactable): void;
  hide(h: HideSpot): void;
  decal(kind: string, x: number, y: number, z: number, size: number, nx: number, ny: number, nz: number): void;
  fixture(x: number, z: number, room: string, mode?: 'on' | 'flicker' | 'off'): void;
  /** 後から表示/非表示を切り替えたい形（悠真の人影など）を名前付きで登録する */
  named(name: string, batch: Batch): void;
}

const METAL: Col = [0.42, 0.44, 0.45];
const STEEL: Col = [0.6, 0.62, 0.63];
const SHEET: Col = [0.62, 0.62, 0.56];
const STAIN: Col = [0.36, 0.3, 0.22];
const PILLOW: Col = [0.7, 0.7, 0.66];
const WOOD: Col = [0.3, 0.22, 0.15];
const WOOD2: Col = [0.4, 0.31, 0.2];
const DARK: Col = [0.08, 0.08, 0.09];
const GREEN: Col = [0.36, 0.46, 0.4];
const RUST: Col = [0.33, 0.19, 0.11];
const WHITE: Col = [0.72, 0.73, 0.7];
const CARD: Col = [0.46, 0.38, 0.26];
const LOCKER: Col = [0.38, 0.45, 0.46];
const PLASTIC: Col = [0.5, 0.42, 0.3];

/** 家具を置くための「ローカル座標」。壁を背にして、lz=-1 が壁、+lz が部屋の内側 */
class Loc {
  constructor(
    public ctx: FurnishCtx,
    public room: RoomInfo,
    public x: number,
    public z: number,
    public fx: number,
    public fz: number
  ) {}
  w(lx: number, lz: number): [number, number] {
    return [this.x - this.fz * lx + this.fx * lz, this.z + this.fx * lx + this.fz * lz];
  }
  box(lx: number, y: number, lz: number, sx: number, sy: number, sz: number, col: Col, glow = false) {
    const [wx, wz] = this.w(lx, lz);
    const along = this.fx !== 0;
    (glow ? this.ctx.glow : this.ctx.props).box(wx, y, wz, along ? sz : sx, sy, along ? sx : sz, col);
  }
  collide(lx: number, lz: number, sx: number, sz: number) {
    const [wx, wz] = this.w(lx, lz);
    const along = this.fx !== 0;
    const hx = (along ? sz : sx) / 2, hz = (along ? sx : sz) / 2;
    this.ctx.collide(wx - hx, wz - hz, wx + hx, wz + hz);
  }
  slot(lx: number, y: number, lz: number) {
    const [wx, wz] = this.w(lx, lz);
    this.room.slots.push([wx, y, wz]);
  }
  r() { return this.ctx.rng(); }
}

type PropFn = (L: Loc) => void;

const P: Record<string, PropFn> = {
  none: () => {},
  bed: (L) => {
    const sheet = L.r() < 0.25 ? STAIN : SHEET;
    L.box(0, 0.32, -0.02, 0.92, 0.07, 1.84, METAL);
    L.box(0, 0.44, -0.02, 0.88, 0.17, 1.8, sheet);
    L.box(0, 0.57, -0.7, 0.5, 0.09, 0.3, PILLOW);
    L.box(0, 0.6, -0.9, 0.92, 0.66, 0.04, METAL);
    L.box(0, 0.42, 0.88, 0.92, 0.36, 0.04, METAL);
    for (const sx of [-0.42, 0.42]) for (const sz of [-0.86, 0.84]) L.box(sx, 0.15, sz, 0.05, 0.3, 0.05, DARK);
    if (L.r() < 0.1) L.box(0, 0.6, 0.05, 0.42, 0.16, 1.3, sheet); // シーツの下の膨らみ
    L.collide(0, -0.02, 0.92, 1.84);
  },
  table: (L) => {
    L.box(0, 0.36, -0.66, 0.46, 0.72, 0.44, WOOD2);
    L.box(0, 0.5, -0.435, 0.4, 0.2, 0.01, WOOD);
    L.collide(0, -0.66, 0.46, 0.44);
    L.slot(0, 0.74, -0.62);
  },
  desk: (L) => {
    L.box(0, 0.74, -0.52, 1.5, 0.05, 0.72, WOOD2);
    L.box(-0.72, 0.36, -0.52, 0.05, 0.72, 0.7, WOOD);
    L.box(0.72, 0.36, -0.52, 0.05, 0.72, 0.7, WOOD);
    L.box(0.45, 0.5, -0.52, 0.48, 0.42, 0.66, WOOD);
    L.box(0, 0.4, -0.85, 1.4, 0.6, 0.03, WOOD);
    // 椅子
    const cz = 0.15 + L.r() * 0.25, cx = -0.2 + (L.r() - 0.5) * 0.3;
    L.box(cx, 0.44, cz, 0.42, 0.06, 0.42, DARK);
    L.box(cx, 0.75, cz + 0.2, 0.42, 0.5, 0.05, DARK);
    L.box(cx, 0.21, cz, 0.06, 0.42, 0.06, METAL);
    if (L.r() < 0.5) L.box(-0.45, 0.86, -0.7, 0.3, 0.2, 0.06, DARK); // 書類立て
    L.collide(0, -0.52, 1.5, 0.72);
    L.slot(-0.2, 0.775, -0.45);
    L.slot(0.4, 0.775, -0.5);
  },
  shelf: (L) => {
    const col = L.r() < 0.5 ? METAL : WOOD;
    L.box(-0.78, 0.95, -0.72, 0.04, 1.9, 0.4, col);
    L.box(0.78, 0.95, -0.72, 0.04, 1.9, 0.4, col);
    for (let i = 0; i < 5; i++) {
      const y = 0.08 + i * 0.45;
      L.box(0, y, -0.72, 1.56, 0.03, 0.4, col);
      if (i < 4) {
        let x = -0.7;
        while (x < 0.6) {
          const w = 0.12 + L.r() * 0.3;
          if (L.r() < 0.6 && !(i === 2 && x > -0.2 && x < 0.3)) {
            const h = 0.12 + L.r() * 0.24;
            L.box(x + w / 2, y + 0.015 + h / 2, -0.72, w, h, 0.26, L.r() < 0.5 ? CARD : WHITE);
          }
          x += w + 0.04;
        }
      }
    }
    L.collide(0, -0.72, 1.6, 0.42);
    L.slot(0.05, 1.0, -0.62);
  },
  bookshelf: (L) => {
    L.box(0, 1.0, -0.74, 1.7, 2.0, 0.36, WOOD);
    for (let i = 0; i < 4; i++) {
      const y = 0.3 + i * 0.46;
      let x = -0.78;
      while (x < 0.7) {
        const w = 0.04 + L.r() * 0.06;
        if (L.r() < 0.85) {
          const h = 0.26 + L.r() * 0.12;
          const c: Col = [0.15 + L.r() * 0.3, 0.12 + L.r() * 0.2, 0.1 + L.r() * 0.15];
          L.box(x + w / 2, y + h / 2 - 0.12, -0.57, w, h, 0.04, c);
        }
        x += w + 0.008;
      }
      L.box(0, y - 0.14, -0.56, 1.66, 0.03, 0.05, WOOD2);
    }
    L.collide(0, -0.74, 1.7, 0.38);
  },
  cabinet: (L) => {
    L.box(0, 0.9, -0.68, 0.94, 1.8, 0.46, WHITE);
    L.box(0, 1.25, -0.445, 0.01, 1.0, 0.01, DARK);
    L.box(0, 0.74, -0.445, 0.9, 0.012, 0.01, DARK);
    L.box(-0.3, 1.3, -0.44, 0.26, 0.5, 0.01, DARK); // ガラス窓
    L.box(0.3, 1.3, -0.44, 0.26, 0.5, 0.01, DARK);
    L.collide(0, -0.68, 0.94, 0.46);
  },
  locker: (L) => {
    L.box(0, 0.98, -0.6, 0.74, 1.96, 0.62, LOCKER);
    L.box(0, 1.05, -0.285, 0.012, 1.8, 0.012, DARK);
    for (let i = 0; i < 4; i++) L.box(0, 1.55 + i * 0.05, -0.285, 0.4, 0.014, 0.012, DARK);
    L.box(0.26, 1.0, -0.28, 0.03, 0.12, 0.02, STEEL);
    L.collide(0, -0.6, 0.74, 0.62);
    const [hx, hz] = L.w(0, -0.6);
    const [ix, iz] = L.w(0, -0.2);
    L.ctx.hide({ x: hx, z: hz, fx: L.fx, fz: L.fz });
    L.ctx.interact({ id: `hide:${hx.toFixed(1)},${hz.toFixed(1)}`, kind: 'hide', x: ix, y: 1.1, z: iz, range: 1.7, data: { x: hx, z: hz, fx: L.fx, fz: L.fz }, enabled: true });
  },
  gurney: (L) => {
    L.box(0, 0.78, -0.5, 1.85, 0.06, 0.66, STEEL);
    L.box(0, 0.84, -0.5, 1.75, 0.08, 0.6, L.r() < 0.3 ? STAIN : SHEET);
    for (const sx of [-0.8, 0.8]) for (const sz of [-0.76, -0.24]) {
      L.box(sx, 0.4, sz, 0.04, 0.72, 0.04, METAL);
      L.box(sx, 0.05, sz, 0.05, 0.1, 0.1, DARK);
    }
    L.box(0, 0.25, -0.5, 1.6, 0.03, 0.5, METAL);
    L.collide(0, -0.5, 1.85, 0.66);
  },
  wheelchair: (L) => {
    const lz = -0.45 + L.r() * 0.2;
    L.box(0, 0.48, lz, 0.46, 0.05, 0.44, DARK);
    L.box(0, 0.78, lz - 0.22, 0.46, 0.6, 0.04, DARK);
    L.box(-0.27, 0.32, lz - 0.05, 0.03, 0.6, 0.6, METAL);
    L.box(0.27, 0.32, lz - 0.05, 0.03, 0.6, 0.6, METAL);
    L.box(0, 0.1, lz + 0.32, 0.4, 0.03, 0.14, METAL);
    L.collide(0, lz, 0.58, 0.62);
  },
  ivstand: (L) => {
    const lx = (L.r() - 0.5) * 0.8;
    L.box(lx, 0.9, -0.6, 0.025, 1.8, 0.025, STEEL);
    L.box(lx, 0.03, -0.6, 0.4, 0.04, 0.4, METAL);
    L.box(lx, 1.78, -0.6, 0.3, 0.02, 0.02, STEEL);
    L.box(lx + 0.12, 1.6, -0.6, 0.08, 0.2, 0.04, [0.55, 0.55, 0.5]);
  },
  bench: (L) => {
    L.box(0, 0.42, -0.62, 1.8, 0.08, 0.46, GREEN);
    L.box(0, 0.75, -0.84, 1.8, 0.4, 0.06, GREEN);
    L.box(-0.8, 0.2, -0.62, 0.05, 0.4, 0.4, METAL);
    L.box(0.8, 0.2, -0.62, 0.05, 0.4, 0.4, METAL);
    L.collide(0, -0.62, 1.8, 0.5);
  },
  sink: (L) => {
    L.box(0, 0.8, -0.66, 0.7, 0.16, 0.48, WHITE);
    L.box(0, 0.4, -0.72, 0.5, 0.7, 0.3, WHITE);
    L.box(0, 1.0, -0.86, 0.04, 0.25, 0.04, STEEL);
    L.box(0, 1.5, -0.9, 0.5, 0.6, 0.02, DARK); // 割れた鏡
    L.collide(0, -0.66, 0.7, 0.48);
  },
  crates: (L) => {
    let n = 2 + Math.floor(L.r() * 3);
    let y = 0;
    const lx = (L.r() - 0.5) * 0.5;
    while (n-- > 0) {
      const s = 0.4 + L.r() * 0.25, h = 0.3 + L.r() * 0.2;
      L.box(lx + (L.r() - 0.5) * 0.1, y + h / 2, -0.6, s, h, s, L.r() < 0.5 ? CARD : PLASTIC);
      y += h;
    }
    if (L.r() < 0.5) L.box(lx + 0.6, 0.18, -0.55, 0.36, 0.36, 0.36, CARD);
    L.collide(lx, -0.6, 0.66, 0.66);
  },
  curtain: (L) => {
    L.box(0.95, 1.2, -0.2, 0.03, 1.9, 1.5, GREEN);
    L.box(0.95, 2.18, -0.1, 0.02, 0.02, 1.8, STEEL);
  },
  tv: (L) => {
    L.box(0, 0.35, -0.62, 0.9, 0.7, 0.5, WOOD);
    L.box(0, 1.0, -0.62, 0.74, 0.58, 0.5, DARK);
    L.box(0, 1.02, -0.365, 0.58, 0.44, 0.01, [0.035, 0.05, 0.045], true);
    L.box(0, 0.62, -0.42, 0.44, 0.1, 0.1, [0.14, 0.14, 0.15]); // ビデオデッキ
    L.box(0.12, 0.63, -0.368, 0.03, 0.012, 0.005, [0.5, 0.05, 0.02], true);
    L.collide(0, -0.62, 0.9, 0.5);
    const [ix, iz] = L.w(0, -0.36);
    L.ctx.interact({ id: `tv:${L.room.ch}`, kind: 'tv', x: ix, y: 0.95, z: iz, range: 2.0, enabled: true });
  },
  vending: (L) => {
    L.box(0, 0.95, -0.6, 0.9, 1.9, 0.66, [0.3, 0.12, 0.1]);
    L.box(-0.1, 1.25, -0.265, 0.56, 0.9, 0.01, DARK);
    L.box(0.33, 1.1, -0.265, 0.1, 0.3, 0.01, STEEL);
    L.collide(0, -0.6, 0.9, 0.66);
  },
  drawers: (L) => {
    L.box(0, 0.95, -0.62, 1.96, 1.9, 0.6, STEEL);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      const open = L.r() < 0.08;
      L.box(-0.65 + i * 0.65, 0.33 + j * 0.62, -0.31 + (open ? 0.2 : 0), 0.58, 0.54, 0.02, open ? DARK : [0.5, 0.52, 0.53]);
      L.box(-0.65 + i * 0.65, 0.33 + j * 0.62, -0.295, 0.14, 0.03, 0.03, DARK);
    }
    L.collide(0, -0.62, 1.96, 0.62);
  },
  tank: (L) => {
    L.box(0, 0.15, -0.5, 0.9, 0.3, 0.9, METAL);
    L.box(0, 2.1, -0.5, 0.9, 0.2, 0.9, METAL);
    const broken = L.r() < 0.4;
    L.box(0, 1.15, -0.5, 0.76, 1.7, 0.76, broken ? [0.02, 0.025, 0.02] : [0.03, 0.085, 0.06], true);
    if (!broken) L.box(0, 1.0, -0.5, 0.2, 1.1, 0.16, [0.012, 0.02, 0.016], true); // 中の影
    L.collide(0, -0.5, 0.9, 0.9);
  },
  transformer: (L) => {
    L.box(0, 0.9, -0.5, 1.5, 1.8, 0.8, [0.3, 0.33, 0.3]);
    for (let i = 0; i < 6; i++) L.box(-0.6 + i * 0.24, 1.2, -0.095, 0.03, 1.0, 0.02, DARK);
    L.box(0.5, 0.4, -0.09, 0.2, 0.14, 0.01, [0.4, 0.3, 0.02], true);
    L.collide(0, -0.5, 1.5, 0.8);
  },
  washer: (L) => {
    L.box(0, 0.5, -0.6, 0.8, 1.0, 0.7, WHITE);
    L.box(0, 0.55, -0.245, 0.44, 0.44, 0.01, DARK);
    L.collide(0, -0.6, 0.8, 0.7);
  },
  stall: (L) => {
    L.box(-0.95, 1.0, -0.2, 0.04, 1.9, 1.5, PLASTIC);
    L.box(0.95, 1.0, -0.2, 0.04, 1.9, 1.5, PLASTIC);
    L.box(0, 0.22, -0.55, 0.4, 0.44, 0.6, WHITE);
    L.box(0, 0.6, -0.82, 0.44, 0.4, 0.14, WHITE);
    L.collide(-0.95, -0.2, 0.06, 1.5);
    L.collide(0.95, -0.2, 0.06, 1.5);
    L.collide(0, -0.55, 0.4, 0.6);
  },
  monitors: (L) => {
    // 監視モニター卓
    L.box(0, 0.74, -0.5, 1.9, 0.06, 0.8, METAL);
    L.box(0, 0.36, -0.75, 1.9, 0.72, 0.3, DARK);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
      L.box(-0.62 + i * 0.62, 1.02 + j * 0.46, -0.72, 0.56, 0.42, 0.36, DARK);
      L.box(-0.62 + i * 0.62, 1.02 + j * 0.46, -0.535, 0.44, 0.32, 0.01, L.r() < 0.5 ? [0.03, 0.055, 0.045] : [0.012, 0.014, 0.014], true);
    }
    L.collide(0, -0.5, 1.9, 0.8);
    const [ix, iz] = L.w(0, -0.3);
    L.ctx.interact({ id: `console:${L.ctx.floorId}:${L.room.ch}`, kind: 'console', x: ix, y: 1.0, z: iz, range: 2.0, enabled: true });
    L.slot(0.7, 0.78, -0.3);
  },
  breaker: (L) => {
    L.box(0, 1.3, -0.85, 1.2, 1.4, 0.16, [0.32, 0.34, 0.33]);
    for (let i = 0; i < 4; i++) {
      L.box(-0.42 + i * 0.28, 1.35, -0.76, 0.12, 0.3, 0.03, DARK);
      L.box(-0.42 + i * 0.28, 1.68, -0.765, 0.06, 0.04, 0.01, [0.4, 0.04, 0.02], true);
    }
    const [ix, iz] = L.w(0, -0.75);
    L.ctx.interact({ id: 'breaker', kind: 'breaker', x: ix, y: 1.35, z: iz, range: 2.0, enabled: true });
  },
  toys: (L) => {
    L.box(0, 0.3, -0.7, 1.4, 0.6, 0.4, WOOD2);
    const cols: Col[] = [[0.5, 0.12, 0.1], [0.12, 0.25, 0.45], [0.5, 0.42, 0.1], [0.15, 0.4, 0.2]];
    for (let i = 0; i < 6; i++) {
      const s = 0.1 + L.r() * 0.1;
      L.box(-0.6 + L.r() * 1.2, 0.6 + s / 2, -0.7 + (L.r() - 0.5) * 0.2, s, s, s, cols[i % 4]);
    }
    for (let i = 0; i < 3; i++) {
      const s = 0.12;
      L.box(-0.5 + L.r() * 1.0, s / 2, 0.1 + L.r() * 0.5, s, s, s, cols[(i + 1) % 4]);
    }
    L.collide(0, -0.7, 1.4, 0.4);
    L.slot(0.3, 0.62, -0.62);
  },
};

type SetDef = { items: [string, number][]; density: number; first?: string[] };
const SETS: Partial<Record<RoomType, SetDef>> = {
  corridor: { items: [['bench', 2], ['gurney', 1.4], ['wheelchair', 1.2], ['crates', 1.5], ['locker', 3], ['ivstand', 1]], density: 0.13 },
  ward: { items: [['bed', 6], ['table', 3], ['locker', 1.4], ['ivstand', 1], ['wheelchair', 0.5], ['cabinet', 0.6]], density: 0.8, first: ['table', 'bed'] },
  exam: { items: [['desk', 2], ['bed', 1.4], ['cabinet', 2], ['shelf', 1.3], ['sink', 1], ['locker', 0.6], ['ivstand', 0.6]], density: 0.7, first: ['desk'] },
  office: { items: [['desk', 4], ['shelf', 2], ['cabinet', 2], ['locker', 1.3], ['crates', 0.8]], density: 0.75, first: ['desk'] },
  storage: { items: [['shelf', 5], ['crates', 3], ['locker', 1], ['cabinet', 1]], density: 0.8, first: ['shelf'] },
  icu: { items: [['bed', 3], ['ivstand', 1.4], ['cabinet', 1], ['desk', 1], ['gurney', 1], ['locker', 0.5]], density: 0.75, first: ['desk'] },
  lab: { items: [['desk', 2.5], ['shelf', 2], ['cabinet', 2], ['sink', 1], ['tank', 0.8], ['locker', 0.6]], density: 0.8, first: ['desk', 'shelf'] },
  or: { items: [['cabinet', 2], ['shelf', 1], ['sink', 1.4], ['gurney', 1], ['ivstand', 1]], density: 0.45, first: ['table'] },
  lounge: { items: [['bench', 3], ['table', 1.2], ['shelf', 1], ['vending', 0.5], ['locker', 0.4]], density: 0.6, first: ['tv', 'table'] },
  play: { items: [['toys', 3], ['bench', 1], ['table', 1.5], ['shelf', 1], ['locker', 0.5]], density: 0.65, first: ['tv', 'toys'] },
  toilet: { items: [['stall', 3], ['sink', 2]], density: 0.8 },
  locker: { items: [['locker', 6], ['bench', 1.5]], density: 0.8, first: ['table'] },
  security: { items: [['shelf', 1.5], ['locker', 1], ['desk', 1.5], ['cabinet', 1]], density: 0.6, first: ['monitors', 'desk'] },
  pharmacy: { items: [['shelf', 5], ['cabinet', 3], ['desk', 1]], density: 0.85, first: ['desk'] },
  morgue: { items: [['drawers', 6], ['gurney', 1]], density: 0.75, first: ['table'] },
  cells: { items: [['bed', 2], ['tank', 2.5], ['crates', 1], ['ivstand', 1], ['locker', 0.7]], density: 0.7, first: ['table'] },
  electric: { items: [['transformer', 4], ['crates', 1], ['locker', 0.6]], density: 0.6, first: ['breaker', 'table'] },
  boiler: { items: [['crates', 2], ['shelf', 1], ['locker', 1]], density: 0.5, first: ['table'] },
  mirror: { items: [['desk', 1], ['shelf', 1]], density: 0.3, first: ['table'] },
  director: { items: [['bookshelf', 4], ['cabinet', 1.2], ['bench', 1], ['locker', 0.4]], density: 0.7, first: ['table', 'shelf'] },
  library: { items: [['bookshelf', 6], ['desk', 1.2]], density: 0.85, first: ['desk'] },
  xray: { items: [['cabinet', 2], ['desk', 1.5], ['locker', 0.6]], density: 0.5, first: ['desk'] },
  shop: { items: [['shelf', 4], ['vending', 1.5], ['crates', 1]], density: 0.8, first: ['table'] },
  meeting: { items: [['shelf', 1], ['bookshelf', 1], ['cabinet', 1]], density: 0.4, first: ['tv', 'table'] },
  autopsy: { items: [['sink', 2], ['cabinet', 2], ['drawers', 1]], density: 0.7, first: ['table'] },
  archive: { items: [['shelf', 6], ['crates', 2]], density: 0.9, first: ['desk'] },
  machine: { items: [['transformer', 4], ['crates', 2], ['locker', 0.7]], density: 0.7, first: ['table'] },
  laundry: { items: [['washer', 3], ['sink', 1.5], ['crates', 1.5], ['shelf', 1]], density: 0.7, first: ['table'] },
  final: { items: [['tank', 1], ['shelf', 1]], density: 0.25 },
  reception: { items: [['desk', 3], ['shelf', 2], ['cabinet', 1]], density: 0.8, first: ['desk'] },
  nurse: { items: [['desk', 3], ['shelf', 2], ['cabinet', 2]], density: 0.8, first: ['desk'] },
  waiting: { items: [['vending', 1], ['bench', 3], ['locker', 1]], density: 0.5, first: ['table'] },
};

function weighted(items: [string, number][], r: number): string {
  let total = 0;
  for (const it of items) total += it[1];
  let v = r * total;
  for (const it of items) {
    v -= it[1];
    if (v <= 0) return it[0];
  }
  return items[0][0];
}

/** 壁ぎわのマスを列挙する（ドアのあるマスは避ける） */
function wallSpots(room: RoomInfo, grid: Grid): { cell: number; fx: number; fz: number }[] {
  const out: { cell: number; fx: number; fz: number }[] = [];
  for (const cell of room.cells) {
    if (grid.blocked[cell]) continue;
    let hasDoor = false;
    let wallDir = -1;
    for (let d = 0; d < 4; d++) {
      const e = grid.edges[cell * 4 + d];
      if (e === EDGE_DOOR) hasDoor = true;
      if (e === EDGE_WALL && wallDir < 0) wallDir = d;
    }
    if (hasDoor || wallDir < 0) continue;
    out.push({ cell, fx: -DIRS[wallDir][0], fz: -DIRS[wallDir][1] });
  }
  return out;
}

function isInterior(cell: number, grid: Grid): boolean {
  for (let d = 0; d < 4; d++) if (grid.edges[cell * 4 + d] !== 0) return false;
  return true;
}

export function furnishRoom(room: RoomInfo, ctx: FurnishCtx) {
  const { grid, rng } = ctx;
  const type = room.def.type;
  const mx = (room.x0 + room.x1) / 2, mz = (room.z0 + room.z1) / 2;
  const L0 = (x: number, z: number, fx = 0, fz = 1) => new Loc(ctx, room, x, z, fx, fz);

  // 床置き用の予備スロット（部屋の内側のマス）
  for (const cell of room.cells) {
    let door = false;
    for (let d = 0; d < 4; d++) if (grid.edges[cell * 4 + d] === EDGE_DOOR) door = true;
    if (door || grid.blocked[cell]) continue;
    const [x, z] = grid.center(cell);
    room.floorSlots.push([x + (rng() - 0.5) * 0.5, 0.03, z + (rng() - 0.5) * 0.5 + (isInterior(cell, grid) ? 0 : 0)]);
  }

  if (type === 'stairs' || type === 'elevator') return; // 別処理

  // ---- 中央に置く大きな家具 ----
  const interior = room.cells.filter((c) => isInterior(c, grid));
  if (type === 'or') {
    const L = L0(mx, mz);
    L.box(0, 0.45, 0, 0.3, 0.9, 0.3, METAL);
    L.box(0, 0.94, 0, 0.7, 0.1, 2.0, STEEL);
    L.box(0, 1.0, 0, 0.62, 0.04, 1.9, STAIN);
    L.box(0, 2.5, 0, 0.9, 0.12, 0.9, STEEL);
    L.box(0, 2.78, 0, 0.06, 0.44, 0.06, METAL);
    L.box(0, 2.43, 0, 0.7, 0.02, 0.7, [0.05, 0.05, 0.04], true);
    L.box(0.9, 0.85, 0.3, 0.5, 0.03, 0.36, STEEL);
    L.box(0.9, 0.42, 0.3, 0.04, 0.84, 0.04, METAL);
    L.collide(0, 0, 0.7, 2.0);
    L.collide(0.9, 0.3, 0.5, 0.36);
    L.slot(0.9, 0.88, 0.3);
    ctx.decal('blood', mx + 0.8, 0.02, mz - 0.4, 2.6, 0, 1, 0);
  } else if (type === 'meeting') {
    const L = L0(mx, mz, 1, 0);
    L.box(0, 0.72, 0, 1.3, 0.06, 5.0, WOOD2);
    L.box(0, 0.36, -1.8, 0.8, 0.7, 0.1, WOOD);
    L.box(0, 0.36, 1.8, 0.8, 0.7, 0.1, WOOD);
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) {
      if (rng() < 0.25) continue;
      const cz = -2 + i * 1.0 + (rng() - 0.5) * 0.2;
      L.box(s * 1.05, 0.44, cz, 0.42, 0.06, 0.42, DARK);
      L.box(s * 1.25, 0.75, cz, 0.05, 0.5, 0.42, DARK);
    }
    L.collide(0, 0, 1.3, 5.0);
    L.slot(0, 0.76, -1.2);
    L.slot(0, 0.76, 1.0);
  } else if (type === 'autopsy' || type === 'morgue') {
    for (const off of type === 'autopsy' ? [-1.8, 1.8] : [0]) {
      const L = L0(mx + off, mz);
      L.box(0, 0.42, 0, 0.3, 0.84, 0.3, METAL);
      L.box(0, 0.88, 0, 0.8, 0.08, 2.0, STEEL);
      if (rng() < 0.6) L.box(0, 0.98, 0, 0.5, 0.14, 1.6, SHEET);
      L.collide(0, 0, 0.8, 2.0);
    }
    ctx.decal('blood', mx, 0.02, mz + 1.2, 2.2, 0, 1, 0);
  } else if (type === 'boiler') {
    const L = L0(mx, mz);
    L.box(0, 1.1, 0, 2.2, 2.2, 3.0, RUST);
    L.box(0, 2.55, 0, 0.4, 0.9, 0.4, METAL);
    L.box(-1.3, 1.6, 0, 0.5, 0.16, 0.16, METAL);
    L.box(0, 0.5, 1.52, 0.7, 0.6, 0.04, DARK);
    L.box(0, 0.5, 1.545, 0.3, 0.1, 0.01, [0.3, 0.08, 0.01], true);
    L.collide(0, 0, 2.2, 3.0);
  } else if (type === 'xray') {
    const L = L0(mx, mz);
    L.box(0, 0.4, 0, 0.7, 0.8, 2.0, WHITE);
    L.box(0.6, 1.1, -0.6, 0.2, 2.2, 0.2, METAL);
    L.box(0.2, 1.9, -0.6, 0.9, 0.3, 0.4, WHITE);
    L.collide(0, 0, 0.7, 2.0);
    L.collide(0.6, -0.6, 0.2, 0.2);
  } else if (type === 'director') {
    const L = L0(mx, mz - 0.5);
    L.box(0, 0.76, 0, 2.2, 0.07, 1.0, WOOD);
    L.box(0, 0.37, 0.3, 2.1, 0.72, 0.06, WOOD);
    L.box(-1.0, 0.37, 0, 0.06, 0.72, 0.9, WOOD);
    L.box(1.0, 0.37, 0, 0.06, 0.72, 0.9, WOOD);
    L.box(0, 0.5, -0.8, 0.6, 0.1, 0.6, DARK);
    L.box(0, 0.95, -1.08, 0.6, 0.9, 0.08, DARK);
    L.box(0.6, 0.9, 0.1, 0.16, 0.24, 0.16, [0.3, 0.26, 0.1]);
    L.collide(0, 0, 2.2, 1.0);
    L.slot(-0.5, 0.8, 0);
    L.slot(0.2, 0.8, 0.1);
    L.slot(0.75, 0.8, -0.2);
  } else if (type === 'library' || type === 'archive') {
    for (const cell of interior) {
      const cx = cell % grid.W;
      if (cx % 2 === 0) continue;
      const [x, z] = grid.center(cell);
      const L = L0(x, z + 1, 1, 0);
      (type === 'library' ? P.bookshelf : P.shelf)(new Loc(ctx, room, x + 0.7, z, 1, 0));
      void L;
    }
  } else if (type === 'waiting') {
    for (const cell of interior) {
      const cz = Math.floor(cell / grid.W);
      if (cz % 2 !== 0) continue;
      const [x, z] = grid.center(cell);
      if (rng() < 0.2) continue;
      const L = L0(x, z + 0.6, 0, 1);
      P.bench(L);
    }
  } else if (type === 'final') {
    // 観察室：壁一面のモニターと、その前に座る人影
    const L = L0(mx, room.z0 + 1, 0, 1);
    for (let i = -3; i <= 3; i++) for (let j = 0; j < 3; j++) {
      L.box(i * 0.72, 0.8 + j * 0.56, -0.72, 0.66, 0.5, 0.4, DARK);
      const on = (i + j * 3) % 4 !== 0;
      L.box(i * 0.72, 0.8 + j * 0.56, -0.515, 0.54, 0.4, 0.01, on ? [0.05, 0.085, 0.075] : [0.01, 0.012, 0.012], true);
    }
    L.box(0, 0.26, -0.7, 5.2, 0.52, 0.5, METAL);
    L.collide(0, -0.7, 5.2, 0.5);
    // 椅子と悠真
    L.box(0, 0.42, 1.6, 0.5, 0.06, 0.5, DARK);
    L.box(0, 0.8, 1.86, 0.5, 0.8, 0.06, DARK);
    L.box(0, 0.2, 1.6, 0.08, 0.4, 0.08, METAL);
    L.collide(0, 1.6, 0.5, 0.5);
    // 椅子に座る悠真（仮モデル）
    {
      const save = ctx.props;
      const nb = new Batch(1);
      ctx.props = nb;
      const HOOD: Col = [0.09, 0.12, 0.2], SKIN: Col = [0.5, 0.4, 0.33], JEANS: Col = [0.1, 0.11, 0.15];
      L.box(0, 0.76, 1.66, 0.4, 0.56, 0.24, HOOD);
      L.box(0, 1.16, 1.62, 0.19, 0.22, 0.2, SKIN);
      L.box(0, 1.25, 1.65, 0.21, 0.1, 0.22, [0.04, 0.04, 0.05]);
      for (const s of [-0.11, 0.11]) {
        L.box(s, 0.5, 1.42, 0.14, 0.13, 0.44, JEANS);
        L.box(s, 0.24, 1.22, 0.12, 0.46, 0.13, JEANS);
        L.box(s * 2.2, 0.72, 1.5, 0.1, 0.12, 0.42, HOOD);
      }
      ctx.props = save;
      ctx.named('yuma', nb);
    }
    ctx.interact({ id: 'yuma', kind: 'yuma', x: mx, y: 1.0, z: room.z0 + 1 + 1.6, range: 2.4, data: { x: mx, z: room.z0 + 2.6 }, enabled: true });
    ctx.decal('eye', mx - 4, 1.5, room.z0 + 0.1, 1.6, 0, 0, 1);
    ctx.decal('eye', mx + 4, 1.4, room.z0 + 0.1, 1.6, 0, 0, 1);
  } else if (type === 'mirror') {
    const L = L0(mx, mz);
    L.box(0, 0.44, 0, 0.42, 0.06, 0.42, DARK);
    L.box(0, 0.75, 0.2, 0.42, 0.5, 0.05, DARK);
    L.box(0, 0.21, 0, 0.06, 0.42, 0.06, METAL);
  }

  // ---- 受付・ナースステーションのカウンター ----
  if (type === 'reception' || type === 'nurse') {
    const top = WOOD2, body = WHITE;
    const zc = room.z1 - 0.5, xc = room.x1 - 0.5;
    // 南側カウンター（東端2mは出入口）
    const sx0 = room.x0 + 0.1, sx1 = room.x1 - CELL;
    ctx.props.box((sx0 + sx1) / 2, 0.5, zc, sx1 - sx0, 1.0, 0.5, body);
    ctx.props.box((sx0 + sx1) / 2, 1.03, zc, sx1 - sx0 + 0.1, 0.06, 0.62, top);
    ctx.collide(sx0, zc - 0.25, sx1, zc + 0.25);
    // 東側カウンター
    const ez0 = room.z0 + 0.1, ez1 = room.z1 - CELL;
    ctx.props.box(xc, 0.5, (ez0 + ez1) / 2, 0.5, 1.0, ez1 - ez0, body);
    ctx.props.box(xc, 1.03, (ez0 + ez1) / 2, 0.62, 0.06, ez1 - ez0 + 0.1, top);
    ctx.collide(xc - 0.25, ez0, xc + 0.25, ez1);
    for (let k = 0; k < 4; k++) room.slots.push([sx0 + 1.5 + k * 3.2, 1.07, zc]);
    for (let k = 0; k < 2; k++) room.slots.push([xc, 1.07, ez0 + 1.2 + k * 2.2]);
    // 鳴る電話
    ctx.props.box(sx0 + 3.2, 1.11, zc + 0.05, 0.22, 0.08, 0.18, DARK);
  }

  // ---- 壁ぎわの家具 ----
  const set = SETS[type];
  if (set) {
    const spots = wallSpots(room, grid);
    // シャッフル
    for (let i = spots.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [spots[i], spots[j]] = [spots[j], spots[i]];
    }
    const first = [...(set.first ?? [])];
    for (const s of spots) {
      const [x, z] = grid.center(s.cell);
      let name: string;
      if (first.length) name = first.shift()!;
      else if (rng() < set.density) name = weighted(set.items, rng());
      else continue;
      if (type === 'corridor' && room.ch !== '.') continue;
      P[name](new Loc(ctx, room, x, z, s.fx, s.fz));
      if (name === 'bed' && rng() < 0.5) P.curtain(new Loc(ctx, room, x, z, s.fx, s.fz));
    }
  }

  // ---- 壁の飾り・染み ----
  if (type !== 'corridor' && rng() < 0.3) {
    const spots = wallSpots(room, grid);
    if (spots.length) {
      const s = spots[Math.floor(rng() * spots.length)];
      const [x, z] = grid.center(s.cell);
      ctx.decal(rng() < 0.5 ? 'hand' : 'blood', x - s.fx * 0.9, 1.2 + rng() * 0.5, z - s.fz * 0.9, 1.0 + rng() * 0.6, s.fx, 0, s.fz);
    }
  }
  if (type === 'cells') {
    const spots = wallSpots(room, grid);
    for (let k = 0; k < Math.min(3, spots.length); k++) {
      const s = spots[Math.floor(rng() * spots.length)];
      const [x, z] = grid.center(s.cell);
      ctx.decal(k % 2 ? 'miteru' : 'eye', x - s.fx * 0.9, 1.4, z - s.fz * 0.9, 1.7, s.fx, 0, s.fz);
    }
  }
  void WALL_H;
}

/** 階段室の見た目と、上り/下りの調べるポイントを作る */
export function buildStairs(room: RoomInfo, ctx: FurnishCtx) {
  const door = room.doors[0];
  // ドアから見て奥の方向
  const fx = door ? door.inX : 0, fz = door ? door.inZ : 1;
  const mx = (room.x0 + room.x1) / 2, mz = (room.z0 + room.z1) / 2;
  const L = new Loc(ctx, room, mx, mz, fx, fz);
  const CON: Col = [0.4, 0.4, 0.38];
  // 上り階段（左側）
  for (let i = 0; i < 9; i++) {
    const h = (i + 1) * 0.3;
    L.box(-1.9, h / 2, -0.6 + i * 0.38, 1.9, h, 0.38, CON);
  }
  L.box(-1.9, 2.9, 2.5, 1.9, 0.02, 0.9, [0, 0, 0], true);
  L.collide(-1.9, 1.0, 1.9, 3.6);
  // 下り階段（右側）：黒い穴と手すり
  L.box(1.9, 0.012, 1.0, 1.8, 0.02, 3.4, [0, 0, 0], true);
  for (let i = 0; i < 4; i++) L.box(1.9, 0.02 - i * 0.0, -0.5 + i * 0.4, 1.8, 0.03, 0.05, CON);
  L.box(0.95, 0.5, 1.0, 0.05, 1.0, 3.5, METAL);
  L.collide(0.95, 1.0, 0.08, 3.5);
  L.collide(1.9, 1.3, 1.9, 3.0);
  // 中央の壁
  L.box(0, 1.5, 1.6, 0.16, 3.0, 2.8, [0.5, 0.5, 0.47]);
  L.collide(0, 1.6, 0.16, 2.8);
  const [ux, uz] = L.w(-1.9, -0.9);
  const [dx, dz] = L.w(1.9, -0.55);
  ctx.interact({ id: `stairs:up:${room.ch}`, kind: 'stairs', x: ux, y: 1.0, z: uz, range: 2.2, data: { dir: 'up', ch: room.ch }, enabled: true });
  ctx.interact({ id: `stairs:down:${room.ch}`, kind: 'stairs', x: dx, y: 0.7, z: dz, range: 2.2, data: { dir: 'down', ch: room.ch }, enabled: true });
  ctx.fixture(mx, mz, room.ch, 'flicker');
}
