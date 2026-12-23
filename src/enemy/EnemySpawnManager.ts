import * as THREE from 'three';
import { Enemy } from './Enemy';
import { AIWorld, hearNoise, playerLooksAt, updateCrawler, updateWatcher, vanish } from './EnemyAI';
import { CRAWLER, NOISE, WATCHER, WATCHER_STAGES, WatcherMode } from './EnemyConfig';
import type { Floor } from '../world/Floor';
import { rand } from '../util';

/**
 * 敵の出現を管理する。
 * - THE WATCHER は1体だけ。物語の段階（stage）に応じて、
 *   「遠くに立つ」「背後から近づく」「狩りに来る」を確率で選ぶ。
 * - プレイヤーの目の前に突然現れないよう、必ず
 *   「視界の外」か「十分遠い暗がり」に出す。
 */
export class EnemySpawnManager {
  watcher = new Enemy('watcher');
  crawlers: Enemy[] = [];
  private pool: Enemy[] = [];
  cooldown = 60;
  private floor: Floor | null = null;
  enabled = true;

  constructor(private scene: THREE.Scene) {
    scene.add(this.watcher.model.group);
    for (let i = 0; i < 3; i++) {
      const c = new Enemy('crawler');
      this.pool.push(c);
      scene.add(c.model.group);
    }
  }

  get all(): Enemy[] {
    return [this.watcher, ...this.crawlers];
  }

  /** 階を移動したとき。敵を配置し直す */
  setFloor(floor: Floor, stage: number, crawlersOn: boolean) {
    this.floor = floor;
    this.despawnWatcher();
    this.cooldown = Math.max(this.cooldown, stage >= 5 ? 4 : rand(18, 32));
    this.crawlers = [];
    for (const c of this.pool) { c.active = false; c.opacity = 0; c.setState('HIDDEN'); c.sync(0); }
    const spawns = crawlersOn ? CRAWLER.spawns[floor.def.id] ?? [] : [];
    spawns.forEach((ch, i) => {
      const room = floor.rooms.get(ch);
      if (!room) return;
      const c = this.pool[i];
      const [x, z] = floor.grid.center(room.cells[Math.floor(room.cells.length / 2)]);
      c.place(x, z);
      c.active = true;
      c.opacity = 1;
      c.setState('PATROL');
      c.waitT = rand(2, 6);
      c.heardCount = 0;
      this.crawlers.push(c);
    });
  }

  despawnWatcher() {
    const w = this.watcher;
    w.active = false;
    w.opacity = 0;
    w.sawHide = false;
    w.checks = [];
    w.checking = null;
    w.setState('HIDDEN');
    w.sync(0);
  }

  /** 指定位置に立たせる（イベント用） */
  scriptSight(x: number, z: number, dur: number, world: AIWorld, approach = false) {
    const w = this.watcher;
    w.place(x, z);
    w.active = true;
    w.mode = 'sight';
    w.observeDur = dur;
    w.willApproach = approach;
    w.lookedT = 0;
    w.opacity = 0;
    w.fx = world.player.x - x; w.fz = world.player.z - z;
    const n = Math.hypot(w.fx, w.fz) || 1; w.fx /= n; w.fz /= n;
    w.model.setReveal(world.stage);
    w.setState('OBSERVE');
    this.cooldown = Math.max(this.cooldown, 50);
  }

  /** 指定位置から狩りを始めさせる（イベント用） */
  scriptHunt(x: number, z: number, world: AIWorld, chaseNow = false) {
    const w = this.watcher;
    w.place(x, z);
    w.active = true;
    w.mode = 'hunt';
    w.lookedT = 0;
    w.repathT = 0;
    w.lastX = world.player.x; w.lastZ = world.player.z;
    w.model.setReveal(world.stage);
    w.setState(chaseNow ? 'CHASE' : 'APPROACH');
    w.lostT = 0;
    if (chaseNow) world.event(w, 'chase');
  }

  /** ランダム出現の抽選 */
  trySpawn(world: AIWorld, forced?: WatcherMode): boolean {
    const floor = this.floor!;
    const g = floor.grid, p = world.player;
    const cfg = WATCHER_STAGES[world.stage];
    const r = Math.random() * (cfg.weights.sight + cfg.weights.stalk + cfg.weights.hunt);
    let mode: WatcherMode = forced ?? (r < cfg.weights.sight ? 'sight' : r < cfg.weights.sight + cfg.weights.stalk ? 'stalk' : 'hunt');
    if (this.watcher.active) return false;
    const pcell = g.cellOf(p.x, p.z);
    const dm = g.distMap(pcell, true);
    const sight: number[] = [], far: number[] = [];
    for (const cell of floor.corridorCells) {
      const steps = dm[cell];
      if (steps < 0) continue;
      const [x, z] = g.center(cell);
      const dx = x - p.x, dz = z - p.z;
      const d = Math.hypot(dx, dz);
      const los = d < 30 && g.los(x, z, p.x, p.z);
      const inView = (dx * p.dirX + dz * p.dirZ) / (d || 1) > 0.45;
      // 遠くに立つ：見通せる位置。近めなら視界の外、遠ければ暗がりの奥
      if (los && d >= 10 && d <= 26 && (d >= 14 || !inView)) sight.push(cell);
      // 忍び寄る・狩る：見通せない位置で、歩いて7〜24マス
      // （脱出中＝最終段階は、行く手をふさいで詰まないよう、必ず背後側から現れる）
      if (!los && steps >= 7 && steps <= 24 && d >= 9 && (world.stage < 5 || (dx * p.dirX + dz * p.dirZ) / (d || 1) < 0.25)) far.push(cell);
    }
    if (mode === 'sight' && !sight.length) mode = cfg.weights.stalk > 0 ? 'stalk' : 'sight';
    let list = mode === 'sight' ? sight : far;
    if (!list.length) return false;
    // 段階が進むと、より近い場所から現れる
    if (mode !== 'sight' && world.stage >= 3) list = list.sort((a, b) => dm[a] - dm[b]).slice(0, Math.max(1, Math.ceil(list.length / 2)));
    const [x, z] = g.center(list[Math.floor(Math.random() * list.length)]);
    if (mode === 'sight') {
      this.scriptSight(x, z, rand(3.5, 8), world, world.stage >= 1 && Math.random() < 0.3);
    } else {
      this.scriptHunt(x, z, world);
      this.watcher.mode = mode;
      this.watcher.opacity = 0;
    }
    return true;
  }

  noise(x: number, z: number, radius: number, world: AIWorld) {
    // 姿を消している間も、大きな音を立てるほど早く現れる
    if (!this.watcher.active && world.stage >= 2 && radius >= NOISE.door) this.cooldown -= WATCHER.noiseLure;
    for (const e of this.all) {
      if (!e.active) continue;
      const d = Math.hypot(e.x - x, e.z - z);
      if (d < radius) hearNoise(e, world, x, z, 1 - d / radius);
    }
  }

  /** プレイヤーが隠れた瞬間に呼ぶ。見られていたら隠れても無駄 */
  onPlayerHide(world: AIWorld, sawBefore: (e: Enemy) => boolean) {
    for (const e of this.all) {
      if (!e.active || e.kind !== 'watcher') continue;
      e.sawHide = (e.state === 'CHASE' || e.state === 'OBSERVE') && sawBefore(e) && Math.hypot(e.x - world.player.x, e.z - world.player.z) < 22;
    }
  }
  onPlayerUnhide() {
    for (const e of this.all) e.sawHide = false;
  }

  vanishWatcher(world: AIWorld) {
    if (this.watcher.active) vanish(this.watcher, world);
  }

  update(dt: number, world: AIWorld): boolean {
    if (!this.floor) return false;
    const w = this.watcher;
    if (w.active) {
      updateWatcher(w, world, dt);
      if (!w.active) {
        const cd = WATCHER_STAGES[world.stage].cooldown;
        this.cooldown = rand(cd[0], cd[1]);
      }
    } else if (this.enabled && world.stage >= 1) {
      this.cooldown -= dt;
      if (this.cooldown <= 0) {
        if (!this.trySpawn(world)) this.cooldown = 7;
      }
    }
    for (const c of this.crawlers) if (c.active) updateCrawler(c, world, dt);
    for (const e of this.all) e.sync(dt);
    return w.active && w.opacity > 0.3 && playerLooksAt(w, world, 0.75);
  }
}
