// 敵の強さ・速さなどの調整値をここにまとめる（バランス調整はこのファイルだけ触ればよい）

/** 敵の状態。HIDDEN〜CHASE が基本5状態、残りは補助状態 */
export type EnemyState =
  | 'HIDDEN' // 隠れている（姿なし）
  | 'OBSERVE' // 立ち止まって観察する
  | 'DISAPPEAR' // 姿を消す
  | 'APPROACH' // 接近する
  | 'CHASE' // 追跡する
  | 'SEARCH' // 見失った後、周辺を探す
  | 'INVESTIGATE' // 物音のした場所を調べる
  | 'PATROL'; // 徘徊（這うもの専用）

export type EnemyKind = 'watcher' | 'crawler';
export type WatcherMode = 'sight' | 'stalk' | 'hunt';

export interface WatcherStage {
  chaseSpeed: number;
  approachSpeed: number;
  viewRange: number;
  canChase: boolean;
  /** 次に現れるまでの秒数 [最小, 最大] */
  cooldown: [number, number];
  /** 出現パターンの比率 */
  weights: { sight: number; stalk: number; hunt: number };
  searchPoints: number;
  /** 見失ったとき、近くのロッカーを何個まで開けて調べるか */
  lockerChecks: number;
}

/** 物語の進行（stage 0〜5）で THE WATCHER が進化する */
/** 物語の進行（stage 0〜5）で THE WATCHER が進化する。プレイヤーの走る速さは 4.9 */
export const WATCHER_STAGES: WatcherStage[] = [
  { chaseSpeed: 0, approachSpeed: 0, viewRange: 0, canChase: false, cooldown: [9999, 9999], weights: { sight: 1, stalk: 0, hunt: 0 }, searchPoints: 0, lockerChecks: 0 },
  { chaseSpeed: 4.3, approachSpeed: 1.7, viewRange: 15, canChase: false, cooldown: [45, 90], weights: { sight: 0.6, stalk: 0.4, hunt: 0 }, searchPoints: 3, lockerChecks: 0 },
  { chaseSpeed: 4.6, approachSpeed: 2.1, viewRange: 17, canChase: true, cooldown: [35, 70], weights: { sight: 0.2, stalk: 0.35, hunt: 0.45 }, searchPoints: 5, lockerChecks: 0 },
  { chaseSpeed: 4.9, approachSpeed: 2.4, viewRange: 19, canChase: true, cooldown: [26, 52], weights: { sight: 0.1, stalk: 0.3, hunt: 0.6 }, searchPoints: 6, lockerChecks: 1 },
  { chaseSpeed: 5.15, approachSpeed: 2.7, viewRange: 21, canChase: true, cooldown: [18, 38], weights: { sight: 0.05, stalk: 0.25, hunt: 0.7 }, searchPoints: 7, lockerChecks: 2 },
  { chaseSpeed: 5.05, approachSpeed: 3.0, viewRange: 24, canChase: true, cooldown: [4, 7], weights: { sight: 0, stalk: 0, hunt: 1 }, searchPoints: 7, lockerChecks: 2 },
];

/** THE WATCHER 共通の強さ */
export const WATCHER = {
  /** 視野の広さ（正面からの角度の余弦。小さいほど広い）。0.15 ≒ 左右およそ81度 */
  fovCos: 0.15,
  /** しゃがんでいるときの見つかりにくさ（視認距離の倍率） */
  crouchFactor: 0.7,
  /** 明かりを点けているときの見つかりやすさ */
  lightFactor: 1.6,
  /** 見失ってから追跡をあきらめるまでの秒数 */
  giveUp: 15,
  /** 見失った後、プレイヤーの位置を「読み」続ける秒数 */
  predict: 4.5,
  /** すぐ近く（m）では一気に飛びかかる */
  lungeDist: 3.2,
  lungeBoost: 1.22,
  /** ドアを開けるのにかかる秒数 [追跡中, それ以外] */
  doorTime: [0.22, 0.6],
  /** 姿を消している間も、大きな物音がするたびに次の出現が早まる秒数 */
  noiseLure: 5,
};

export const CRAWLER = {
  patrolSpeed: 1.15,
  investigateSpeed: 3.3,
  chaseSpeed: 4.7,
  touch: 1.1,
  /** 各階の初期位置（部屋の文字） */
  spawns: { 3: ['b', 'k'], 4: ['m'], [-1]: ['d', 'e', 'k'] } as Record<number, string[]>,
};

export const CATCH_DIST = 1.15;
/** プレイヤーの出す音の届く距離（m） */
export const NOISE = { run: 19, walk: 7.5, crouch: 0, door: 13, breaker: 40 };
