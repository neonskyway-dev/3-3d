import { el, isTouch } from '../util';
import type { Floor } from '../world/Floor';
import { DIRS, EDGE_DOOR, EDGE_WALL } from '../world/Grid';
import { CELL, GRID_H, GRID_W } from '../world/FloorData';

/** HUD = 画面に常に重なっている表示（照準・電池・ミニマップ・メッセージ） */
export class HUD {
  root: HTMLElement;
  private cross: HTMLElement;
  private prompt: HTMLElement;
  private toastEl: HTMLElement;
  private objEl: HTMLElement;
  private bat: HTMLElement;
  private batFill: HTMLElement;
  private batText: HTMLElement;
  private status: HTMLElement;
  private mapCanvas: HTMLCanvasElement;
  private mapCtx: CanvasRenderingContext2D;
  private mapLabel: HTMLElement;
  fade: HTMLElement;
  red: HTMLElement;
  locker: HTMLElement;
  private toastT = 0;
  private queue: [string, number][] = [];
  private objT = 0;
  private S: number;
  private lastPrompt = '';

  constructor(ui: HTMLElement) {
    el('div', 'fx-vignette', ui);
    const grain = el('div', 'fx-grain', ui);
    grain.style.backgroundImage = `url(${HUD.noiseURL()})`;
    this.locker = el('div', 'fx-locker', ui);
    this.red = el('div', 'fx-red', ui);
    this.root = el('div', 'hud', ui);
    this.cross = el('div', 'cross', this.root);
    this.prompt = el('div', 'prompt', this.root);
    this.toastEl = el('div', 'toast', this.root);
    this.objEl = el('div', 'objective', this.root);
    this.bat = el('div', 'battery', this.root);
    const cell = el('div', 'cell', this.bat);
    this.batFill = el('div', 'fill', cell);
    this.batText = el('span', '', this.bat);
    this.status = el('div', 'status', this.root);
    const box = el('div', 'mapbox', this.root);
    this.S = isTouch ? 4 : 6;
    this.mapCanvas = el('canvas', '', box);
    this.mapCanvas.width = GRID_W * this.S;
    this.mapCanvas.height = GRID_H * this.S;
    this.mapCtx = this.mapCanvas.getContext('2d')!;
    this.mapLabel = el('span', '', box);
    this.fade = el('div', 'fx-fade', ui);
  }

  private static noiseURL(): string {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    const d = g.createImageData(128, 128);
    for (let i = 0; i < d.data.length; i += 4) {
      const v = Math.random() * 255;
      d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
      d.data[i + 3] = 255;
    }
    g.putImageData(d, 0, 0);
    return c.toDataURL();
  }

  show(v: boolean) {
    this.root.classList.toggle('on', v);
  }

  setPrompt(text: string | null) {
    const t = text ?? '';
    if (t === this.lastPrompt) return;
    this.lastPrompt = t;
    this.cross.classList.toggle('hot', !!text);
    this.prompt.classList.toggle('on', !!text);
    if (text) this.prompt.innerHTML = (isTouch ? '' : '<b>E</b>') + text;
  }

  /** 画面中央下に一時的なメッセージを出す */
  toast(text: string, sec = 3.2) {
    if (this.queue.length && this.queue[this.queue.length - 1][0] === text) return;
    if (this.toastT > 0 && this.toastEl.textContent === text) { this.toastT = sec; return; }
    this.queue.push([text, sec]);
  }

  objective(text: string) {
    this.objEl.innerHTML = '<small>目的</small>';
    this.objEl.appendChild(document.createTextNode(text));
    this.objEl.classList.add('on');
    this.objT = 9;
  }

  setBattery(level: number, spares: number, on: boolean) {
    this.batFill.style.width = Math.max(0, level) + '%';
    this.bat.classList.toggle('low', level < 20);
    this.bat.classList.toggle('off', !on);
    this.batText.textContent = '予備 ×' + spares;
  }

  setStatus(text: string) {
    if (this.status.textContent !== text) this.status.textContent = text;
  }

  update(dt: number) {
    if (this.toastT > 0) {
      this.toastT -= dt;
      if (this.toastT <= 0) this.toastEl.classList.remove('on');
    } else if (this.queue.length) {
      const [t, s] = this.queue.shift()!;
      this.toastEl.textContent = t;
      this.toastEl.classList.add('on');
      this.toastT = s;
    }
    if (this.objT > 0) {
      this.objT -= dt;
      if (this.objT <= 0) this.objEl.classList.remove('on');
    }
  }

  clearToasts() {
    this.queue = [];
    this.toastT = 0;
    this.toastEl.classList.remove('on');
  }

  /** 小型マップを描く。歩いた場所だけ表示され、敵は表示しない */
  drawMap(floor: Floor, px: number, pz: number, yaw: number) {
    const g = this.mapCtx, S = this.S, grid = floor.grid;
    g.clearRect(0, 0, this.mapCanvas.width, this.mapCanvas.height);
    this.mapLabel.textContent = floor.def.label;
    for (let cz = 0; cz < GRID_H; cz++)
      for (let cx = 0; cx < GRID_W; cx++) {
        const cell = cz * GRID_W + cx;
        if (!floor.seen[cell]) continue;
        const reg = grid.region(cx, cz);
        const type = reg === '.' ? 'corridor' : floor.def.rooms[reg!]?.type;
        g.fillStyle = grid.blocked[cell] ? '#1a1a18' : type === 'stairs' ? '#5d5a34' : /[.0-9]/.test(reg!) ? '#46544d' : '#262d2a';
        g.fillRect(cx * S, cz * S, S, S);
      }
    for (let cz = 0; cz < GRID_H; cz++)
      for (let cx = 0; cx < GRID_W; cx++) {
        const cell = cz * GRID_W + cx;
        if (!floor.seen[cell]) continue;
        for (let d = 0; d < 4; d++) {
          const e = grid.edges[cell * 4 + d];
          if (e === 0) continue;
          let col = '#9aa39c';
          if (e === EDGE_DOOR) {
            const door = grid.edgeDoor[cell * 4 + d]!;
            col = door.locked && door.known ? '#c0392b' : door.open ? '#262d2a' : '#d9c46a';
          } else if (e !== EDGE_WALL) continue;
          g.fillStyle = col;
          const x = cx * S, z = cz * S;
          const door = e === EDGE_DOOR;
          const a = door ? Math.floor(S / 4) : 0, len = door ? S - a * 2 : S;
          if (door) {
            // ドアの両脇は壁
            g.fillStyle = '#9aa39c';
            if (DIRS[d][1] !== 0) g.fillRect(x, d === 0 ? z : z + S - 1, S, 1);
            else g.fillRect(d === 3 ? x : x + S - 1, z, 1, S);
            g.fillStyle = col;
          }
          if (DIRS[d][1] !== 0) g.fillRect(x + a, d === 0 ? z : z + S - 1, len, 1);
          else g.fillRect(d === 3 ? x : x + S - 1, z + a, 1, len);
        }
      }
    // プレイヤー（三角）
    const mx = (px / CELL) * S, mz = (pz / CELL) * S;
    g.save();
    g.translate(mx, mz);
    g.rotate(-yaw);
    g.fillStyle = '#fff';
    g.beginPath();
    g.moveTo(0, -S * 0.75);
    g.lineTo(S * 0.5, S * 0.55);
    g.lineTo(-S * 0.5, S * 0.55);
    g.closePath();
    g.fill();
    g.restore();
  }
}
