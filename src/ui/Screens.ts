import { el, isTouch } from '../util';
import { DOCS, TapeDef } from '../story/Documents';
import { ENDINGS, EndingDef } from '../story/Endings';
import { KEY_NAMES } from '../story/Items';
import type { StoryManager } from '../story/StoryManager';

// ゲームの上に重ねて表示する画面（資料・映像・暗証番号・選択肢・メモ・ゲームオーバーなど）

export interface ChoiceOpt { label: string; sub?: string; fn: () => void; }

export const HELP_HTML = isTouch
  ? `<table>
<tr><td>左側をドラッグ</td><td>移動</td></tr>
<tr><td>右側をドラッグ</td><td>視点</td></tr>
<tr><td>調べる</td><td>ドア・資料・隠れる・階段</td></tr>
<tr><td>ライト</td><td>懐中電灯 ON/OFF</td></tr>
<tr><td>走る／しゃがむ</td><td>切り替え式</td></tr>
<tr><td>メモ</td><td>目的・資料・持ち物・中断</td></tr></table>`
  : `<table>
<tr><td>W A S D</td><td>移動</td></tr>
<tr><td>マウス</td><td>視点</td></tr>
<tr><td>Shift</td><td>走る（足音が大きい）</td></tr>
<tr><td>Ctrl / C</td><td>しゃがむ（切り替え・足音が消える）</td></tr>
<tr><td>E</td><td>調べる・開ける・隠れる</td></tr>
<tr><td>F</td><td>懐中電灯</td></tr>
<tr><td>R</td><td>電池交換</td></tr>
<tr><td>Tab / M</td><td>メモ（目的・資料・持ち物）</td></tr>
<tr><td>Esc</td><td>中断</td></tr></table>`;

export class Screens {
  private stack: HTMLElement[] = [];
  /** 画面の開閉を Game に知らせる */
  onChange: (open: boolean) => void = () => {};
  onKeySound: () => void = () => {};
  /** 画面ごとのキー操作。いちばん手前の画面のものだけが有効 */
  private handlers = new Map<HTMLElement, (e: KeyboardEvent) => void>();
  private set keyHandler(fn: ((e: KeyboardEvent) => void) | null) {
    const top = this.stack[this.stack.length - 1];
    if (!top) return;
    if (fn) this.handlers.set(top, fn);
    else this.handlers.delete(top);
  }
  private tapeRAF = 0;

  constructor(private ui: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      const top = this.stack[this.stack.length - 1];
      if (top) this.handlers.get(top)?.(e);
    });
  }

  get open() { return this.stack.length > 0; }

  private push(cls: string): HTMLElement {
    const s = el('div', 'screen on ' + cls, this.ui);
    this.stack.push(s);
    this.onChange(true);
    return s;
  }

  private pop(s: HTMLElement) {
    const i = this.stack.indexOf(s);
    if (i < 0) return;
    this.stack.splice(i, 1);
    s.remove();
    this.handlers.delete(s);
    if (s.classList.contains('tape')) cancelAnimationFrame(this.tapeRAF);
    // 閉じた直後に別の画面が開く場合があるので、少し待ってから「全部閉じた」と知らせる
    if (!this.stack.length) queueMicrotask(() => { if (!this.stack.length) this.onChange(false); });
  }

  closeAll() {
    for (const s of [...this.stack]) s.remove();
    this.stack = [];
    this.handlers.clear();
    cancelAnimationFrame(this.tapeRAF);
    this.onChange(false);
  }

  private button(parent: HTMLElement, label: string, fn: () => void, cls = ''): HTMLButtonElement {
    const b = el('button', 'btn ' + cls, parent, label);
    b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
    return b;
  }

  // ---------- 資料を読む ----------
  doc(id: string, onClose: () => void = () => {}) {
    const d = DOCS[id];
    if (!d) return onClose();
    const s = this.push('reader');
    const p = el('div', 'paper ' + (d.style === 'paper' ? '' : d.style), s);
    el('h3', '', p, d.title);
    p.appendChild(document.createTextNode(d.text));
    const close = () => { this.pop(s); onClose(); };
    this.button(s, isTouch ? '閉じる' : '閉じる（E）', close, 'small').style.marginTop = '14px';
    const opened = performance.now();
    this.keyHandler = (e) => {
      if (performance.now() - opened < 250) return;
      if (e.code === 'KeyE' || e.code === 'Escape' || e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); close(); }
    };
  }

  // ---------- VHS・監視カメラ映像 ----------
  tape(t: TapeDef, kind: 'vhs' | 'phone' | 'cctv', onClose: () => void, onLine?: (i: number) => void) {
    const s = this.push('tape');
    const cv = el('canvas', '', s);
    cv.width = 320; cv.height = 240;
    const g = cv.getContext('2d')!;
    const sub = el('div', 'sub', s);
    let done = false;
    const close = () => { if (done) return; done = true; this.pop(s); onClose(); };
    const skip = this.button(s, 'スキップ', close, 'small');
    skip.style.opacity = '0.5';
    let idx = -1, lineT = 0, last = performance.now(), time = 0;
    const total = t.lines.length;
    const img = g.createImageData(320, 240);
    const frame = (now: number) => {
      if (done) return;
      const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
      last = now;
      time += dt;
      lineT -= dt;
      if (idx < 0 || lineT <= 0) {
        idx++;
        if (idx >= total) { close(); return; }
        lineT = t.lines[idx][0];
        sub.textContent = t.lines[idx][1];
        onLine?.(idx);
      }
      // --- 絵を描く ---
      const prog = idx / total;
      const glitch = /乱れ|途切れ/.test(t.lines[idx][1]) || Math.random() < 0.015;
      const d = img.data;
      const shake = kind === 'phone' ? Math.sin(time * 7) * 3 + Math.sin(time * 13.3) * 2 : 0;
      for (let y = 0; y < 240; y++) {
        const tear = glitch && Math.random() < 0.3 ? (Math.random() - 0.5) * 60 : 0;
        for (let x = 0; x < 320; x++) {
          const xx = x + tear + shake - 160, yy = y - 120 + shake * 0.5;
          // 奥へ続く廊下（遠近法）
          const ax = Math.abs(xx) / 160, ay = Math.abs(yy) / 120;
          const m = Math.max(ax, ay);
          let v = m < 0.16 ? 2 : 10 + m * 34;
          if (Math.abs(ax - ay) < 0.012 && m > 0.16) v += 16;
          const ring = (m * 9) % 1;
          if (ring < 0.05 && m > 0.16) v += 9;
          // 03:00 以降、奥に立つ影
          if (prog > 0.55) {
            const k = 0.5 + (prog - 0.55) * 1.6;
            const fx = xx / k, fy = (yy - 6) / k;
            if (Math.abs(fx) < 5 + Math.max(0, -fy - 8) * 0.0 && fy > -34 && fy < 30 && (Math.abs(fx) < 3.2 || (fy < -22 && Math.hypot(fx + 1.5, fy + 28) < 5.5))) v = 0;
            if (fy > -18 && fy < 22 && Math.abs(Math.abs(fx) - 6) < 1.2) v = 0;
          }
          v += (Math.random() - 0.5) * (glitch ? 120 : 34);
          if (y % 2) v *= 0.82;
          const i = (y * 320 + x) * 4;
          const tint = kind === 'cctv' ? [0.75, 1.0, 0.8] : kind === 'phone' ? [0.95, 1, 1.08] : [1.0, 0.96, 1.05];
          d[i] = v * tint[0]; d[i + 1] = v * tint[1]; d[i + 2] = v * tint[2]; d[i + 3] = 255;
        }
      }
      // VHSのトラッキングノイズ帯
      const band = Math.floor((time * 40) % 300) - 30;
      for (let y = Math.max(0, band); y < Math.min(240, band + 7); y++)
        for (let x = 0; x < 320; x++) {
          const i = (y * 320 + x) * 4;
          const v = Math.random() * 150;
          d[i] = d[i + 1] = d[i + 2] = v;
        }
      g.putImageData(img, 0, 0);
      g.font = '11px monospace';
      g.fillStyle = 'rgba(255,255,255,0.85)';
      const stamp = prog > 0.5 && /0[23]:\d\d/.test(t.stamp) ? t.stamp.replace(/0[23]:\d\d/, '03:00') : t.stamp;
      g.fillText(stamp, 10, 228);
      if (kind === 'phone') {
        g.fillStyle = Math.floor(time * 2) % 2 ? '#e33' : 'transparent';
        g.beginPath(); g.arc(16, 16, 4, 0, 7); g.fill();
        g.fillStyle = '#fff';
        g.fillText('REC', 26, 20);
      } else g.fillText(kind === 'cctv' ? t.title : 'PLAY ▶  ' + t.title, 10, 18);
      this.tapeRAF = requestAnimationFrame(frame);
    };
    this.tapeRAF = requestAnimationFrame(frame);
    const opened = performance.now();
    this.keyHandler = (e) => {
      if (performance.now() - opened < 400) return;
      if (e.code === 'Escape') close();
      else if (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter') lineT = 0;
    };
    cv.addEventListener('click', () => { lineT = 0; });
  }

  // ---------- 暗証番号 ----------
  keypad(title: string, answer: string, hint: string | null, onResult: (ok: boolean) => void, onClose: () => void) {
    const s = this.push('keypadscreen');
    const p = el('div', 'panel keypad', s);
    el('h2', '', p, title);
    const disp = el('div', 'disp', p, '');
    const keys = el('div', 'keys', p);
    const msg = el('p', '', p, hint ?? '');
    let cur = '';
    let busy = false;
    const close = () => { this.pop(s); onClose(); };
    const press = (k: string) => {
      if (busy) return;
      this.onKeySound();
      if (k === 'C') cur = '';
      else if (cur.length < answer.length) cur += k;
      disp.classList.remove('bad');
      disp.textContent = cur;
      if (cur.length === answer.length) {
        busy = true;
        const ok = cur === answer;
        setTimeout(() => {
          onResult(ok);
          if (ok) close();
          else {
            disp.classList.add('bad');
            disp.textContent = 'ERROR';
            cur = '';
            busy = false;
          }
        }, 350);
      }
    };
    for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '×']) {
      const b = el('button', '', keys, k);
      b.addEventListener('click', () => (k === '×' ? close() : press(k)));
    }
    this.keyHandler = (e) => {
      if (e.code === 'Escape') close();
      else if (/^(Digit|Numpad)\d$/.test(e.code)) press(e.code.slice(-1));
      else if (e.code === 'Backspace') press('C');
    };
    return { setHint: (t: string) => (msg.textContent = t) };
  }

  // ---------- 選択肢 ----------
  choice(title: string, opts: ChoiceOpt[]) {
    const s = this.push('choice');
    el('h2', '', s, title);
    for (const o of opts) {
      const b = this.button(s, o.label, () => { this.pop(s); o.fn(); });
      if (o.sub) el('small', '', b, o.sub);
    }
  }

  /** 何行かのセリフを順に見せてから次へ進む */
  dialogue(lines: string[], onDone: () => void) {
    const s = this.push('choice');
    const h = el('h2', '', s, lines[0]);
    let i = 0;
    const next = () => {
      i++;
      if (i >= lines.length) { this.pop(s); onDone(); }
      else h.textContent = lines[i];
    };
    this.button(s, isTouch ? '次へ' : '次へ（E）', next, 'small');
    const opened = performance.now();
    this.keyHandler = (e) => {
      if (performance.now() - opened < 250) return;
      if (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); next(); }
    };
  }

  // ---------- メモ（目的・資料・持ち物） ----------
  notes(story: StoryManager, info: { battery: number; spares: number; floor: string; time: string }, actions: { resume: () => void; title: () => void; sens: (d: number) => number }) {
    const s = this.push('notes');
    const p = el('div', 'panel', s);
    const tabs = el('div', 'tabs', p);
    const body = el('div', '', p);
    const close = () => { this.pop(s); actions.resume(); };
    const pages: Record<string, () => void> = {
      目的: () => {
        const o = story.objective();
        el('div', 'muted', body, `${info.floor}　／　探索時間 ${info.time}`);
        el('div', 'obj-text', body, o ? o.text : '——');
        const hs = story.hints();
        if (hs.length) for (const h of hs) el('div', 'hint', body, h);
        else el('div', 'muted', body, 'しばらく進めずにいると、ここにヒントが追加される。');
      },
      資料: () => {
        const list = el('div', 'list', body);
        if (!story.docs.length) el('div', 'muted', body, 'まだ何も読んでいない。');
        for (const id of story.docs) {
          const b = el('button', '', list, DOCS[id]?.title ?? id);
          b.addEventListener('click', () => this.doc(id));
        }
      },
      持ち物: () => {
        const list = el('div', 'list', body);
        el('div', '', list, `懐中電灯　電池 ${Math.round(info.battery)}%　／　予備 ×${info.spares}`);
        for (const id of story.items) el('div', '', list, KEY_NAMES[id] ?? id);
      },
      設定: () => {
        el('div', 'help', body).innerHTML = HELP_HTML;
        const row = el('div', '', body);
        row.style.textAlign = 'center';
        const lab = el('div', 'muted', row, '');
        const upd = (d: number) => (lab.textContent = '視点の感度：' + actions.sens(d).toFixed(1));
        upd(0);
        this.button(row, '−', () => upd(-0.1), 'small');
        this.button(row, '＋', () => upd(0.1), 'small');
        const r2 = el('div', '', body);
        r2.style.textAlign = 'center';
        this.button(r2, 'タイトルへ戻る', () => {
          this.choice('タイトルへ戻りますか？\n（最後に記録した地点から再開できます）', [
            { label: '戻る', fn: () => { this.closeAll(); actions.title(); } },
            { label: 'やめる', fn: () => {} },
          ]);
        }, 'small');
      },
    };
    const names = Object.keys(pages);
    const btns: HTMLElement[] = [];
    const show = (n: string) => {
      body.innerHTML = '';
      btns.forEach((b) => b.classList.toggle('on', b.textContent === n));
      pages[n]();
    };
    for (const n of names) {
      const b = el('button', '', tabs, n);
      b.addEventListener('click', () => show(n));
      btns.push(b);
    }
    show(names[0]);
    const foot = el('div', '', p);
    foot.style.textAlign = 'center';
    foot.style.marginTop = '14px';
    this.button(foot, isTouch ? '閉じる' : '閉じる（Tab）', close, 'small');
    const opened = performance.now();
    const handler = (e: KeyboardEvent) => {
      if (performance.now() - opened < 250 || this.stack[this.stack.length - 1] !== s) return;
      if (e.code === 'Tab' || e.code === 'KeyM' || e.code === 'Escape') { e.preventDefault(); close(); }
    };
    this.keyHandler = handler;
  }

  // ---------- ゲームオーバー ----------
  gameOver(tip: string, retry: () => void, title: () => void) {
    const s = this.push('over');
    el('h1', '', s, '見つかった');
    el('p', '', s, tip);
    this.button(s, '最後の記録から', () => { this.pop(s); retry(); });
    this.button(s, 'タイトルへ', () => { this.pop(s); title(); });
  }

  // ---------- エンディング ----------
  ending(id: string, stats: string, found: number, onDone: () => void) {
    const e: EndingDef = ENDINGS[id];
    const s = this.push('ending');
    const lines = el('div', 'lines', s);
    const ps = e.lines.map((l) => el('p', '', lines, l));
    let i = 0;
    let timer = 0;
    const card = () => {
      lines.remove();
      const c = el('div', 'card', s);
      el('div', 'rank', c, e.rank);
      el('h1', '', c, e.name);
      el('p', 'muted', c, e.hint);
      el('p', 'muted', c, stats);
      el('p', 'muted', c, `回収したエンディング　${found} / 5`);
      this.button(c, 'タイトルへ', () => { this.pop(s); onDone(); });
      requestAnimationFrame(() => c.classList.add('on'));
    };
    const next = () => {
      if (i < ps.length) {
        ps[i++].classList.add('on');
        timer = window.setTimeout(next, 3000);
      } else timer = window.setTimeout(card, 2500);
    };
    timer = window.setTimeout(next, 800);
    s.addEventListener('click', () => {
      // タップで早送り
      if (i < ps.length) { clearTimeout(timer); next(); }
    });
  }
}
