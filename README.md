# 午前3時の廃病院

一人称3D探索型サバイバルホラー（Vite + TypeScript + Three.js）。PC・スマートフォン両対応。

## 遊び方（起動方法）

```bash
npm install      # 初回だけ。必要な部品をダウンロードする
npm run dev      # 開発用サーバーを起動 → 表示されたURLをブラウザで開く
npm run build    # 公開用のファイルを dist/ フォルダに作る
npm run preview  # build したものを確認する
```

スマホで試すときは、PCと同じWi-Fiにつなぎ、`npm run dev` で表示される `Network:` のURLを開く。

## 操作

| | PC | スマホ |
|---|---|---|
| 移動 | W A S D | 画面左側をドラッグ |
| 視点 | マウス | 画面右側をドラッグ |
| 走る | Shift | 「走る」ボタン（切替） |
| しゃがむ | Ctrl または C（切替） | 「しゃがむ」ボタン |
| 調べる・開ける・隠れる | E | 「調べる」ボタン |
| 懐中電灯 | F | 「ライト」ボタン |
| 電池交換 | R（切れたら自動交換） | 自動 |
| メモ（目的・資料・持ち物・設定） | Tab / M | 「メモ」ボタン |

※ PCで Ctrl を押したまま W を押すとブラウザのタブが閉じることがある（ブラウザの仕様）。
　そのため「しゃがむ」は押しっぱなしではなく**切り替え式**にしてあり、C キーでも操作できる。

## フォルダ構成（どこに何があるか）

```
src/
  main.ts                 入口。Game を起動するだけ
  core/Game.ts            司令塔。全部品をつなぎ、毎フレームの処理を回す
  core/Scene.ts           描画の土台（レンダラー・カメラ・霧・影・画面サイズ対応・自動画質調整）
  core/PostFX.ts          画面全体の映像効果（光のにじみ・粒子・色ずれ）
  core/Assets.ts          画像と3Dモデルの読み込み
  player/Player.ts        主人公の移動・しゃがみ・隠れる・衝突判定の呼び出し
  player/Controls.ts      キーボード／マウス入力
  player/Flashlight.ts    懐中電灯とバッテリー
  world/FloorData.ts      ★各階の設計図（文字で描いたマップ）と部屋の定義
  world/Floor.ts          設計図から壁・床・ドア・照明・アイテムを組み立てる
  world/Rooms.ts          ★家具の形と、部屋の種類ごとの家具の並べ方
  world/Grid.ts           衝突判定・見通し判定・敵の経路探索
  world/Door.ts           引き戸
  world/Lighting.ts       蛍光灯の点滅・停電
  world/Textures.ts       壁や床の模様（プログラムで描画）
  world/Hospital.ts       階の切り替えと状態の保存
  enemy/EnemyConfig.ts    ★敵の速さ・出現頻度などの調整値
  enemy/EnemyAI.ts        敵の思考（状態の切り替え）
  enemy/EnemySpawnManager.ts  敵の出現管理
  enemy/EnemyAppearance.ts    敵の見た目（Blender製モデルの読み込みと動き）
  enemy/EnemyAudio.ts     敵ごとの音
  enemy/Enemy.ts          敵1体のデータ
  story/Documents.ts      ★資料・VHS・オープニングの文章
  story/Items.ts          ★アイテムの配置表
  story/StoryManager.ts   フラグ・目的・ヒント
  story/Events.ts         ★恐怖演出・最終場面の台本
  story/Endings.ts        ★5つのエンディングの文章
  audio/AudioManager.ts   音の合成（音声ファイル不使用）
  ui/                     タイトル・HUD・ミニマップ・資料画面・スマホ操作
public/models/enemy     化け物の3Dモデル（GLB）
public/textures         壁・床・化け物の画像
tools/                  素材を作り直すための道具（Blender スクリプトなど）
```

★印は「ゲームの中身（内容）」を変えたいときに触るファイル。プログラムの仕組みを知らなくても編集しやすい。

### マップの書き方（world/FloorData.ts）

1文字が 2m 四方のマス。

- `#` 何もない（壁の中）／ `.` 廊下 ／ `:` 瓦礫でふさがった廊下
- 小文字 = 部屋（同じ文字がつながって1部屋）／ **大文字 = その部屋のドアがあるマス**
- 数字 = 廊下とつながった開けた区画（受付・ナースステーション）

文字を書き換えるだけで、壁・ドア・衝突判定・ミニマップ・敵の経路がすべて自動で作り直される。

## グラフィックの仕組み

| 要素 | 内容 | ファイル |
|---|---|---|
| 壁・床の質感 | 実写ベースの画像（色・凹凸・ざらつきの3枚組）を使う | `public/textures/pbr/`、`world/Floor.ts` |
| 化け物 | Blender で作った骨入りモデル。骨をプログラムで動かす | `public/models/enemy/`、`enemy/EnemyAppearance.ts` |
| 影 | 懐中電灯の光で、物や化け物の影が壁に伸びる | `player/Flashlight.ts` |
| 映像効果 | 光のにじみ・フィルム粒子・周辺の暗さ・色ずれ。敵が近いほど映像が乱れる | `core/PostFX.ts` |
| 読み込み | 起動時に画像とモデルをまとめて読む | `core/Assets.ts` |

**性能優先の自動調整**：スマホでは影と光のにじみを使わず、半分サイズの画像を読む。
PCでも動きが重いと、まず解像度を下げ、それでも重ければ影と光のにじみを自動で切る（`core/Scene.ts`）。
画像やモデルの読み込みに失敗した場合は、プログラムで描いた仮の絵・仮モデルに切り替わる。

## 敵の強さを調整する

`src/enemy/EnemyConfig.ts` の数字を変えるだけでよい。

- `WATCHER_STAGES` … 物語の段階ごとの速さ・視認距離・出現間隔・ロッカーを調べる数
- `WATCHER` … 視野の広さ、追跡をあきらめるまでの時間、飛びかかり、ドアを開ける速さ
- `CRAWLER` … 這うものの速さと各階の配置
- `NOISE` … プレイヤーの出す音が届く距離

プレイヤーの走る速さは 4.9。`chaseSpeed` がこれを超える段階では、走るだけでは振り切れない
（扉を閉める・角を曲がる・離れたロッカーに隠れる、が必要）。

## アセットとライセンス

使用素材の一覧は `CREDITS.md`。テクスチャは Poly Haven（CC0）、化け物のモデルは自作、音はプログラム合成。
依存ライブラリは three（MIT）のみ。開発用に vite（MIT）・typescript（Apache-2.0）。
素材の作り直し方は `tools/README.md`。

差し替えの入口：

- 壁・床の画像 → `public/textures/pbr/` の同名ファイルを置き換える
- 敵のモデル → `public/models/enemy/*.glb`（骨の名前を同じにすれば動きもそのまま使える）
- 家具 → `world/Rooms.ts` の `P`（家具ごとの関数。現在は箱の組み合わせ）
- 音 → `audio/AudioManager.ts` の各メソッド

## デバッグ用

- URL末尾に `?touch` … PCでもスマホ用UIを表示
- URL末尾に `?nolock` … マウスを固定しない（自動テスト用）
- ブラウザのコンソールで `__game` … ゲーム本体にアクセスできる
