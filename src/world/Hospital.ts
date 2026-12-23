import * as THREE from 'three';
import { Floor } from './Floor';
import { floorDef } from './FloorData';

/** 病院全体。階は初めて入るときに作り、以後は使い回す（メモリと読み込み時間の節約） */
export class Hospital {
  private floors = new Map<number, Floor>();
  current: Floor | null = null;
  /** 取得済みアイテム（階を作り直すときに除外する） */
  taken = new Set<string>();
  /** ドアの状態（セーブ用）: id → 'u'(解錠) / 'o'(開) */
  doorState = new Map<string, string>();
  seenStore = new Map<number, Uint8Array>();

  constructor(private scene: THREE.Scene) {}

  get(id: number): Floor {
    let f = this.floors.get(id);
    if (!f) {
      f = new Floor(floorDef(id), this.taken);
      for (const d of f.doors) {
        const st = this.doorState.get(d.id);
        if (st) {
          d.locked = false;
          if (st === 'o') d.setOpen(true, true);
        }
      }
      const seen = this.seenStore.get(id);
      if (seen) f.seen.set(seen);
      this.floors.set(id, f);
    }
    return f;
  }

  setFloor(id: number): Floor {
    if (this.current) this.scene.remove(this.current.group);
    this.current = this.get(id);
    this.scene.add(this.current.group);
    return this.current;
  }

  /** ドア状態を保存用に集める */
  collectDoorState(): [string, string][] {
    for (const f of this.floors.values())
      for (const d of f.doors) {
        if (d.open) this.doorState.set(d.id, 'o');
        else if (d.lock && !d.locked) this.doorState.set(d.id, 'u');
        else this.doorState.delete(d.id);
      }
    return [...this.doorState.entries()];
  }

  collectSeen(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const f of this.floors.values()) this.seenStore.set(f.def.id, f.seen);
    for (const [id, arr] of this.seenStore) out[id] = Array.from(arr).join('');
    return out;
  }

  /** すべて作り直す（ロード時・ニューゲーム時） */
  reset(taken: string[], doors: [string, string][], seen: Record<string, string> = {}) {
    if (this.current) this.scene.remove(this.current.group);
    for (const f of this.floors.values()) f.dispose();
    this.floors.clear();
    this.current = null;
    this.taken = new Set(taken);
    this.doorState = new Map(doors);
    this.seenStore.clear();
    for (const k of Object.keys(seen)) this.seenStore.set(Number(k), Uint8Array.from(seen[k].split('').map(Number)));
  }
}
