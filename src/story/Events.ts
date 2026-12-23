import type { Game } from '../core/Game';
import type { Enemy } from '../enemy/Enemy';
import { rand } from '../util';

// 恐怖演出とストーリーイベントの台本。
// 「いつ・どこで・何が起きるか」をここにまとめている。
// 物語で決まった演出（1回だけ）と、ランダムに起きる演出を組み合わせる。

export class StoryEvents {
  private timers: { t: number; fn: () => void }[] = [];
  private blackoutT = rand(140, 260);
  private peekT = rand(100, 200);
  private phoneT = 0;
  private startT = 0;

  constructor(private g: Game) {}

  reset() {
    this.timers = [];
    this.blackoutT = rand(140, 260);
    this.peekT = rand(100, 200);
    this.phoneT = 0;
    this.startT = 0;
    this.syncYuma();
  }

  /** ゲーム内時間で sec 秒後に実行する */
  after(sec: number, fn: () => void) {
    this.timers.push({ t: sec, fn });
  }

  private once(id: string): boolean {
    const s = this.g.story;
    if (s.has('ev_' + id)) return false;
    s.set('ev_' + id);
    return true;
  }

  private syncYuma() {
    const f = this.g.hospital.current;
    if (f?.named.yuma) f.named.yuma.visible = !this.g.story.has('escape');
  }

  // ---------- 敵の状態が変わったときの演出 ----------
  enemyEvent(e: Enemy, name: 'chase' | 'vanish' | 'observe' | 'lost' | 'behind' | 'check') {
    const g = this.g;
    if (e.kind === 'crawler') {
      if (name === 'chase') g.audio.crawler(e.x, e.z, true);
      return;
    }
    switch (name) {
      case 'observe':
        // 音が突然消える
        g.audio.silence(3.5);
        break;
      case 'chase':
        g.audio.sting(0.8);
        g.flashlight.glitch(0.8);
        break;
      case 'vanish':
        g.flashlight.glitch(0.5);
        if (g.lighting.blackoutT <= 0) g.lighting.blackout(0.5);
        break;
      case 'check':
        // ロッカーの扉を乱暴に開ける音
        g.audio.clang(e.x, e.z, 1);
        break;
      case 'behind':
        g.audio.whisper();
        g.flashlight.glitch(1.4);
        g.hud.toast('……首筋に、息がかかった気がした。');
        break;
    }
  }

  // ---------- 資料・アイテム・階の移動 ----------
  onDoc(id: string, first: boolean) {
    const g = this.g;
    if (!first) return;
    if (id === 'd_phone') {
      this.after(1.2, () => {
        g.audio.clang(g.player.x - 20, g.player.z - 20, 1.6);
        g.hud.toast('……上の階から、物音がした。');
      });
    } else if (id === 'd_or_record') {
      this.after(1, () => {
        g.audio.crawler(g.player.x + 6, g.player.z + 6, true);
        g.hud.toast('……部屋の外で、何かが床を這っている。');
      });
    } else if (id === 'd_kurose_final') {
      this.after(1.5, () => {
        g.lighting.blackout(5);
        g.audio.thud(g.player.x, g.player.z + 8, 1.5);
        g.hud.toast('——扉の小窓の向こうを、何かが横切った。');
      });
      this.after(7, () => g.enemies.trySpawn(g.world, 'hunt'));
    } else if (id === 'd_letter') {
      g.hud.toast('……母の字だ。悠真に、見せなければ。', 4);
    } else if (id === 'd_research') {
      this.after(2, () => g.lighting.blackout(3));
    }
  }

  onItem(ref: string) {
    const g = this.g;
    if (ref === 'key_pediatric' && this.once('ped')) {
      this.after(2.5, () => {
        g.lighting.blackout(4);
        g.audio.silence(4);
        g.hud.toast('空気が変わった。……何かが、こちらに気づいた。', 4);
      });
      this.after(7, () => g.enemies.trySpawn(g.world, 'hunt'));
    } else if (ref === 'musicbox' && this.once('box')) {
      g.audio.musicBox(false, 0.16);
      this.after(7, () => {
        g.lighting.blackout(3);
        g.hud.toast('……廊下に、誰かいる。', 3);
        g.enemies.trySpawn(g.world, 'stalk');
      });
    } else if (ref === 'card_b1') {
      g.hud.toast('地下への入口は、1階の西階段だ。', 4);
    }
  }

  onFloor(id: number, first: boolean) {
    const g = this.g;
    this.syncYuma();
    if (g.story.has('escape')) {
      if (id === 1) g.hud.toast('正面玄関へ！', 3);
      g.enemies.cooldown = 5;
      return;
    }
    if (id === -1 && first) this.after(3, () => g.hud.toast('空気が違う。……壁の中で、何かがたくさん動いている。', 4.5));
  }

  onTape(id: string, first: boolean) {
    const g = this.g;
    g.lighting.blackout(1.5);
    if (!first) return;
    const n = ['tape1_seen', 'tape2_seen', 'tape3_seen'].filter((f) => g.story.has(f)).length;
    g.hud.toast(n >= 3 ? 'すべてのテープを見た。——あの子は、怪物ではない。' : `テープを見た。（${n} / 3）`, 4);
    this.peekT = Math.min(this.peekT, 12);
    void id;
  }

  afterCCTV() {
    const g = this.g;
    this.after(1.2, () => {
      g.lighting.blackout(2.5);
      g.audio.silence(6);
      // ロビーの奥に立たせる（北の廊下から見える位置）
      g.enemies.scriptSight(27, 23, 18, g.world);
    });
    this.after(4, () => g.hud.toast('……今の映像は、「現在」のロビーだった。', 4));
  }

  afterPower() {
    const g = this.g;
    g.save(true);
    g.enemies.cooldown = Math.min(g.enemies.cooldown, 14);
    this.after(2, () => g.hud.toast('——音を立てすぎた。壁の中のものが、集まってくる。', 4));
  }

  // ---------- 最終場面（観察室） ----------
  finalScene() {
    const g = this.g, s = g.story;
    if (s.has('escape')) { g.hud.toast('悠真「行こう。早く！」'); return; }
    const tapes = ['tape1_seen', 'tape2_seen', 'tape3_seen'].every((f) => s.has(f));
    const proof = s.has('read_letter') || s.hasItem('musicbox');
    const truth = s.hasItem('musicbox') && s.has('read_kurose') && s.has('read_letter') && tapes;
    const intro = s.has('met_yuma')
      ? ['悠真は、モニターから目を離さない。']
      : [
          '椅子に座った悠真は、振り向かなかった。',
          '悠真「……来るなって、言っただろ」',
          '悠真「見ろよ。真ん中のモニター。兄ちゃんだ」',
          '画面の中。観察室の隅に、天井まで届く影が立っている。\n——この部屋の、すぐ後ろに。',
          '悠真「俺が見てる間は、動かないんだ。\n目を離したら、あいつは誰かを探しに行く」',
          '悠真「だから、俺はここにいる。兄ちゃんを一人にできない」',
        ];
    s.set('met_yuma');
    g.screens.dialogue(intro, () => {
      g.screens.choice('どうする？', [
        {
          label: '「一緒に帰ろう」',
          sub: proof ? '家族の証を見せる' : '説得する材料は、何もない',
          fn: () => {
            s.set('final_choice');
            if (!proof) { g.ending('B'); return; }
            g.screens.dialogue(
              [
                s.has('read_letter') ? '佳澄の手紙を渡した。\n悠真「……母さんの字だ」' : 'オルゴールを見せた。\n悠真「これ……母さんが、よく口ずさんでた曲だ」',
                '悠真「……壊すな、閉じ込めるな、か」',
                '悠真「分かった。今は帰る。でも、いつか必ず迎えに来る」',
                '悠真が椅子から立ち上がった、その瞬間。\nモニターが一斉に消えた。',
                '——見ていた者が、いなくなった。\nあれが、動き出す。',
              ],
              () => this.startEscape()
            );
          },
        },
        ...(truth
          ? [{
              label: '透の名前を呼び、オルゴールを鳴らす',
              sub: 'あの子を、眠らせる',
              fn: () => { s.set('final_choice'); g.ending('D'); },
            }]
          : []),
        {
          label: '装置の電源を落とす',
          sub: 'すべてを止める',
          fn: () => { s.set('final_choice'); g.ending('E'); },
        },
        { label: '……まだ、やり残したことがある', fn: () => {} },
      ]);
    });
  }

  private startEscape() {
    const g = this.g;
    g.story.set('escape');
    this.syncYuma();
    g.save(true);
    g.lighting.powered.delete(-1);
    g.lighting.blackout(6);
    g.audio.sting(0.9);
    g.enemies.cooldown = 5;
    g.hud.toast('悠真「走れ！」', 3);
  }

  // ---------- 毎フレーム ----------
  update(dt: number) {
    const g = this.g, p = g.player, s = g.story;
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const t = this.timers[i];
      t.t -= dt;
      if (t.t <= 0) { this.timers.splice(i, 1); t.fn(); }
    }
    const floor = g.floor, id = floor.def.id;
    const reg = floor.grid.regionAt(p.x, p.z);
    const stage = s.stage();
    if (s.has('escape')) return;

    // 1F：入ってすぐ、背後で玄関が閉まる
    if (id === 1 && !s.has('ev_start')) {
      this.startT += dt;
      if (this.startT > 4 || p.z < 26) {
        s.set('ev_start');
        g.audio.slam();
        g.hud.toast('背後で、玄関の扉が閉まる音がした。', 4);
      }
    }
    // 2F：廊下の奥に立つ影（最初の目撃）
    if (id === 2 && reg === '.' && this.once('2f_sight')) {
      const x = Math.min(p.x + 17, 50);
      g.enemies.scriptSight(x, 7, 5, g.world);
      g.audio.silence(5);
      g.audio.sting(0.35);
    }
    // 2F：ナースステーションの電話
    if (id === 2 && s.has('ev_2f_sight') && !s.has('ev_phone')) {
      const d = Math.hypot(p.x - 14.4, p.z - 23.5);
      if (d < 4) {
        s.set('ev_phone');
        g.hud.toast('受話器を見た。……コードは、途中で千切れている。', 4);
      } else if (d < 22) {
        this.phoneT -= dt;
        if (this.phoneT <= 0) { this.phoneT = 3.6; g.audio.phoneRing(11.3, 23.5); }
      }
    }
    // 3F：最初の停電
    if (id === 3 && reg === '.' && this.once('3f_dark')) {
      g.lighting.blackout(6);
      g.audio.crawler(p.x + 10, p.z, false);
      g.hud.toast('明かりが落ちた。……カチ、カチ、と何かが鳴っている。', 4.5);
    }
    // 4F：オルゴール
    if (id === 4 && reg === '.' && this.once('4f_box')) {
      g.audio.musicBox(false, 0.05);
      g.hud.toast('……どこかで、オルゴールが鳴っている。', 4);
    }
    // 4F：研究室のガラス越し
    if (id === 4 && reg === 'i' && this.once('mirror')) {
      g.enemies.scriptSight(45.4, 14, 30, g.world);
      g.audio.silence(5);
      this.after(1.5, () => g.hud.toast('ガラスの向こうに——', 2.5));
    }

    // ---- ランダムな演出 ----
    if (stage >= 1) {
      this.blackoutT -= dt;
      if (this.blackoutT <= 0) {
        this.blackoutT = rand(150, 320) - stage * 15;
        g.lighting.blackout(rand(4, 11));
        g.audio.thud(p.x + rand(-10, 10), p.z + rand(-10, 10), 0.8);
      }
      this.peekT -= dt;
      if (this.peekT <= 0) this.peekT = this.doorPeek() ? rand(160, 300) : 9;
    }
  }

  /** 少し先のドアがひとりでに開き、その奥に立っている */
  private doorPeek(): boolean {
    const g = this.g, p = g.player, grid = g.floor.grid;
    if (g.enemies.watcher.active || p.hidden || g.chased) return false;
    for (const d of g.floor.doors) {
      if (d.open || d.locked) continue;
      const dx = d.x - p.x, dz = d.z - p.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 6 || dist > 12) continue;
      if ((dx * p.dirX + dz * p.dirZ) / dist < 0.55) continue;
      // プレイヤーが部屋の外側（廊下側）にいて、戸口が見通せること
      const ox = d.x - d.inX * 0.5, oz = d.z - d.inZ * 0.5;
      if (!grid.los(p.x, p.z, ox, oz)) continue;
      if (grid.regionAt(p.x, p.z) === d.roomCh) continue;
      d.setOpen(true);
      g.audio.door(d.x, d.z, true);
      g.enemies.scriptSight(d.x + d.inX * 0.9, d.z + d.inZ * 0.9, rand(2.5, 4.5), g.world);
      return true;
    }
    return false;
  }
}
