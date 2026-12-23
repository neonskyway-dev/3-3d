# tools — 素材を作り直すための道具

ゲームを遊ぶ・ビルドするだけなら、このフォルダは使わない。
化け物のモデルや壁・床のテクスチャを**作り直したいとき**にだけ使う。

## 必要なもの

```bash
python3 -m venv venv
./venv/bin/pip install bpy numpy pillow   # bpy = Blender を Python から動かす部品
```

## 化け物のモデル（Blender）

```bash
./venv/bin/python tools/blender/make_watcher.py <出力フォルダ>   # THE WATCHER
./venv/bin/python tools/blender/make_crawler.py <出力フォルダ>   # 這うもの
```

それぞれ次のものが出力される。

- `*.glb` … 骨（ボーン）入りの3Dモデル → `public/models/enemy/` に置く
- `*_normal.png` … 皮膚の凹凸を焼き込んだ画像（ノーマルマップ）
- `watcher_mask.png` … 赤=陰影、緑=顔の位置、青=濡れ具合のむら
- `crawler_albedo.png` … 肌の色（痣・血管・汚れ）
- `*_front.png` など … 形を確認するための画像

作り方の流れ（`monster_lib.py`）：
骨組みの線に肉付け → 骨や頭の部品を足す → ボクセルで一体化 → なめらかにしてポリゴン数を減らす
→ UV展開 → 骨と重みを設定 → 質感を画像に焼き込む → GLBで書き出し。

体型を変えたいときは、各スクリプト冒頭の座標と太さの数字を変えるだけでよい。
動き（歩き方・追跡時の姿勢）は Blender 側ではなく `src/enemy/EnemyAppearance.ts` にある。

## 壁・床のテクスチャ

```bash
./venv/bin/python tools/make_textures.py <Poly Haven素材フォルダ> <上の出力フォルダ> public
```

Poly Haven の 1k JPG（`名前_diff.jpg` / `名前_nor_gl.jpg` / `名前_arm.jpg`）を読み、
病院用に色を変え、汚れ・水垂れ・巾木を描き足して `public/textures/pbr/` に書き出す。
スマホ用の半分サイズ（`_m`）も同時に作る。
