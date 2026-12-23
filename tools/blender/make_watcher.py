# THE WATCHER を作る：身長2.3m、極端に細い体、異常に長い腕と指、光を吸う黒い皮膚。
# 使い方: python make_watcher.py <出力フォルダ>
import math
import sys
import bpy
import bmesh
import numpy as np

sys.path.insert(0, __file__.rsplit('/', 1)[0])
import monster_lib as L  # noqa: E402

OUT = sys.argv[-1]
L.reset()
V = np.array
parts = []

# ---------- 胴体と脚（正面は -Y） ----------
pel, sp1, sp2, chest, nk0, nk1 = V([0, 0, 1.18]), V([0, 0.01, 1.36]), V([0, 0.0, 1.55]), V([0, -0.03, 1.74]), V([0, -0.06, 1.92]), V([0, -0.09, 2.03])
verts = [pel, sp1, sp2, chest, nk0, nk1]
edges = [(0, 1), (1, 2), (2, 3), (3, 4), (4, 5)]
radii = [0.06, 0.042, 0.05, 0.06, 0.032, 0.028]
leg = {}
for s, tag in ((1, 'L'), (-1, 'R')):
    hip, knee, ank, toe = V([s * 0.075, 0, 1.14]), V([s * 0.11, -0.035, 0.61]), V([s * 0.125, 0.03, 0.075]), V([s * 0.13, -0.2, 0.03])
    leg[tag] = (hip, knee, ank, toe)
    i = len(verts)
    verts += [hip, (hip + knee) / 2, knee, (knee + ank) / 2, ank, toe]
    edges += [(0, i), (i, i + 1), (i + 1, i + 2), (i + 2, i + 3), (i + 3, i + 4), (i + 4, i + 5)]
    radii += [0.05, 0.036, (0.04, 0.036), 0.026, (0.026, 0.03), (0.034, 0.016)]
parts.append(L.skin_object('body', verts, edges, radii))

# ---------- 腕（A字の姿勢で作り、ゲーム側で下ろす） ----------
arm = {}
for s, tag in ((1, 'L'), (-1, 'R')):
    d = V([s * math.sin(math.radians(42)), 0, -math.cos(math.radians(42))])
    sh = V([s * 0.165, -0.04, 1.865])
    el = sh + d * 0.64
    wr = el + d * 0.70
    palm = wr + d * 0.11
    verts = [chest + V([s * 0.06, 0, 0.1]), sh, (sh + el) / 2, el, (el + wr) / 2, wr, palm]
    edges = [(0, 1), (1, 2), (2, 3), (3, 4), (4, 5), (5, 6)]
    radii = [0.04, (0.038, 0.034), 0.024, (0.027, 0.024), 0.018, (0.02, 0.015), (0.03, 0.012)]
    side = V([0, -1, 0])  # 指を広げる方向
    tips = []
    for f in range(5):
        spread = (f - 2) * 0.2
        if f == 0:
            base, ln, spread = wr + d * 0.04, 0.17, -0.85
        else:
            base, ln = palm, 0.27 + (0.05 if f in (2, 3) else 0)
        fd = d * math.cos(spread) + side * math.sin(spread)
        fd /= np.linalg.norm(fd)
        curl = V([s * -0.18, 0, -0.1])
        j1 = base + fd * ln * 0.4
        j2 = j1 + (fd + curl * 0.4) * ln * 0.33
        j3 = j2 + (fd + curl) * ln * 0.3
        i = len(verts)
        verts += [j1, j2, j3]
        edges += [(5 if f == 0 else 6, i), (i, i + 1), (i + 1, i + 2)]
        radii += [0.0125, 0.011, 0.0075]
        tips.append(j3)
    arm[tag] = (sh, el, wr, palm, np.mean(tips[1:], axis=0))
    parts.append(L.skin_object('arm' + tag, verts, edges, radii, root=0))

# ---------- 肋骨・背骨・骨盤・鎖骨（皮膚の下から浮き出る骨） ----------
# 胸郭（卵形）と、その表面に浮き出る肋骨
RC, RS = V([0, -0.02, 1.7]), V([0.128, 0.088, 0.2])
bm = bmesh.new()
bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1.0)
for v in bm.verts:
    p = V(v.co[:])
    k = 1 - 0.3 * max(0.0, -p[2])  # 下すぼまり
    v.co = (RC + p * RS * V([k, k, 1])).tolist()
me = bpy.data.meshes.new('cage')
bm.to_mesh(me)
bm.free()
parts.append(L.link(bpy.data.objects.new('cage', me)))
parts.append(L.sphere('pelvis', (0, 0, 1.19), (0.105, 0.06, 0.07), 3))
for k in range(8):
    z = 1.545 + k * 0.042
    t = (z - RC[2]) / RS[2]
    kk = 1 - 0.3 * max(0.0, -t)
    rr = math.sqrt(max(0.05, 1 - t * t)) * kk
    for s in (1, -1):
        pts = []
        for a in np.linspace(0.12, math.pi - 0.1, 11):
            drop = math.sin(a) * 0.045
            pts.append((s * math.sin(a) * (RS[0] * rr + 0.002), RC[1] + math.cos(a) * (RS[1] * rr + 0.002), z - drop))
        parts.append(L.tube(f'rib{k}{s}', pts, 0.0095))
for k in range(15):
    t = k / 14
    z = 1.2 + t * 0.78
    y = 0.05 + math.sin(t * math.pi) * 0.045 - t * 0.075
    parts.append(L.sphere(f'vert{k}', (0, y, z), (0.017, 0.022, 0.016), 2))
for s in (1, -1):
    parts.append(L.sphere(f'ilium{s}', (s * 0.08, -0.03, 1.215), (0.04, 0.028, 0.055), 2, rot=(0, s * 0.5, 0)))
    parts.append(L.sphere(f'scap{s}', (s * 0.07, 0.062, 1.77), (0.05, 0.016, 0.075), 2, rot=(0.15, s * -0.3, 0)))
    parts.append(L.tube(f'clav{s}', [(s * 0.02, -0.085, 1.875), (s * 0.09, -0.09, 1.885), (s * 0.16, -0.05, 1.88)], 0.012))
    parts.append(L.sphere(f'knee{s}', (s * 0.11, -0.06, 0.61), (0.03, 0.025, 0.04), 2))

# ---------- 頭：縦に長く、眼窩と口は「穴」だけ ----------
bm = bmesh.new()
bmesh.ops.create_icosphere(bm, subdivisions=5, radius=1.0)
HC = V([0, -0.115, 2.145])
for v in bm.verts:
    p = V(v.co[:]) * V([0.082, 0.1, 0.135])
    if p[2] < 0:
        k = -p[2] / 0.135
        p[0] *= 1 - 0.42 * k
        p[1] *= 1 - 0.25 * k
        p[2] *= 1.28
    else:
        p[0] *= 1 + 0.08 * math.sin(p[2] / 0.135 * math.pi)
    front = max(0.0, -p[1] / 0.1)
    for sx, r, dep in ((0.034, 0.03, 0.06), (-0.036, 0.035, 0.068)):
        dd = math.hypot(p[0] - sx, p[2] - 0.012)
        p[1] += dep * math.exp(-(dd / r) ** 2 * 1.6) * front
    dm = math.hypot((p[0]) / 0.024, (p[2] + 0.1) / 0.052)
    p[1] += 0.085 * math.exp(-dm * dm * 1.2) * front
    # 頬のこけ
    for sx in (0.05, -0.05):
        p[0] -= sx * 0.35 * math.exp(-(((p[2] + 0.05) / 0.035) ** 2)) * front
    # こめかみのくぼみ・頬骨
    p[0] *= 1 - 0.1 * math.exp(-((p[2] - 0.03) / 0.03) ** 2) * (1 - front)
    v.co = (p + HC).tolist()
me = bpy.data.meshes.new('head')
bm.to_mesh(me)
bm.free()
parts.append(L.link(bpy.data.objects.new('head', me)))

ob = L.join_all('watcher', parts)
L.sculpt(ob, voxel=0.0055, target_tris=34000, lump=0.007, lump_scale=0.07, smooth=3)
L.unwrap(ob)

# ---------- 顔の位置を頂点色に記録（進行に応じて白く浮かび上がる部分） ----------
col = ob.data.color_attributes.new('face', 'FLOAT_COLOR', 'POINT')
for i, v in enumerate(ob.data.vertices):
    p = V(v.co[:]) - HC
    m = 0.0
    if p[1] < 0.0 and abs(p[2]) < 0.2 and abs(p[0]) < 0.12:
        m = math.exp(-((p[0] / 0.06) ** 2 + ((p[2] + 0.03) / 0.12) ** 2)) * min(1.0, -p[1] / 0.035)
    col.data[i].color = (m, m, m, 1)

# ---------- 骨 ----------
bones = [
    ('root', pel, pel + V([0, 0, 0.14]), None),
    ('spine', pel + V([0, 0, 0.14]), sp2, 'root'),
    ('chest', sp2, nk0, 'spine'),
    ('neck', nk0, nk1, 'chest'),
    ('head', nk1, HC + V([0, 0.02, 0.15]), 'neck'),
]
for tag in ('L', 'R'):
    sh, el, wr, palm, tip = arm[tag]
    bones += [(f'upperarm_{tag}', sh, el, 'chest'), (f'forearm_{tag}', el, wr, f'upperarm_{tag}'),
              (f'hand_{tag}', wr, palm, f'forearm_{tag}'), (f'fingers_{tag}', palm, tip, f'hand_{tag}')]
    hip, knee, ank, toe = leg[tag]
    bones += [(f'thigh_{tag}', hip, knee, 'root'), (f'shin_{tag}', knee, ank, f'thigh_{tag}'), (f'foot_{tag}', ank, toe, f'shin_{tag}')]
ao = L.rig(ob, bones, sigma=0.028)

# ---------- 皮膚の質感（筋・ひび割れ）を焼き込む ----------
mat = bpy.data.materials.new('skin')
nt = L.nodes_of(mat)
N = nt.nodes.new
out = N('ShaderNodeOutputMaterial')
tc = N('ShaderNodeTexCoord')
mp = N('ShaderNodeMapping')
mp.inputs['Scale'].default_value = (34, 34, 4)
nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
n1 = N('ShaderNodeTexNoise')
n1.inputs['Scale'].default_value = 1.0
n1.inputs['Detail'].default_value = 8
n1.inputs['Roughness'].default_value = 0.62
nt.links.new(mp.outputs['Vector'], n1.inputs['Vector'])
vo = N('ShaderNodeTexVoronoi')
vo.feature = 'DISTANCE_TO_EDGE'
vo.inputs['Scale'].default_value = 90
nt.links.new(tc.outputs['Object'], vo.inputs['Vector'])
ramp = N('ShaderNodeValToRGB')
ramp.color_ramp.elements[0].position = 0.0
ramp.color_ramp.elements[1].position = 0.08
nt.links.new(vo.outputs['Distance'], ramp.inputs['Fac'])
n2 = N('ShaderNodeTexNoise')
n2.inputs['Scale'].default_value = 140
n2.inputs['Detail'].default_value = 3
nt.links.new(tc.outputs['Object'], n2.inputs['Vector'])
m1 = N('ShaderNodeMath'); m1.operation = 'MULTIPLY'; m1.inputs[1].default_value = 0.65
nt.links.new(n1.outputs['Fac'], m1.inputs[0])
m2 = N('ShaderNodeMath'); m2.operation = 'MULTIPLY'; m2.inputs[1].default_value = 0.07
nt.links.new(ramp.outputs['Color'], m2.inputs[0])
m3 = N('ShaderNodeMath'); m3.operation = 'MULTIPLY'; m3.inputs[1].default_value = 0.12
nt.links.new(n2.outputs['Fac'], m3.inputs[0])
a1 = N('ShaderNodeMath'); a1.operation = 'ADD'
nt.links.new(m1.outputs[0], a1.inputs[0]); nt.links.new(m2.outputs[0], a1.inputs[1])
a2 = N('ShaderNodeMath'); a2.operation = 'ADD'
nt.links.new(a1.outputs[0], a2.inputs[0]); nt.links.new(m3.outputs[0], a2.inputs[1])
bump = N('ShaderNodeBump')
bump.inputs['Strength'].default_value = 1.0
bump.inputs['Distance'].default_value = 0.012
nt.links.new(a2.outputs[0], bump.inputs['Height'])
bsdf = N('ShaderNodeBsdfPrincipled')
bsdf.inputs['Base Color'].default_value = (0.012, 0.012, 0.014, 1)
bsdf.inputs['Roughness'].default_value = 0.33
nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
ob.data.materials.append(mat)

L.preview(f'{OUT}/watcher_front.png', (0.3, -4.2, 1.5), (0, 0, 1.2))
L.preview(f'{OUT}/watcher_head.png', (0.25, -1.0, 2.05), (0, -0.05, 1.95), light_loc=(0.8, -1.6, 2.4), strength=60)
L.bake(ob, mat, 'NORMAL', 2048, f'{OUT}/watcher_normal.png', 'Non-Color', samples=1)

# R=陰影(AO) G=顔の位置 B=濡れ具合のむら
em = N('ShaderNodeEmission')
ao_n = N('ShaderNodeAmbientOcclusion')
ao_n.inputs['Distance'].default_value = 0.12
ao_n.samples = 16
at = N('ShaderNodeAttribute')
at.attribute_name = 'face'
cc = N('ShaderNodeCombineColor')
nt.links.new(ao_n.outputs['AO'], cc.inputs[0])
nt.links.new(at.outputs['Fac'], cc.inputs[1])
nt.links.new(n1.outputs['Fac'], cc.inputs[2])
nt.links.new(cc.outputs[0], em.inputs['Color'])
nt.links.new(em.outputs[0], out.inputs['Surface'])
L.bake(ob, mat, 'EMIT', 1024, f'{OUT}/watcher_mask.png', 'Non-Color', samples=24)

L.export(ob, ao, f'{OUT}/watcher.glb')
