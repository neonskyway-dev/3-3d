import { SceneManager } from './Scene';
import { Hospital } from '../world/Hospital';
import { Lighting } from '../world/Lighting';
import type { Floor } from '../world/Floor';
import type { Interactable } from '../world/Rooms';
import type { Door } from '../world/Door';
import { CELL } from '../world/FloorData';
import { Player } from '../player/Player';
import { Controls } from '../player/Controls';
import { Flashlight } from '../player/Flashlight';
import { AudioManager } from '../audio/AudioManager';
import { HUD } from '../ui/HUD';
import { Screens } from '../ui/Screens';
import { MainMenu } from '../ui/MainMenu';
import { MobileControls } from '../ui/MobileControls';
import { StoryManager, StorySave } from '../story/StoryManager';
import { CCTV, DOCS, INTRO, TAPES } from '../story/Documents';
import { ItemDef, KEY_NAMES } from '../story/Items';
import { ENDINGS } from '../story/Endings';
import { StoryEvents } from '../story/Events';
import { EnemySpawnManager } from '../enemy/EnemySpawnManager';
import { AIWorld, canSeePlayer } from '../enemy/EnemyAI';
import { updateEnemyAudio } from '../enemy/EnemyAudio';
import { NOISE } from '../enemy/EnemyConfig';
import type { Enemy } from '../enemy/Enemy';
import { el, isTouch, lerp, rand } from '../util';

// ゲーム全体の司令塔。各部品（描画・プレイヤー・敵・物語・UI・音）をつなぐ。

type State = 'menu' | 'play' | 'transition' | 'dead' | 'ending';

interface SaveData {
  v: number;
  floor: number; x: number; z: number; yaw: number;
  story: StorySave;
  battery: number; spares: number;
  taken: string[];
  doors: [string, string][];
  seen: Record<string, string>;
  time: number;
  fails: Record<string, number>;
}

const SAVE_KEY = 'am3_hospital_save_v1';
const END_KEY = 'am3_hospital_endings_v1';
const BREAKERS = ['照明', '主幹', '観察系', '換気'];
const BREAKER_ORDER = ['主幹', '換気', '観察系', '照明'];

const DEATH_TIPS = [
  '背の高い影は、こちらが見ている間は動かないことがある。目を離した分だけ近づいてくる。',
  'ロッカーに隠れてやり過ごせる。ただし、見られている最中に隠れても無駄だ。',
  'あれは、見失った場所のいちばん近くのロッカーを開けて確かめる。隠れるなら、角を二つ曲がった先だ。',
  '大きな音を立てるほど、あれは早く現れる。走るのは、逃げるときだけにすること。',
  '走れば逃げ切れる。角を曲がり、扉を閉め、視界から消えること。',
  '這うものは目が見えない。しゃがんで歩けば足音は消える。ただし、すぐ横を立って歩けば床の振動で気づかれる。',
  '隠れている間は懐中電灯を消すこと。',
  '扉を閉めると、追ってくるものを少しだけ足止めできる。',
];

export class Game {
  sm: SceneManager;
  hospital: Hospital;
  lighting: Lighting;
  player = new Player();
  controls: Controls;
  flashlight: Flashlight;
  audio = new AudioManager();
  hud: HUD;
  screens: Screens;
  menu: MainMenu;
  mobile: MobileControls | null = null;
  story = new StoryManager();
  enemies: EnemySpawnManager;
  events: StoryEvents;
  state: State = 'menu';
  floor!: Floor;
  playTime = 0;
  private last = 0;
  private target: Interactable | null = null;
  private mapT = 0;
  private fails: Record<string, number> = {};
  private memSave: string | null = null;
  private resumeEl: HTMLElement;
  private shake = 0;
  private deadT = 0;
  private killer: Enemy | null = null;
  private noLock = new URLSearchParams(location.search).has('nolock');
  world: AIWorld;
  /** 追われているか（演出用） */
  chased = false;

  constructor(canvas: HTMLCanvasElement, ui: HTMLElement) {
    this.sm = new SceneManager(canvas);
    this.hospital = new Hospital(this.sm.scene);
    this.lighting = new Lighting(this.sm.scene, isTouch ? 2 : 3);
    this.controls = new Controls(canvas);
    this.flashlight = new Flashlight(this.sm.camera);
    this.flashlight.setShadows(this.sm.high);
    this.sm.onQuality = (high) => this.flashlight.setShadows(high);
    this.enemies = new EnemySpawnManager(this.sm.scene);
    this.hud = new HUD(ui);
    if (isTouch) {
      document.body.classList.add('touch-mode');
      this.mobile = new MobileControls(ui, this.controls);
    }
    this.resumeEl = el('div', 'resume', ui, 'クリックで再開');
    this.resumeEl.addEventListener('click', () => { this.audio.init(); this.controls.lock(); });
    this.screens = new Screens(ui);
    this.screens.onChange = (open) => this.onScreen(open);
    this.screens.onKeySound = () => this.audio.key();
    this.menu = new MainMenu(ui, { start: () => this.startNew(), cont: () => this.continueGame() });
    this.events = new StoryEvents(this);

    this.world = {
      grid: null as any, player: this.player, lightOn: false, stage: 0, hides: [],
      openDoor: (d) => this.enemyOpensDoor(d),
      caught: (e) => this.caught(e),
      event: (e, name) => this.events.enemyEvent(e, name),
    };

    this.player.onStep = (loud) => {
      this.audio.step(loud, this.floor.def.theme !== 'normal');
      const r = loud > 0.8 ? NOISE.run : loud > 0.3 ? NOISE.walk : NOISE.crouch;
      if (r > 0) this.noise(this.player.x, this.player.z, r);
    };
    this.flashlight.onAutoReload = () => { this.audio.click(); this.hud.toast('電池を交換した。'); };
    this.flashlight.onDead = () => this.hud.toast('電池が切れた。……予備もない。');
    this.story.onObjective = (t) => { if (this.state === 'play') this.hud.objective(t); };
    this.story.onHint = () => this.hud.toast('メモに新しいヒントが追加された。', 4);

    document.addEventListener('pointerlockchange', () => {
      // 画面（資料・メニュー等）を開いている間はマウスを固定しない
      if (this.controls.locked && (this.screens.open || this.state !== 'play')) { this.controls.unlock(); return; }
      if (!this.controls.locked && this.state === 'play' && !this.screens.open && !isTouch && !this.noLock) this.openNotes();
    });
    canvas.addEventListener('click', () => {
      if (this.state === 'play' && !this.screens.open && !isTouch) this.controls.lock();
    });
    window.addEventListener('beforeunload', (e) => {
      if (this.state === 'play') { e.preventDefault(); e.returnValue = ''; }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'play' && !this.screens.open && isTouch) this.openNotes();
    });

    this.showMenu();
    requestAnimationFrame((t) => this.loop(t));
  }

  // ==================== 開始・終了 ====================
  private endingsFound(): string[] {
    try { return JSON.parse(localStorage.getItem(END_KEY) ?? '[]'); } catch { return []; }
  }
  private readSave(): SaveData | null {
    let raw: string | null = this.memSave;
    try { raw = localStorage.getItem(SAVE_KEY) ?? raw; } catch { /* 保存領域が使えない環境 */ }
    if (!raw) return null;
    try {
      const d = JSON.parse(raw) as SaveData;
      return d.v === 1 ? d : null;
    } catch { return null; }
  }

  showMenu() {
    this.state = 'menu';
    this.controls.enabled = false;
    this.controls.unlock();
    this.hud.show(false);
    this.mobile?.show(false);
    this.audio.stopAll();
    this.audio.ambient(false);
    this.hud.fade.style.opacity = '0';
    this.hud.red.style.opacity = '0';
    this.hud.locker.classList.remove('on');
    this.menu.show(true, !!this.readSave(), this.endingsFound().length);
  }

  private startNew() {
    this.audio.init();
    this.menu.show(false);
    this.state = 'transition';
    this.hud.fade.style.opacity = '1';
    this.audio.setStatic(0.6);
    this.screens.tape(INTRO, 'phone', () => {
      this.audio.setStatic(0);
      this.screens.dialogue(
        ['動画が送られてきたのは、9日前。', '悠真は、まだ帰ってこない。', '午前2時41分。\n霧坂総合病院　正面玄関。'],
        () => {
          this.story.reset();
          this.fails = {};
          this.playTime = 0;
          this.hospital.reset([], []);
          this.flashlight.battery = 100;
          this.flashlight.spares = 1;
          this.flashlight.on = true;
          this.lighting.powered.clear();
          this.events.reset();
          this.enterFloor(1, 28, 29.6, 0);
          this.story.set('visited_1');
          this.save(true);
          this.beginPlay();
        }
      );
    });
  }

  private continueGame() {
    this.audio.init();
    this.menu.show(false);
    if (!this.load()) { this.startNew(); return; }
    this.beginPlay();
  }

  private beginPlay() {
    this.state = 'play';
    this.hud.show(true);
    this.mobile?.show(true);
    this.hud.fade.style.opacity = '0';
    this.hud.red.style.opacity = '0';
    this.audio.ambient(true);
    this.controls.clear();
    this.controls.enabled = true;
    if (!isTouch) this.controls.lock();
    const o = this.story.objective();
    if (o) this.hud.objective(o.text);
  }

  private enterFloor(id: number, x: number, z: number, yaw: number) {
    this.floor = this.hospital.setFloor(id);
    this.world.grid = this.floor.grid;
    this.world.hides = this.floor.hideSpots;
    this.player.place(x, z, yaw);
    this.hud.locker.classList.remove('on');
    this.audio.setBreath(0);
    this.enemies.setFloor(this.floor, this.story.stage(), true);
    this.markSeen();
  }

  // ==================== セーブ ====================
  save(silent = false) {
    const d: SaveData = {
      v: 1, floor: this.floor.def.id, x: this.player.x, z: this.player.z, yaw: this.player.yaw,
      story: this.story.save(), battery: this.flashlight.battery, spares: this.flashlight.spares,
      taken: [...this.hospital.taken], doors: this.hospital.collectDoorState(), seen: this.hospital.collectSeen(),
      time: this.playTime, fails: this.fails,
    };
    this.memSave = JSON.stringify(d);
    try { localStorage.setItem(SAVE_KEY, this.memSave); } catch { /* メモリ上にだけ保持 */ }
    if (!silent) this.hud.toast('——記録した。');
  }

  private load(): boolean {
    const d = this.readSave();
    if (!d) return false;
    this.story.load(d.story);
    this.fails = d.fails ?? {};
    this.playTime = d.time;
    this.hospital.reset(d.taken, d.doors, d.seen);
    this.flashlight.battery = d.battery;
    this.flashlight.spares = d.spares;
    this.flashlight.on = true;
    this.lighting.powered.clear();
    this.lighting.blackoutT = 0;
    if (this.story.has('power_on')) this.lighting.powered.add(-1);
    this.events.reset();
    this.player.crouching = false;
    this.enterFloor(d.floor, d.x, d.z, d.yaw);
    this.enemies.cooldown = this.story.stage() >= 5 ? 6 : rand(40, 60);
    return true;
  }

  // ==================== 画面の開閉 ====================
  private onScreen(open: boolean) {
    if (open) {
      this.controls.enabled = false;
      this.controls.unlock();
      this.mobile?.show(false);
    } else if (this.state === 'play') {
      this.controls.clear();
      this.controls.enabled = true;
      this.mobile?.show(true);
      if (!isTouch) this.controls.lock();
    }
  }

  private openNotes() {
    if (this.screens.open || this.state !== 'play') return;
    const t = Math.floor(this.playTime);
    const time = `${Math.floor(t / 3600)}:${String(Math.floor((t % 3600) / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
    this.screens.notes(
      this.story,
      { battery: this.flashlight.battery, spares: this.flashlight.spares, floor: '霧坂総合病院 ' + this.floor.def.label, time },
      {
        resume: () => {},
        title: () => this.showMenu(),
        sens: (d) => (this.controls.sensitivity = Math.max(0.3, Math.min(2.5, this.controls.sensitivity + d))),
      }
    );
  }

  // ==================== 物音 ====================
  noise(x: number, z: number, radius: number) {
    this.enemies.noise(x, z, radius, this.world);
  }

  private enemyOpensDoor(d: Door) {
    d.setOpen(true);
    this.audio.door(d.x, d.z, true);
  }

  // ==================== 調べる ====================
  private findTarget(): Interactable | null {
    const p = this.player;
    const cp = Math.cos(p.pitch);
    const dx = -Math.sin(p.yaw) * cp, dy = Math.sin(p.pitch), dz = -Math.cos(p.yaw) * cp;
    let best: Interactable | null = null, bestScore = -1;
    for (const it of this.floor.interactables) {
      if (!it.enabled) continue;
      const vx = it.x - p.x, vy = it.y - p.eye, vz = it.z - p.z;
      const d = Math.hypot(vx, vy, vz);
      if (d > (it.range ?? 2)) continue;
      const dot = (vx * dx + vy * dy + vz * dz) / (d || 1);
      if (dot < (d < 1.1 ? 0.5 : 0.84)) continue;
      if (!it.noLos && !this.floor.grid.los(p.x, p.z, it.x, it.z)) continue;
      const score = dot - d * 0.04 + (it.kind === 'item' ? 0.08 : 0);
      if (score > bestScore) { bestScore = score; best = it; }
    }
    return best;
  }

  private labelFor(it: Interactable): string {
    switch (it.kind) {
      case 'door': {
        const d = it.data as Door;
        return d.locked ? `調べる（${d.roomName}）` : d.open ? '閉める' : `開ける（${d.roomName}）`;
      }
      case 'item': {
        const def = it.data as ItemDef;
        if (def.kind === 'doc') return `読む：${DOCS[def.ref!]?.title ?? ''}`;
        if (def.kind === 'save') return '記録ノートに書き残す（セーブ）';
        if (def.kind === 'battery') return '電池を拾う';
        if (def.ref === 'lockbox') return '手提げ金庫を調べる';
        return `拾う：${KEY_NAMES[def.ref!] ?? ''}`;
      }
      case 'hide': return 'ロッカーに隠れる';
      case 'stairs': return it.data.dir === 'up' ? '階段を上る' : '階段を下りる';
      case 'tv': return 'テレビを調べる';
      case 'console': return 'モニターを調べる';
      case 'breaker': return '配電盤を調べる';
      case 'yuma': return '悠真';
      case 'entrance': return '正面玄関を調べる';
    }
    return '調べる';
  }

  private use(it: Interactable) {
    switch (it.kind) {
      case 'door': return this.useDoor(it.data as Door);
      case 'item': return this.pickup(it.data as ItemDef);
      case 'hide': return this.hide(it.data);
      case 'stairs': return this.useStairs(it.data.dir, it.data.ch);
      case 'tv': return this.useTV();
      case 'console': return this.useConsole();
      case 'breaker': return this.useBreaker([]);
      case 'yuma': return this.events.finalScene();
      case 'entrance': return this.useEntrance();
    }
  }

  private useDoor(d: Door) {
    const p = this.player;
    if (d.locked && d.lock) {
      const lock = d.lock;
      if ('key' in lock) {
        if (this.story.hasItem(lock.key)) {
          d.locked = false;
          this.audio.unlock();
          this.hud.toast(`${KEY_NAMES[lock.key]}を使った。`);
        } else {
          d.known = true;
          this.audio.locked(d.x, d.z);
          this.hud.toast(`鍵がかかっている。（${d.roomName}）`);
        }
        return;
      }
      if ('code' in lock) {
        d.known = true;
        const hintFor = () => {
          const n = this.fails[lock.id] ?? 0;
          if (lock.id === 'pharmacy') return n >= 4 ? 'ヒント：開院は昭和42年＝西暦1967年。' : n >= 2 ? 'ヒント：「薬局からの申し送り」と「ロビーの銘板」を照らし合わせる。' : '4桁の暗証番号';
          return n >= 4 ? 'ヒント：透の誕生日は3月17日。' : n >= 2 ? 'ヒント：「佳澄の日誌」と「被験体7番のカルテ」を照らし合わせる。' : '4桁の暗証番号';
        };
        const kp = this.screens.keypad(d.roomName + '　電子錠', lock.code, hintFor(), (ok) => {
          this.audio.beep(ok);
          if (ok) {
            d.locked = false;
            this.story.set('code_' + lock.id);
            this.audio.unlock();
            this.hud.toast('電子錠が開いた。');
          } else {
            this.fails[lock.id] = (this.fails[lock.id] ?? 0) + 1;
            kp.setHint(hintFor());
          }
        }, () => {});
        return;
      }
      if ('flag' in lock) {
        if (this.story.has(lock.flag)) {
          d.locked = false;
          this.audio.unlock();
          this.hud.toast('電子錠が開いた。');
        } else { d.known = true; this.audio.locked(d.x, d.z); this.hud.toast(lock.msg); }
        return;
      }
      if ('inside' in lock) {
        if (this.floor.grid.regionAt(p.x, p.z) === d.roomCh) {
          d.locked = false;
          this.audio.unlock();
          this.hud.toast('内側から鍵を開けた。ここを近道に使える。');
        } else { d.known = true; this.audio.locked(d.x, d.z); this.hud.toast('反対側から鍵がかかっている。'); }
        return;
      }
      d.known = true;
      this.audio.locked(d.x, d.z);
      this.hud.toast(lock.jam);
      return;
    }
    // 閉めるとき、プレイヤーが戸口に立っていたら閉めない
    if (d.open && Math.hypot(p.x - d.x, p.z - d.z) < 0.55) return;
    d.setOpen(!d.open);
    this.audio.door(d.x, d.z, d.open);
    this.noise(d.x, d.z, p.crouching ? NOISE.door * 0.5 : NOISE.door);
  }

  private pickup(def: ItemDef) {
    const take = () => {
      if (def.fixed) return;
      this.hospital.taken.add(def.id);
      this.floor.removeItem(def.id);
    };
    switch (def.kind) {
      case 'doc': {
        const id = def.ref!;
        this.audio.pickup('doc');
        if (!this.story.docs.includes(id)) this.story.docs.push(id);
        take();
        this.screens.doc(id, () => {
          const f = DOCS[id].flag;
          const first = f ? !this.story.has(f) : false;
          if (f) this.story.set(f);
          this.events.onDoc(id, first);
        });
        break;
      }
      case 'save':
        this.audio.pickup('save');
        if (this.chased) { this.hud.toast('今は書いている場合じゃない。'); break; }
        this.save();
        break;
      case 'battery':
        this.audio.pickup('battery');
        this.flashlight.spares++;
        this.hud.toast('電池を手に入れた。');
        take();
        break;
      case 'key':
      case 'tape':
        this.audio.pickup(def.kind === 'key' ? 'key' : 'tape');
        this.story.items.add(def.ref!);
        this.hud.toast(`${KEY_NAMES[def.ref!]}を手に入れた。` + (def.kind === 'tape' ? '\nテレビとビデオデッキがあれば再生できる。' : ''));
        take();
        this.events.onItem(def.ref!);
        break;
      case 'thing':
        if (def.ref === 'lockbox') {
          if (this.story.has('read_letter')) { this.screens.doc('d_letter'); break; }
          if (!this.story.hasItem('key_locker')) {
            this.audio.locked(this.player.x, this.player.z);
            this.hud.toast('「相沢」と名札のついた手提げ金庫。鍵がかかっている。');
            break;
          }
          this.audio.unlock();
          if (!this.story.docs.includes('d_letter')) this.story.docs.push('d_letter');
          this.screens.doc('d_letter', () => { this.story.set('read_letter'); this.events.onDoc('d_letter', true); });
        } else {
          this.audio.pickup('thing');
          this.story.items.add(def.ref!);
          this.hud.toast(`${KEY_NAMES[def.ref!]}を手に入れた。`);
          take();
          this.events.onItem(def.ref!);
        }
        break;
    }
  }

  private hide(spot: { x: number; z: number; fx: number; fz: number }) {
    const w = this.world;
    this.enemies.onPlayerHide(w, (e) => canSeePlayer(e, w));
    this.player.hide(spot);
    this.flashlight.on = false;
    this.hud.locker.classList.add('on');
    this.audio.door(spot.x, spot.z, false);
    this.audio.setBreath(1);
  }
  private unhide() {
    this.player.unhide(this.floor.grid);
    this.enemies.onPlayerUnhide();
    this.hud.locker.classList.remove('on');
    this.audio.door(this.player.x, this.player.z, true);
    this.audio.setBreath(0);
  }

  private useStairs(dir: 'up' | 'down', ch: string) {
    const link = this.floor.def.stairs[ch];
    if (!link) return;
    const up = dir === 'up';
    const block = up ? link.upBlock : link.downBlock;
    if (block) { this.hud.toast(block); return; }
    const flag = up ? link.upFlag : link.downFlag;
    if (flag && !this.story.has(flag)) {
      if (flag === 'b1_open' && this.story.hasItem('card_b1')) {
        this.story.set('b1_open');
        this.audio.beep(true);
        this.audio.door(this.player.x, this.player.z, true);
        this.hud.toast('カードキーを通した。シャッターが上がっていく。');
      } else {
        this.audio.locked(this.player.x, this.player.z);
        this.hud.toast((up ? link.upFlagMsg : link.downFlagMsg) ?? '通れない。');
      }
      return;
    }
    const to = up ? link.up : link.down;
    if (to === undefined) { this.hud.toast('こちらには進めない。'); return; }
    this.changeFloor(to, ch);
  }

  changeFloor(id: number, ch: string) {
    this.state = 'transition';
    this.controls.enabled = false;
    this.hud.fade.style.opacity = '1';
    this.hud.setPrompt(null);
    for (let i = 0; i < 5; i++) setTimeout(() => this.audio.step(0.6, true), 120 + i * 260);
    setTimeout(() => {
      const f = this.hospital.get(id);
      const sp = f.stairSpawn(ch);
      this.enterFloor(id, sp.x, sp.z, sp.yaw);
      const first = !this.story.has('visited_' + id);
      this.story.set('visited_' + id);
      if (first && !this.chased) this.save(true);
      this.events.onFloor(id, first);
      setTimeout(() => {
        this.hud.fade.style.opacity = '0';
        this.state = 'play';
        this.controls.clear();
        this.controls.enabled = true;
        this.hud.toast(`霧坂総合病院　${f.def.label}`, 2.5);
      }, 700);
    }, 700);
  }

  private useTV() {
    const own = ['tape1', 'tape2', 'tape3'].filter((t) => this.story.hasItem(t));
    if (!own.length) { this.hud.toast('テレビとビデオデッキ。再生するテープがない。'); return; }
    this.screens.choice('どのテープを再生する？', [
      ...own.map((id) => ({
        label: KEY_NAMES[id],
        sub: this.story.has(TAPES[id].flag) ? '再生済み' : '未再生',
        fn: () => {
          this.audio.setStatic(0.7);
          this.screens.tape(TAPES[id], 'vhs', () => {
            this.audio.setStatic(0);
            this.audio.stopMusicBox();
            const first = !this.story.has(TAPES[id].flag);
            this.story.set(TAPES[id].flag);
            this.events.onTape(id, first);
          }, (i) => { if (id === 'tape2' && i === 5) this.audio.musicBox(false, 0.12); });
        },
      })),
      { label: 'やめる', fn: () => {} },
    ]);
  }

  private useConsole() {
    if (this.floor.def.id === 1) {
      if (this.story.has('cctv_seen')) { this.hud.toast('モニターは砂嵐を映している。シャッターは解除済みだ。'); return; }
      this.audio.setStatic(0.7);
      this.screens.tape(CCTV, 'cctv', () => {
        this.audio.setStatic(0);
        this.story.set('cctv_seen');
        this.story.set('shutter_open');
        this.audio.beep(true);
        this.hud.toast('操作盤で防火シャッターを解除した。\n2階から上へ行けるはずだ。', 5);
        this.events.afterCCTV();
      });
    } else {
      this.hud.toast(this.story.has('power_on') ? 'モニターに観察室が映っている。\n椅子に座った人影——悠真だ。画面の隅に、もう一人。' : 'モニターは消えている。電源が来ていない。', 4.5);
    }
  }

  private useBreaker(seq: string[]) {
    if (this.story.has('power_on')) { this.hud.toast('非常電源は動いている。'); return; }
    const n = this.fails.breaker ?? 0;
    const title = `配電盤。4つのブレーカーが落ちている。\n投入済み：${seq.length ? seq.join(' → ') : 'なし'}` + (n >= 2 ? '\n（資料保管庫の手順書：主幹 → 換気 → 観察系 → 照明）' : '');
    this.screens.choice(title, [
      ...BREAKERS.filter((b) => !seq.includes(b)).map((b) => ({
        label: `【${b}】を入れる`,
        fn: () => {
          const next = [...seq, b];
          this.audio.unlock();
          if (BREAKER_ORDER[next.length - 1] !== b) {
            this.audio.spark();
            this.fails.breaker = n + 1;
            this.lighting.blackout(1.5);
            this.hud.toast('火花が散り、保護回路が作動した。すべて遮断された。');
            this.noise(this.player.x, this.player.z, 16);
            return;
          }
          if (next.length === 4) {
            this.story.set('power_on');
            this.lighting.powered.add(-1);
            this.audio.powerUp();
            this.hud.toast('低い唸りとともに、非常電源が動き出した。\n観察室の電子錠が開いたはずだ。', 5);
            this.noise(this.player.x, this.player.z, NOISE.breaker);
            this.events.afterPower();
            return;
          }
          this.useBreaker(next);
        },
      })),
      { label: 'やめる', fn: () => {} },
    ]);
  }

  private useEntrance() {
    if (this.story.has('escape')) { this.ending('C'); return; }
    if (this.story.hasItem('key_entrance')) {
      this.screens.choice('正面玄関の鍵は合う。\n悠真を置いて、ここを出る？', [
        { label: '病院を出る', sub: '（エンディング）', fn: () => this.ending('A') },
        { label: 'まだ探す', fn: () => {} },
      ]);
      return;
    }
    this.audio.locked(28, 32);
    this.hud.toast('内側から施錠されている。鍵穴がある。……さっきまで、開いていたのに。');
  }

  // ==================== 捕まる・エンディング ====================
  private caught(e: Enemy) {
    if (this.state !== 'play') return;
    this.state = 'dead';
    this.killer = e;
    this.deadT = 0;
    this.controls.enabled = false;
    this.screens.closeAll();
    if (this.player.hidden) this.unhide();
    this.audio.stopAll();
    this.audio.stinger();
    this.hud.setPrompt(null);
    this.hud.clearToasts();
    this.hud.red.style.opacity = '1';
    this.mobile?.show(false);
    this.flashlight.on = true;
    this.flashlight.glitch(2);
    this.story.onDeath();
  }

  ending(id: string) {
    if (this.state === 'ending') return;
    this.state = 'ending';
    this.story.set('ended');
    this.controls.enabled = false;
    this.controls.unlock();
    this.hud.fade.style.opacity = '1';
    this.hud.show(false);
    this.mobile?.show(false);
    this.audio.stopAll();
    this.audio.ambient(false);
    this.enemies.despawnWatcher();
    if (id === 'D') this.audio.musicBox(true, 0.2);
    else if (id !== 'C') this.audio.sting(0.5);
    const found = new Set(this.endingsFound());
    found.add(id);
    try { localStorage.setItem(END_KEY, JSON.stringify([...found])); } catch { /* 無視 */ }
    const t = Math.floor(this.playTime);
    const stats = `探索時間 ${Math.floor(t / 3600)}時間${Math.floor((t % 3600) / 60)}分　／　読んだ資料 ${this.story.docs.length} / ${Object.keys(DOCS).length}`;
    void ENDINGS;
    setTimeout(() => this.screens.ending(id, stats, found.size, () => this.showMenu()), 900);
  }

  // ==================== 毎フレームの処理 ====================
  private markSeen() {
    const f = this.floor, g = f.grid, p = this.player;
    const cx = Math.floor(p.x / CELL), cz = Math.floor(p.z / CELL);
    const reg = g.region(cx, cz);
    if (!reg) return;
    if (/[.0-9]/.test(reg)) {
      for (let dz = -3; dz <= 3; dz++)
        for (let dx = -3; dx <= 3; dx++) {
          const r = g.region(cx + dx, cz + dz);
          if (r && /[.0-9]/.test(r) && dx * dx + dz * dz <= 10) f.seen[g.idx(cx + dx, cz + dz)] = 1;
        }
    } else {
      const room = f.rooms.get(reg);
      if (room && !f.seen[room.cells[0]]) for (const c of room.cells) f.seen[c] = 1;
      if (room) f.seen[g.idx(cx, cz)] = 1;
    }
  }

  private loop(now: number) {
    requestAnimationFrame((t) => this.loop(t));
    const dt = Math.min(0.05, (now - this.last) / 1000 || 0.016);
    this.last = now;
    const cam = this.sm.camera;
    const p = this.player;

    const needLock = !isTouch && !this.noLock && this.state === 'play' && !this.screens.open && !this.controls.locked;
    this.resumeEl.classList.toggle('on', needLock);
    const running = this.state === 'play' && !this.screens.open && !needLock;

    if (running) {
      this.playTime += dt;
      const c = this.controls;
      c.poll();
      if (c.consume('menu')) { this.openNotes(); }
      if (c.consume('light') && !p.hidden) { this.flashlight.toggle(); this.audio.click(); }
      if (c.consume('reload')) {
        if (this.flashlight.reload()) { this.audio.click(); this.hud.toast('電池を交換した。'); }
        else this.hud.toast(this.flashlight.spares > 0 ? 'まだ電池は残っている。' : '予備の電池がない。');
      }
      const wasHidden = !!p.hidden;
      p.update(dt, c, this.floor.grid);
      this.floor.update(dt);

      // 調べる対象
      if (p.hidden) {
        this.target = null;
        this.hud.setPrompt('外に出る');
        if (c.consume('interact')) this.unhide();
      } else {
        this.target = this.findTarget();
        this.hud.setPrompt(this.target ? this.labelFor(this.target) : null);
        if (c.consume('interact') && this.target && !wasHidden) this.use(this.target);
      }
      c.consume('crouch');

      // 敵
      const w = this.world;
      w.lightOn = this.flashlight.on && this.flashlight.battery > 0;
      w.stage = this.story.stage();
      const looked = this.enemies.update(dt, w);
      const ea = updateEnemyAudio(this.audio, this.enemies.all, p.x, p.z, looked, dt);
      this.chased = ea.chased;
      this.audio.heartRate = lerp(this.audio.heartRate, ea.chased ? 1 : ea.near > 0.5 ? 0.5 : 0, dt * 2);
      this.lighting.disturb = ea.near;
      if (ea.near > 0.72) this.flashlight.glitch(0.3);
      this.shake = lerp(this.shake, ea.chased ? 0.012 : 0, dt * 3);

      this.story.update(dt);
      this.events.update(dt);

      // HUD
      this.hud.setBattery(this.flashlight.battery, this.flashlight.spares, this.flashlight.on);
      this.hud.setStatus(p.hidden ? '——息を殺している——' : p.crouching ? 'しゃがみ' : '');
      this.mobile?.sync(p.crouching, !!this.target || !!p.hidden);
      this.mapT -= dt;
      if (this.mapT <= 0) {
        this.mapT = 0.2;
        this.markSeen();
        this.hud.drawMap(this.floor, p.x, p.z, p.yaw);
      }
      this.sm.adapt(dt);
    }

    if (this.state === 'dead' && this.killer) {
      // 捕まった瞬間：視点が敵の方へ引き寄せられる
      this.deadT += dt;
      const e = this.killer;
      const tall = e.kind === 'watcher';
      const yaw = Math.atan2(-(e.x - p.x), -(e.z - p.z));
      let dy = yaw - p.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      p.yaw += dy * Math.min(1, dt * 12);
      p.pitch = lerp(p.pitch, tall ? 0.42 : -0.75, Math.min(1, dt * 10));
      e.setKill(true);
      const d = Math.hypot(e.x - p.x, e.z - p.z);
      if (d > (tall ? 0.95 : 0.7)) { e.x = lerp(e.x, p.x, dt * 6); e.z = lerp(e.z, p.z, dt * 6); }
      e.fx = p.x - e.x; e.fz = p.z - e.z;
      const n = Math.hypot(e.fx, e.fz) || 1; e.fx /= n; e.fz /= n;
      e.opacity = 1;
      e.moveSpeed = 3;
      e.sync(dt);
      this.shake = 0.03;
      if (this.deadT > 1.3 && this.deadT - dt <= 1.3) this.hud.fade.style.opacity = '1';
      if (this.deadT > 2.1) {
        e.setKill(false);
        this.killer = null;
        this.hud.show(false);
        this.screens.gameOver(DEATH_TIPS[(this.story.deaths - 1) % DEATH_TIPS.length], () => {
          // 失敗回数とヒントの進み具合は、やり直しても引き継ぐ
          const deaths = this.story.deaths, hintT = this.story.hintT;
          if (!this.load()) { this.showMenu(); return; }
          this.story.deaths = deaths;
          this.story.hintT = Math.max(this.story.hintT, hintT);
          this.beginPlay();
        }, () => this.showMenu());
      }
    }

    if (this.state !== 'menu') {
      this.flashlight.update(dt, p.lean);
      this.lighting.update(dt, this.floor ?? null, p.x, p.z);
      // カメラ
      if (p.hidden) cam.position.set(p.hidden.x + p.hidden.fx * 0.12, p.eye, p.hidden.z + p.hidden.fz * 0.12);
      else cam.position.set(p.x, p.eye + p.bob, p.z);
      const s = this.shake;
      cam.rotation.set(p.pitch + (Math.random() - 0.5) * s, p.yaw + (Math.random() - 0.5) * s, p.lean + (Math.random() - 0.5) * s);
      this.audio.setListener(p.x, p.z, p.yaw);
    }
    this.hud.update(dt);
    this.audio.update(dt, this.state === 'play', running && !this.chased);
    // 恐怖の度合い（敵の近さ・追跡）を映像効果へ伝える
    this.sm.post.fear = this.state === 'dead' ? 1 : this.state === 'play' ? Math.min(1, (this.chased ? 0.6 : 0) + this.lighting.disturb * 0.5) : 0;
    if (this.floor) this.sm.render(dt);
  }
}
