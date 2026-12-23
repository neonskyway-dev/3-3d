import * as THREE from 'three';
import { mulberry32 } from '../util';

// 画像ファイルを使わず、プログラムで壁や床の模様を描く。
// → 読み込みが速く、ライセンスの心配もない。後から本物の画像に差し替え可能。

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function tex(c: HTMLCanvasElement, repeat = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function speckle(g: CanvasRenderingContext2D, w: number, h: number, rnd: () => number, n: number, a: number) {
  for (let i = 0; i < n; i++) {
    const v = rnd() < 0.5 ? 0 : 255;
    g.fillStyle = `rgba(${v},${v},${v},${rnd() * a})`;
    g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2);
  }
}

function blotch(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, color);
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}

function wallTex(seed: number, upper: string, lower: string, grime: number): THREE.Texture {
  const [c, g] = canvas(512, 512);
  const rnd = mulberry32(seed);
  g.fillStyle = upper;
  g.fillRect(0, 0, 512, 512);
  g.fillStyle = lower;
  g.fillRect(0, 512 * 0.62, 512, 512 * 0.38);
  g.fillStyle = 'rgba(40,45,40,0.55)';
  g.fillRect(0, 512 * 0.62 - 3, 512, 5);
  // 巾木
  g.fillStyle = 'rgba(25,25,25,0.8)';
  g.fillRect(0, 512 - 16, 512, 16);
  // 水垂れの染み
  for (let i = 0; i < 26 * grime; i++) {
    const x = rnd() * 512, len = 60 + rnd() * 300, w = 3 + rnd() * 14;
    const gr = g.createLinearGradient(0, 0, 0, len);
    gr.addColorStop(0, `rgba(30,24,14,${0.12 + rnd() * 0.22})`);
    gr.addColorStop(1, 'rgba(30,24,14,0)');
    g.fillStyle = gr;
    g.fillRect(x, 0, w, len);
    if (x + w > 512) g.fillRect(x - 512, 0, w, len);
  }
  for (let i = 0; i < 18 * grime; i++) {
    blotch(g, 40 + rnd() * 432, rnd() * 512, 20 + rnd() * 70, `rgba(${20 + rnd() * 30},${25 + rnd() * 20},15,${0.1 + rnd() * 0.2})`);
  }
  // ひび
  g.strokeStyle = 'rgba(20,20,20,0.35)';
  g.lineWidth = 1;
  for (let i = 0; i < 5 * grime; i++) {
    let x = 30 + rnd() * 450, y = rnd() * 300;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 8; k++) {
      x += (rnd() - 0.5) * 30;
      y += rnd() * 30;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  speckle(g, 512, 512, rnd, 5000, 0.07);
  return tex(c);
}

function gridTex(seed: number, base: string, line: string, n: number, dirt: number, lineW = 2): THREE.Texture {
  const [c, g] = canvas(512, 512);
  const rnd = mulberry32(seed);
  g.fillStyle = base;
  g.fillRect(0, 0, 512, 512);
  const s = 512 / n;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const v = rnd() * 0.08;
      g.fillStyle = `rgba(${rnd() < 0.5 ? 0 : 255},${rnd() < 0.5 ? 0 : 255},0,${v * 0.4})`;
      g.fillRect(x * s, y * s, s, s);
    }
  g.fillStyle = line;
  for (let k = 0; k <= n; k++) {
    g.fillRect(k * s - lineW / 2, 0, lineW, 512);
    g.fillRect(0, k * s - lineW / 2, 512, lineW);
  }
  for (let i = 0; i < 22 * dirt; i++) {
    blotch(g, 60 + rnd() * 392, 60 + rnd() * 392, 15 + rnd() * 60, `rgba(${15 + rnd() * 30},${12 + rnd() * 15},8,${0.1 + rnd() * 0.25})`);
  }
  speckle(g, 512, 512, rnd, 6000, 0.08);
  return tex(c);
}

function concreteTex(seed: number): THREE.Texture {
  const [c, g] = canvas(512, 512);
  const rnd = mulberry32(seed);
  g.fillStyle = '#5b5a55';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 60; i++) {
    blotch(g, 50 + rnd() * 412, 50 + rnd() * 412, 20 + rnd() * 50, `rgba(${rnd() < 0.5 ? 20 : 120},${rnd() < 0.5 ? 20 : 115},${rnd() < 0.5 ? 18 : 105},${0.06 + rnd() * 0.12})`);
  }
  g.strokeStyle = 'rgba(15,15,15,0.5)';
  for (let i = 0; i < 7; i++) {
    let x = 40 + rnd() * 430, y = 40 + rnd() * 430;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 9; k++) {
      x += (rnd() - 0.5) * 50;
      y += (rnd() - 0.5) * 50;
      g.lineTo(Math.max(5, Math.min(507, x)), Math.max(5, Math.min(507, y)));
    }
    g.stroke();
  }
  speckle(g, 512, 512, rnd, 12000, 0.1);
  return tex(c);
}

function doorTex(): THREE.Texture {
  const [c, g] = canvas(256, 512);
  const rnd = mulberry32(77);
  g.fillStyle = '#7d8a8c';
  g.fillRect(0, 0, 256, 512);
  g.fillStyle = '#5c6668';
  g.fillRect(0, 430, 256, 82);
  g.strokeStyle = 'rgba(20,25,25,0.6)';
  g.lineWidth = 4;
  g.strokeRect(4, 4, 248, 504);
  // 小窓
  g.fillStyle = '#0a0d10';
  g.fillRect(150, 70, 50, 150);
  g.strokeStyle = '#3c4446';
  g.strokeRect(150, 70, 50, 150);
  // 取っ手
  g.fillStyle = '#b9bcb8';
  g.fillRect(28, 240, 12, 90);
  for (let i = 0; i < 14; i++) blotch(g, rnd() * 256, rnd() * 512, 20 + rnd() * 50, `rgba(30,22,10,${0.1 + rnd() * 0.2})`);
  speckle(g, 256, 512, rnd, 3000, 0.08);
  return tex(c, false);
}

function clockTex(): THREE.Texture {
  const [c, g] = canvas(128, 128);
  g.fillStyle = '#d8d6c8';
  g.beginPath();
  g.arc(64, 64, 60, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#222';
  g.lineWidth = 5;
  g.stroke();
  g.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.beginPath();
    g.moveTo(64 + Math.sin(a) * 50, 64 - Math.cos(a) * 50);
    g.lineTo(64 + Math.sin(a) * 56, 64 - Math.cos(a) * 56);
    g.stroke();
  }
  // 3時00分で止まっている
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(64, 64);
  g.lineTo(64 + 30, 64);
  g.stroke();
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(64, 64);
  g.lineTo(64, 64 - 46);
  g.stroke();
  return tex(c, false);
}

function decalTex(kind: 'blood' | 'hand' | 'eye' | 'miteru'): THREE.Texture {
  const [c, g] = canvas(256, 256);
  const rnd = mulberry32(kind.length * 31 + kind.charCodeAt(0));
  if (kind === 'blood') {
    for (let i = 0; i < 40; i++) blotch(g, 128 + (rnd() - 0.5) * 150, 128 + (rnd() - 0.5) * 150, 8 + rnd() * 40, `rgba(${40 + rnd() * 30},4,2,${0.3 + rnd() * 0.5})`);
  } else if (kind === 'hand') {
    g.fillStyle = 'rgba(8,6,6,0.85)';
    for (let h = 0; h < 3; h++) {
      const ox = 50 + h * 70 + rnd() * 20, oy = 90 + rnd() * 80;
      g.beginPath();
      g.ellipse(ox, oy + 30, 16, 20, 0, 0, Math.PI * 2);
      g.fill();
      for (let f = 0; f < 5; f++) {
        g.save();
        g.translate(ox + (f - 2) * 8, oy + 14);
        g.rotate((f - 2) * 0.16);
        g.fillRect(-3, -46 - (f === 2 ? 8 : 0), 6, 46 + (f === 2 ? 8 : 0));
        g.restore();
      }
    }
  } else if (kind === 'eye') {
    g.strokeStyle = 'rgba(10,8,8,0.9)';
    g.lineWidth = 5;
    for (let k = 0; k < 6; k++) {
      const x = 40 + rnd() * 176, y = 40 + rnd() * 176, s = 14 + rnd() * 22;
      g.beginPath();
      g.ellipse(x, y, s, s * 0.5, rnd() - 0.5, 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.arc(x, y, s * 0.28, 0, Math.PI * 2);
      g.fillStyle = 'rgba(10,8,8,0.9)';
      g.fill();
    }
  } else {
    g.fillStyle = 'rgba(60,6,4,0.9)';
    g.font = 'bold 46px serif';
    const words = ['みている', 'みている', 'みて', 'いる'];
    for (let k = 0; k < 7; k++) {
      g.save();
      g.translate(20 + rnd() * 80, 40 + k * 32);
      g.rotate((rnd() - 0.5) * 0.2);
      g.font = `bold ${22 + rnd() * 28}px serif`;
      g.fillText(words[k % words.length], 0, 0);
      g.restore();
    }
  }
  return tex(c, false);
}

export interface TexSet {
  wall: THREE.Texture;
  wallSurgery: THREE.Texture;
  wallBasement: THREE.Texture;
  floor: THREE.Texture;
  floorTile: THREE.Texture;
  floorConcrete: THREE.Texture;
  ceiling: THREE.Texture;
  door: THREE.Texture;
  clock: THREE.Texture;
  decals: Record<string, THREE.Texture>;
}

let cache: TexSet | null = null;
export function textures(): TexSet {
  if (cache) return cache;
  cache = {
    wall: wallTex(11, '#a9a797', '#6f8273', 1),
    wallSurgery: wallTex(23, '#9fa9a6', '#8fa09d', 0.7),
    wallBasement: wallTex(37, '#6a6861', '#55544e', 1.6),
    floor: gridTex(5, '#6b6d5f', 'rgba(30,32,28,0.5)', 4, 1),
    floorTile: gridTex(9, '#a4aaa6', 'rgba(50,55,52,0.8)', 8, 1.2, 3),
    floorConcrete: concreteTex(3),
    ceiling: gridTex(17, '#8b8a80', 'rgba(25,25,22,0.75)', 4, 0.8, 4),
    door: doorTex(),
    clock: clockTex(),
    decals: { blood: decalTex('blood'), hand: decalTex('hand'), eye: decalTex('eye'), miteru: decalTex('miteru') },
  };
  return cache;
}

/** 部屋名プレートをまとめた1枚の画像（アトラス）を作る */
export class SignAtlas {
  canvas: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  private count = 0;
  texture: THREE.CanvasTexture;
  static COLS = 4;
  static ROWS = 16;

  constructor() {
    [this.canvas, this.g] = canvas(1024, 1024);
    this.texture = tex(this.canvas, false);
  }

  /** 文字を描いて、そのUV範囲 [u0,v0,u1,v1] を返す */
  add(text: string, dark = false): number[] {
    const i = this.count++ % (SignAtlas.COLS * SignAtlas.ROWS);
    const w = 1024 / SignAtlas.COLS, h = 1024 / SignAtlas.ROWS;
    const x = (i % SignAtlas.COLS) * w, y = Math.floor(i / SignAtlas.COLS) * h;
    const g = this.g;
    g.fillStyle = dark ? '#1c2a22' : '#d9d6c4';
    g.fillRect(x, y, w, h);
    g.strokeStyle = dark ? '#8fae9a' : '#444';
    g.lineWidth = 3;
    g.strokeRect(x + 3, y + 3, w - 6, h - 6);
    g.fillStyle = dark ? '#b8e0c6' : '#1b1b1b';
    let fs = 38;
    g.font = `bold ${fs}px "Hiragino Kaku Gothic ProN","Yu Gothic","Noto Sans JP",sans-serif`;
    while (g.measureText(text).width > w - 24 && fs > 14) {
      fs -= 2;
      g.font = `bold ${fs}px "Hiragino Kaku Gothic ProN","Yu Gothic","Noto Sans JP",sans-serif`;
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, x + w / 2, y + h / 2 + 2);
    this.texture.needsUpdate = true;
    return [x / 1024, 1 - (y + h) / 1024, (x + w) / 1024, 1 - y / 1024];
  }
}
