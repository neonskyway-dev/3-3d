// キーボード・マウスの入力を「移動量」「視点の回転量」「押されたボタン」にまとめる。
// スマホ用のタッチ操作（ui/MobileControls.ts）も、同じこのクラスに値を書き込む。

export type Action = 'interact' | 'light' | 'menu' | 'reload' | 'crouch';

export class Controls {
  moveX = 0; // 右が＋
  moveY = 0; // 前が＋
  run = false;
  lookDX = 0;
  lookDY = 0;
  /** ゲーム操作を受け付けるか（メニュー表示中などは false） */
  enabled = false;
  private keys = new Set<string>();
  private actions = new Set<Action>();
  /** タッチ操作側の値 */
  touchX = 0;
  touchY = 0;
  touchRun = false;
  sensitivity = 1;

  constructor(private canvas: HTMLCanvasElement) {
    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    window.addEventListener('blur', () => this.keys.clear());
    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== this.canvas || !this.enabled) return;
      // まれに飛び値が来るブラウザがあるので制限する
      const mx = Math.max(-200, Math.min(200, e.movementX || 0));
      const my = Math.max(-200, Math.min(200, e.movementY || 0));
      this.lookDX += mx * 0.0022 * this.sensitivity;
      this.lookDY += my * 0.0022 * this.sensitivity;
    });
  }

  private onKey(e: KeyboardEvent, down: boolean) {
    const c = e.code;
    if (this.enabled && (c === 'Tab' || (e.ctrlKey && ['KeyS', 'KeyD', 'KeyA', 'KeyF', 'KeyE', 'KeyR'].includes(c)) || c === 'Space')) e.preventDefault();
    if (down) {
      if (e.repeat) return;
      this.keys.add(c);
      if (!this.enabled) return;
      if (c === 'KeyE') this.actions.add('interact');
      else if (c === 'KeyF') this.actions.add('light');
      else if (c === 'Tab' || c === 'KeyM') this.actions.add('menu');
      else if (c === 'KeyR') this.actions.add('reload');
      else if (c === 'ControlLeft' || c === 'ControlRight' || c === 'KeyC') this.actions.add('crouch');
    } else this.keys.delete(c);
  }

  press(a: Action) {
    if (this.enabled) this.actions.add(a);
  }

  /** そのボタンが押されていたら true を返し、押された記録を消す */
  consume(a: Action): boolean {
    return this.actions.delete(a);
  }

  clear() {
    this.actions.clear();
    this.lookDX = this.lookDY = 0;
  }

  /** 毎フレーム呼ぶ。キーボードとタッチを合成する */
  poll() {
    const k = this.keys;
    let x = 0, y = 0;
    if (k.has('KeyW') || k.has('ArrowUp')) y += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) y -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    if (Math.abs(this.touchX) + Math.abs(this.touchY) > 0.01) { x = this.touchX; y = this.touchY; }
    this.moveX = x;
    this.moveY = y;
    this.run = k.has('ShiftLeft') || k.has('ShiftRight') || this.touchRun;
  }

  lock() {
    try {
      const p = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch { /* 無視 */ }
  }
  unlock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }
  get locked() {
    return document.pointerLockElement === this.canvas;
  }
}
