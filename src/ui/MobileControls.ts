import { el } from '../util';
import type { Controls } from '../player/Controls';

/**
 * スマホ用のタッチ操作。
 * 左側：触った場所を中心にした移動ジョイスティック
 * 右側：指を滑らせて視点操作
 * ボタン：調べる・ライト・走る・しゃがむ・メモ
 */
export class MobileControls {
  root: HTMLElement;
  private base: HTMLElement;
  private knob: HTMLElement;
  private moveId: number | null = null;
  private lookId: number | null = null;
  private ox = 0; private oy = 0;
  private lx = 0; private ly = 0;
  private runBtn: HTMLElement;
  private crouchBtn: HTMLElement;
  useBtn: HTMLElement;

  constructor(ui: HTMLElement, private c: Controls) {
    this.root = el('div', 'touch', ui);
    const move = el('div', 't-move', this.root);
    const look = el('div', 't-look', this.root);
    this.base = el('div', 'stick-base', move);
    this.knob = el('div', 'stick-knob', this.base);
    this.base.style.display = 'none';
    const R = 52;

    move.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (this.moveId !== null) return;
      const t = e.changedTouches[0];
      this.moveId = t.identifier;
      const r = move.getBoundingClientRect();
      this.ox = t.clientX; this.oy = t.clientY;
      this.base.style.display = 'block';
      this.base.style.left = t.clientX - r.left + 'px';
      this.base.style.top = t.clientY - r.top + 'px';
      this.knob.style.transform = '';
    }, { passive: false });
    const moveUpdate = (e: TouchEvent) => {
      e.preventDefault();
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier !== this.moveId) continue;
        let dx = t.clientX - this.ox, dy = t.clientY - this.oy;
        const d = Math.hypot(dx, dy);
        if (d > R) { dx = (dx / d) * R; dy = (dy / d) * R; }
        this.knob.style.transform = `translate(${dx}px,${dy}px)`;
        const dead = 0.14;
        const nx = dx / R, ny = -dy / R;
        this.c.touchX = Math.abs(nx) < dead ? 0 : nx;
        this.c.touchY = Math.abs(ny) < dead ? 0 : ny;
      }
    };
    const moveEnd = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier !== this.moveId) continue;
        this.moveId = null;
        this.c.touchX = this.c.touchY = 0;
        this.base.style.display = 'none';
      }
    };
    move.addEventListener('touchmove', moveUpdate, { passive: false });
    move.addEventListener('touchend', moveEnd);
    move.addEventListener('touchcancel', moveEnd);

    look.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (this.lookId !== null) return;
      const t = e.changedTouches[0];
      this.lookId = t.identifier;
      this.lx = t.clientX; this.ly = t.clientY;
    }, { passive: false });
    look.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier !== this.lookId) continue;
        if (this.c.enabled) {
          this.c.lookDX += (t.clientX - this.lx) * 0.0052 * this.c.sensitivity;
          this.c.lookDY += (t.clientY - this.ly) * 0.0052 * this.c.sensitivity;
        }
        this.lx = t.clientX; this.ly = t.clientY;
      }
    }, { passive: false });
    const lookEnd = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) if (t.identifier === this.lookId) this.lookId = null;
    };
    look.addEventListener('touchend', lookEnd);
    look.addEventListener('touchcancel', lookEnd);

    const btn = (cls: string, label: string, fn: () => void) => {
      const b = el('button', 'tbtn ' + cls, this.root, label);
      b.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); fn(); }, { passive: false });
      b.addEventListener('mousedown', (e) => { e.preventDefault(); fn(); });
      return b;
    };
    this.useBtn = btn('b-use big', '調べる', () => this.c.press('interact'));
    btn('b-light', 'ライト', () => this.c.press('light'));
    this.runBtn = btn('b-run', '走る', () => {
      this.c.touchRun = !this.c.touchRun;
      this.runBtn.classList.toggle('act', this.c.touchRun);
    });
    this.crouchBtn = btn('b-crouch', 'しゃがむ', () => this.c.press('crouch'));
    btn('b-menu', 'メモ', () => this.c.press('menu'));
  }

  show(v: boolean) {
    this.root.classList.toggle('on', v);
    if (!v) {
      this.moveId = this.lookId = null;
      this.c.touchX = this.c.touchY = 0;
      this.base.style.display = 'none';
    }
  }

  sync(crouching: boolean, canUse: boolean) {
    this.crouchBtn.classList.toggle('act', crouching);
    this.useBtn.classList.toggle('hot', canUse);
  }
}
