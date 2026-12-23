import * as THREE from 'three';
import { Batch, Col } from './Batch';
import { CELL, FloorDef, GRID_H, GRID_W, RoomDef, WALL_H, WALL_T } from './FloorData';
import { DIRS, EDGE_DOOR, EDGE_OPEN, EDGE_WALL, Grid } from './Grid';
import { Door } from './Door';
import { SignAtlas, textures } from './Textures';
import { assets } from '../core/Assets';
import { buildStairs, furnishRoom, FurnishCtx, HideSpot, Interactable, RoomInfo } from './Rooms';
import { ITEMS, ItemDef } from '../story/Items';
import { mulberry32 } from '../util';

// 1つの階（フロア）を丸ごと組み立てる。
// 設計図（FloorData）→ 壁・床・天井・ドア・家具・照明・アイテム を生成する。

export interface Fixture {
  x: number; z: number; room: string;
  mode: 'on' | 'flicker' | 'off';
  mesh: THREE.Mesh | null;
  level: number;
  seed: number;
}

export interface ItemInstance {
  def: ItemDef;
  mesh: THREE.Mesh;
  it: Interactable;
}

interface Mats {
  wall: Record<string, THREE.Material>;
  floor: THREE.Material; tile: THREE.Material; concrete: THREE.Material; ceiling: THREE.Material;
  props: THREE.Material; glow: THREE.Material; door: THREE.Material; glass: THREE.Material;
  decal: Record<string, THREE.Material>;
}
let mats: Mats | null = null;
function materials(): Mats {
  if (mats) return mats;
  const t = textures();
  // 実写ベースの画像（色・凹凸・ざらつき）があればそれを使い、無ければプログラムで描いた絵を使う
  const std = (name: string, fallback: THREE.Texture, rough: number, extra: THREE.MeshStandardMaterialParameters = {}) => {
    const c = assets.tex[name + '_c'], n = assets.tex[name + '_n'], a = assets.tex[name + '_a'];
    if (!c) return new THREE.MeshStandardMaterial({ map: fallback, roughness: rough, metalness: 0, ...extra });
    return new THREE.MeshStandardMaterial({
      map: c, normalMap: n ?? null, roughnessMap: a ?? null, aoMap: a ?? null, aoMapIntensity: 0.9,
      roughness: a ? 1 : rough, metalness: 0, ...extra,
    });
  };
  const decal: Record<string, THREE.Material> = {};
  for (const k of Object.keys(t.decals)) {
    decal[k] = new THREE.MeshStandardMaterial({ map: t.decals[k], transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 });
  }
  decal.clock = new THREE.MeshStandardMaterial({ map: t.clock, transparent: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 });
  mats = {
    wall: { normal: std('wall', t.wall, 0.92), surgery: std('wallsurg', t.wallSurgery, 0.8, { roughness: 0.75 }), basement: std('wallbase', t.wallBasement, 0.96) },
    floor: std('floor', t.floor, 0.5, { roughness: 0.62, normalScale: new THREE.Vector2(0.8, 0.8) }),
    tile: std('tile', t.floorTile, 0.38, { roughness: 0.55 }),
    concrete: std('conc', t.floorConcrete, 0.9),
    ceiling: std('ceil', t.ceiling, 0.95),
    props: new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: assets.tex.prop_a ? 0.85 : 0.72, metalness: 0.08,
      map: assets.tex.prop_c ?? null, normalMap: assets.tex.prop_n ?? null, roughnessMap: assets.tex.prop_a ?? null,
      normalScale: new THREE.Vector2(0.7, 0.7),
    }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
    door: new THREE.MeshStandardMaterial({ map: t.door, roughness: 0.55, metalness: 0.1, normalMap: assets.tex.prop_n ?? null, normalScale: new THREE.Vector2(0.5, 0.5) }),
    glass: new THREE.MeshStandardMaterial({ color: 0x8fa8a8, transparent: true, opacity: 0.16, roughness: 0.08, metalness: 0.2, depthWrite: false }),
    decal,
  };
  return mats;
}

const OPEN_RE = /[.0-9]/;
const isOpenRegion = (r: string | null) => !!r && OPEN_RE.test(r);
const isUpper = (ch: string) => ch >= 'A' && ch <= 'Z';
const TILE_TYPES = new Set(['or', 'icu', 'autopsy', 'morgue', 'toilet', 'laundry', 'xray']);
const WINDOW_TYPES = new Set(['corridor', 'ward', 'office', 'lounge', 'waiting', 'director', 'meeting', 'library', 'exam', 'play']);
const CLOCK_TYPES = new Set(['nurse', 'reception', 'lounge', 'office', 'meeting', 'director', 'or', 'ward', 'final']);

const itemGeo: Record<string, THREE.BufferGeometry> = {};
function geoFor(kind: string, ref?: string): THREE.BufferGeometry {
  const k = kind === 'thing' ? ref! : kind;
  if (itemGeo[k]) return itemGeo[k];
  let g: THREE.BufferGeometry;
  switch (k) {
    case 'doc': g = new THREE.BoxGeometry(0.22, 0.012, 0.3); break;
    case 'key': g = new THREE.BoxGeometry(0.11, 0.02, 0.05); break;
    case 'battery': g = new THREE.CylinderGeometry(0.03, 0.03, 0.12, 8); break;
    case 'tape': g = new THREE.BoxGeometry(0.2, 0.03, 0.11); break;
    case 'save': g = new THREE.BoxGeometry(0.3, 0.035, 0.4); break;
    case 'musicbox': g = new THREE.BoxGeometry(0.16, 0.1, 0.12); break;
    default: g = new THREE.BoxGeometry(0.34, 0.16, 0.24);
  }
  itemGeo[k] = g;
  return g;
}
const ITEM_COLORS: Record<string, [number, number]> = {
  doc: [0xcfc9b0, 0x33301f], key: [0xb99a3a, 0x4a3a08], battery: [0x3f7a4a, 0x0c2a12], tape: [0x18181a, 0x101018],
  save: [0x7a1c1c, 0x3a0808], musicbox: [0x6a4a2a, 0x2a1a08], lockbox: [0x4a4f52, 0x0a0a0a],
};

export class Floor {
  group = new THREE.Group();
  grid: Grid;
  rooms = new Map<string, RoomInfo>();
  doors: Door[] = [];
  interactables: Interactable[] = [];
  hideSpots: HideSpot[] = [];
  fixtures: Fixture[] = [];
  items: ItemInstance[] = [];
  seen = new Uint8Array(GRID_W * GRID_H);
  corridorCells: number[] = [];
  named: Record<string, THREE.Mesh> = {};

  constructor(public def: FloorDef, taken: Set<string>) {
    this.grid = new Grid(def.map);
    this.build(taken);
  }

  private roomDef(ch: string): RoomDef {
    if (ch === '.') return { name: '廊下', type: 'corridor' };
    return this.def.rooms[ch] ?? { name: '', type: 'storage' };
  }

  private build(taken: Set<string>) {
    const { def, grid } = this;
    const M = materials();
    const rng = mulberry32(1000 + def.id * 77);
    const wallB = new Batch(1 / 3, 1 / WALL_H);
    const floorB = new Batch(0.5), tileB = new Batch(0.5), concB = new Batch(0.4), ceilB = new Batch(0.5);
    const props = new Batch(1), glow = new Batch(1), glassB = new Batch(1), signB = new Batch(1);
    const atlas = new SignAtlas();
    const doorGeo = new THREE.BoxGeometry(0.98, 2.1, 0.05);
    const decalGeo = new THREE.PlaneGeometry(1, 1);

    // ---- 1) 部屋の情報を集める ----
    for (let cz = 0; cz < grid.H; cz++)
      for (let cx = 0; cx < grid.W; cx++) {
        const raw = grid.rawChar(cx, cz);
        if (raw === '#') continue;
        const ch = grid.region(cx, cz)!;
        const cell = grid.idx(cx, cz);
        if (raw === ':') grid.blocked[cell] = 1;
        let r = this.rooms.get(ch);
        if (!r) {
          r = { ch, def: this.roomDef(ch), cells: [], x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, doors: [], slots: [], floorSlots: [] };
          this.rooms.set(ch, r);
        }
        r.cells.push(cell);
        r.x0 = Math.min(r.x0, cx * CELL); r.x1 = Math.max(r.x1, (cx + 1) * CELL);
        r.z0 = Math.min(r.z0, cz * CELL); r.z1 = Math.max(r.z1, (cz + 1) * CELL);
        if (isOpenRegion(ch) && raw !== ':') this.corridorCells.push(cell);
        // 床と天井
        const type = r.def.type;
        const fb = TILE_TYPES.has(type) ? tileB : def.theme === 'basement' ? concB : def.theme === 'surgery' && type !== 'corridor' ? tileB : floorB;
        fb.plane(cx * CELL, cz * CELL, (cx + 1) * CELL, (cz + 1) * CELL, 0, true);
        ceilB.plane(cx * CELL, cz * CELL, (cx + 1) * CELL, (cz + 1) * CELL, WALL_H, false);
      }

    const doorEligible = (cx: number, cz: number, d: number): boolean => {
      const raw = grid.rawChar(cx, cz);
      if (!isUpper(raw)) return false;
      const reg = raw.toLowerCase();
      const all: number[] = [], open: number[] = [];
      for (let k = 0; k < 4; k++) {
        const nr = grid.region(cx + DIRS[k][0], cz + DIRS[k][1]);
        if (nr && nr !== reg) {
          all.push(k);
          if (isOpenRegion(nr)) open.push(k);
        }
      }
      return (open.length ? open : all).includes(d);
    };
    const isGlass = (a: string, b: string | null) => !!b && !!def.glass?.some((g) => (g[0] === a && g[1] === b) || (g[1] === a && g[0] === b));

    const wallPiece = (mx: number, mz: number, axis: 'x' | 'z', a: number, b: number, y0: number, y1: number, collide = true) => {
      const len = b - a, mid = (a + b) / 2;
      const cx = axis === 'x' ? mx + mid : mx, cz = axis === 'z' ? mz + mid : mz;
      const sx = axis === 'x' ? len : WALL_T, sz = axis === 'z' ? len : WALL_T;
      wallB.box(cx, (y0 + y1) / 2, cz, sx, y1 - y0, sz);
      if (collide && y0 < 1.5) grid.addCollider({ x0: cx - sx / 2, x1: cx + sx / 2, z0: cz - sz / 2, z1: cz + sz / 2, kind: 'wall', active: true });
    };

    // ---- 2) 壁とドア ----
    const H = CELL / 2, E = H + WALL_T / 2;
    for (let cz = 0; cz < grid.H; cz++)
      for (let cx = 0; cx < grid.W; cx++) {
        const reg = grid.region(cx, cz);
        if (!reg) continue;
        const cell = grid.idx(cx, cz);
        for (let d = 0; d < 4; d++) {
          const nx = cx + DIRS[d][0], nz = cz + DIRS[d][1];
          const nreg = grid.region(nx, nz);
          const opp = (d + 2) % 4;
          if (nreg === reg || (isOpenRegion(reg) && isOpenRegion(nreg))) {
            grid.edges[cell * 4 + d] = EDGE_OPEN;
            continue;
          }
          if (nreg && d !== 1 && d !== 2) continue; // 内側の辺は東・南側から1回だけ処理
          const axis: 'x' | 'z' = d % 2 === 0 ? 'x' : 'z';
          const mx = d === 1 ? (cx + 1) * CELL : d === 3 ? cx * CELL : (cx + 0.5) * CELL;
          const mz = d === 2 ? (cz + 1) * CELL : d === 0 ? cz * CELL : (cz + 0.5) * CELL;
          const mine = doorEligible(cx, cz, d);
          const theirs = !!nreg && doorEligible(nx, nz, opp);
          if (nreg && (mine || theirs)) {
            // ドアのある壁
            const rx = mine ? cx : nx, rz = mine ? cz : nz;
            const rch = grid.region(rx, rz)!;
            const inX = mine ? -DIRS[d][0] : DIRS[d][0], inZ = mine ? -DIRS[d][1] : DIRS[d][1];
            wallPiece(mx, mz, axis, -E, -0.5, 0, WALL_H);
            wallPiece(mx, mz, axis, 0.5, E, 0, WALL_H);
            wallPiece(mx, mz, axis, -0.5, 0.5, 2.1, WALL_H, false);
            const FR: Col = [0.2, 0.22, 0.22];
            for (const s of [-0.5, 0.5]) props.box(axis === 'x' ? mx + s : mx, 1.05, axis === 'z' ? mz + s : mz, axis === 'x' ? 0.05 : WALL_T + 0.04, 2.1, axis === 'z' ? 0.05 : WALL_T + 0.04, FR);
            const slideCell = axis === 'x' ? grid.region(rx + 1, rz) : grid.region(rx, rz + 1);
            const slide = slideCell === rch ? 1 : -1;
            const rdef = this.roomDef(rch);
            const col = grid.addCollider({
              x0: axis === 'x' ? mx - 0.5 : mx - WALL_T / 2, x1: axis === 'x' ? mx + 0.5 : mx + WALL_T / 2,
              z0: axis === 'z' ? mz - 0.5 : mz - WALL_T / 2, z1: axis === 'z' ? mz + 0.5 : mz + WALL_T / 2,
              kind: 'door', active: true,
            });
            const door = new Door(`${def.id}:${cx},${cz},${d}`, mx, mz, axis, slide, rdef.lock ?? null, rch, rdef.name, col, doorGeo, M.door, inX, inZ);
            this.doors.push(door);
            this.group.add(door.mesh);
            this.rooms.get(rch)!.doors.push(door);
            grid.edges[cell * 4 + d] = EDGE_DOOR;
            grid.edgeDoor[cell * 4 + d] = door;
            const ncell = grid.idx(nx, nz);
            grid.edges[ncell * 4 + opp] = EDGE_DOOR;
            grid.edgeDoor[ncell * 4 + opp] = door;
            this.interactables.push({ id: 'door:' + door.id, kind: 'door', x: mx, y: 1.15, z: mz, range: 2.0, noLos: true, data: door, enabled: true });
            // 部屋名プレート（廊下側）
            const uv = atlas.add(rdef.name);
            signB.sign(mx - inX * (WALL_T / 2 + 0.012), 2.42, mz - inZ * (WALL_T / 2 + 0.012), 0.92, 0.23, -inX, -inZ, uv);
          } else if (nreg && isGlass(reg, nreg)) {
            wallPiece(mx, mz, axis, -E, E, 0, 0.9);
            wallPiece(mx, mz, axis, -E, E, 2.3, WALL_H, false);
            glassB.box(mx, 1.6, mz, axis === 'x' ? CELL : 0.03, 1.4, axis === 'z' ? CELL : 0.03);
            grid.edges[cell * 4 + d] = EDGE_WALL;
            grid.edges[grid.idx(nx, nz) * 4 + opp] = EDGE_WALL;
          } else {
            wallPiece(mx, mz, axis, -E, E, 0, WALL_H);
            grid.edges[cell * 4 + d] = EDGE_WALL;
            if (nreg) grid.edges[grid.idx(nx, nz) * 4 + opp] = EDGE_WALL;
            // 廊下側の壁には手すりと腰板（病院らしさ）。地下は代わりに壁を這う配管
            for (const [side, r] of [[-1, reg], [1, nreg]] as [number, string | null][]) {
              if (!r || !isOpenRegion(r)) continue;
              if (def.id === 1 && d === 2 && cz === grid.H - 1 && (cx === 13 || cx === 14)) continue; // 正面玄関
              const ox = DIRS[d][0] * side, oz = DIRS[d][1] * side;
              const off = WALL_T / 2;
              const along = (o: number, y: number, t: number, h: number, c: Col) =>
                props.box(mx + ox * (off + o), y, mz + oz * (off + o), axis === 'x' ? CELL : t, h, axis === 'z' ? CELL : t, c);
              if (def.theme === 'basement') {
                along(0.06, 2.55, 0.09, 0.09, [0.32, 0.2, 0.14]);
                along(0.05, 2.38, 0.05, 0.05, [0.24, 0.26, 0.27]);
              } else {
                along(0.07, 0.86, 0.05, 0.06, [0.36, 0.26, 0.17]);
                along(0.02, 0.86, 0.04, 0.03, [0.2, 0.2, 0.2]);
                along(0.012, 0.32, 0.024, 0.2, [0.3, 0.33, 0.31]);
              }
            }
            // 外壁の窓・正面玄関
            const outside = !grid.inside(nx, nz);
            const isEntrance = def.id === 1 && d === 2 && cz === grid.H - 1 && (cx === 13 || cx === 14);
            const ix = -DIRS[d][0], iz = -DIRS[d][1];
            if (isEntrance) {
              glow.box(mx + ix * 0.1, 1.2, mz + iz * 0.1, 1.84, 2.3, 0.02, [0.012, 0.02, 0.035]);
              props.box(mx + ix * 0.1, 2.4, mz + iz * 0.1, 2.0, 0.1, 0.08, [0.15, 0.16, 0.17]);
              props.box(mx + ix * 0.1 + (cx === 13 ? 0.95 : -0.95), 1.2, mz + iz * 0.1, 0.08, 2.4, 0.08, [0.15, 0.16, 0.17]);
              props.box(mx + ix * 0.12 + (cx === 13 ? 0.7 : -0.7), 1.1, mz + iz * 0.13, 0.04, 0.5, 0.04, [0.6, 0.6, 0.6]);
            } else if (outside && def.id > 0 && WINDOW_TYPES.has(this.roomDef(reg).type) && (cx + cz) % 2 === 0) {
              const px = mx + ix * (WALL_T / 2 + 0.01), pz = mz + iz * (WALL_T / 2 + 0.01);
              glow.box(px, 1.65, pz, axis === 'x' ? 1.3 : 0.02, 1.1, axis === 'z' ? 1.3 : 0.02, [0.014, 0.022, 0.04]);
              const FR: Col = [0.25, 0.26, 0.25];
              props.box(px + ix * 0.01, 1.65, pz + iz * 0.01, axis === 'x' ? 0.04 : 0.03, 1.1, axis === 'z' ? 0.04 : 0.03, FR);
              props.box(px + ix * 0.01, 1.65, pz + iz * 0.01, axis === 'x' ? 1.3 : 0.03, 0.04, axis === 'z' ? 1.3 : 0.03, FR);
              props.box(px + ix * 0.04, 1.07, pz + iz * 0.04, axis === 'x' ? 1.4 : 0.1, 0.05, axis === 'z' ? 1.4 : 0.1, FR);
            }
          }
        }
      }

    // ---- 3) 家具 ----
    const ctx: FurnishCtx = {
      floorId: def.id, grid, props, glow, rng,
      collide: (x0, z0, x1, z1) => { grid.addCollider({ x0, z0, x1, z1, kind: 'prop', active: true }); },
      interact: (it) => this.interactables.push(it),
      hide: (h) => this.hideSpots.push(h),
      decal: (kind, x, y, z, size, nx, ny, nz) => {
        const m = new THREE.Mesh(decalGeo, M.decal[kind]);
        m.position.set(x + nx * 0.006, y + ny * 0.006, z + nz * 0.006);
        m.scale.set(size, size, 1);
        if (ny > 0.5) m.rotation.x = -Math.PI / 2;
        else m.rotation.y = Math.atan2(nx, nz);
        m.matrixAutoUpdate = false;
        m.updateMatrix();
        this.group.add(m);
      },
      fixture: (x, z, room, mode) => this.addFixture(x, z, room, mode, rng, props),
      named: (name, batch) => {
        const m = batch.mesh(M.props);
        this.named[name] = m;
        this.group.add(m);
      },
    };
    for (const room of this.rooms.values()) {
      const type = room.def.type;
      if (type === 'stairs') buildStairs(room, ctx);
      else if (type === 'elevator') {
        props.box((room.x0 + room.x1) / 2, 1.5, (room.z0 + room.z1) / 2, 3.2, 3.0, 3.2, [0.2, 0.21, 0.22]);
      }
      furnishRoom(room, ctx);
      // 照明器具
      if (type === 'stairs' || type === 'elevator') continue;
      if (isOpenRegion(room.ch)) {
        for (const cell of room.cells) {
          const cx = cell % grid.W, cz = Math.floor(cell / grid.W);
          if ((cx + 2 * cz) % 3 !== 0 || grid.blocked[cell]) continue;
          const [x, z] = grid.center(cell);
          this.addFixture(x, z, room.ch, room.def.light, rng, props);
        }
      } else {
        const mx = (room.x0 + room.x1) / 2, mz = (room.z0 + room.z1) / 2;
        if (room.cells.length >= 24) {
          this.addFixture(mx - (room.x1 - room.x0) / 4, mz, room.ch, room.def.light, rng, props);
          this.addFixture(mx + (room.x1 - room.x0) / 4, mz, room.ch, room.def.light, rng, props);
        } else this.addFixture(mx, mz, room.ch, room.def.light, rng, props);
      }
      // 3時で止まった時計
      if (CLOCK_TYPES.has(type) && rng() < 0.6) {
        for (const cell of room.cells) {
          let done = false;
          for (let d = 0; d < 4 && !done; d++) {
            if (grid.edges[cell * 4 + d] !== EDGE_WALL) continue;
            const [x, z] = grid.center(cell);
            ctx.decal('clock', x + DIRS[d][0] * (1 - WALL_T / 2 - 0.004), 2.3, z + DIRS[d][1] * (1 - WALL_T / 2 - 0.004), 0.36, -DIRS[d][0], 0, -DIRS[d][1]);
            done = true;
          }
          if (done) break;
        }
      }
    }

    // 瓦礫
    for (let cell = 0; cell < grid.W * grid.H; cell++) {
      if (!grid.blocked[cell]) continue;
      const [x, z] = grid.center(cell);
      for (let i = 0; i < 16; i++) {
        const s = 0.4 + rng() * 0.9, h = 0.3 + rng() * 1.2;
        props.box(x + (rng() - 0.5) * 1.3, h / 2 + rng() * 0.5, z + (rng() - 0.5) * 1.3, s, h, s * (0.5 + rng()), [0.3 + rng() * 0.1, 0.3 + rng() * 0.1, 0.28]);
      }
      props.box(x, 2.4, z, 2.0, 1.3, 2.0, [0.25, 0.25, 0.24]);
      grid.addCollider({ x0: x - 1, z0: z - 1, x1: x + 1, z1: z + 1, kind: 'wall', active: true });
    }
    // 廊下の染み
    for (let i = 0; i < 7; i++) {
      const cell = this.corridorCells[Math.floor(rng() * this.corridorCells.length)];
      const [x, z] = grid.center(cell);
      ctx.decal(rng() < 0.7 ? 'blood' : 'hand', x + (rng() - 0.5), 0.02, z + (rng() - 0.5), 1 + rng() * 1.4, 0, 1, 0);
    }

    // 正面玄関
    if (def.id === 1) {
      this.interactables.push({ id: 'entrance', kind: 'entrance', x: 28, y: 1.2, z: 31.8, range: 2.6, noLos: true, enabled: true });
      const uv = atlas.add('霧坂総合病院　正面玄関', true);
      signB.sign(28, 2.7, 32 - WALL_T / 2 - 0.02, 1.84, 0.46, 0, -1, uv);
    }

    // ---- 4) アイテム ----
    const byRoom = new Map<string, ItemDef[]>();
    for (const it of ITEMS) {
      if (it.floor !== def.id) continue;
      if (!byRoom.has(it.room)) byRoom.set(it.room, []);
      byRoom.get(it.room)!.push(it);
    }
    for (const [ch, list] of byRoom) {
      const room = this.rooms.get(ch);
      if (!room) { console.error('item room missing', def.label, ch); continue; }
      const slots = [...room.slots];
      for (let i = slots.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [slots[i], slots[j]] = [slots[j], slots[i]];
      }
      const fl = [...room.floorSlots];
      for (const item of list) {
        if (item.id === 'd_plaque') {
          // 壁に掛かった銘板
          const cell = room.cells.find((c) => [0, 1, 2, 3].some((d) => grid.edges[c * 4 + d] === EDGE_WALL) && ![0, 1, 2, 3].some((d) => grid.edges[c * 4 + d] === EDGE_DOOR))!;
          const d = [0, 1, 2, 3].find((k) => grid.edges[cell * 4 + k] === EDGE_WALL)!;
          const [cx, cz] = grid.center(cell);
          const wx = cx + DIRS[d][0] * (1 - WALL_T / 2 - 0.03), wz = cz + DIRS[d][1] * (1 - WALL_T / 2 - 0.03);
          const pm = new THREE.Mesh(new THREE.BoxGeometry(DIRS[d][0] ? 0.04 : 0.9, 0.6, DIRS[d][1] ? 0.04 : 0.9), new THREE.MeshStandardMaterial({ color: 0x8a6d2c, emissive: 0x2a1f08, roughness: 0.35, metalness: 0.7 }));
          pm.position.set(wx, 1.5, wz);
          this.group.add(pm);
          const pi: Interactable = { id: 'item:' + item.id, kind: 'item', x: wx - DIRS[d][0] * 0.1, y: 1.5, z: wz - DIRS[d][1] * 0.1, range: 2.4, data: item, enabled: true };
          this.interactables.push(pi);
          this.items.push({ def: item, mesh: pm, it: pi });
          continue;
        }
        const pos = slots.pop() ?? fl.splice(Math.floor(rng() * fl.length), 1)[0] ?? [(room.x0 + room.x1) / 2, 0.03, (room.z0 + room.z1) / 2];
        const rot = rng() * Math.PI;
        if (taken.has(item.id) && !item.fixed) continue;
        const gk = item.kind === 'thing' ? item.ref! : item.kind;
        const [c, e] = ITEM_COLORS[gk] ?? ITEM_COLORS.lockbox;
        const mat = new THREE.MeshStandardMaterial({ color: c, emissive: e, emissiveIntensity: item.must ? 1.0 : 0.6, roughness: 0.7 });
        const mesh = new THREE.Mesh(geoFor(item.kind, item.ref), mat);
        const hh = gk === 'battery' ? 0.03 : gk === 'musicbox' ? 0.05 : gk === 'lockbox' ? 0.08 : 0.01;
        mesh.position.set(pos[0], pos[1] + hh, pos[2]);
        mesh.rotation.y = rot;
        if (gk === 'battery') mesh.rotation.z = Math.PI / 2;
        this.group.add(mesh);
        const inter: Interactable = { id: 'item:' + item.id, kind: 'item', x: pos[0], y: pos[1] + 0.05, z: pos[2], range: pos[1] < 0.3 ? 2.3 : 2.0, data: item, enabled: true };
        this.interactables.push(inter);
        this.items.push({ def: item, mesh, it: inter });
      }
    }

    // ---- 5) まとめて形にする ----
    const add = (b: Batch, m: THREE.Material, cast = false, receive = true) => {
      if (b.empty) return;
      const mesh = b.mesh(m);
      mesh.castShadow = cast;
      mesh.receiveShadow = receive;
      this.group.add(mesh);
    };
    add(wallB, M.wall[def.theme], true);
    add(floorB, M.floor); add(tileB, M.tile); add(concB, M.concrete); add(ceilB, M.ceiling);
    add(props, M.props, true); add(glow, M.glow); add(glassB, M.glass);
    if (!signB.empty) this.group.add(signB.mesh(new THREE.MeshStandardMaterial({ map: atlas.texture, roughness: 0.8 })));
  }

  private addFixture(x: number, z: number, room: string, forced: 'on' | 'flicker' | 'off' | undefined, rng: () => number, props: Batch) {
    let mode: Fixture['mode'] = forced ?? (rng() < this.def.power ? (rng() < 0.6 ? 'flicker' : 'on') : 'off');
    if (forced === undefined && rng() < 0) mode = 'off';
    props.box(x, WALL_H - 0.04, z, 1.3, 0.08, 0.34, [0.5, 0.5, 0.48]);
    // 蛍光灯の管。点く可能性のあるものだけ個別のメッシュにする（描画回数の節約）
    let mesh: THREE.Mesh | null = null;
    if (mode !== 'off' || this.def.id === -1) {
      mesh = new THREE.Mesh(Floor.tubeGeo, new THREE.MeshBasicMaterial({ color: 0x0c0d0c }));
      mesh.position.set(x, WALL_H - 0.095, z);
      this.group.add(mesh);
    } else props.box(x, WALL_H - 0.095, z, 1.2, 0.03, 0.22, [0.3, 0.31, 0.3]);
    this.fixtures.push({ x, z, room, mode, mesh, level: 0, seed: rng() * 100 });
  }
  static tubeGeo = new THREE.BoxGeometry(1.2, 0.03, 0.22);

  removeItem(id: string) {
    const i = this.items.findIndex((x) => x.def.id === id);
    if (i < 0) return;
    const inst = this.items[i];
    this.group.remove(inst.mesh);
    inst.it.enabled = false;
    this.items.splice(i, 1);
  }

  /** 階段室に出たときの立ち位置 */
  stairSpawn(ch: string): { x: number; z: number; yaw: number } {
    const room = this.rooms.get(ch)!;
    const door = room.doors[0];
    const mx = (room.x0 + room.x1) / 2, mz = (room.z0 + room.z1) / 2;
    if (!door) return { x: mx, z: mz, yaw: 0 };
    return { x: mx - door.inX * 1.6, z: mz - door.inZ * 1.6, yaw: Math.atan2(door.inX, door.inZ) };
  }

  update(dt: number) {
    for (const d of this.doors) d.update(dt);
  }

  dispose() {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry && !Object.values(itemGeo).includes(m.geometry) && m.geometry !== Floor.tubeGeo) {
        // 共有していない形状だけ解放
        if (m.geometry.type === 'BufferGeometry') m.geometry.dispose();
      }
    });
  }
}
