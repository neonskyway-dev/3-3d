import type { EnemyKind, EnemyState, WatcherMode } from './EnemyConfig';
import type { HideSpot } from '../world/Rooms';
import { buildCrawler, buildWatcher, EnemyModel } from './EnemyAppearance';

/** 敵1体ぶんのデータ（位置・状態・見た目）。考える処理は EnemyAI.ts にある */
export class Enemy {
  model: EnemyModel;
  x = 0;
  z = 0;
  fx = 0;
  fz = 1;
  state: EnemyState = 'HIDDEN';
  mode: WatcherMode = 'sight';
  /** 現在の状態になってからの秒数 */
  timer = 0;
  path: number[] = [];
  repathT = 0;
  doorWait = 0;
  lastX = 0;
  lastZ = 0;
  /** プレイヤーを見失ってからの秒数 */
  lostT = 0;
  /** プレイヤーに見つめられている秒数 */
  lookedT = 0;
  /** プレイヤーが隠れる瞬間を見たか */
  sawHide = false;
  observeDur = 4;
  willApproach = false;
  searchLeft = 0;
  waitT = 0;
  opacity = 0;
  moveSpeed = 0;
  animT = Math.random() * 10;
  soundT = 0;
  /** 直近に聞いた物音の回数（這うもの用） */
  heardCount = 0;
  heardT = 0;
  active = false;
  /** これから開けて調べるロッカー */
  checks: HideSpot[] = [];
  checking: HideSpot | null = null;

  constructor(public kind: EnemyKind) {
    this.model = kind === 'watcher' ? buildWatcher() : buildCrawler();
    this.model.setOpacity(0);
  }

  setState(s: EnemyState) {
    this.state = s;
    this.timer = 0;
    this.doorWait = 0;
  }

  place(x: number, z: number) {
    this.x = x;
    this.z = z;
    this.path = [];
  }

  sync(dt: number) {
    this.animT += dt;
    this.model.group.position.set(this.x, 0, this.z);
    this.model.group.rotation.y = Math.atan2(this.fx, this.fz);
    this.model.setOpacity(this.opacity);
    if (this.opacity > 0.01) this.model.animate(this.animT, this.moveSpeed, this.state === 'CHASE');
  }

  /** 捕まえた瞬間の姿勢に切り替える／戻す */
  setKill(on: boolean) {
    this.model.kill = on;
  }
}
