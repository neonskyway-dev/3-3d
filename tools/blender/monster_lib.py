# 化け物モデルを Blender (bpy) で組み立てるための共通部品。
# 実行方法は tools/blender/README.md を参照。
import math
import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Vector


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = 24
    sc.cycles.use_denoising = False
    return sc


def link(obj):
    bpy.context.scene.collection.objects.link(obj)
    return obj


def skin_object(name, verts, edges, radii, root=0, subdiv=2):
    """点と線の骨組みに Skin モディファイアで肉付けする"""
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], edges, [])
    me.update()
    ob = link(bpy.data.objects.new(name, me))
    ob.modifiers.new('skin', 'SKIN')
    for i, r in enumerate(radii):
        sv = me.skin_vertices[0].data[i]
        sv.radius = (r, r) if isinstance(r, (int, float)) else r
        sv.use_root = i == root
    sub = ob.modifiers.new('sub', 'SUBSURF')
    sub.levels = subdiv
    return ob


def sphere(name, center, scale, subdiv=3, rot=None):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = link(bpy.data.objects.new(name, me))
    ob.scale = scale if not isinstance(scale, (int, float)) else (scale, scale, scale)
    ob.location = center
    if rot:
        ob.rotation_euler = rot
    return ob


def tube(name, pts, radius, seg=8):
    """点列に沿った細い管（肋骨など）"""
    n = len(pts)
    verts = [tuple(p) for p in pts]
    edges = [(i, i + 1) for i in range(n - 1)]
    radii = [radius if isinstance(radius, (int, float)) else radius[i] for i in range(n)]
    return skin_object(name, verts, edges, radii, root=0, subdiv=1)


def mesh_from(ob):
    """モディファイアを適用した結果を新しいメッシュとして取り出す"""
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(ev)
    me.transform(ob.matrix_world)
    return me


def join_all(name, objs):
    bm = bmesh.new()
    bpy.context.view_layer.update()
    for ob in objs:
        me = mesh_from(ob)
        bm.from_mesh(me)
        bpy.data.meshes.remove(me)
    out = bpy.data.meshes.new(name)
    bm.to_mesh(out)
    bm.free()
    for ob in objs:
        bpy.data.objects.remove(ob)
    return link(bpy.data.objects.new(name, out))


def sculpt(ob, voxel, target_tris, lump=0.006, lump_scale=0.09, smooth=4):
    """ボクセルで一体化 → 凹凸をつける → なめらかに → ポリゴン数を減らす"""
    rm = ob.modifiers.new('remesh', 'REMESH')
    rm.mode = 'VOXEL'
    rm.voxel_size = voxel
    rm.adaptivity = 0
    sm = ob.modifiers.new('smooth', 'SMOOTH')
    sm.factor = 0.6
    sm.iterations = smooth
    if lump > 0:
        tex = bpy.data.textures.new('lump', 'CLOUDS')
        tex.noise_scale = lump_scale
        tex.noise_depth = 3
        dp = ob.modifiers.new('disp', 'DISPLACE')
        dp.texture = tex
        dp.strength = lump
        dp.mid_level = 0.5
        dp.texture_coords = 'OBJECT'
    me = mesh_from(ob)
    ntri = sum(len(p.vertices) - 2 for p in me.polygons)
    old = ob.data
    ob.modifiers.clear()
    ob.data = me
    bpy.data.meshes.remove(old)
    dc = ob.modifiers.new('dec', 'DECIMATE')
    dc.ratio = min(1.0, target_tris / max(1, ntri))
    dc.use_collapse_triangulate = True
    me2 = mesh_from(ob)
    ob.modifiers.clear()
    ob.data = me2
    bpy.data.meshes.remove(me)
    ob.data.validate()
    for p in ob.data.polygons:
        p.use_smooth = True
    print('tris', ntri, '->', sum(len(p.vertices) - 2 for p in ob.data.polygons), 'verts', len(ob.data.vertices))
    return ob


def unwrap(ob):
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.uv.smart_project(angle_limit=math.radians(70), island_margin=0.004)
    bpy.ops.object.mode_set(mode='OBJECT')


def seg_dist(P, a, b):
    a = np.array(a, dtype=np.float64)
    b = np.array(b, dtype=np.float64)
    ab = b - a
    t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(P - (a + t[:, None] * ab), axis=1)


def rig(ob, bones, sigma=0.03):
    """bones = [(名前, 根元, 先端, 親の名前 or None)]。骨組みを作り、距離にもとづいて頂点の重みを決める"""
    arm = bpy.data.armatures.new(ob.name + '_rig')
    ao = link(bpy.data.objects.new(ob.name + '_rig', arm))
    bpy.context.view_layer.objects.active = ao
    bpy.ops.object.mode_set(mode='EDIT')
    for name, head, tail, parent in bones:
        eb = arm.edit_bones.new(name)
        eb.head = head
        eb.tail = tail
        eb.roll = 0
        if parent:
            eb.parent = arm.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')

    P = np.array([v.co[:] for v in ob.data.vertices], dtype=np.float64)
    D = np.stack([seg_dist(P, b[1], b[2]) for b in bones], axis=1)
    W = np.exp(-(D - D.min(axis=1, keepdims=True)) / sigma)
    # 影響の小さい骨は切り捨て、上位4本だけ残す
    idx = np.argsort(-W, axis=1)[:, :4]
    mask = np.zeros_like(W)
    np.put_along_axis(mask, idx, 1, axis=1)
    W = W * mask
    W[W < 0.02] = 0
    W /= W.sum(axis=1, keepdims=True)
    groups = [ob.vertex_groups.new(name=b[0]) for b in bones]
    for vi in range(len(P)):
        for bi in np.nonzero(W[vi])[0]:
            groups[bi].add([vi], float(W[vi, bi]), 'REPLACE')
    ob.parent = ao
    md = ob.modifiers.new('arm', 'ARMATURE')
    md.object = ao
    return ao


def nodes_of(mat):
    try:
        mat.use_nodes = True
    except Exception:
        pass
    nt = mat.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    return nt


def bake(ob, mat, kind, size, path, colorspace, samples=24):
    """kind: 'EMIT' or 'NORMAL'。マテリアルを画像に焼き込んで保存する"""
    sc = bpy.context.scene
    sc.cycles.samples = samples
    img = bpy.data.images.new('bake_' + kind, size, size, alpha=False, float_buffer=False)
    img.colorspace_settings.name = colorspace
    nt = mat.node_tree
    tn = nt.nodes.new('ShaderNodeTexImage')
    tn.image = img
    for n in nt.nodes:
        n.select = False
    tn.select = True
    nt.nodes.active = tn
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    if kind == 'NORMAL':
        bpy.ops.object.bake(type='NORMAL', normal_space='TANGENT', margin=12)
    else:
        bpy.ops.object.bake(type='EMIT', margin=12)
    img.filepath_raw = path
    img.file_format = 'PNG'
    img.save()
    nt.nodes.remove(tn)
    print('baked', path)


def export(ob, ao, path):
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    ao.select_set(True)
    bpy.context.view_layer.objects.active = ao
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_skins=True,
        export_materials='NONE', export_tangents=True, export_normals=True, export_texcoords=True,
        export_animations=False, export_yup=True, export_apply=False,
    )
    print('exported', path)


def preview(path, cam_loc, look_at, res=(700, 1000), light_loc=(1.5, -3.0, 2.2), strength=250):
    """確認用の画像を1枚描く"""
    sc = bpy.context.scene
    cam = bpy.data.cameras.new('cam')
    co = link(bpy.data.objects.new('cam', cam))
    co.location = cam_loc
    d = Vector(look_at) - Vector(cam_loc)
    co.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    cam.lens = 45
    sc.camera = co
    li = bpy.data.lights.new('l', 'SPOT')
    li.energy = strength
    li.spot_size = 1.0
    lo = link(bpy.data.objects.new('l', li))
    lo.location = light_loc
    lo.rotation_euler = (Vector(look_at) - Vector(light_loc)).to_track_quat('-Z', 'Y').to_euler()
    w = bpy.data.worlds.new('w')
    sc.world = w
    try:
        w.use_nodes = True
    except Exception:
        pass
    bg = w.node_tree.nodes.get('Background')
    if bg:
        bg.inputs[0].default_value = (0.02, 0.022, 0.025, 1)
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.cycles.samples = 24
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(co)
    bpy.data.objects.remove(lo)
