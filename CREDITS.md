# 使用素材とライセンス

## テクスチャ（壁・床・天井・家具の質感）

[Poly Haven](https://polyhaven.com/) の素材を加工して使用。ライセンスは **CC0（著作権放棄）**。
商用・非商用を問わず、クレジット表記なしで利用・改変・再配布できる。

| ゲーム内の用途 | 元の素材名 |
|---|---|
| 病院の壁（上部） | painted_plaster_wall |
| 病院の壁（腰下の剥がれた塗装） | peeling_painted_wall |
| 手術フロアの壁 | long_white_tiles |
| 地下の壁 | dirty_concrete |
| 廊下・病室の床 | floor_tiles_06 |
| 手術室・浴室などの床 | square_tiles_03 |
| 地下の床 | concrete_floor_worn_001 |
| 天井 | plastered_wall |
| 家具の傷・錆 | green_metal_rust |

## 3Dモデル（化け物）

このプロジェクト用に Blender で自作（`tools/blender/`）。外部のモデルは使っていない。

## 音

すべてプログラムで合成（`src/audio/AudioManager.ts`）。音声ファイルは使っていない。

## プログラム

- three.js — MIT License
- Vite — MIT License（開発時のみ）
- TypeScript — Apache License 2.0（開発時のみ）
- Blender — GPL（素材の制作にのみ使用。Blender で作ったデータ自体に GPL は及ばない）
