import type { Enemy } from './Enemy';
import { CATCH_DIST, CRAWLER, WATCHER, WATCHER_STAGES } from './EnemyConfig';
import type { HideSpot } from '../world/Rooms';
import type { Grid } from '../world/Grid';
import { DIRS, EDGE_DOOR } from '../world/Grid';
import type { Player } from '../player/Player';
import type { Door } from '../world/Door';
import { rand } from '../util';

// 敵の「考える」部分。状態（state）ごとに行動を切り替える仕組み＝ステートマシン。

export interface AIWorld {
  grid: Grid;
  player: Player;
  lightOn: boolean;
  stage: number;
  /** この階の隠れ場所（ロッカー） */
  hides: HideSpot[];
  openDoor(d: Door): void;
  caught(e: Enemy): void;
  /** 状態が変わったときの演出用 */
  event(e: Enemy, name: 'chase' | 'vanish' | 'observe' | 'lost' | 'behind' | 'check'): void;
}

const dist = (e: Enemy, p: Player) => Math.hypot(e.x - p.x, e.z - p.z);

/** 敵からプレイヤーが見えるか */
export function canSeePlayer(e: Enemy, w: AIWorld): boolean {
  const p = w.player;
  if (p.hidden) return e.sawHide;
  const cfg = WATCHER_STAGES[w.stage];
  const d = dist(e, p);
  const range = w.lightOn ? cfg.viewRange * WATCHER.lightFactor : p.crouching ? cfg.viewRange * WATCHER.crouchFactor : cfg.viewRange;
  if (d > range) return false;
  if (d > 2.4) {
    const dot = ((p.x - e.x) * e.fx + (p.z - e.z) * e.fz) / d;
    if (dot < WATCHER.fovCos) return false;
  }
  return w.grid.los(e.x, e.z, p.x, p.z);
}

/** プレイヤーの視界に敵が入っているか */
export function playerLooksAt(e: Enemy, w: AIWorld, cos = 0.6): boolean {
  const p = w.player;
  const dx = e.x - p.x, dz = e.z - p.z;
  const d = Math.hypot(dx, dz);
  if (d > 32) return false;
  if (d > 0.5 && (dx * p.dirX + dz * p.dirZ) / d < cos) return false;
  return w.grid.los(e.x, e.z, p.x, p.z);
}

function face(e: Enemy, tx: number, tz: number, k = 1) {
  const dx = tx - e.x, dz = tz - e.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.01) return;
  e.fx += (dx / d - e.fx) * k;
  e.fz += (dz / d - e.fz) * k;
  const n = Math.hypot(e.fx, e.fz) || 1;
  e.fx /= n;
  e.fz /= n;
}

function pathTo(e: Enemy, w: AIWorld, x: number, z: number) {
  const g = w.grid;
  const from = g.cellOf(e.x, e.z), to = g.cellOf(x, z);
  e.path = g.findPath(from, to, true) ?? [];
}

/** 経路に沿って進む。到着したら true */
function follow(e: Enemy, w: AIWorld, speed: number, dt: number): boolean {
  const g = w.grid;
  e.moveSpeed = 0;
  if (!e.path.length) return true;
  const cur = g.cellOf(e.x, e.z);
  if (cur === e.path[0]) {
    const [cx, cz] = g.center(cur);
    if (Math.hypot(cx - e.x, cz - e.z) < 0.2 || e.path.length > 1) e.path.shift();
    if (!e.path.length) return true;
  }
  const next = e.path[0];
  // 次のマスとの間に閉じたドアがあれば、開けるまで少し待つ
  const diff = next - cur;
  let dir = -1;
  for (let d = 0; d < 4; d++) if (DIRS[d][0] + DIRS[d][1] * g.W === diff) dir = d;
  if (dir < 0) {
    // 経路からずれた → 作り直し
    const [tx, tz] = g.center(e.path[e.path.length - 1]);
    pathTo(e, w, tx, tz);
    return e.path.length === 0;
  }
  if (g.edges[cur * 4 + dir] === EDGE_DOOR) {
    const door = g.edgeDoor[cur * 4 + dir]!;
    if (!door.open) {
      if (door.locked) { e.path = []; return true; }
      // ドアの前まで進んでから開ける
      const dd = Math.hypot(door.x - e.x, door.z - e.z);
      if (dd > 0.9) {
        step(e, door.x, door.z, speed, dt);
        return false;
      }
      e.doorWait += dt;
      if (e.doorWait > (e.kind === 'crawler' ? 0.5 : WATCHER.doorTime[e.state === 'CHASE' ? 0 : 1])) {
        w.openDoor(door);
        e.doorWait = 0;
      }
      return false;
    }
  }
  const [tx, tz] = g.center(next);
  step(e, tx, tz, speed, dt);
  return false;
}

function step(e: Enemy, tx: number, tz: number, speed: number, dt: number) {
  const dx = tx - e.x, dz = tz - e.z;
  const d = Math.hypot(dx, dz);
  if (d < 1e-4) return;
  const m = Math.min(d, speed * dt);
  e.x += (dx / d) * m;
  e.z += (dz / d) * m;
  e.moveSpeed = speed;
  face(e, tx, tz, Math.min(1, dt * 8));
}

function checkCatch(e: Enemy, w: AIWorld): boolean {
  const p = w.player;
  if (p.hidden) {
    if (e.kind === 'watcher' && e.sawHide && Math.hypot(e.x - (p.hidden.x + p.hidden.fx), e.z - (p.hidden.z + p.hidden.fz)) < 1.2) {
      w.caught(e);
      return true;
    }
    return false;
  }
  const d = dist(e, p);
  if (d < (e.kind === 'crawler' ? CRAWLER.touch : CATCH_DIST) && w.grid.los(e.x, e.z, p.x, p.z)) {
    w.caught(e);
    return true;
  }
  return false;
}

function randomCellNear(w: AIWorld, x: number, z: number, maxSteps: number): number {
  const g = w.grid;
  const dm = g.distMap(g.cellOf(x, z), true);
  const c: number[] = [];
  for (let i = 0; i < dm.length; i++) if (dm[i] >= 2 && dm[i] <= maxSteps) c.push(i);
  return c.length ? c[Math.floor(Math.random() * c.length)] : g.cellOf(x, z);
}

function startSearch(e: Enemy, w: AIWorld) {
  e.setState('SEARCH');
  e.searchLeft = e.kind === 'crawler' ? 2 : WATCHER_STAGES[w.stage].searchPoints;
  e.waitT = 0;
  e.checking = null;
  // 見失った場所に近いロッカーから順に、開けて中を確かめる（段階が進むほど多く調べる）
  const n = e.kind === 'watcher' ? WATCHER_STAGES[w.stage].lockerChecks : 0;
  e.checks = n
    ? w.hides
        .map((h) => ({ h, d: Math.hypot(h.x - e.lastX, h.z - e.lastZ) }))
        .filter((o) => o.d < 10)
        .sort((a, b) => a.d - b.d)
        .slice(0, n)
        .map((o) => o.h)
    : [];
  pathTo(e, w, e.lastX, e.lastZ);
  w.event(e, 'lost');
}

// ================= THE WATCHER =================
export function updateWatcher(e: Enemy, w: AIWorld, dt: number) {
  const cfg = WATCHER_STAGES[w.stage];
  const p = w.player;
  const d = dist(e, p);
  e.timer += dt;
  e.moveSpeed = 0;

  switch (e.state) {
    case 'HIDDEN':
      e.opacity = 0;
      return;

    case 'OBSERVE': {
      e.opacity = Math.min(1, e.opacity + dt * 4);
      face(e, p.x, p.z, Math.min(1, dt * 3));
      const looked = playerLooksAt(e, w);
      if (looked) e.lookedT += dt;
      if (e.mode === 'sight') {
        if (e.timer > e.observeDur || d < 6.5 || (looked && w.lightOn && e.lookedT > 1.3 && d < 17)) {
          if (e.willApproach && d >= 6.5 && e.timer > 1.5) { e.mode = 'stalk'; e.setState('APPROACH'); }
          else vanish(e, w);
        }
      } else if (e.mode === 'hunt') {
        if (e.timer > e.observeDur) {
          if (canSeePlayer(e, w)) { e.setState('CHASE'); e.lostT = 0; w.event(e, 'chase'); }
          else { e.setState('APPROACH'); }
        } else if (d < 4 && cfg.canChase && canSeePlayer(e, w)) {
          // 近すぎる相手には、待たずに襲いかかる
          e.setState('CHASE'); e.lostT = 0; w.event(e, 'chase');
        }
      } else {
        // stalk：見られている間は動かない
        if (!looked) e.setState('APPROACH');
        else if (d < 5 && e.lookedT > 1.8) {
          if (cfg.canChase) { e.setState('CHASE'); e.lostT = 0; w.event(e, 'chase'); }
          else vanish(e, w);
        } else if (e.timer > 25) vanish(e, w);
      }
      break;
    }

    case 'DISAPPEAR':
      e.opacity -= dt * 3.2;
      if (e.opacity <= 0) {
        e.opacity = 0;
        e.setState('HIDDEN');
        e.active = false;
      }
      break;

    case 'APPROACH': {
      e.opacity = Math.min(1, e.opacity + dt * 3);
      if (e.mode === 'stalk') {
        if (playerLooksAt(e, w)) { e.setState('OBSERVE'); w.event(e, 'observe'); break; }
        if (d < 2.3) {
          if (cfg.canChase) { e.setState('CHASE'); e.lostT = 0; w.event(e, 'chase'); }
          else { w.event(e, 'behind'); vanish(e, w); }
          break;
        }
      } else {
        if (canSeePlayer(e, w)) {
          e.setState('OBSERVE');
          e.observeDur = rand(0.45, 0.9);
          e.lookedT = 0;
          e.lastX = p.x; e.lastZ = p.z;
          w.event(e, 'observe');
          break;
        }
      }
      if (e.timer > 75) { vanish(e, w); break; }
      e.repathT -= dt;
      if (e.repathT <= 0) {
        e.repathT = 0.8;
        if (!p.hidden) { e.lastX = p.x; e.lastZ = p.z; }
        pathTo(e, w, e.lastX, e.lastZ);
      }
      // 忍び寄るときは、見られていない間だけ素早く動く
      if (follow(e, w, cfg.approachSpeed * (e.mode === 'stalk' ? 1.7 : 1), dt) && p.hidden && e.mode !== 'stalk') startSearch(e, w);
      break;
    }

    case 'CHASE': {
      e.opacity = 1;
      const sees = canSeePlayer(e, w);
      if (sees) {
        e.lostT = 0;
        if (p.hidden) { e.lastX = p.hidden.x + p.hidden.fx; e.lastZ = p.hidden.z + p.hidden.fz; }
        else { e.lastX = p.x; e.lastZ = p.z; }
      } else e.lostT += dt;
      if (checkCatch(e, w)) return;
      // 間合いに入ったら一気に飛びかかる
      const spd = cfg.chaseSpeed * (sees && d < WATCHER.lungeDist ? WATCHER.lungeBoost : 1);
      if (sees && !p.hidden && d < 2.6) {
        // 目の前なら経路を使わず一直線に
        step(e, p.x, p.z, spd, dt);
        [e.x, e.z] = w.grid.resolve(e.x, e.z, 0.22, false);
      } else {
        e.repathT -= dt;
        if (e.repathT <= 0) {
          e.repathT = 0.35;
          // 見失った直後の2秒は、プレイヤーの行き先を少しだけ「読む」
          if (!sees && e.lostT < WATCHER.predict && !p.hidden) { e.lastX = p.x; e.lastZ = p.z; }
          pathTo(e, w, e.lastX, e.lastZ);
        }
        const arrived = follow(e, w, spd, dt);
        if (!sees && ((arrived && e.lostT > WATCHER.predict) || e.lostT > WATCHER.giveUp)) startSearch(e, w);
      }
      break;
    }

    case 'SEARCH': {
      e.opacity = 1;
      if (canSeePlayer(e, w)) {
        e.setState('CHASE'); e.lostT = 0; w.event(e, 'chase');
        break;
      }
      // 隠れていても、すぐそばで明かりを点けていたら気づかれる
      if (p.hidden && w.lightOn && d < 7.5 && w.grid.los(e.x, e.z, p.hidden.x + p.hidden.fx * 0.6, p.hidden.z + p.hidden.fz * 0.6)) {
        e.sawHide = true;
        e.setState('CHASE'); e.lostT = 0; w.event(e, 'chase');
        break;
      }
      if (e.checking) {
        // ロッカーの前まで行き、扉を開けて確かめる
        const h = e.checking;
        if (follow(e, w, cfg.approachSpeed * 1.5, dt)) {
          face(e, h.x, h.z, Math.min(1, dt * 6));
          e.waitT += dt;
          if (e.waitT > 1.1) {
            w.event(e, 'check');
            e.checking = null;
            e.waitT = 0.9;
            if (p.hidden === h) { e.sawHide = true; w.caught(e); return; }
          }
        }
        break;
      }
      if (e.waitT > 0) {
        e.waitT -= dt;
        // 見回す
        const a = Math.atan2(e.fx, e.fz) + dt * 1.4;
        e.fx = Math.sin(a); e.fz = Math.cos(a);
        if (e.waitT <= 0) {
          const next = e.checks.shift();
          if (next) {
            e.checking = next;
            e.waitT = 0;
            pathTo(e, w, next.x + next.fx * 0.85, next.z + next.fz * 0.85);
            break;
          }
          if (e.searchLeft-- <= 0) { vanish(e, w); break; }
          const [tx, tz] = w.grid.center(randomCellNear(w, e.lastX, e.lastZ, 7));
          pathTo(e, w, tx, tz);
        }
      } else if (follow(e, w, cfg.approachSpeed * 1.5, dt)) {
        e.waitT = rand(0.9, 1.8);
      }
      if (e.timer > 90) vanish(e, w);
      break;
    }

    case 'INVESTIGATE': {
      e.opacity = Math.min(1, e.opacity + dt * 3);
      if (canSeePlayer(e, w)) {
        e.mode = 'hunt';
        e.setState('OBSERVE'); e.observeDur = rand(0.4, 0.8); w.event(e, 'observe');
        break;
      }
      if (follow(e, w, cfg.approachSpeed * 1.8, dt)) startSearch(e, w);
      if (e.timer > 40) vanish(e, w);
      break;
    }
  }
}

export function vanish(e: Enemy, w: AIWorld) {
  if (e.state === 'DISAPPEAR' || e.state === 'HIDDEN') return;
  e.setState('DISAPPEAR');
  e.sawHide = false;
  w.event(e, 'vanish');
}

// ================= 這うもの =================
export function updateCrawler(e: Enemy, w: AIWorld, dt: number) {
  e.timer += dt;
  e.opacity = 1;
  e.moveSpeed = 0;
  if (e.heardT > 0) { e.heardT -= dt; if (e.heardT <= 0) e.heardCount = 0; }
  if (checkCatch(e, w)) return;
  // すぐそばを歩かれると、床の振動で気づく
  const pl = w.player;
  if (!pl.hidden && !pl.crouching && pl.speed > 1.2 && Math.hypot(e.x - pl.x, e.z - pl.z) < 3.2 && e.state !== 'CHASE') {
    e.lastX = pl.x; e.lastZ = pl.z;
    pathTo(e, w, pl.x, pl.z);
    e.setState('CHASE');
    w.event(e, 'chase');
  }
  switch (e.state) {
    case 'PATROL':
      if (e.waitT > 0) { e.waitT -= dt; break; }
      if (follow(e, w, CRAWLER.patrolSpeed, dt)) {
        e.waitT = rand(1, 4);
        const [tx, tz] = w.grid.center(randomCellNear(w, e.x, e.z, 14));
        pathTo(e, w, tx, tz);
      }
      break;
    case 'INVESTIGATE':
      if (follow(e, w, CRAWLER.investigateSpeed, dt)) {
        e.waitT += dt;
        const a = Math.atan2(e.fx, e.fz) + dt * 2;
        e.fx = Math.sin(a); e.fz = Math.cos(a);
        if (e.waitT > 5) { e.setState('PATROL'); e.waitT = 0; }
      } else e.waitT = 0;
      break;
    case 'CHASE':
      if (follow(e, w, CRAWLER.chaseSpeed, dt)) {
        e.waitT += dt;
        if (e.waitT > 1.2) {
          // 音のした場所に何もなければ、その周りを嗅ぎ回る
          e.setState('INVESTIGATE'); e.waitT = 0;
          const [tx, tz] = w.grid.center(randomCellNear(w, e.x, e.z, 3));
          pathTo(e, w, tx, tz);
        }
      } else e.waitT = 0;
      break;
    default:
      e.setState('PATROL');
  }
}

/** 物音を聞いたときの反応。loud は 0〜1（近いほど大きい） */
export function hearNoise(e: Enemy, w: AIWorld, x: number, z: number, loud: number) {
  if (e.kind === 'crawler') {
    e.heardCount++;
    e.heardT = 4;
    e.lastX = x; e.lastZ = z;
    pathTo(e, w, x, z);
    e.waitT = 0;
    if (e.state === 'CHASE') return;
    if (e.heardCount >= 2 || loud > 0.35) {
      e.setState('CHASE');
      w.event(e, 'chase');
    } else e.setState('INVESTIGATE');
  } else {
    // 物音がすれば、探している最中でも近づいている最中でも、そこへ向かう
    if (w.stage < 2 || loud < 0.08) return;
    const st = e.state;
    if (st === 'SEARCH' || st === 'INVESTIGATE' || (st === 'APPROACH' && e.mode !== 'stalk') || (st === 'OBSERVE' && e.mode === 'sight' && WATCHER_STAGES[w.stage].canChase && loud > 0.3)) {
      e.lastX = x; e.lastZ = z;
      e.mode = 'hunt';
      e.checking = null;
      if (st !== 'INVESTIGATE') e.setState('INVESTIGATE');
      pathTo(e, w, x, z);
    }
  }
}
