import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { assets } from '../core/Assets';

// 敵の見た目。
// Blender で作った骨入りモデル（public/models/enemy/*.glb）を読み込み、
// 骨をプログラムで動かしてアニメーションさせる。
// モデルが読み込めなかった場合は、円柱と球で組んだ簡易モデルに切り替わる。
// モデルの作り方は tools/blender/ を参照。

export interface EnemyModel {
  group: THREE.Group;
  animate(t: number, speed: number, chase: boolean): void;
  setOpacity(v: number): void;
  setReveal(stage: number): void;
  /** 捕まえた瞬間の姿勢（覆いかぶさって顔を近づける）にする */
  kill?: boolean;
}

function limb(len: number, r0: number, r1: number, mat: THREE.Material): THREE.Mesh {
  const g = new THREE.CylinderGeometry(r0, r1, len, 6);
  g.translate(0, -len / 2, 0);
  return new THREE.Mesh(g, mat);
}

/** THE WATCHER：身長約2.3m、異常に長い腕、光を吸収する黒い体 */
function simpleWatcher(): EnemyModel {
  const mat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 1 });
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  const torsoG = new THREE.CylinderGeometry(0.13, 0.085, 0.78, 8);
  torsoG.translate(0, 0.39, 0);
  const torso = new THREE.Mesh(torsoG, mat);
  torso.position.y = 1.17;
  torso.rotation.x = 0.1;
  body.add(torso);

  const head = new THREE.Group();
  head.position.set(0, 0.84, 0.02);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), mat);
  skull.scale.set(0.9, 1.35, 1.0);
  skull.position.y = 0.14;
  head.add(skull);
  head.rotation.z = 0.32; // 首がわずかに傾いている
  torso.add(head);

  // はっきりしない顔（進行に応じて少しずつ見える）
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 30, 2, 32, 32, 30);
  gr.addColorStop(0, 'rgba(150,150,140,0.9)');
  gr.addColorStop(1, 'rgba(150,150,140,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = 'rgba(0,0,0,0.95)';
  g.beginPath(); g.ellipse(22, 26, 6, 8, 0.2, 0, 7); g.fill();
  g.beginPath(); g.ellipse(42, 27, 6, 9, -0.2, 0, 7); g.fill();
  g.beginPath(); g.ellipse(32, 47, 5, 9, 0, 0, 7); g.fill();
  const faceMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0, depthWrite: false });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.28), faceMat);
  face.position.set(0, 0.14, 0.125);
  head.add(face);

  const arms: THREE.Group[] = [], fore: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group();
    sh.position.set(s * 0.16, 0.74, 0);
    const up = limb(0.62, 0.035, 0.028, mat);
    const lo = limb(0.68, 0.028, 0.02, mat);
    lo.position.y = -0.62;
    up.add(lo);
    // 長い指
    for (let f = -1; f <= 1; f++) {
      const fg = limb(0.26, 0.009, 0.004, mat);
      fg.position.set(f * 0.018, -0.68, 0);
      fg.rotation.z = f * 0.12;
      lo.add(fg);
    }
    sh.add(up);
    sh.rotation.z = s * 0.06;
    torso.add(sh);
    arms.push(sh);
    fore.push(lo);
  }
  const legs: THREE.Group[] = [], shin: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(s * 0.07, 1.18, 0);
    const up = limb(0.6, 0.05, 0.036, mat);
    const lo = limb(0.58, 0.036, 0.024, mat);
    lo.position.y = -0.6;
    up.add(lo);
    hip.add(up);
    body.add(hip);
    legs.push(hip);
    shin.push(lo);
  }
  let lastQ = -1;
  return {
    group,
    animate(t, speed, chase) {
      // コマ落ちしたような不自然な動きにする（1秒に10コマ）
      const q = Math.floor(t * (chase ? 14 : 10));
      if (q === lastQ) return;
      lastQ = q;
      const tq = q / (chase ? 14 : 10);
      const w = Math.min(1, speed / 1.2);
      const ph = tq * (2.2 + speed * 1.5);
      for (let i = 0; i < 2; i++) {
        const sgn = i === 0 ? 1 : -1;
        legs[i].rotation.x = Math.sin(ph) * 0.55 * w * sgn;
        shin[i].rotation.x = Math.max(0, -Math.sin(ph) * sgn) * 0.7 * w;
        if (chase) {
          arms[i].rotation.x = -1.25 + Math.sin(tq * 31 + i * 2) * 0.12;
          fore[i].rotation.x = -0.35 + Math.sin(tq * 23 + i) * 0.1;
        } else {
          arms[i].rotation.x = -Math.sin(ph) * 0.18 * w * sgn + 0.04;
          fore[i].rotation.x = -0.06;
        }
      }
      body.position.y = Math.abs(Math.sin(ph)) * 0.03 * w;
      head.rotation.z = 0.32 + Math.sin(tq * 0.7) * 0.05 + (chase ? Math.sin(tq * 40) * 0.08 : 0);
      head.rotation.x = chase ? 0.2 : 0;
    },
    setOpacity(v) {
      mat.opacity = v;
      group.visible = v > 0.01;
      faceMat.opacity = Math.min(faceMat.userData.base ?? 0, v);
    },
    setReveal(stage) {
      faceMat.userData.base = stage <= 1 ? 0 : stage === 2 ? 0.12 : stage === 3 ? 0.25 : 0.42;
      faceMat.opacity = faceMat.userData.base;
    },
  };
}

/** 這うもの（被験体1〜6の成れの果て）。目が見えず、音に反応する */
function simpleCrawler(): EnemyModel {
  const mat = new THREE.MeshStandardMaterial({ color: 0x7d746b, roughness: 0.85, transparent: true });
  const dark = new THREE.MeshBasicMaterial({ color: 0x050404, transparent: true });
  const group = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.34;
  group.add(body);
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), mat);
  torso.scale.set(0.85, 0.6, 2.2);
  body.add(torso);
  const head = new THREE.Group();
  head.position.set(0, 0.06, 0.5);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), mat);
  head.add(skull);
  for (const s of [-1, 1]) {
    // 閉じられない目（白濁）
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 6), new THREE.MeshBasicMaterial({ color: 0x8f9a94 }));
    eye.position.set(s * 0.045, 0.02, 0.095);
    head.add(eye);
  }
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), dark);
  mouth.position.set(0, -0.05, 0.095);
  mouth.scale.set(1, 1.5, 0.5);
  head.add(mouth);
  body.add(head);
  const limbs: THREE.Group[] = [];
  for (const s of [-1, 1])
    for (const f of [-1, 1]) {
      const j = new THREE.Group();
      j.position.set(s * 0.14, 0, f * 0.32);
      const up = limb(0.42, 0.04, 0.03, mat);
      up.rotation.z = s * 2.0; // 外側・上へ
      const lo = limb(0.5, 0.03, 0.018, mat);
      lo.position.y = -0.42;
      lo.rotation.z = -s * 2.2;
      up.add(lo);
      j.add(up);
      body.add(j);
      limbs.push(j);
    }
  return {
    group,
    animate(t, speed) {
      const ph = t * (3 + speed * 3.5);
      const w = Math.min(1, 0.15 + speed / 1.5);
      limbs.forEach((l, i) => {
        l.rotation.y = Math.sin(ph + (i % 2 ? Math.PI : 0) + (i > 1 ? 1.2 : 0)) * 0.5 * w;
      });
      body.position.y = 0.34 + Math.sin(ph * 2) * 0.015;
      head.rotation.y = Math.sin(t * 1.3) * 0.5 + Math.sin(t * 17) * 0.06;
      head.rotation.z = Math.sin(t * 0.9) * 0.4;
    },
    setOpacity(v) {
      mat.opacity = v;
      dark.opacity = v;
      group.visible = v > 0.01;
    },
    setReveal() {},
  };
}

// ====================== Blender 製モデル ======================

/**
 * 骨を「モデルから見た前後・左右・上下の軸」で回すための補助。
 * 基準の姿勢（Blender で作った姿勢）からの回転量を指定する。
 */
class Rig {
  private map = new Map<string, { b: THREE.Bone; rest: THREE.Quaternion; w: THREE.Quaternion; wi: THREE.Quaternion }>();
  private e = new THREE.Euler();
  private q = new THREE.Quaternion();

  constructor(root: THREE.Object3D) {
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      const b = o as THREE.Bone;
      if (!b.isBone) return;
      const w = b.getWorldQuaternion(new THREE.Quaternion());
      this.map.set(b.name, { b, rest: b.quaternion.clone(), w, wi: w.clone().invert() });
    });
  }

  /** x=前後に倒す(+で前屈) y=左右にひねる z=横に倒す。order は回転を掛ける順番 */
  set(name: string, x: number, y: number, z: number, order: THREE.EulerOrder = 'XYZ') {
    const r = this.map.get(name);
    if (!r) return;
    this.q.setFromEuler(this.e.set(x, y, z, order));
    r.b.quaternion.copy(r.rest).multiply(r.wi).multiply(this.q).multiply(r.w);
  }
}

function skinnedFrom(name: string): { root: THREE.Object3D; mesh: THREE.SkinnedMesh } | null {
  const src = assets.models[name];
  if (!src) return null;
  const root = cloneSkinned(src);
  let mesh: THREE.SkinnedMesh | null = null;
  root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) mesh = o as THREE.SkinnedMesh; });
  if (!mesh) return null;
  const m = mesh as THREE.SkinnedMesh;
  m.frustumCulled = false;
  m.castShadow = true;
  return { root, mesh: m };
}

/** THE WATCHER：身長約2.3m、異常に長い腕、光を吸収する黒い体 */
export function buildWatcher(): EnemyModel {
  const sk = skinnedFrom('watcher');
  if (!sk) return simpleWatcher();
  const reveal = { value: 0 };
  const mask = { value: assets.tex.watcher_mask ?? null };
  // ほぼ光を反射しない黒。濡れたような表面のため、懐中電灯を当てると輪郭と筋だけが鈍く光る
  const mat = new THREE.MeshStandardMaterial({
    color: 0x040405, roughness: 0.4, metalness: 0, transparent: true,
    normalMap: assets.tex.watcher_normal ?? null, normalScale: new THREE.Vector2(1.0, 1.0),
  });
  if (mask.value && mat.normalMap) {
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uMask = mask;
      sh.uniforms.uReveal = reveal;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uMask;\nuniform float uReveal;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec3 mk = texture2D(uMask, vNormalMapUv).rgb;
          // 顔だけが、進行に応じて青白く浮かび上がる
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.33, 0.3), mk.g * uReveal) * (0.3 + 0.7 * mk.r);`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor = clamp(roughnessFactor + (mk.b - 0.5) * 0.35, 0.12, 1.0);`);
    };
  }
  sk.mesh.material = mat;
  const group = new THREE.Group();
  group.add(sk.root);
  const rig = new Rig(sk.root);
  const DOWN = 0.6; // 作った姿勢（腕を広げたA字）から、腕を下ろす角度
  let lastQ = -1;
  const pose = (tq: number, speed: number, chase: boolean) => {
    const w = Math.min(1, speed / 1.2);
    const ph = tq * (2.2 + speed * 1.5);
    const breath = Math.sin(tq * 1.1);
    rig.set('spine', 0.1 + (chase ? 0.12 : 0), Math.sin(ph) * 0.06 * w, 0);
    rig.set('chest', 0.2 + (chase ? 0.2 : 0) + breath * 0.015, -Math.sin(ph) * 0.1 * w, 0.04);
    rig.set('neck', chase ? -0.1 : 0.12, 0, 0.14);
    rig.set('head', chase ? -0.3 + Math.sin(tq * 37) * 0.07 : 0.05, Math.sin(tq * 0.45) * 0.08, 0.3 + Math.sin(tq * 0.7) * 0.06 + (chase ? Math.sin(tq * 41) * 0.12 : 0));
    for (let i = 0; i < 2; i++) {
      const S = i === 0 ? 'L' : 'R', s = i === 0 ? 1 : -1;
      const sw = Math.sin(ph) * s;
      rig.set('thigh_' + S, -sw * 0.5 * w - 0.04, 0, -s * 0.03);
      rig.set('shin_' + S, Math.max(0, sw) * 0.75 * w + 0.08, 0, 0);
      rig.set('foot_' + S, Math.max(0, -sw) * 0.3 * w, 0, 0);
      if (chase) {
        // 両腕を前へ突き出し、指を広げて掴みかかる
        rig.set('upperarm_' + S, -1.85 + Math.sin(tq * 31 + i * 2) * 0.14, 0, -s * (DOWN - 0.04));
        rig.set('forearm_' + S, -0.5 + Math.sin(tq * 23 + i) * 0.12, 0, 0);
        rig.set('hand_' + S, 0.35, 0, 0);
        rig.set('fingers_' + S, -0.3 + Math.sin(tq * 19 + i * 3) * 0.2, 0, 0);
      } else {
        rig.set('upperarm_' + S, sw * 0.16 * w - 0.34, 0, -s * DOWN);
        rig.set('forearm_' + S, -0.14 - Math.max(0, -sw) * 0.1 * w, 0, 0);
        rig.set('hand_' + S, -0.05, 0, 0);
        rig.set('fingers_' + S, -0.22 + Math.max(0, Math.sin(tq * 2.3 + i * 4)) * 0.25, 0, 0);
      }
    }
    sk.root.position.y = Math.abs(Math.sin(ph)) * 0.03 * w - 0.015;
  };
  const killPose = (tq: number) => {
    // 上から覆いかぶさり、顔を目の前まで下ろしてくる
    const j = Math.sin(tq * 43) * 0.05;
    rig.set('spine', 0.18, 0, 0);
    rig.set('chest', 0.3 + j, 0, 0.05);
    rig.set('neck', 0.3, 0, 0.2);
    rig.set('head', 0.3 + j, Math.sin(tq * 29) * 0.1, 0.2 + Math.sin(tq * 37) * 0.14);
    for (let i = 0; i < 2; i++) {
      const S = i === 0 ? 'L' : 'R', s = i === 0 ? 1 : -1;
      rig.set('thigh_' + S, -0.35, 0, -s * 0.12);
      rig.set('shin_' + S, 0.5, 0, 0);
      rig.set('foot_' + S, 0, 0, 0);
      rig.set('upperarm_' + S, -1.5 + j, 0, -s * (DOWN - 0.1));
      rig.set('forearm_' + S, -0.7, 0, s * 0.35);
      rig.set('hand_' + S, 0.3, 0, 0);
      rig.set('fingers_' + S, -0.6 + Math.sin(tq * 23 + i * 3) * 0.2, 0, 0);
    }
    sk.root.position.y = -0.12;
  };
  pose(0, 0, false);
  const api: EnemyModel = {
    group,
    animate(t, speed, chase) {
      // コマ落ちしたような不自然な動きにする
      const fps = chase ? 15 : 10;
      const q = Math.floor(t * fps);
      if (q === lastQ) return;
      lastQ = q;
      if (api.kill) { reveal.value = 1; killPose(q / fps); }
      else pose(q / fps, speed, chase);
    },
    setOpacity(v) {
      mat.opacity = v;
      group.visible = v > 0.01;
    },
    setReveal(stage) {
      reveal.value = stage <= 1 ? 0 : stage === 2 ? 0.25 : stage === 3 ? 0.5 : stage === 4 ? 0.75 : 1;
    },
  };
  return api;
}

/** 這うもの（被験体1〜6の成れの果て）。目が見えず、音に反応する */
export function buildCrawler(): EnemyModel {
  const sk = skinnedFrom('crawler');
  if (!sk) return simpleCrawler();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xb4aca6, roughness: 0.5, metalness: 0,
    map: assets.tex.crawler_albedo ?? null, normalMap: assets.tex.crawler_normal ?? null,
    normalScale: new THREE.Vector2(1.2, 1.2),
  });
  if (!mat.map) mat.color.set(0x8a7d74);
  sk.mesh.material = mat;
  const group = new THREE.Group();
  group.add(sk.root);
  const rig = new Rig(sk.root);
  const seed = Math.random() * 10;
  let lastQ = -1;
  return {
    group,
    animate(t0, speed) {
      const q = Math.floor(t0 * 14);
      if (q === lastQ) return;
      lastQ = q;
      const t = q / 14 + seed;
      const ph = t * (3 + speed * 3.2);
      const w = Math.min(1, 0.12 + speed / 1.5);
      rig.set('spine', 0, Math.sin(ph) * 0.14 * w, 0);
      rig.set('chest', 0, -Math.sin(ph) * 0.12 * w, Math.sin(t * 0.8) * 0.04);
      rig.set('neck', -0.15, Math.sin(t * 1.3) * 0.3, 0);
      rig.set('head', Math.sin(t * 2.1) * 0.2 - 0.1, Math.sin(t * 1.3) * 0.45 + Math.sin(t * 17) * 0.08, Math.sin(t * 0.9) * 0.55 + (Math.sin(t * 5.3) > 0.9 ? 0.5 : 0));
      const limbs: [string, string, string, number, number][] = [
        ['upperarm_L', 'forearm_L', 'hand_L', 1, 0], ['upperarm_R', 'forearm_R', 'hand_R', -1, Math.PI],
        ['thigh_L', 'shin_L', 'foot_L', 1, Math.PI], ['thigh_R', 'shin_R', 'foot_R', -1, 0],
      ];
      for (const [up, lo, end, s, off] of limbs) {
        const a = ph + off;
        const lift = Math.max(0, Math.cos(a));
        rig.set(up, 0, Math.sin(a) * 0.36 * w * s, s * lift * 0.16 * w);
        rig.set(lo, -Math.sin(a) * 0.2 * w, 0, -s * lift * 0.2 * w);
        rig.set(end, lift * 0.3 * w, 0, 0);
      }
      sk.root.position.y = Math.sin(ph * 2) * 0.015 * w + Math.sin(t * 1.7) * 0.006;
    },
    setOpacity(v) {
      group.visible = v > 0.01;
    },
    setReveal() {},
  };
}
