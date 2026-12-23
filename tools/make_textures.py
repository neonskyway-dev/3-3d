# Poly Haven (CC0) のテクスチャを、このゲームの病院用に加工して public/textures/pbr に書き出す。
# 使い方: python make_textures.py <素材フォルダ> <モンスター素材フォルダ> <プロジェクトのpublicフォルダ>
import sys
import numpy as np
from PIL import Image, ImageFilter

SRC, MON, PUB = sys.argv[1:4]
rng = np.random.default_rng(7)


def load(name, kind):
    return np.asarray(Image.open(f'{SRC}/{name}_{kind}.jpg').convert('RGB').resize((1024, 1024), Image.LANCZOS), dtype=np.float32) / 255


def save(arr, name, q=86, sizes=((1024, ''), (512, '_m'))):
    im = Image.fromarray((np.clip(arr, 0, 1) * 255 + 0.5).astype(np.uint8))
    for size, suf in sizes:
        (im if im.size[0] == size else im.resize((size, size), Image.LANCZOS)).save(f'{PUB}/textures/pbr/{name}{suf}.jpg', quality=q)


def lum(a):
    return a @ np.array([0.3, 0.59, 0.11], dtype=np.float32)


def blur(a, r):
    return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), dtype=np.float32) / 255


def grime(seed, streaks=40, blotches=30, bottom=0.5):
    """汚れの濃さ(0〜1)。上からの水垂れ・染み・床際の黒ずみ"""
    r = np.random.default_rng(seed)
    g = np.zeros((1024, 1024), np.float32)
    for _ in range(streaks):
        x, w, ln, a = r.integers(0, 1024), r.integers(3, 22), r.integers(120, 800), r.uniform(0.15, 0.5)
        col = np.clip(1 - np.arange(1024) / ln, 0, 1) * a
        for dx in range(w):
            g[:, (x + dx) % 1024] = np.maximum(g[:, (x + dx) % 1024], col)
    yy, xx = np.mgrid[0:1024, 0:1024]
    for _ in range(blotches):
        cx, cy, rad, a = r.integers(0, 1024), r.integers(0, 1024), r.uniform(30, 140), r.uniform(0.1, 0.4)
        dx = np.minimum(np.abs(xx - cx), 1024 - np.abs(xx - cx))
        g = np.maximum(g, a * np.exp(-((dx ** 2 + (yy - cy) ** 2) / rad ** 2)))
    g = blur(g, 5)
    g += bottom * np.clip((np.arange(1024)[:, None] - 880) / 144, 0, 1) ** 1.5
    n = blur(r.random((1024, 1024)).astype(np.float32), 18)
    return np.clip(g * (0.6 + (n - 0.5) * 3), 0, 1)


def dirty(c, g, tone=(0.13, 0.1, 0.06)):
    return c * (1 - g[..., None]) + np.array(tone, np.float32) * g[..., None]


# ---- 病院の壁：上はくすんだ白、腰から下は剥がれかけた緑のペンキ ----
pd, pn, pa = load('painted_plaster_wall', 'diff'), load('painted_plaster_wall', 'nor_gl'), load('painted_plaster_wall', 'arm')
ed, en, ea = load('peeling_painted_wall', 'diff'), load('peeling_painted_wall', 'nor_gl'), load('peeling_painted_wall', 'arm')
paint = np.clip((ed[..., 0] - ed[..., 1]) * 6, 0, 1)[..., None]
L = lum(ed)[..., None]
lower = paint * np.array([0.3, 0.42, 0.34], np.float32) * (L / L.mean()) + (1 - paint) * ed * 0.9
upper = pd / pd.mean(axis=(0, 1)) * np.array([0.66, 0.64, 0.56], np.float32)
split = 610
m = np.zeros((1024, 1, 1), np.float32)
m[split:] = 1
c = upper * (1 - m) + lower * m
n = pn * (1 - m) + en * m
a = pa * (1 - m) + ea * m
c[split - 5:split + 4] *= 0.45
c[1024 - 44:] = c[1024 - 44:] * 0.25 + 0.02
a[1024 - 44:, :, 1] = 0.45
g = grime(11, 46, 34)
save(dirty(c, g), 'wall_c')
save(n, 'wall_n', 90)
a[..., 1] = np.clip(a[..., 1] + g * 0.2, 0, 1)
save(a, 'wall_a', 82)

# ---- 手術フロアの壁：白いタイル ----
c, n, a = load('long_white_tiles', 'diff'), load('long_white_tiles', 'nor_gl'), load('long_white_tiles', 'arm')
c = c * np.array([0.8, 0.86, 0.84], np.float32)
g = grime(23, 30, 22, 0.6)
save(dirty(c, g, (0.12, 0.09, 0.05)), 'wallsurg_c')
save(n, 'wallsurg_n', 90)
a[..., 1] = np.clip(a[..., 1] * 0.8 + g * 0.5, 0, 1)
save(a, 'wallsurg_a', 82)

# ---- 地下の壁：汚れたコンクリート ----
c, n, a = load('dirty_concrete', 'diff'), load('dirty_concrete', 'nor_gl'), load('dirty_concrete', 'arm')
g = grime(37, 60, 30, 0.8)
save(dirty(c * 0.8, g, (0.06, 0.05, 0.03)), 'wallbase_c')
save(n, 'wallbase_n', 90)
save(a, 'wallbase_a', 82)

# ---- 床 ----
for src, dst, tint, gs in (('floor_tiles_06', 'floor', (1.0, 1.02, 0.95), 5), ('square_tiles_03', 'tile', None, 9), ('concrete_floor_worn_001', 'conc', (0.9, 0.9, 0.88), 3)):
    c, n, a = load(src, 'diff'), load(src, 'nor_gl'), load(src, 'arm')
    if dst == 'tile':
        l = lum(c)[..., None]
        c = (l / l.mean()) * np.array([0.5, 0.56, 0.54], np.float32)
    else:
        c = c * np.array(tint, np.float32)
    g = grime(gs, 0, 40, 0)
    save(dirty(c, g * 0.8, (0.07, 0.05, 0.03)), dst + '_c')
    save(n, dst + '_n', 90)
    a[..., 1] = np.clip(a[..., 1] + g * 0.3, 0, 1)
    save(a, dst + '_a', 82)

# ---- 天井：パネルの目地と雨染み ----
c, n, a = load('plastered_wall', 'diff'), load('plastered_wall', 'nor_gl'), load('plastered_wall', 'arm')
c = c / c.mean(axis=(0, 1)) * np.array([0.5, 0.5, 0.46], np.float32)
g = grime(17, 0, 46, 0)
c = dirty(c, g, (0.16, 0.11, 0.05))
for k in range(0, 1024, 256):
    c[k:k + 5] *= 0.3
    c[:, k:k + 5] *= 0.3
    n[k:k + 2] = (0.5, 0.2, 0.8)
    n[k + 3:k + 5] = (0.5, 0.8, 0.8)
    n[:, k:k + 2] = (0.2, 0.5, 0.8)
    n[:, k + 3:k + 5] = (0.8, 0.5, 0.8)
save(c, 'ceil_c')
save(n, 'ceil_n', 90)
save(a, 'ceil_a', 82)

# ---- 家具用：色は頂点色で付けるので、明るさのむら（傷・錆）だけを持つ ----
c, n, a = load('green_metal_rust', 'diff'), load('green_metal_rust', 'nor_gl'), load('green_metal_rust', 'arm')
rust = np.clip((c[..., 0] - c[..., 1]) * 5 + 0.1, 0, 1)[..., None]
l = lum(c)[..., None]
base = np.clip(l / np.percentile(l, 70), 0.3, 1.15)
save(base * (1 - rust) + rust * np.array([0.6, 0.38, 0.22], np.float32), 'prop_c')
save(n, 'prop_n', 90)
save(a, 'prop_a', 82)

# ---- 化け物 ----
for name, q in (('watcher_normal', 90), ('watcher_mask', 86), ('crawler_normal', 90), ('crawler_albedo', 88)):
    im = Image.open(f'{MON}/{name}.png').convert('RGB')
    big = 2048 if im.size[0] >= 2048 else 1024
    im.resize((big, big), Image.LANCZOS).save(f'{PUB}/textures/enemy/{name}.jpg', quality=q)
    im.resize((big // 2, big // 2), Image.LANCZOS).save(f'{PUB}/textures/enemy/{name}_m.jpg', quality=q)
print('done')
