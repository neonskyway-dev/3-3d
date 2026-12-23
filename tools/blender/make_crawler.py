# 這うもの を作る：痩せこけた人間が四つん這いになり、肘と膝が背中より高く突き出た姿。
# 使い方: python make_crawler.py <出力フォルダ>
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

# ---------- 胴体（正面は -Y、背中が上） ----------
pel, sp1, chest, nk0, nk1 = V([0, 0.42, 0.36]), V([0, 0.12, 0.33]), V([0, -0.2, 0.36]), V([0, -0.38, 0.39]), V([0, -0.5, 0.41])
parts.append(L.skin_object('spine', [pel, sp1, chest, nk0, nk1], [(0, 1), (1, 2), (2, 3), (3, 4)], [0.07, 0.05, 0.07, 0.036, 0.032]))
RC, RS = V([0, -0.14, 0.35]), V([0.15, 0.2, 0.105])
bm = bmesh.new()
bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1.0)
for v in bm.verts:
    p = V(v.co[:])
    k = 1 - 0.35 * max(0.0, p[1])
    v.co = (RC + p * RS * V([k, 1, k])).tolist()
me = bpy.data.meshes.new('cage')
bm.to_mesh(me)
bm.free()
parts.append(L.link(bpy.data.objects.new('cage', me)))
parts.append(L.sphere('pelvis', (0, 0.42, 0.36), (0.12, 0.085, 0.075), 3))
for k in range(8):
    y = -0.28 + k * 0.043
    t = (y - RC[1]) / RS[1]
    kk = 1 - 0.35 * max(0.0, t)
    rr = math.sqrt(max(0.05, 1 - t * t)) * kk
    for s in (1, -1):
        pts = [(s * math.sin(a) * (RS[0] * rr + 0.003), y + math.sin(a) * 0.04, RC[2] + math.cos(a) * (RS[2] * rr + 0.003)) for a in np.linspace(0.1, math.pi - 0.15, 11)]
        parts.append(L.tube(f'rib{k}{s}', pts, 0.0105))
for k in range(16):
    t = k / 15
    y = 0.48 - t * 0.9
    z = 0.425 + math.sin(t * math.pi) * 0.045 - (0.03 if t > 0.5 else 0) * 0
    parts.append(L.sphere(f'vert{k}', (0, y, z), (0.02, 0.02, 0.022), 2))

# ---------- 手足：肘・膝が高く外へ突き出る ----------
limb = {}
for s, tag in ((1, 'L'), (-1, 'R')):
    sh, el, wr, tip = V([s * 0.15, -0.24, 0.38]), V([s * 0.43, -0.3, 0.6]), V([s * 0.5, -0.52, 0.035]), V([s * 0.5, -0.66, 0.02])
    verts = [chest + V([s * 0.05, -0.03, 0.02]), sh, (sh + el) / 2, el, (el + wr) / 2, wr, (wr + tip) / 2]
    edges = [(0, 1), (1, 2), (2, 3), (3, 4), (4, 5), (5, 6)]
    radii = [0.05, 0.045, 0.03, 0.038, 0.024, 0.026, 0.03]
    for f in range(5):
        a = (f - 2) * 0.33 * s
        fd = V([math.sin(a), -math.cos(a), 0])
        base = (wr + tip) / 2
        j1, j2 = base + fd * 0.09 + V([0, 0, 0.02]), base + fd * 0.17 + V([0, 0, -0.012])
        i = len(verts)
        verts += [j1, j2]
        edges += [(6, i), (i, i + 1)]
        radii += [0.012, 0.008]
    parts.append(L.skin_object('arm' + tag, verts, edges, radii, root=0))
    hip, knee, ank, toe = V([s * 0.11, 0.44, 0.36]), V([s * 0.46, 0.28, 0.62]), V([s * 0.52, 0.62, 0.045]), V([s * 0.56, 0.8, 0.025])
    verts = [pel + V([s * 0.04, 0, 0]), hip, (hip + knee) / 2, knee, (knee + ank) / 2, ank, toe]
    edges = [(0, 1), (1, 2), (2, 3), (3, 4), (4, 5), (5, 6)]
    radii = [0.06, 0.055, 0.04, 0.045, 0.028, 0.03, (0.04, 0.016)]
    parts.append(L.skin_object('leg' + tag, verts, edges, radii, root=0))
    parts.append(L.sphere('el' + tag, tuple(el + V([s * 0.005, 0, 0.008])), 0.03, 2))
    parts.append(L.sphere('kn' + tag, tuple(knee + V([s * 0.005, 0, 0.01])), 0.037, 2))
    parts.append(L.sphere('scap' + tag, (s * 0.09, -0.2, 0.445), (0.07, 0.09, 0.022), 2, rot=(0, s * 0.35, 0)))
    limb[tag] = (sh, el, wr, tip, hip, knee, ank, toe)

# ---------- 頭：顎が外れたように開き、目は塞がりかけている ----------
HC = V([0, -0.6, 0.43])
bm = bmesh.new()
bmesh.ops.create_icosphere(bm, subdivisions=5, radius=1.0)
for v in bm.verts:
    p = V(v.co[:]) * V([0.085, 0.105, 0.1])
    front = max(0.0, -p[1] / 0.105)
    if p[2] < 0:
        k = -p[2] / 0.1
        p[0] *= 1 - 0.3 * k
        p[2] *= 1.5
    for sx, r, dep in ((0.036, 0.024, 0.03), (-0.034, 0.028, 0.045)):
        dd = math.hypot(p[0] - sx, p[2] - 0.022)
        p[1] += dep * math.exp(-(dd / r) ** 2 * 1.6) * front
    dm = math.hypot(p[0] / 0.04, (p[2] + 0.075) / 0.055)
    p[1] += 0.1 * math.exp(-dm * dm * 1.3) * front
    v.co = (p + HC).tolist()
me = bpy.data.meshes.new('head')
bm.to_mesh(me)
bm.free()
parts.append(L.link(bpy.data.objects.new('head', me)))

ob = L.join_all('crawler', parts)
L.sculpt(ob, voxel=0.0055, target_tris=26000, lump=0.009, lump_scale=0.06, smooth=3)
L.unwrap(ob)

# 汚れ（手足の先・口の中）の位置を頂点色に記録
col = ob.data.color_attributes.new('dirt', 'FLOAT_COLOR', 'POINT')
for i, v in enumerate(ob.data.vertices):
    p = V(v.co[:])
    d = max(0.0, 1 - p[2] / 0.22) ** 1.5
    q = p - HC
    mouth = math.exp(-((q[0] / 0.04) ** 2 + ((q[2] + 0.075) / 0.06) ** 2)) * (1.0 if q[1] > -0.09 and q[1] < 0.02 else 0.0)
    eye = max(math.exp(-(((q[0] - sx) / 0.026) ** 2 + ((q[2] - 0.022) / 0.026) ** 2)) for sx in (0.036, -0.034)) * (1.0 if q[1] < 0 else 0.0)
    m = min(1.0, d + mouth + eye * 0.8)
    col.data[i].color = (m, m, m, 1)

bones = [
    ('root', pel, pel + V([0, -0.12, 0]), None),
    ('spine', pel + V([0, -0.12, 0]), sp1 + V([0, -0.12, 0]), 'root'),
    ('chest', sp1 + V([0, -0.12, 0]), nk0, 'spine'),
    ('neck', nk0, nk1, 'chest'),
    ('head', nk1, HC + V([0, -0.1, 0]), 'neck'),
]
for tag in ('L', 'R'):
    sh, el, wr, tip, hip, knee, ank, toe = limb[tag]
    bones += [(f'upperarm_{tag}', sh, el, 'chest'), (f'forearm_{tag}', el, wr, f'upperarm_{tag}'), (f'hand_{tag}', wr, tip + (tip - wr) * 0.8, f'forearm_{tag}'),
              (f'thigh_{tag}', hip, knee, 'root'), (f'shin_{tag}', knee, ank, f'thigh_{tag}'), (f'foot_{tag}', ank, toe, f'shin_{tag}')]
ao = L.rig(ob, bones, sigma=0.03)

# ---------- 皮膚：青白い肌・痣・血管・しわ ----------
mat = bpy.data.materials.new('flesh')
nt = L.nodes_of(mat)
N = nt.nodes.new
lk = nt.links.new
out = N('ShaderNodeOutputMaterial')
tc = N('ShaderNodeTexCoord')


def noise(scale, detail=5, rough=0.6):
    n = N('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value = scale
    n.inputs['Detail'].default_value = detail
    n.inputs['Roughness'].default_value = rough
    lk(tc.outputs['Object'], n.inputs['Vector'])
    return n


def ramp(src, p0, p1, c0=(0, 0, 0, 1), c1=(1, 1, 1, 1)):
    r = N('ShaderNodeValToRGB')
    r.color_ramp.elements[0].position = p0
    r.color_ramp.elements[1].position = p1
    r.color_ramp.elements[0].color = c0
    r.color_ramp.elements[1].color = c1
    lk(src, r.inputs['Fac'])
    return r


def mix(fac, a, b, mode='MIX'):
    m = N('ShaderNodeMix')
    m.data_type = 'RGBA'
    m.blend_type = mode
    ins = {s.identifier: s for s in m.inputs}
    for key, val in (('Factor_Float', fac), ('A_Color', a), ('B_Color', b)):
        if hasattr(val, 'links'):
            lk(val, ins[key])
        else:
            ins[key].default_value = val
    return [o for o in m.outputs if o.identifier == 'Result_Color'][0]


def math_(op, a, b):
    m = N('ShaderNodeMath')
    m.operation = op
    for i, val in enumerate((a, b)):
        if hasattr(val, 'links'):
            lk(val, m.inputs[i])
        else:
            m.inputs[i].default_value = val
    return m.outputs[0]


big = noise(7, 4)
mid = noise(28, 6, 0.7)
fine = noise(220, 3)
veins = N('ShaderNodeTexVoronoi')
veins.feature = 'DISTANCE_TO_EDGE'
veins.inputs['Scale'].default_value = 9
warp = N('ShaderNodeMapping')
lk(tc.outputs['Object'], warp.inputs['Vector'])
lk(mid.outputs['Color'], warp.inputs['Rotation'])
lk(warp.outputs['Vector'], veins.inputs['Vector'])
vein_line = ramp(veins.outputs['Distance'], 0.0, 0.02, (1, 1, 1, 1), (0, 0, 0, 1))
wr_v = N('ShaderNodeTexVoronoi')
wr_v.feature = 'DISTANCE_TO_EDGE'
wr_v.inputs['Scale'].default_value = 120
lk(tc.outputs['Object'], wr_v.inputs['Vector'])
wrinkle = ramp(wr_v.outputs['Distance'], 0.0, 0.1)

base = ramp(big.outputs['Fac'], 0.35, 0.7, (0.52, 0.36, 0.33, 1), (0.72, 0.66, 0.6, 1))
bruise = ramp(mid.outputs['Fac'], 0.52, 0.72)
c = mix(math_('MULTIPLY', bruise.outputs['Color'], 0.6), base.outputs['Color'], (0.24, 0.13, 0.19, 1))
c = mix(math_('MULTIPLY', vein_line.outputs['Color'], 0.38), c, (0.2, 0.16, 0.3, 1))
c = mix(math_('MULTIPLY', wrinkle.outputs['Color'], -0.25), c, (0.3, 0.2, 0.18, 1)) if False else c
dirt = N('ShaderNodeAttribute')
dirt.attribute_name = 'dirt'
dirt_f = math_('MULTIPLY', dirt.outputs['Fac'], math_('ADD', 0.75, math_('MULTIPLY', mid.outputs['Fac'], 0.5)))
c = mix(dirt_f, c, (0.045, 0.02, 0.018, 1))
ao_n = N('ShaderNodeAmbientOcclusion')
ao_n.inputs['Distance'].default_value = 0.1
ao_n.samples = 16
c = mix(1.0, c, ramp(ao_n.outputs['AO'], 0.25, 0.95, (0.12, 0.08, 0.08, 1), (1, 1, 1, 1)).outputs['Color'], 'MULTIPLY')

h = math_('ADD', math_('MULTIPLY', mid.outputs['Fac'], 0.5), math_('MULTIPLY', wrinkle.outputs['Color'], 0.045))
h = math_('ADD', h, math_('MULTIPLY', vein_line.outputs['Color'], 0.1))
h = math_('ADD', h, math_('MULTIPLY', fine.outputs['Fac'], 0.1))
bump = N('ShaderNodeBump')
bump.inputs['Strength'].default_value = 1.0
bump.inputs['Distance'].default_value = 0.012
lk(h, bump.inputs['Height'])
bsdf = N('ShaderNodeBsdfPrincipled')
lk(c, bsdf.inputs['Base Color'])
bsdf.inputs['Roughness'].default_value = 0.5
lk(bump.outputs['Normal'], bsdf.inputs['Normal'])
lk(bsdf.outputs['BSDF'], out.inputs['Surface'])
ob.data.materials.append(mat)

L.preview(f'{OUT}/crawler_a.png', (1.5, -2.0, 1.2), (0, 0, 0.3), res=(900, 700), light_loc=(0.5, -2.5, 1.5), strength=120)
L.preview(f'{OUT}/crawler_b.png', (0.35, -1.25, 0.55), (0, -0.5, 0.4), res=(900, 700), light_loc=(0.3, -1.6, 0.9), strength=25)
L.bake(ob, mat, 'NORMAL', 2048, f'{OUT}/crawler_normal.png', 'Non-Color', samples=1)
em = N('ShaderNodeEmission')
lk(c, em.inputs['Color'])
lk(em.outputs[0], out.inputs['Surface'])
L.bake(ob, mat, 'EMIT', 2048, f'{OUT}/crawler_albedo.png', 'sRGB', samples=24)
L.export(ob, ao, f'{OUT}/crawler.glb')
