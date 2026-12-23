import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { isTouch } from '../util';

// 画像（テクスチャ）と3Dモデルをまとめて読み込む。
// 読み込みに失敗しても、プログラムで描いた仮の絵・仮モデルに切り替わるのでゲームは動く。

const PBR = ['wall', 'wallsurg', 'wallbase', 'floor', 'tile', 'conc', 'ceil', 'prop'];
const ENEMY_TEX = ['watcher_normal', 'watcher_mask', 'crawler_normal', 'crawler_albedo'];
const MODELS = ['watcher', 'crawler'];

export const assets = {
  tex: {} as Record<string, THREE.Texture>,
  models: {} as Record<string, THREE.Group>,
};

/** 低負荷モード（スマホ）では半分の解像度の画像を使う */
export const lowSpec = isTouch;

export async function loadAssets(onProgress: (ratio: number) => void): Promise<void> {
  const suffix = lowSpec ? '_m' : '';
  const tl = new THREE.TextureLoader();
  const jobs: Promise<void>[] = [];
  let done = 0;
  const tick = () => onProgress(++done / jobs.length);
  const tex = (key: string, url: string, srgb: boolean, repeat: boolean) =>
    tl.loadAsync(url).then((t) => {
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
      else t.flipY = false; // glTF のモデル用
      t.anisotropy = lowSpec ? 2 : 8;
      assets.tex[key] = t;
    }).catch(() => {}).then(tick);
  for (const n of PBR)
    for (const k of ['c', 'n', 'a']) jobs.push(tex(`${n}_${k}`, `./textures/pbr/${n}_${k}${suffix}.jpg`, k === 'c', true));
  for (const n of ENEMY_TEX) jobs.push(tex(n, `./textures/enemy/${n}${suffix}.jpg`, n.endsWith('albedo'), false));
  const gl = new GLTFLoader();
  for (const m of MODELS)
    jobs.push(gl.loadAsync(`./models/enemy/${m}.glb`).then((g) => { assets.models[m] = g.scene; }).catch(() => {}).then(tick));
  await Promise.all(jobs);
}
