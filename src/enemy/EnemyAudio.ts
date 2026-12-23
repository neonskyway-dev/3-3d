import type { AudioManager } from '../audio/AudioManager';
import type { Enemy } from './Enemy';
import { clamp, rand } from '../util';

/**
 * 敵ごとの音の特徴。
 * - 観察者：足音がほとんどしない。代わりに低いうなりと耳鳴り、周囲の音が消える。
 * - 這うもの：カチカチという音と、体を引きずる音が常に聞こえる。
 */
export function updateEnemyAudio(audio: AudioManager, enemies: Enemy[], px: number, pz: number, looked: boolean, dt: number): { near: number; chased: boolean } {
  let drone = 0, growl = 0, tin = 0, chased = false, near = 0;
  for (const e of enemies) {
    if (!e.active || e.opacity < 0.05) continue;
    const d = Math.hypot(e.x - px, e.z - pz);
    if (e.kind === 'watcher') {
      const prox = clamp(1 - d / 20, 0, 1);
      near = Math.max(near, prox);
      drone = Math.max(drone, prox * (e.state === 'CHASE' ? 1 : 0.7));
      if (e.state === 'OBSERVE' && looked) tin = Math.max(tin, 0.4 + prox * 0.6);
      if (e.state === 'CHASE') {
        growl = Math.max(growl, clamp(1 - d / 26, 0.15, 1));
        chased = true;
        e.soundT -= dt;
        if (e.soundT <= 0) { e.soundT = 0.42; audio.watcherStep(e.x, e.z); }
      }
    } else {
      e.soundT -= dt;
      if (e.soundT <= 0) {
        const fast = e.state === 'CHASE';
        e.soundT = fast ? rand(0.25, 0.45) : e.state === 'INVESTIGATE' ? rand(0.5, 0.9) : rand(1.1, 2.6);
        audio.crawler(e.x, e.z, fast);
      }
      if (e.state === 'CHASE' && d < 14) chased = true;
      near = Math.max(near, clamp(1 - d / 10, 0, 1) * 0.5);
    }
  }
  audio.setDrone(drone);
  audio.setGrowl(growl);
  audio.setTinnitus(tin);
  return { near, chased };
}
