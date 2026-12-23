import { clamp, rand } from '../util';

// すべての音をプログラムで合成する（音声ファイル不要）。
// Web Audio API という、ブラウザ内蔵の音を作る仕組みを使う。
// 後から本物の録音素材に差し替えたいときは、各メソッドの中身を
// 「ファイルを再生する」処理に置き換えればよい。

export class AudioManager {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private ambGain!: GainNode;
  private sfx!: GainNode;
  private noise!: AudioBuffer;
  private brown!: AudioBuffer;
  // 聞き手（プレイヤー）
  lx = 0; lz = 0; lyaw = 0;
  private droneGain: GainNode | null = null;
  private tinGain: GainNode | null = null;
  private growlGain: GainNode | null = null;
  private staticGain: GainNode | null = null;
  private breathGain: GainNode | null = null;
  private silenceT = 0;
  private heartT = 0;
  heartRate = 0; // 0=なし、1=最大
  private randT = 12;
  private boxTimer: number | null = null;

  /** 最初のクリック/タップで呼ぶ（ブラウザは操作があるまで音を出せない） */
  init() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    const ctx: AudioContext = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    this.master.connect(comp).connect(ctx.destination);
    this.sfx = ctx.createGain();
    this.sfx.connect(this.master);
    this.ambGain = ctx.createGain();
    this.ambGain.gain.value = 0;
    this.ambGain.connect(this.master);

    // ノイズ素材
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    this.brown = ctx.createBuffer(1, len, ctx.sampleRate);
    const a = this.noise.getChannelData(0), b = this.brown.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      a[i] = w;
      last = (last + 0.02 * w) / 1.02;
      b[i] = last * 3.5;
    }
    // 空調の低いうなり
    const amb = this.loop(this.brown);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 170;
    const g = ctx.createGain();
    g.gain.value = 0.55;
    amb.connect(lp).connect(g).connect(this.ambGain);
    // 高めの空気音
    const air = this.loop(this.noise);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2400;
    bp.Q.value = 0.4;
    const g2 = ctx.createGain();
    g2.gain.value = 0.012;
    air.connect(bp).connect(g2).connect(this.ambGain);
    // 電気のハム音
    const hum = ctx.createOscillator();
    hum.frequency.value = 100;
    const g3 = ctx.createGain();
    g3.gain.value = 0.006;
    hum.connect(g3).connect(this.ambGain);
    hum.start();

    // 観察者の気配（低いドローン）
    this.droneGain = ctx.createGain();
    this.droneGain.gain.value = 0;
    for (const f of [37, 41.3, 55.4]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      o.connect(this.droneGain);
      o.start();
    }
    this.droneGain.connect(this.master);
    // 耳鳴り
    this.tinGain = ctx.createGain();
    this.tinGain.gain.value = 0;
    const tin = ctx.createOscillator();
    tin.frequency.value = 8800;
    tin.connect(this.tinGain).connect(this.master);
    tin.start();
    // 追跡時のうなり
    this.growlGain = ctx.createGain();
    this.growlGain.gain.value = 0;
    const gr = ctx.createOscillator();
    gr.type = 'sawtooth';
    gr.frequency.value = 46;
    const gr2 = ctx.createOscillator();
    gr2.type = 'sawtooth';
    gr2.frequency.value = 48.7;
    const glp = ctx.createBiquadFilter();
    glp.type = 'lowpass';
    glp.frequency.value = 220;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 6.3;
    const lfoG = ctx.createGain();
    lfoG.gain.value = 120;
    lfo.connect(lfoG).connect(glp.frequency);
    gr.connect(glp);
    gr2.connect(glp);
    glp.connect(this.growlGain).connect(this.master);
    gr.start(); gr2.start(); lfo.start();
    // テレビの砂嵐
    this.staticGain = ctx.createGain();
    this.staticGain.gain.value = 0;
    const st = this.loop(this.noise);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800;
    st.connect(hp).connect(this.staticGain).connect(this.master);
    // 隠れているときの息
    this.breathGain = ctx.createGain();
    this.breathGain.gain.value = 0;
    const br = this.loop(this.noise);
    const bbp = ctx.createBiquadFilter();
    bbp.type = 'bandpass';
    bbp.frequency.value = 900;
    bbp.Q.value = 1.2;
    const bl = ctx.createOscillator();
    bl.frequency.value = 0.42;
    const blg = ctx.createGain();
    blg.gain.value = 0.5;
    const bmod = ctx.createGain();
    bmod.gain.value = 0.5;
    bl.connect(blg).connect(bmod.gain);
    br.connect(bbp).connect(bmod).connect(this.breathGain).connect(this.master);
    bl.start();
  }

  private loop(buf: AudioBuffer): AudioBufferSourceNode {
    const s = this.ctx!.createBufferSource();
    s.buffer = buf;
    s.loop = true;
    s.start();
    return s;
  }

  setListener(x: number, z: number, yaw: number) {
    this.lx = x; this.lz = z; this.lyaw = yaw;
  }

  /** 位置から音量と左右の振り分けを計算する */
  private spatial(x: number, z: number, maxDist: number): [number, number] {
    const dx = x - this.lx, dz = z - this.lz;
    const d = Math.hypot(dx, dz);
    const vol = clamp(1 - d / maxDist, 0, 1) ** 1.6;
    // 右方向ベクトル = (cos yaw, -sin yaw)
    const pan = d < 0.01 ? 0 : clamp((dx * Math.cos(this.lyaw) - dz * Math.sin(this.lyaw)) / d, -1, 1);
    return [vol, pan * 0.85];
  }

  private out(vol: number, pan = 0): AudioNode {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.value = vol;
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      g.connect(p).connect(this.sfx);
    } else g.connect(this.sfx);
    return g;
  }

  /** ノイズを短く鳴らす基本部品 */
  private burst(dest: AudioNode, type: BiquadFilterType, freq: number, q: number, dur: number, vol: number, when = 0, freqEnd?: number, brown = false) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + when;
    const s = ctx.createBufferSource();
    s.buffer = brown ? this.brown : this.noise;
    s.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.02, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(dest);
    s.start(t, Math.random() * 1.5);
    s.stop(t + dur + 0.05);
  }

  private tone(dest: AudioNode, type: OscillatorType, freq: number, dur: number, vol: number, when = 0, freqEnd?: number) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (freqEnd) o.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  // ---------- 効果音 ----------
  step(loud: number, hard = false) {
    if (!this.ctx) return;
    const o = this.out(0.5 * loud + 0.05);
    this.burst(o, 'bandpass', hard ? 900 : 420 + rand(-80, 80), 1.2, 0.09, 0.5);
    this.tone(o, 'sine', 78 + rand(-8, 8), 0.09, 0.5, 0, 45);
  }
  click() {
    if (!this.ctx) return;
    const o = this.out(0.5);
    this.burst(o, 'highpass', 2500, 1, 0.03, 0.6);
    this.tone(o, 'square', 1400, 0.02, 0.1);
  }
  pickup(kind: string) {
    if (!this.ctx) return;
    const o = this.out(0.5);
    if (kind === 'key') {
      for (let i = 0; i < 4; i++) this.tone(o, 'sine', 2800 + rand(0, 2200), 0.18, 0.12, i * 0.05);
    } else if (kind === 'doc' || kind === 'save') {
      this.burst(o, 'highpass', 3000, 0.8, 0.22, 0.25);
      this.burst(o, 'highpass', 2200, 0.8, 0.16, 0.2, 0.14);
    } else {
      this.tone(o, 'sine', 300, 0.08, 0.3, 0, 180);
      this.burst(o, 'bandpass', 1200, 2, 0.06, 0.3);
    }
  }
  door(x: number, z: number, opening: boolean) {
    if (!this.ctx) return;
    const [v, p] = this.spatial(x, z, 26);
    if (v <= 0.001) return;
    const o = this.out(v * 0.9, p);
    this.burst(o, 'bandpass', opening ? 260 : 420, 2.5, 0.5, 0.6, 0, opening ? 420 : 240, true);
    this.burst(o, 'bandpass', 2600, 6, 0.42, 0.05, 0.02, 1700);
    this.tone(o, 'sine', 70, 0.14, 0.6, 0.44, 40);
  }
  locked(x: number, z: number) {
    if (!this.ctx) return;
    const [v, p] = this.spatial(x, z, 16);
    const o = this.out(v, p);
    for (let i = 0; i < 3; i++) {
      this.burst(o, 'bandpass', 1500, 3, 0.04, 0.5, i * 0.09);
      this.tone(o, 'sine', 120, 0.05, 0.4, i * 0.09);
    }
  }
  unlock() {
    if (!this.ctx) return;
    const o = this.out(0.6);
    this.burst(o, 'bandpass', 2000, 4, 0.05, 0.5);
    this.tone(o, 'sine', 160, 0.1, 0.5, 0.1, 90);
    this.burst(o, 'bandpass', 900, 3, 0.07, 0.5, 0.1);
  }
  beep(ok: boolean) {
    if (!this.ctx) return;
    const o = this.out(0.25);
    if (ok) { this.tone(o, 'square', 880, 0.1, 0.3); this.tone(o, 'square', 1320, 0.16, 0.3, 0.1); }
    else this.tone(o, 'square', 180, 0.3, 0.4);
  }
  key() {
    if (!this.ctx) return;
    this.tone(this.out(0.15), 'square', 1200, 0.04, 0.3);
  }
  /** 遠くの金属音 */
  clang(x: number, z: number, vol = 1) {
    if (!this.ctx) return;
    const [v, p] = this.spatial(x, z, 60);
    const o = this.out(Math.max(0.12, v) * vol * 0.5, p);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1400;
    lp.connect(o);
    const base = rand(180, 320);
    for (const m of [1, 2.76, 5.4, 8.9]) this.tone(lp, 'sine', base * m, rand(0.8, 2.2), 0.3 / m);
    this.burst(lp, 'bandpass', 800, 1, 0.08, 0.4);
  }
  thud(x: number, z: number, vol = 1) {
    if (!this.ctx) return;
    const [v, p] = this.spatial(x, z, 50);
    const o = this.out(Math.max(0.15, v) * vol, p);
    this.tone(o, 'sine', 62, 0.35, 0.9, 0, 30);
    this.burst(o, 'lowpass', 200, 1, 0.2, 0.6, 0, undefined, true);
  }
  slam() {
    if (!this.ctx) return;
    const o = this.out(1);
    this.tone(o, 'sine', 90, 0.5, 1, 0, 28);
    this.burst(o, 'lowpass', 900, 1, 0.3, 0.9);
    this.burst(o, 'bandpass', 2400, 3, 0.4, 0.1, 0.05);
  }
  /** 上の階の足音 */
  stepsAbove() {
    if (!this.ctx) return;
    const pan = rand(-0.7, 0.7);
    const o = this.out(0.3, pan);
    const n = 4 + Math.floor(rand(0, 5));
    const iv = rand(0.32, 0.6);
    for (let i = 0; i < n; i++) {
      this.tone(o, 'sine', 55, 0.14, 0.7, i * iv, 34);
      this.burst(o, 'lowpass', 160, 1, 0.1, 0.5, i * iv, undefined, true);
    }
  }
  pipe() {
    if (!this.ctx) return;
    const o = this.out(0.16, rand(-0.8, 0.8));
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 380;
    lp.connect(o);
    const f = rand(60, 110);
    this.tone(lp, 'sawtooth', f, rand(1.5, 3.5), 0.5, 0, f * rand(0.7, 1.3));
  }
  whisper() {
    if (!this.ctx) return;
    const o = this.out(0.22, rand(-1, 1));
    for (let i = 0; i < 5; i++) this.burst(o, 'bandpass', rand(1500, 3200), 5, rand(0.12, 0.3), 0.35, i * rand(0.14, 0.24));
  }
  phoneRing(x: number, z: number) {
    if (!this.ctx) return;
    const [v, p] = this.spatial(x, z, 40);
    const o = this.out(Math.max(0.08, v) * 0.35, p);
    for (let r = 0; r < 2; r++)
      for (let i = 0; i < 18; i++) this.tone(o, 'square', i % 2 ? 480 : 400, 0.05, 0.3, r * 1.6 + i * 0.05);
  }
  spark() {
    if (!this.ctx) return;
    const o = this.out(0.6);
    for (let i = 0; i < 5; i++) this.burst(o, 'highpass', 4000, 1, 0.03, 0.8, i * rand(0.03, 0.07));
  }
  powerUp() {
    if (!this.ctx) return;
    const o = this.out(0.5);
    this.tone(o, 'sine', 55, 0.3, 0.9, 0, 30);
    this.tone(o, 'sawtooth', 30, 3.5, 0.25, 0.2, 120);
    this.burst(o, 'lowpass', 300, 1, 3, 0.4, 0.2, 900, true);
  }
  /** 捕まったとき */
  stinger() {
    if (!this.ctx) return;
    const o = this.out(1);
    this.burst(o, 'bandpass', 1800, 0.7, 1.4, 1.2, 0, 300);
    for (const f of [220, 233, 311, 466, 622]) this.tone(o, 'sawtooth', f * 2, 1.5, 0.22, 0, f * 0.5);
    this.tone(o, 'sine', 60, 1.2, 1, 0, 25);
  }
  /** 弱い不協和音（遠くに見えたとき） */
  sting(vol = 0.5) {
    if (!this.ctx) return;
    const o = this.out(vol);
    for (const f of [98, 104, 147, 155.5]) this.tone(o, 'sine', f, 3.5, 0.25, 0, f * 0.97);
    this.burst(o, 'bandpass', 5000, 8, 2.5, 0.03);
  }
  /** 這うものの音（カチカチ・ずるずる） */
  crawler(x: number, z: number, fast: boolean) {
    if (!this.ctx) return;
    const [v, p] = this.spatial(x, z, 22);
    if (v <= 0.005) return;
    const o = this.out(v * 0.9, p);
    const n = fast ? 5 : 2 + Math.floor(rand(0, 3));
    for (let i = 0; i < n; i++) this.burst(o, 'bandpass', rand(1800, 3400), 9, 0.025, 0.9, i * rand(0.04, 0.09));
    this.burst(o, 'lowpass', 500, 1, rand(0.3, 0.6), 0.5, 0.1, 180, true);
    if (Math.random() < 0.25) this.tone(o, 'sawtooth', rand(90, 130), 0.5, 0.12, 0.2, 70);
  }
  watcherStep(x: number, z: number) {
    if (!this.ctx) return;
    const [v, p] = this.spatial(x, z, 14);
    if (v <= 0.01) return;
    const o = this.out(v * 0.5, p);
    this.tone(o, 'sine', 48, 0.2, 0.8, 0, 30);
  }
  /** オルゴール（透の宝物） */
  musicBox(loop = false, vol = 0.2) {
    if (!this.ctx) return;
    const notes = [659, 587, 523, 587, 659, 784, 659, 0, 587, 523, 440, 523, 587, 659, 523, 0];
    const play = () => {
      if (!this.ctx) return;
      const o = this.out(vol);
      notes.forEach((f, i) => {
        if (!f) return;
        this.tone(o, 'sine', f * 2, 1.1, 0.3, i * 0.42);
        this.tone(o, 'triangle', f * 4.01, 0.4, 0.06, i * 0.42);
      });
    };
    play();
    this.stopMusicBox();
    if (loop) this.boxTimer = window.setInterval(play, notes.length * 420);
  }
  stopMusicBox() {
    if (this.boxTimer !== null) { clearInterval(this.boxTimer); this.boxTimer = null; }
  }

  // ---------- 連続音の制御 ----------
  private ramp(g: GainNode | null, v: number, tc = 0.3) {
    if (!g || !this.ctx) return;
    g.gain.setTargetAtTime(v, this.ctx.currentTime, tc);
  }
  ambient(on: boolean) { this.ramp(this.ambGain, on ? 1 : 0, 1.2); }
  /** 「音が突然消える」演出 */
  silence(sec: number) {
    this.silenceT = sec;
    this.ramp(this.ambGain, 0, 0.03);
  }
  setDrone(v: number) { this.ramp(this.droneGain, v * 0.22); }
  setTinnitus(v: number) { this.ramp(this.tinGain, v * 0.012, 0.15); }
  setGrowl(v: number) { this.ramp(this.growlGain, v * 0.2, 0.2); }
  setStatic(v: number) { this.ramp(this.staticGain, v * 0.08, 0.05); }
  setBreath(v: number) { this.ramp(this.breathGain, v * 0.1, 0.4); }
  stopAll() {
    this.setDrone(0); this.setTinnitus(0); this.setGrowl(0); this.setStatic(0); this.setBreath(0);
    this.heartRate = 0;
    this.stopMusicBox();
  }

  /** 毎フレーム呼ぶ。心音・環境音のランダム再生など */
  update(dt: number, playing: boolean, randomOk: boolean) {
    if (!this.ctx) return;
    if (this.silenceT > 0) {
      this.silenceT -= dt;
      if (this.silenceT <= 0 && playing) this.ramp(this.ambGain, 1, 2.5);
    }
    if (this.heartRate > 0.02) {
      this.heartT -= dt;
      if (this.heartT <= 0) {
        this.heartT = 1.0 - this.heartRate * 0.55;
        const o = this.out(0.35 + this.heartRate * 0.5);
        this.tone(o, 'sine', 58, 0.12, 1, 0, 36);
        this.tone(o, 'sine', 50, 0.14, 0.7, 0.16, 32);
      }
    }
    if (playing && randomOk) {
      this.randT -= dt;
      if (this.randT <= 0) {
        this.randT = rand(14, 40);
        const r = Math.random();
        const ax = this.lx + rand(-30, 30), az = this.lz + rand(-30, 30);
        if (r < 0.26) this.clang(ax, az, 0.6);
        else if (r < 0.46) this.thud(ax, az, 0.6);
        else if (r < 0.64) this.stepsAbove();
        else if (r < 0.82) this.pipe();
        else if (r < 0.9) this.door(this.lx + rand(-18, 18), this.lz + rand(-18, 18), false);
        else this.whisper();
      }
    }
  }
}
