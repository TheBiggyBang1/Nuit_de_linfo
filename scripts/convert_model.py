"""Blender side of import-models.mjs: reads a downloaded file, prepares it, writes a plain GLB.

blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P convert_model.py -- <name> <source> <output.glb> <max triangles>
"""

import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

name, source, output, max_tris = sys.argv[sys.argv.index("--") + 1 :][:4]
max_tris = int(max_tris)
ext = os.path.splitext(source)[1].lower()

bpy.ops.wm.read_factory_settings(use_empty=True)
if ext in (".glb", ".gltf"):
    bpy.ops.import_scene.gltf(filepath=source)
elif ext == ".fbx":
    bpy.ops.import_scene.fbx(filepath=source)
elif ext == ".obj":
    bpy.ops.wm.obj_import(filepath=source)
else:
    raise SystemExit(f"unsupported format: {ext}")
scene = bpy.context.scene

# exporters keep the author's own disk paths: find textures again by file name
bpy.ops.file.find_missing_files(directory=os.path.dirname(os.path.abspath(source)))


def meshes():
    return [o for o in scene.objects if o.type == "MESH"]


def tris(obj):
    obj.data.calc_loop_triangles()
    return len(obj.data.loop_triangles)


def select(objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]


def modifier(obj, kind, **props):
    m = obj.modifiers.new("prep", kind)
    for k, v in props.items():
        setattr(m, k, v)
    while obj.modifiers[0] != m:
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_move_up(modifier=m.name)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=m.name)


def bake_transforms(objs):
    """World-space meshes with no hierarchy left."""
    for o in objs:
        o.data = o.data.copy()
        o.data.transform(o.matrix_world)
        if o.matrix_world.determinant() < 0:
            o.data.flip_normals()
        o.parent = None
        o.matrix_world = Matrix()


def reduce_static(objs, weld, angle=35):
    """One object per material, within the triangle budget."""
    bake_transforms(objs)
    groups = {}
    for o in objs:
        select([o])
        if len(o.data.materials) > 1:
            bpy.ops.object.mode_set(mode="EDIT")
            bpy.ops.mesh.separate(type="MATERIAL")
            bpy.ops.object.mode_set(mode="OBJECT")
        for part in list(bpy.context.selected_objects):
            mat = part.data.materials[part.data.polygons[0].material_index] if part.data.materials and part.data.polygons else None
            groups.setdefault(mat.name if mat else "none", []).append(part)
    joined = []
    for key, parts in groups.items():
        mat = bpy.data.materials.get(key)
        for p in parts:
            p.data.materials.clear()
            if mat:
                p.data.materials.append(mat)
            for poly in p.data.polygons:
                poly.material_index = 0
        select(parts)
        if len(parts) > 1:
            bpy.ops.object.join()
        joined.append(bpy.context.view_layer.objects.active)
        joined[-1].name = key
    total = sum(tris(o) for o in joined)
    ratio = min(1, max_tris / total)
    for o in joined:
        if o.data.has_custom_normals:
            select([o])
            bpy.ops.mesh.customdata_custom_splitnormals_clear()
        modifier(o, "WELD", merge_threshold=weld)
        n = tris(o)
        if ratio < 1 and n > 60:
            modifier(o, "DECIMATE", ratio=max(ratio, min(1, 60 / n)))
        select([o])
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))
        while o.modifiers:
            bpy.ops.object.modifier_apply(modifier=o.modifiers[0].name)
    print("TRIANGLES", total, "->", sum(tris(o) for o in joined))
    return joined


def material(old, color=None, metal=None, rough=None, alpha=None):
    m = bpy.data.materials.get(old)
    if not m:
        return
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    if color:
        b.inputs["Base Color"].default_value = (*color, 1)
    if metal is not None:
        b.inputs["Metallic"].default_value = metal
    if rough is not None:
        b.inputs["Roughness"].default_value = rough
    if alpha is not None:
        b.inputs["Alpha"].default_value = alpha


def textured(mat_name, base, normal=None, alpha=False):
    m = bpy.data.materials.new(mat_name)
    m.use_nodes = True
    t = m.node_tree
    b = next(n for n in t.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Roughness"].default_value = 0.85
    i = t.nodes.new("ShaderNodeTexImage")
    i.image = base
    t.links.new(i.outputs["Color"], b.inputs["Base Color"])
    if alpha:
        t.links.new(i.outputs["Alpha"], b.inputs["Alpha"])
    if normal:
        i2 = t.nodes.new("ShaderNodeTexImage")
        normal.colorspace_settings.name = "Non-Color"
        i2.image = normal
        nm = t.nodes.new("ShaderNodeNormalMap")
        t.links.new(i2.outputs["Color"], nm.inputs["Color"])
        t.links.new(nm.outputs["Normal"], b.inputs["Normal"])
    return m


def prep_bubble_ship():
    reduce_static(meshes(), weld=0.0004)


def prep_liquid_heart():
    heart = reduce_static(meshes(), weld=0.00001, angle=180)[0]
    m = bpy.data.materials.new("liquid")
    m.use_nodes = True
    heart.data.materials.clear()
    heart.data.materials.append(m)


def prep_falcon_9():
    """The booster on its own, as it comes home: grid fins open, each leg on its hinge."""
    objs = meshes()
    # the file lies along Y with the nose towards -Y; stand it up, in millimetres
    bake_transforms(objs)
    up = Matrix.Scale(1000, 4) @ Matrix.Rotation(math.radians(-90), 4, "X")
    span = {}
    for o in objs:
        o.data.transform(up)
        co = np.empty(len(o.data.vertices) * 3, np.float32)
        o.data.vertices.foreach_get("co", co)
        co = co.reshape(-1, 3)
        span[o] = (co.min(0), co.max(0))
    tube = max(objs, key=lambda o: span[o][1][2] - span[o][0][2])
    axis = (span[tube][0] + span[tube][1]) / 2
    top = 248
    legs, fins, core = [], [], []
    for o in objs:
        lo, hi = span[o]
        if lo[2] > 234 or max(abs(lo - axis)[:2]) > 40:
            bpy.data.objects.remove(o)  # second stage, capsule, and a part left beside the rocket
        elif abs(hi[2] - 50) < 2 and abs(lo[2] - 4) < 2:
            legs.append(o)
        elif 198 < lo[2] and hi[2] < 214:
            fins.append(o)
        else:
            core.append(o)
    select([tube])
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.bisect(plane_co=(0, 0, top), plane_no=(0, 0, 1), clear_outer=True, use_fill=True)
    bpy.ops.object.mode_set(mode="OBJECT")

    def hinge(o, radius, z):
        """Puts the origin of a folded part on its hinge, with +X pointing away from the rocket."""
        mid = (span[o][0] + span[o][1]) / 2 - axis
        angle = math.atan2(mid[1], mid[0])
        frame = Matrix.Translation((axis[0], axis[1], 0)) @ Matrix.Rotation(angle, 4, "Z") @ Matrix.Translation((radius, 0, z))
        o.data.transform(frame.inverted())
        return frame

    frames = [hinge(o, 10.5, 6) for o in legs]
    for o in fins:
        frame = hinge(o, 10.8, 200.5)
        o.data.transform(frame @ Matrix.Rotation(math.radians(88), 4, "Y"))

    def shade(o):
        if o.data.has_custom_normals:
            select([o])
            bpy.ops.mesh.customdata_custom_splitnormals_clear()
        modifier(o, "WELD", merge_threshold=0.0005)
        select([o])
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40))
        while o.modifiers:
            bpy.ops.object.modifier_apply(modifier=o.modifiers[0].name)

    for k, (o, frame) in enumerate(zip(legs, frames)):
        shade(o)
        leg = bpy.data.materials.get("leg") or bpy.data.materials.new("leg")
        leg.use_nodes = True
        o.data.materials.clear()
        o.data.materials.append(leg)
        o.name = f"leg_{k}"
        o.matrix_world = Matrix.Translation((-axis[0], -axis[1], 0)) @ frame
    joined = reduce_static(core + fins, weld=0.0005, angle=40)
    for o in joined:
        o.data.transform(Matrix.Translation((-axis[0], -axis[1], 0)))
    print("BONES legs", len(legs), "fins", len(fins), "axis", axis)
    material("leg", color=(0.045, 0.046, 0.05), metal=0.1, rough=0.5)
    material("ABS (White)", metal=0.0, rough=0.42)
    material("Steel - Satin", color=(0.22, 0.22, 0.24), metal=0.9, rough=0.45)
    material("Stainless Steel - Brushed Linear Long", color=(0.35, 0.35, 0.37), metal=0.95, rough=0.4)


def prep_webb():
    """NASA's telescope, with its one-piece primary mirror rebuilt as the eighteen curved segments it has."""
    objs = meshes()
    bake_transforms(objs)
    select(objs)
    if len(objs) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    me = ob.data
    gold = {k for k, m in enumerate(me.materials) if m.name.startswith("JWST-TopReflector")}
    doomed = []
    select([ob])
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    for f in bm.faces:
        c = f.calc_center_median()
        # the primary mirror: the only gold between these depths and this far from its edge
        if f.material_index in gold and -1.78 < c.y < -1.3 and 0.2 < c.z < 6.55 and math.hypot(c.x, c.z - 3.375) < 3.15:
            doomed.append(f)
    bmesh.ops.delete(bm, geom=doomed, context="FACES")
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005)
    bm.to_mesh(me)
    bm.free()
    if me.has_custom_normals:
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(32))
    while ob.modifiers:
        bpy.ops.object.modifier_apply(modifier=ob.modifiers[0].name)

    mirror = bpy.data.materials.new("mirror")
    edge = bpy.data.materials.new("mirror_edge")
    for m in (mirror, edge):
        m.use_nodes = True
    pitch, cx, cz = 1.2485, -0.014, 3.375
    radius = pitch / math.sqrt(3)
    depth = lambda x, z: -1.385 - 0.036 * ((x - cx) ** 2 + (z - cz) ** 2)
    rings = 7
    rng = np.random.default_rng(18)
    n = 0
    for q in range(-2, 3):
        for r in range(-2, 3):
            if abs(q + r) > 2 or (q == 0 and r == 0):
                continue
            hx = cx + 1.5 * radius * q
            hz = cz + pitch * (r + q / 2)
            # every segment is aligned on its own: a hair of tilt, enough to tell them apart
            tx, tz = rng.normal(0, 0.011, 2)
            verts, faces, idx = [], [], []
            # concentric hexagons, rounded over at the rim and folded back to make the edge
            steps = [(k / rings * (radius - 0.034), 0.0) for k in range(rings + 1)]
            steps += [(radius - 0.026, 0.004), (radius - 0.0205, 0.014), (radius - 0.02, 0.09)]
            for s, (rad, back) in enumerate(steps):
                m = max(1, min(s, rings))
                row = []
                for side in range(6):
                    a0, a1 = math.radians(60 * side), math.radians(60 * (side + 1))
                    for k in range(m):
                        t = k / m
                        x = hx + rad * (math.cos(a0) * (1 - t) + math.cos(a1) * t)
                        z = hz + rad * (math.sin(a0) * (1 - t) + math.sin(a1) * t)
                        row.append(len(verts))
                        verts.append((x, depth(x, z) + back + tx * (x - hx) + tz * (z - hz), z))
                        if rad == 0:
                            break
                    if rad == 0:
                        break
                idx.append(row)
            kinds = []
            for s in range(1, len(steps)):
                A, B = idx[s - 1], idx[s]
                if s == 1:
                    for k in range(6):
                        faces.append((A[0], B[k], B[(k + 1) % 6]))
                        kinds.append(0)
                    continue
                ma, mb = len(A) // 6, len(B) // 6
                for side in range(6):
                    for k in range(mb):
                        b0, b1 = B[side * mb + k], B[(side * mb + k + 1) % len(B)]
                        a0 = A[(side * ma + min(k, ma)) % len(A)]
                        a1 = A[(side * ma + min(k + 1, ma)) % len(A)]
                        faces.append((a0, b0, b1) if a0 == a1 else (a0, b0, b1, a1))
                        kinds.append(1 if s > rings else 0)
            hm = bpy.data.meshes.new(f"segment_{n}")
            hm.from_pydata(verts, [], faces)
            hm.materials.append(mirror)
            hm.materials.append(edge)
            for p, k in zip(hm.polygons, kinds):
                p.material_index = k
            hm.shade_smooth()
            hm.update()
            # the reflecting side looks along -Y
            if sum(p.normal.y for p in hm.polygons if p.material_index == 0) > 0:
                hm.flip_normals()
            o = bpy.data.objects.new(f"segment_{n}", hm)
            scene.collection.objects.link(o)
            n += 1
    print("TRIANGLES segments", n, "body", tris(ob))


def prep_honey_locust_tree():
    tree = meshes()[0]
    bake_transforms([tree])
    me = tree.data
    me.calc_loop_triangles()
    nv = len(me.vertices)
    co = np.empty(nv * 3, np.float32)
    me.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)
    nt = len(me.loop_triangles)
    tv = np.empty(nt * 3, np.int32)
    me.loop_triangles.foreach_get("vertices", tv)
    tv = tv.reshape(-1, 3)
    tl = np.empty(nt * 3, np.int32)
    me.loop_triangles.foreach_get("loops", tl)
    tl = tl.reshape(-1, 3)
    tm = np.empty(nt, np.int32)
    me.loop_triangles.foreach_get("material_index", tm)
    uv = np.empty(len(me.loops) * 2, np.float32)
    me.uv_layers.active.data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)
    images = []
    for m in me.materials:
        t = [n.image.name for n in m.node_tree.nodes if n.type == "TEX_IMAGE" and n.image] if m and m.use_nodes else []
        images.append(" ".join(t))
    print("MATERIALS", images, [int((tm == k).sum()) for k in range(len(images))])
    is_leaf = np.array([("leaf" in x) for x in images])[tm]
    is_bark = np.array([("bark" in x) for x in images])[tm]
    folder = os.path.join(os.path.dirname(source), "maps")
    load = lambda f: bpy.data.images.load(os.path.join(folder, f))
    color, mask = load("gleditsia triacanthos leaf color b1.jpg"), load("gleditsia triacanthos leaf mask.jpg")
    w, h = color.size
    rgba = np.array(color.pixels[:], np.float32).reshape(h, w, 4)
    a = np.array(mask.pixels[:], np.float32).reshape(h, w, 4)[..., 0]
    solid = a > 0.5
    # leaf colour behind the cut-out, so that edges never show the white of the photograph
    rgba[~solid, :3] = rgba[solid, :3].mean(0)
    rgba[..., 3] = a
    out = bpy.data.images.new("leaf", w, h, alpha=True)
    out.pixels[:] = rgba.ravel()
    out.pack()
    leaf_mat = textured("leaf", out, alpha=True)
    bark_mat = textured("bark", load("gleditsia triacanthos bark a1.jpg"), load("gleditsia triacanthos bark normals.jpg"))

    def build(obj_name, pos, tri_uv, mat):
        m = bpy.data.meshes.new(obj_name)
        m.from_pydata(pos.reshape(-1, 3).tolist(), [], np.arange(len(pos) * 3).reshape(-1, 3).tolist())
        layer = m.uv_layers.new(name="UVMap")
        layer.data.foreach_set("uv", tri_uv.reshape(-1))
        m.materials.append(mat)
        m.shade_smooth()
        o = bpy.data.objects.new(obj_name, m)
        scene.collection.objects.link(o)
        return o

    def islands(triangles):
        """Index of the connected piece each triangle belongs to, and the number of pieces."""
        label = np.arange(nv)
        while True:
            low = label[triangles].min(1)
            new = label.copy()
            for k in range(3):
                np.minimum.at(new, triangles[:, k], low)
            if (new == label).all():
                break
            label = new
        ids, inv = np.unique(label[triangles[:, 0]], return_inverse=True)
        return inv, len(ids)

    # bark: each branch is a tube. Dropping twigs lets the trunk keep its shape when decimated
    bt = tv[is_bark]
    buv = uv[tl[is_bark]]
    inv, n_tubes = islands(bt)
    e = co[bt]
    area = np.bincount(inv, np.linalg.norm(np.cross(e[:, 1] - e[:, 0], e[:, 2] - e[:, 0]), axis=1), n_tubes)
    order = np.argsort(-area)
    cum = np.cumsum(np.bincount(inv, minlength=n_tubes)[order])
    print("LEAVES tubes", n_tubes, "largest", cum[:3].tolist())
    for suffix, budget, limit in (("", max_tris * 0.32, 60_000), ("_far", max_tris * 0.12, 9_000)):
        keep = np.zeros(n_tubes, bool)
        keep[order[: max(1, int((cum <= limit).sum()))]] = True
        sel = keep[inv]
        o = build("bark" + suffix, co[bt[sel]], buv[sel], bark_mat)
        modifier(o, "WELD", merge_threshold=0.004)
        n = tris(o)
        modifier(o, "DECIMATE", ratio=min(1, budget / n))
        print("TRIANGLES bark" + suffix, n, "->", tris(o))

    # leaves: each is an island; keep a random share and enlarge it to hold the canopy's volume
    lt = tv[is_leaf]
    luv = uv[tl[is_leaf]]
    inv, n_leaves = islands(lt)
    counts = np.bincount(inv)
    print("LEAVES", n_leaves, "triangles each", np.median(counts))
    rng = np.random.default_rng(4)
    center = np.zeros((n_leaves, 3))
    for k in range(3):
        center[:, k] = np.bincount(inv, co[lt].mean(1)[:, k]) / counts
    crown = center.mean(0)
    crown[2] -= 8
    # more leaves, each with fewer folds
    for suffix, budget, folds in (("", max_tris * 0.7, 0.5), ("_far", max_tris * 0.17, 0.3)):
        share = min(1, budget / folds / len(lt))
        keep = rng.random(n_leaves) < share
        sel = keep[inv]
        c = center[inv[sel]][:, None, :]
        p = c + (co[lt[sel]] - c) * min(4.2, (1 / share) ** 0.5 * 1.05)
        o = build("leaf" + suffix, p, luv[sel], leaf_mat)
        modifier(o, "WELD", merge_threshold=0.001)
        modifier(o, "DECIMATE", ratio=folds)
        # lit like one rounded crown, not like thousands of separate cards
        n = np.array([v.co for v in o.data.vertices]) - crown
        o.data.normals_split_custom_set_from_vertices((n / np.linalg.norm(n, axis=1, keepdims=True)).tolist())
        print("TRIANGLES leaf" + suffix, len(lt), "->", tris(o))
    bpy.data.objects.remove(tree)


FACE = ("lip", "brow", "lid", "cheek", "nose", "fore", "forhead", "temple", "jaw", "chin", "tongue", "teeth", "eye", "ear", "ORG-face", "MCH", "DEF", "head_")


def prep_male_character():
    arm = next(o for o in scene.objects if o.type == "ARMATURE")
    for o in meshes():
        if o.name in ("Teeth", "Tongue", "Eye lash"):
            bpy.data.objects.remove(o)
    body = {b.name for b in arm.data.bones if b.name == "head.x" or not (any(k in b.name for k in FACE) and "forearm" not in b.name)}
    for o in meshes():
        groups = {g.index: g.name for g in o.vertex_groups}
        head = o.vertex_groups.get("head.x") or o.vertex_groups.new(name="head.x")
        for v in o.data.vertices:
            face = sum(g.weight for g in v.groups if groups[g.group] not in body)
            if face:
                own = next((g.weight for g in v.groups if g.group == head.index), 0)
                head.add([v.index], own + face, "REPLACE")
        for g in [g for g in o.vertex_groups if g.name not in body]:
            o.vertex_groups.remove(g)
    used = set()
    for o in meshes():
        groups = {g.index: g.name for g in o.vertex_groups}
        for v in o.data.vertices:
            used |= {groups[g.group] for g in v.groups if g.weight > 0.01}
    keep = set()
    for n in used:
        b = arm.data.bones.get(n)
        while b:
            keep.add(b.name)
            b = b.parent
    select([arm])
    bpy.ops.object.mode_set(mode="EDIT")
    for b in [b for b in arm.data.edit_bones if b.name not in keep]:
        arm.data.edit_bones.remove(b)
    bpy.ops.object.mode_set(mode="OBJECT")
    print("BONES", len(arm.data.bones))

    # the file only has its T pose: give it ways of standing
    arm.animation_data_create()

    def turn(bone, axis, deg):
        pb = arm.pose.bones.get(bone)
        if not pb:
            return
        bpy.context.view_layer.update()
        h = pb.matrix.translation.copy()
        world = arm.matrix_world.to_3x3().inverted() @ Vector(axis)
        pb.matrix = Matrix.Translation(h) @ Matrix.Rotation(math.radians(deg), 4, world) @ Matrix.Translation(-h) @ pb.matrix

    # head: up and to the left; chest: to the left; ease: the knee that rests; elbows: left, right
    stands = {
        "idle": {"up": 1, "head": 3, "chest": 0, "ease": "r", "elbow": (16, 20), "hang": (76, 74)},
        "look": {"up": 15, "head": -7, "chest": -3, "ease": "l", "elbow": (12, 24), "hang": (74, 77)},
        "turn": {"up": 4, "head": 27, "chest": 9, "ease": "r", "elbow": (26, 14), "hang": (77, 75)},
    }
    for clip, p in stands.items():
        act = bpy.data.actions.new(clip)
        act.use_fake_user = True
        arm.animation_data.action = act
        for frame, breath in ((1, 0.0), (45, 1.0), (91, 0.0)):
            for pb in arm.pose.bones:
                pb.matrix_basis = Matrix()
            # feet a little apart, toes out, one knee soft
            for side, s in (("l", 1), ("r", -1)):
                bend = 9 if side == p["ease"] else 1
                turn(f"thigh_stretch.{side}", (0, 1, 0), s * -3.2)
                turn(f"thigh_stretch.{side}", (1, 0, 0), -bend)
                turn(f"leg_stretch.{side}", (1, 0, 0), 2 * bend)
                turn(f"foot.{side}", (1, 0, 0), -bend)
                turn(f"foot.{side}", (0, 1, 0), s * 3.2)
                turn(f"thigh_stretch.{side}", (0, 0, 1), s * (12 if side == p["ease"] else 6))
            turn("spine_01.x", (0, 1, 0), 1.6 if p["ease"] == "l" else -1.6)
            turn("spine_02.x", (1, 0, 0), -1.2 * breath)
            turn("spine_02.x", (0, 0, 1), p["chest"])
            turn("neck.x", (1, 0, 0), 1.0 * breath - p["up"] * 0.5)
            turn("head.x", (1, 0, 0), -p["up"] * 0.5)
            turn("neck.x", (0, 0, 1), p["head"] * 0.4)
            turn("head.x", (0, 0, 1), p["head"] * 0.6 + 2 * breath)
            for side, s, elbow, hang in (("l", 1, p["elbow"][0], p["hang"][0]), ("r", -1, p["elbow"][1], p["hang"][1])):
                turn(f"shoulder.{side}", (0, 1, 0), s * (6 - 1.5 * breath))
                turn(f"arm_stretch.{side}", (0, 1, 0), s * (hang - 1.2 * breath))
                turn(f"forearm_stretch.{side}", (1, 0, 0), -elbow - 2 * breath)
                # the back of the hand faces out, not forward
                turn(f"forearm_stretch.{side}", (0, 1, 0), s * 5)
                for f in ("index", "middle", "ring", "pinky"):
                    for k in (1, 2, 3):
                        turn(f"c_{f}{k}.{side}", (0, 1, 0), s * (14 + 4 * k))
            for pb in arm.pose.bones:
                pb.rotation_mode = "QUATERNION"
                pb.keyframe_insert("rotation_quaternion", frame=frame)
    arm.animation_data.action = bpy.data.actions["idle"]
    scene.frame_start, scene.frame_end = 1, 91
    scene.frame_set(1)
    total = sum(tris(o) for o in meshes())
    for o in meshes():
        if max_tris < total and tris(o) > 800:
            modifier(o, "DECIMATE", ratio=max_tris / total)
    print("TRIANGLES", total, "->", sum(tris(o) for o in meshes()))


{
    "bubble-ship": prep_bubble_ship,
    "liquid-heart": prep_liquid_heart,
    "falcon-9": prep_falcon_9,
    "webb": prep_webb,
    "honey-locust-tree": prep_honey_locust_tree,
    "male-character": prep_male_character,
}[name]()

for obj in [o for o in scene.objects if o.type in {"CAMERA", "LIGHT", "EMPTY"}]:
    bpy.data.objects.remove(obj, do_unlink=True)

bpy.ops.export_scene.gltf(filepath=output, export_format="GLB", export_apply=False, export_animations=name == "male-character", export_animation_mode="ACTIONS", export_skins=True, export_extras=False)
