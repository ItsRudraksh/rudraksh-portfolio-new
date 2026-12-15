"""
SIGNAL // ZERO — Headless Blender (bpy) Procedural Asset Generator
Hardware Target: NVIDIA RTX 3050 Laptop (4GB GDDR6 VRAM, OptiX/CUDA) + Ryzen 5 5600H
Blender Target: 5.1+ (compatible with 4.2+)

Usage:
    blender --background --factory-startup --python-exit-code 1 --python blender/generate_all_assets.py -- --out app/public/assets/models
"""
import sys
import math
import random
from pathlib import Path
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler


# ---------------------------------------------------------------------------
# Polycount Ceilings (.agents/rules/02-rtx3050-blender-budget.md)
# ---------------------------------------------------------------------------
POLY_BUDGETS = {
    "loader_hand_monolith.glb": 18000,
    "glass_shards.glb": 6000,
    "shatter_shards.glb": 12000,
    "portal_tunnel.glb": 10000,
    "citadel_island.glb": 45000,
}


def parse_out_dir() -> Path:
    argv = sys.argv
    if "--" in argv:
        extra = argv[argv.index("--") + 1:]
        if "--out" in extra:
            idx = extra.index("--out")
            if idx + 1 < len(extra):
                return Path(extra[idx + 1]).resolve()
    return Path("app/public/assets/models").resolve()


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'GPU'
    scene.cycles.samples = 64
    scene.cycles.max_bounces = 4
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.tile_size = 512
    scene.cycles.use_denoising = True
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        for dev_type in ('OPTIX', 'CUDA', 'NONE'):
            try:
                prefs.compute_device_type = dev_type
                prefs.get_devices()
                if dev_type != 'NONE':
                    has_gpu = False
                    for d in prefs.devices:
                        d.use = (d.type == dev_type)
                        if d.use:
                            has_gpu = True
                    if has_gpu:
                        break
            except Exception:
                continue
    except Exception:
        pass


def set_input(node, name, value):
    """Blender 5.x-safe socket setter (avoids KeyError on disabled-but-functional sockets)."""
    for inp in node.inputs:
        if inp.name == name:
            inp.default_value = value
            return True
    return False


def get_material_node_tree(mat):
    if getattr(mat, "node_tree", None) is None:
        mat.use_nodes = True
    return mat.node_tree


def make_pbr_mat(
    name,
    base_color,
    metallic=0.1,
    roughness=0.25,
    emission=(0.0, 0.0, 0.0, 1.0),
    emission_strength=0.0,
    transmission=0.0,
    ior=1.45,
    coat=0.0,
    coat_roughness=0.05,
):
    mat = bpy.data.materials.new(name=name)
    nt = get_material_node_tree(mat)
    bsdf = nt.nodes.get("Principled BSDF")
    if bsdf:
        set_input(bsdf, "Base Color", base_color)
        set_input(bsdf, "Metallic", metallic)
        set_input(bsdf, "Roughness", roughness)
        set_input(bsdf, "IOR", ior)
        set_input(bsdf, "Transmission Weight", transmission)
        set_input(bsdf, "Coat Weight", coat)
        set_input(bsdf, "Coat Roughness", coat_roughness)
        set_input(bsdf, "Emission Color", emission)
        set_input(bsdf, "Emission Strength", emission_strength)
    return mat


def make_swatch_palette_mat(name, swatches):
    """
    Create a single PBR Material backed by 8 crisp 32x32 color/roughness/metallic/emissive swatches
    in 256x32 packed images so a complex joined mesh renders with rich multi-tone architecture
    in a single Three.js Mesh / single draw call.
    swatches: list of dicts {base: (r,g,b), roughness: float, metallic: float, emit: (r,g,b)}
    """
    n = len(swatches)
    sw_w = 32
    w = n * sw_w
    h = 32

    img_base = bpy.data.images.new(f"{name}_Base", width=w, height=h, alpha=False)
    img_emit = bpy.data.images.new(f"{name}_Emit", width=w, height=h, alpha=False)
    img_mr = bpy.data.images.new(f"{name}_MR", width=w, height=h, alpha=False)
    img_mr.colorspace_settings.name = 'Non-Color'

    px_base = [0.0] * (w * h * 4)
    px_emit = [0.0] * (w * h * 4)
    px_mr = [0.0] * (w * h * 4)

    for y in range(h):
        row_off = y * w
        for x in range(w):
            idx = min(n - 1, x // sw_w)
            sw = swatches[idx]
            p = (row_off + x) * 4
            b = sw["base"]
            e = sw.get("emit", (0.0, 0.0, 0.0))
            r = sw.get("roughness", 0.5)
            m = sw.get("metallic", 0.0)
            px_base[p:p + 4] = [b[0], b[1], b[2], 1.0]
            px_emit[p:p + 4] = [e[0], e[1], e[2], 1.0]
            px_mr[p:p + 4] = [0.0, r, m, 1.0]

    img_base.pixels.foreach_set(px_base)
    img_emit.pixels.foreach_set(px_emit)
    img_mr.pixels.foreach_set(px_mr)
    img_base.pack()
    img_emit.pack()
    img_mr.pack()

    mat = bpy.data.materials.new(name=name)
    nt = get_material_node_tree(mat)
    nodes = nt.nodes
    links = nt.links
    bsdf = nodes.get("Principled BSDF")

    tex_base = nodes.new("ShaderNodeTexImage")
    tex_base.image = img_base
    tex_base.interpolation = 'Closest'
    links.new(tex_base.outputs["Color"], bsdf.inputs["Base Color"])

    tex_emit = nodes.new("ShaderNodeTexImage")
    tex_emit.image = img_emit
    tex_emit.interpolation = 'Closest'
    links.new(tex_emit.outputs["Color"], bsdf.inputs["Emission Color"])
    set_input(bsdf, "Emission Strength", 1.0)

    tex_mr = nodes.new("ShaderNodeTexImage")
    tex_mr.image = img_mr
    tex_mr.interpolation = 'Closest'
    sep = nodes.new("ShaderNodeSeparateColor")
    links.new(tex_mr.outputs["Color"], sep.inputs["Color"])
    links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])

    return mat


def bake_swatch_uvs_to_single_material(bm, num_swatches: int):
    """Map face.material_index -> UV swatch center region and reset material_index to 0."""
    uv_layer = bm.loops.layers.uv.verify()
    for f in bm.faces:
        idx = max(0, min(num_swatches - 1, f.material_index))
        u_min = (idx + 0.18) / num_swatches
        u_max = (idx + 0.82) / num_swatches
        u_mid = 0.5 * (u_min + u_max)
        v_min, v_max, v_mid = 0.20, 0.80, 0.50
        n_loops = len(f.loops)
        for k, loop in enumerate(f.loops):
            ang = (k / max(1, n_loops)) * math.tau
            u = u_mid + math.cos(ang) * (u_max - u_min) * 0.45
            v = v_mid + math.sin(ang) * (v_max - v_min) * 0.45
            loop[uv_layer].uv = (u, v)
        f.material_index = 0


def ensure_object_uvs(bm):
    """Ensure every mesh has a valid UV layer even when using solid PBR materials."""
    uv_layer = bm.loops.layers.uv.verify()
    for f in bm.faces:
        for loop in f.loops:
            co = loop.vert.co
            loop[uv_layer].uv = (co.x * 0.25 + 0.5, co.z * 0.25 + 0.5)


def finalize_bmesh_object(
    name: str,
    bm: bmesh.types.BMesh,
    location=(0.0, 0.0, 0.0),
    rotation=(0.0, 0.0, 0.0),
    materials=None,
    smooth=False,
    num_swatches=0,
):
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    if num_swatches > 0:
        bake_swatch_uvs_to_single_material(bm, num_swatches)
    else:
        ensure_object_uvs(bm)
        for f in bm.faces:
            if smooth:
                f.smooth = True

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = Vector(location)
    obj.rotation_euler = Euler(rotation, 'XYZ')
    if materials:
        for m in materials:
            obj.data.materials.append(m)
    return obj


def scene_triangle_report(filename: str):
    depsgraph = bpy.context.evaluated_depsgraph_get()
    total_tris = 0
    for obj in sorted(bpy.context.scene.objects, key=lambda o: o.name):
        if obj.type != 'MESH':
            continue
        eval_obj = obj.evaluated_get(depsgraph)
        eval_mesh = eval_obj.to_mesh()
        eval_mesh.calc_loop_triangles()
        tris = len(eval_mesh.loop_triangles)
        eval_obj.to_mesh_clear()
        total_tris += tris
    ceiling = POLY_BUDGETS.get(filename)
    print(f"[SIGNAL//ZERO] {filename}: {total_tris} tris (ceiling={ceiling})")
    if ceiling is not None and total_tris > ceiling:
        raise RuntimeError(f"{filename} exceeded triangle budget: {total_tris} > {ceiling}")
    return total_tris


def export_glb(out_dir: Path, filename: str):
    if bpy.context.mode != 'OBJECT':
        bpy.ops.object.mode_set(mode='OBJECT')
    scene_triangle_report(filename)
    out_dir.mkdir(parents=True, exist_ok=True)
    filepath = str(out_dir / filename)
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format='GLB',
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_texcoords=True,
        export_materials='EXPORT',
        export_animations=False,
    )
    print(f"[SIGNAL//ZERO] Exported {filepath}")


# ---------------------------------------------------------------------------
# Procedural BMesh Geometry Primitives
# ---------------------------------------------------------------------------
def _apply_local_transform(verts, origin=(0.0, 0.0, 0.0), rot_euler=None):
    mat = Matrix.Identity(4)
    if rot_euler is not None:
        mat = Euler(rot_euler, 'XYZ').to_matrix().to_4x4()
    mat = Matrix.Translation(Vector(origin)) @ mat
    for v in verts:
        v.co = mat @ v.co


def _bevel_edges(bm, edges, offset, segments=1):
    if offset <= 0.0 or not edges:
        return
    valid = [e for e in edges if e.is_valid and not e.is_wire]
    if valid:
        bmesh.ops.bevel(
            bm,
            geom=valid,
            offset=offset,
            offset_type='OFFSET',
            segments=segments,
            profile=0.5,
            affect='EDGES',
            clamp_overlap=True,
            material=-1,
        )


def bm_add_box(
    bm,
    center=(0.0, 0.0, 0.0),
    size=(1.0, 1.0, 1.0),
    rot_euler=None,
    mat_idx=0,
    bevel=0.0,
    bevel_segs=1,
):
    sx, sy, sz = size
    ret = bmesh.ops.create_cube(bm, size=1.0)
    verts = ret["verts"]
    vert_set = set(verts)
    for v in verts:
        v.co.x *= sx
        v.co.y *= sy
        v.co.z *= sz
    if rot_euler is not None:
        rmat = Euler(rot_euler, 'XYZ').to_matrix().to_4x4()
        for v in verts:
            v.co = rmat @ v.co
    tvec = Vector(center)
    for v in verts:
        v.co += tvec

    faces = [f for f in bm.faces if all(v in vert_set for v in f.verts)]
    for f in faces:
        f.material_index = mat_idx
    if bevel > 0.0:
        edges = [e for e in bm.edges if e.verts[0] in vert_set and e.verts[1] in vert_set]
        _bevel_edges(bm, edges, bevel, bevel_segs)


def bm_add_prism(
    bm,
    pts_2d,
    z0,
    z1,
    mat_idx=0,
    bevel=0.0,
    bevel_segs=1,
    top_scale=1.0,
    top_offset=(0.0, 0.0),
    origin=(0.0, 0.0, 0.0),
    rot_euler=None,
    smooth=False,
):
    n = len(pts_2d)
    cx = sum(p[0] for p in pts_2d) / n
    cy = sum(p[1] for p in pts_2d) / n
    bot = [bm.verts.new((p[0], p[1], z0)) for p in pts_2d]
    top = [
        bm.verts.new((
            cx + (p[0] - cx) * top_scale + top_offset[0],
            cy + (p[1] - cy) * top_scale + top_offset[1],
            z1,
        ))
        for p in pts_2d
    ]
    all_verts = bot + top
    vert_set = set(all_verts)
    new_faces = []
    new_faces.append(bm.faces.new(list(reversed(bot))))
    new_faces.append(bm.faces.new(top))
    for i in range(n):
        j = (i + 1) % n
        new_faces.append(bm.faces.new([bot[i], bot[j], top[j], top[i]]))
    for f in new_faces:
        f.material_index = mat_idx
        f.smooth = smooth
    bmesh.ops.recalc_face_normals(bm, faces=new_faces)

    _apply_local_transform(all_verts, origin=origin, rot_euler=rot_euler)
    if bevel > 0.0:
        edges = [e for e in bm.edges if e.verts[0] in vert_set and e.verts[1] in vert_set]
        _bevel_edges(bm, edges, bevel, bevel_segs)


def bm_add_cylinder(
    bm,
    center=(0.0, 0.0, 0.0),
    r_bot=0.5,
    r_top=0.5,
    height=1.0,
    segs=16,
    mat_idx=0,
    bevel=0.0,
    bevel_segs=1,
    rot_euler=None,
    smooth=False,
    phase=0.0,
):
    pts = [(math.cos(phase + (i / segs) * math.tau) * r_bot, math.sin(phase + (i / segs) * math.tau) * r_bot) for i in range(segs)]
    top_scale = (r_top / r_bot) if r_bot > 1e-6 else 0.05
    bm_add_prism(
        bm,
        pts,
        -height * 0.5,
        height * 0.5,
        mat_idx=mat_idx,
        bevel=bevel,
        bevel_segs=bevel_segs,
        top_scale=max(0.02, top_scale),
        origin=center,
        rot_euler=rot_euler,
        smooth=smooth,
    )


def bm_add_ring(
    bm,
    center=(0.0, 0.0, 0.0),
    r_in=1.0,
    r_out=1.2,
    z0=-0.1,
    z1=0.1,
    segs=24,
    mat_idx=0,
    bevel=0.0,
    start_angle=0.0,
    arc=math.tau,
    rot_euler=None,
    phase=0.0,
):
    closed = arc >= (math.tau - 1e-4)
    steps = segs if closed else segs + 1
    in_bot, in_top, out_bot, out_top = [], [], [], []
    for i in range(steps):
        t = (i / segs) if closed else (i / segs)
        ang = phase + start_angle + t * arc
        c, s = math.cos(ang), math.sin(ang)
        in_bot.append(bm.verts.new((c * r_in, s * r_in, z0)))
        in_top.append(bm.verts.new((c * r_in, s * r_in, z1)))
        out_bot.append(bm.verts.new((c * r_out, s * r_out, z0)))
        out_top.append(bm.verts.new((c * r_out, s * r_out, z1)))

    all_verts = in_bot + in_top + out_bot + out_top
    vert_set = set(all_verts)
    new_faces = []
    seg_count = segs if closed else segs
    for i in range(seg_count):
        j = (i + 1) % segs if closed else (i + 1)
        new_faces.append(bm.faces.new([in_top[i], out_top[i], out_top[j], in_top[j]]))
        new_faces.append(bm.faces.new([out_bot[i], in_bot[i], in_bot[j], out_bot[j]]))
        new_faces.append(bm.faces.new([out_bot[i], out_top[i], out_top[j], out_bot[j]]))
        new_faces.append(bm.faces.new([in_top[i], in_bot[i], in_bot[j], in_top[j]]))
    if not closed:
        new_faces.append(bm.faces.new([in_bot[0], out_bot[0], out_top[0], in_top[0]]))
        new_faces.append(bm.faces.new([out_bot[-1], in_bot[-1], in_top[-1], out_top[-1]]))

    for f in new_faces:
        f.material_index = mat_idx
    bmesh.ops.recalc_face_normals(bm, faces=new_faces)
    _apply_local_transform(all_verts, origin=center, rot_euler=rot_euler)
    if bevel > 0.0:
        edges = [e for e in bm.edges if e.verts[0] in vert_set and e.verts[1] in vert_set]
        _bevel_edges(bm, edges, bevel, 1)


def bm_add_lofted_tube(bm, rings, n_sides=10, mat_idx=0, cap_start=True, cap_end=True, smooth=True, ref_normal=Vector((0.0, -1.0, 0.0))):
    """
    Loft a sequence of (pos_vec, rx, ry) rings along a 3D spine using twist-free projected frames.
    """
    bm_rings = []
    k_len = len(rings)
    for idx, (pos, rx, ry) in enumerate(rings):
        p = Vector(pos)
        if idx == 0:
            tan = (Vector(rings[1][0]) - p).normalized()
        elif idx == k_len - 1:
            tan = (p - Vector(rings[idx - 1][0])).normalized()
        else:
            tan = (Vector(rings[idx + 1][0]) - Vector(rings[idx - 1][0])).normalized()
        if tan.length < 1e-6:
            tan = Vector((0.0, 0.0, 1.0))

        # Project ref_normal orthogonal to tangent
        n_vec = ref_normal - tan * ref_normal.dot(tan)
        if n_vec.length < 1e-4:
            alt = Vector((1.0, 0.0, 0.0))
            n_vec = alt - tan * alt.dot(tan)
        n_vec.normalize()
        b_vec = tan.cross(n_vec).normalized()

        ring_verts = []
        for s in range(n_sides):
            ang = (s / n_sides) * math.tau
            offset = b_vec * (math.cos(ang) * rx) + n_vec * (math.sin(ang) * ry)
            ring_verts.append(bm.verts.new(p + offset))
        bm_rings.append(ring_verts)

    new_faces = []
    for i in range(k_len - 1):
        r0 = bm_rings[i]
        r1 = bm_rings[i + 1]
        for s in range(n_sides):
            sn = (s + 1) % n_sides
            f = bm.faces.new([r0[s], r0[sn], r1[sn], r1[s]])
            f.material_index = mat_idx
            f.smooth = smooth
            new_faces.append(f)

    if cap_start:
        f = bm.faces.new(list(reversed(bm_rings[0])))
        f.material_index = mat_idx
        f.smooth = smooth
        new_faces.append(f)
    if cap_end:
        p_end = Vector(rings[-1][0])
        if k_len >= 2:
            tip_dir = (p_end - Vector(rings[-2][0])).normalized()
        else:
            tip_dir = Vector((0.0, 0.0, 1.0))
        tip_v = bm.verts.new(p_end + tip_dir * (min(rings[-1][1], rings[-1][2]) * 0.65))
        r_last = bm_rings[-1]
        for s in range(n_sides):
            sn = (s + 1) % n_sides
            f = bm.faces.new([r_last[s], r_last[sn], tip_v])
            f.material_index = mat_idx
            f.smooth = smooth
            new_faces.append(f)

    bmesh.ops.recalc_face_normals(bm, faces=new_faces)


def bm_add_icosphere(bm, center=(0, 0, 0), radius=0.3, subdiv=1, mat_idx=0, scale=(1, 1, 1), rot_euler=None, smooth=False):
    ret = bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=radius)
    verts = ret["verts"]
    vert_set = set(verts)
    for v in verts:
        v.co.x *= scale[0]
        v.co.y *= scale[1]
        v.co.z *= scale[2]
    _apply_local_transform(verts, origin=center, rot_euler=rot_euler)
    for f in bm.faces:
        if all(v in vert_set for v in f.verts):
            f.material_index = mat_idx
            f.smooth = smooth


# ---------------------------------------------------------------------------
# Hand Silhouette Builder (Shared Anatomical Geometry for Stage 1 & Stage 2)
# ---------------------------------------------------------------------------
def build_sculptural_hand_bmesh(splayed=False, faceted=False, include_crystal_cuff=True):
    """
    Build an articulated sculptural wrist + palm + 5 reaching fingers in Blender coords:
    +Z = Up (glTF +Y), -Y = Front/Palm facing camera (glTF +Z), +X = Right.
    """
    bm = bmesh.new()
    n_palm = 16 if not faceted else 10
    n_finger = 10 if not faceted else 6
    smooth = not faceted

    # 1. Wrist & Anatomical Palm with sloped ergonomic knuckle arch
    palm_slices = [
        # (z_center, cx, cy, rx, ry, cup_depth, arch_slope_x)
        (-1.62,  0.00,  0.08, 0.23, 0.17, 0.00, 0.00),
        (-1.26,  0.00,  0.06, 0.21, 0.15, 0.00, 0.00),
        (-0.90,  0.00,  0.04, 0.22, 0.14, 0.01, 0.00),
        (-0.62,  0.02,  0.02, 0.29, 0.14, 0.02, 0.03),
        (-0.32,  0.03,  0.00, 0.37, 0.14, 0.04, 0.06),
        (-0.06,  0.01, -0.01, 0.41, 0.13, 0.05, 0.09),
        ( 0.14, -0.02, -0.02, 0.39, 0.11, 0.03, 0.11),
        ( 0.22, -0.03, -0.02, 0.34, 0.085, 0.01, 0.12),
    ]
    palm_rings = []
    for z, cx, cy, rx, ry, cup, slope in palm_slices:
        ring = []
        for s in range(n_palm):
            ang = (s / n_palm) * math.tau
            px = cx + math.cos(ang) * rx
            py = cy + math.sin(ang) * ry
            # Ergonomic knuckle slope: index (+X) higher, pinky (-X) gracefully lower
            pz = z + slope * math.cos(ang)
            if math.sin(ang) < -0.2:
                py += cup * (-math.sin(ang)) * (1.0 - min(1.0, abs(math.cos(ang)) * 0.8))
            # Thenar muscle pad (thumb base) on (+X, -Y)
            if -0.72 <= z <= -0.04 and math.cos(ang) > 0.25 and math.sin(ang) < 0.15:
                px += 0.065 * math.cos(ang)
                py -= 0.045 * (1.0 - abs(math.sin(ang)))
            ring.append(bm.verts.new((px, py, pz)))
        palm_rings.append(ring)

    palm_faces = []
    for i in range(len(palm_rings) - 1):
        r0, r1 = palm_rings[i], palm_rings[i + 1]
        for s in range(n_palm):
            sn = (s + 1) % n_palm
            f = bm.faces.new([r0[s], r0[sn], r1[sn], r1[s]])
            f.smooth = smooth
            palm_faces.append(f)
    palm_faces.append(bm.faces.new(list(reversed(palm_rings[0]))))
    palm_faces.append(bm.faces.new(palm_rings[-1]))
    for f in palm_faces[-2:]:
        f.smooth = smooth
    bmesh.ops.recalc_face_normals(bm, faces=palm_faces)

    # 2. Articulated 5 Fingers deeply seated into palm knuckle ridge with natural joint bends
    if not splayed:
        # Stage 1 hero reaching pose matching 01_gate_frost_reveal.webp
        fingers = [
            # Thumb (organic saddle flare right & forward)
            [
                ((0.20, -0.06, -0.46), 0.128, 0.115),
                ((0.40, -0.15, -0.18), 0.108, 0.098),
                ((0.58, -0.24,  0.10), 0.090, 0.084),
                ((0.68, -0.29,  0.34), 0.075, 0.069),
                ((0.71, -0.28,  0.52), 0.056, 0.050),
            ],
            # Index (tallest reaching finger, gentle graceful inward tip arc)
            [
                ((0.22, -0.02, -0.02), 0.102, 0.095),
                ((0.22, -0.03,  0.28), 0.092, 0.086),
                ((0.21, -0.05,  0.64), 0.082, 0.076),
                ((0.19, -0.08,  0.98), 0.071, 0.065),
                ((0.16, -0.12,  1.26), 0.059, 0.053),
                ((0.14, -0.15,  1.46), 0.043, 0.038),
            ],
            # Middle (graceful arch toward viewer)
            [
                ((0.05, -0.01,  0.02), 0.104, 0.096),
                ((0.05, -0.03,  0.30), 0.093, 0.087),
                ((0.04, -0.09,  0.62), 0.082, 0.076),
                ((0.03, -0.20,  0.92), 0.070, 0.064),
                ((0.02, -0.32,  1.13), 0.056, 0.051),
                ((0.01, -0.40,  1.25), 0.042, 0.037),
            ],
            # Ring (curled smoothly forward)
            [
                ((-0.12, -0.02, -0.02), 0.098, 0.090),
                ((-0.13, -0.06,  0.24), 0.087, 0.081),
                ((-0.14, -0.15,  0.52), 0.076, 0.070),
                ((-0.13, -0.29,  0.76), 0.064, 0.058),
                ((-0.12, -0.41,  0.92), 0.051, 0.046),
                ((-0.10, -0.47,  0.96), 0.038, 0.034),
            ],
            # Pinky (natural inward curl)
            [
                ((-0.27, -0.04, -0.08), 0.088, 0.082),
                ((-0.29, -0.09,  0.14), 0.077, 0.072),
                ((-0.31, -0.18,  0.36), 0.066, 0.062),
                ((-0.30, -0.30,  0.55), 0.055, 0.050),
                ((-0.29, -0.41,  0.68), 0.044, 0.040),
                ((-0.27, -0.45,  0.71), 0.034, 0.030),
            ],
        ]
    else:
        # Stage 2 open splayed silhouette matching 02_stage2_crimson_refraction.webp
        fingers = [
            # Thumb open wide right
            [
                ((0.22, -0.06, -0.44), 0.124, 0.110),
                ((0.46, -0.12, -0.14), 0.102, 0.092),
                ((0.68, -0.18,  0.14), 0.086, 0.078),
                ((0.82, -0.20,  0.38), 0.068, 0.062),
                ((0.88, -0.22,  0.50), 0.050, 0.045),
            ],
            # Index splayed upward-right with organic bend
            [
                ((0.21, -0.02, -0.02), 0.098, 0.090),
                ((0.27, -0.03,  0.34), 0.085, 0.079),
                ((0.34, -0.05,  0.72), 0.072, 0.067),
                ((0.39, -0.08,  1.06), 0.058, 0.053),
                ((0.42, -0.10,  1.28), 0.044, 0.040),
            ],
            # Middle tallest vertical with subtle poise
            [
                ((0.05, -0.01,  0.02), 0.100, 0.092),
                ((0.06, -0.02,  0.38), 0.088, 0.082),
                ((0.07, -0.04,  0.78), 0.074, 0.069),
                ((0.07, -0.06,  1.12), 0.060, 0.055),
                ((0.08, -0.08,  1.38), 0.045, 0.040),
            ],
            # Ring splayed upward-left
            [
                ((-0.12, -0.02, -0.02), 0.094, 0.086),
                ((-0.18, -0.04,  0.32), 0.081, 0.075),
                ((-0.25, -0.07,  0.68), 0.069, 0.064),
                ((-0.30, -0.11,  0.98), 0.055, 0.050),
                ((-0.34, -0.14,  1.19), 0.041, 0.037),
            ],
            # Pinky splayed left
            [
                ((-0.26, -0.04, -0.08), 0.085, 0.078),
                ((-0.36, -0.07,  0.20), 0.073, 0.067),
                ((-0.46, -0.11,  0.46), 0.062, 0.057),
                ((-0.55, -0.15,  0.68), 0.050, 0.045),
                ((-0.61, -0.17,  0.84), 0.036, 0.033),
            ],
        ]

    for f_rings in fingers:
        bm_add_lofted_tube(bm, f_rings, n_sides=n_finger, smooth=smooth)

    # Subtle 3/4 sculptural angle facing camera (-Y -> +Z in glTF)
    rot_m = Euler((-0.05, 0.04, 0.20), 'XYZ').to_matrix().to_4x4()
    for v in bm.verts:
        v.co = rot_m @ v.co

    # Sleek tapered crystalline monolith collar facets hugging forearm (flush at base, zero protrusion)
    if include_crystal_cuff:
        cuff_angles = [0.25, 1.35, 2.55, 3.65, 4.95, 5.75]
        for idx, ang in enumerate(cuff_angles):
            r = 0.21 + (idx % 2) * 0.025
            cx, cy = math.cos(ang) * r, math.sin(ang) * r + 0.06
            h_top = -0.82 - (idx % 3) * 0.14
            pts = [(-0.06, -0.035), (0.06, -0.035), (0.035, 0.045), (-0.035, 0.045)]
            bm_add_prism(
                bm,
                pts,
                -1.60,
                h_top,
                bevel=0.008,
                top_scale=0.18,
                origin=(cx, cy, 0.0),
                rot_euler=(0.0, 0.0, ang + math.pi * 0.5),
                smooth=False,
            )

    return bm


# ---------------------------------------------------------------------------
# 1. loader_hand_monolith.glb (<= 18,000 tris)
# ---------------------------------------------------------------------------
def build_loader_hand_monolith(out_dir: Path):
    reset_scene()
    mat_hand = make_pbr_mat(
        "EmeraldObsidian",
        (0.02, 0.13, 0.08, 1.0),
        metallic=0.58,
        roughness=0.15,
        coat=0.72,
        coat_roughness=0.05,
        emission=(0.04, 0.72, 0.42, 1.0),
        emission_strength=0.14,
    )
    mat_ring = make_pbr_mat(
        "EmeraldSignalRing",
        (0.04, 0.22, 0.14, 1.0),
        metallic=0.90,
        roughness=0.12,
        emission=(0.06, 0.88, 0.50, 1.0),
        emission_strength=0.55,
    )

    # Smooth sculptural hand core + 1 level Subsurf
    bm_hand = build_sculptural_hand_bmesh(splayed=False, faceted=False, include_crystal_cuff=False)
    core = finalize_bmesh_object("MonolithCore", bm_hand, materials=[mat_hand], smooth=True)
    sub = core.modifiers.new("Subsurf", type='SUBSURF')
    sub.levels = 1
    sub.render_levels = 1
    bpy.context.view_layer.objects.active = core
    bpy.ops.object.modifier_apply(modifier=sub.name)

    # Sleek tapered crystalline wrist cuff plates hugged flush into MonolithCore
    bm_cuff = bmesh.new()
    for idx in range(7):
        ang = (idx / 7.0) * math.tau + 0.18
        r = 0.215 + (idx % 2) * 0.022
        cx, cy = math.cos(ang) * r, math.sin(ang) * r + 0.06
        h_top = -0.78 - (idx % 3) * 0.15
        pts = [(-0.065, -0.04), (0.065, -0.04), (0.035, 0.045), (-0.035, 0.045)]
        bm_add_prism(
            bm_cuff,
            pts,
            -1.60,
            h_top,
            bevel=0.009,
            top_scale=0.18,
            origin=(cx, cy, 0.0),
            rot_euler=(0.0, 0.0, ang + math.pi * 0.5),
            smooth=False,
        )
    cuff_obj = finalize_bmesh_object("TempCuff", bm_cuff, materials=[mat_hand], smooth=False)
    bpy.ops.object.select_all(action='DESELECT')
    core.select_set(True)
    cuff_obj.select_set(True)
    bpy.context.view_layer.objects.active = core
    bpy.ops.object.join()

    # Orbital Signal Rings (precision beveled segmented rings + 4 beacon brackets)
    ring_specs = [
        ("SignalRing_0", 1.54, 1.62, 0.032, (0.42, 0.0, 0.0)),
        ("SignalRing_1", 1.90, 1.97, 0.026, (-0.58, 0.65, 0.0)),
    ]
    for rname, r_in, r_out, half_h, rot in ring_specs:
        bm_r = bmesh.new()
        bm_add_ring(bm_r, (0, 0, 0), r_in, r_out, -half_h, half_h, segs=36, bevel=0.009)
        r_mid = 0.5 * (r_in + r_out)
        for k in range(4):
            a = k * (math.pi * 0.5) + 0.35
            bm_add_box(
                bm_r,
                center=(math.cos(a) * r_mid, math.sin(a) * r_mid, 0.0),
                size=(0.13, 0.075, half_h * 2.8),
                rot_euler=(0.0, 0.0, a),
                bevel=0.01,
            )
        finalize_bmesh_object(rname, bm_r, rotation=rot, materials=[mat_ring], smooth=False)

    export_glb(out_dir, "loader_hand_monolith.glb")


# ---------------------------------------------------------------------------
# 2. glass_shards.glb (<= 6,000 tris)
# ---------------------------------------------------------------------------
def build_glass_shards(out_dir: Path):
    reset_scene()
    rng = random.Random(2026)

    mat_focal = make_pbr_mat(
        "CrimsonFocalCore",
        (0.24, 0.04, 0.08, 1.0),
        metallic=0.25,
        roughness=0.26,
        coat=0.65,
        coat_roughness=0.08,
        emission=(0.35, 0.03, 0.09, 1.0),
        emission_strength=0.18,
    )
    mat_glass = make_pbr_mat(
        "RefractiveGlass",
        (0.95, 0.97, 1.0, 1.0),
        metallic=0.02,
        roughness=0.03,
        transmission=1.0,
        ior=1.52,
    )

    # Central faceted sculptural open-hand focal core
    bm_focal = build_sculptural_hand_bmesh(splayed=True, faceted=True, include_crystal_cuff=True)
    finalize_bmesh_object("CrimsonFocalSilhouette", bm_focal, materials=[mat_focal], smooth=False)

    # 3 Hero foreground thick beveled polygonal crystal slabs matching 02_stage2_crimson_refraction.webp
    # angled diagonally around the splayed palm without obscuring fingers
    hero_specs = [
        # (pos_blender, rot_euler, scale_r, thickness, sides)
        ((-1.25, -0.78, -0.48), (0.32, -0.45, 0.68), 0.72, 0.19, 5),
        (( 0.04, -0.92, -0.06), (0.24,  0.48, -0.52), 0.66, 0.16, 5),
        (( 1.24, -0.74,  0.22), (-0.26, 0.38, 0.72), 0.64, 0.18, 6),
    ]

    for i in range(18):
        bm_s = bmesh.new()
        if i < len(hero_specs):
            pos, rot, r_base, thick, sides = hero_specs[i]
        else:
            ang = ((i - 3) / 15.0) * math.tau + rng.uniform(-0.14, 0.14)
            rad = rng.uniform(1.55, 2.95)
            pos = (
                math.cos(ang) * rad,
                math.sin(ang) * rad * 0.52 - 0.12,
                rng.uniform(-1.30, 1.40),
            )
            rot = (rng.uniform(-1.2, 1.2), rng.uniform(-1.2, 1.2), rng.uniform(0.0, math.tau))
            r_base = rng.uniform(0.24, 0.45)
            thick = rng.uniform(0.08, 0.15)
            sides = rng.choice([4, 5, 6])

        # Build asymmetric faceted crystal polygon slab
        pts = []
        for s in range(sides):
            a = (s / sides) * math.tau + rng.uniform(-0.16, 0.16)
            rr = r_base * rng.uniform(0.70, 1.15)
            pts.append((math.cos(a) * rr, math.sin(a) * rr))
        pts.sort(key=lambda p: math.atan2(p[1], p[0]))

        bm_add_prism(
            bm_s,
            pts,
            -thick * 0.5,
            thick * 0.5,
            bevel=min(0.032, thick * 0.25),
            bevel_segs=1,
            top_scale=rng.uniform(0.72, 0.90),
            top_offset=(rng.uniform(-0.07, 0.07), rng.uniform(-0.07, 0.07)),
            smooth=False,
        )
        finalize_bmesh_object(f"GlassShard_{i:02d}", bm_s, location=pos, rotation=rot, materials=[mat_glass], smooth=False)

    export_glb(out_dir, "glass_shards.glb")


# ---------------------------------------------------------------------------
# 3. shatter_shards.glb (<= 12,000 tris)
# ---------------------------------------------------------------------------
def _clip_polygon_halfplane(poly, p0, n_vec):
    """Clip 2D convex polygon against (p - p0) . n_vec <= 0."""
    if not poly:
        return []
    out = []
    m = len(poly)
    for i in range(m):
        a = poly[i]
        b = poly[(i + 1) % m]
        da = (a[0] - p0[0]) * n_vec[0] + (a[1] - p0[1]) * n_vec[1]
        db = (b[0] - p0[0]) * n_vec[0] + (b[1] - p0[1]) * n_vec[1]
        if da <= 0.0:
            out.append(a)
            if db > 0.0:
                t = da / (da - db)
                out.append((a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])))
        elif db <= 0.0:
            t = da / (da - db)
            out.append((a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])))
    return out


def build_shatter_shards(out_dir: Path):
    reset_scene()
    rng = random.Random(9001)
    mat = make_pbr_mat(
        "ShatterCrystal",
        (0.86, 1.0, 0.94, 1.0),
        metallic=0.15,
        roughness=0.05,
        transmission=0.88,
        ior=1.50,
    )

    # 7x6 jittered seeds across a 16:9 vertical glass wall (glTF XY = Blender XZ)
    w_half, h_half = 2.72, 1.56
    seeds = []
    cols, rows = 7, 6
    for r in range(rows):
        for c in range(cols):
            gx = -w_half + ((c + 0.5) / cols) * (2.0 * w_half) + rng.uniform(-0.17, 0.17)
            gz = -h_half + ((r + 0.5) / rows) * (2.0 * h_half) + rng.uniform(-0.12, 0.12)
            # Subtle radial inward compression near center for dynamic fracture pattern
            dist = math.hypot(gx, gz)
            if dist > 0.1:
                pull = 1.0 - 0.08 * math.exp(-dist * 0.65)
                gx *= pull
                gz *= pull
            seeds.append((gx, gz))

    bbox = [(-w_half, -h_half), (w_half, -h_half), (w_half, h_half), (-w_half, h_half)]

    for i, si in enumerate(seeds):
        poly = list(bbox)
        for j, sj in enumerate(seeds):
            if i == j:
                continue
            mid = ((si[0] + sj[0]) * 0.5, (si[1] + sj[1]) * 0.5)
            n_vec = (sj[0] - si[0], sj[1] - si[1])
            poly = _clip_polygon_halfplane(poly, mid, n_vec)
            if len(poly) < 3:
                break

        if len(poly) < 3:
            poly = [(-0.2, -0.2), (0.2, -0.2), (0.2, 0.2), (-0.2, 0.2)]

        # Compute polygon centroid and recenter local geometry at (0, 0)
        cx = sum(p[0] for p in poly) / len(poly)
        cz = sum(p[1] for p in poly) / len(poly)
        shrink = 0.935
        local_pts = [((p[0] - cx) * shrink, (p[1] - cz) * shrink) for p in poly]

        thick = rng.uniform(0.045, 0.08)
        bm = bmesh.new()
        # Extrude along local Z, then rotate +90deg around X so slab faces glTF +Z (Blender -Y)
        bm_add_prism(
            bm,
            local_pts,
            -thick * 0.5,
            thick * 0.5,
            bevel=0.008,
            bevel_segs=1,
            top_scale=0.95,
            rot_euler=(math.pi * 0.5, 0.0, 0.0),
            smooth=False,
        )
        cy_jitter = rng.uniform(-0.06, 0.06)
        tilt = (rng.uniform(-0.06, 0.06), rng.uniform(-0.06, 0.06), rng.uniform(-0.06, 0.06))
        finalize_bmesh_object(
            f"ShatterPiece_{i:02d}",
            bm,
            location=(cx, cy_jitter, cz),
            rotation=tilt,
            materials=[mat],
            smooth=False,
        )

    export_glb(out_dir, "shatter_shards.glb")


# ---------------------------------------------------------------------------
# 4. portal_tunnel.glb (<= 10,000 tris)
# ---------------------------------------------------------------------------
def build_portal_tunnel(out_dir: Path):
    reset_scene()
    mat_rib = make_pbr_mat(
        "PortalPrism",
        (0.03, 0.11, 0.09, 1.0),
        metallic=0.88,
        roughness=0.14,
        emission=(0.04, 0.65, 0.38, 1.0),
        emission_strength=0.22,
    )
    mat_glow = make_pbr_mat(
        "PortalRailGlow",
        (0.06, 0.38, 0.26, 1.0),
        metallic=0.45,
        roughness=0.12,
        emission=(0.06, 0.88, 0.50, 1.0),
        emission_strength=0.95,
    )

    # 14 beveled octagonal prism ribs receding along glTF -Z (Blender +Y)
    n_ribs = 14
    rib_spacing = 1.6
    twist_step = 0.15

    for i in range(n_ribs):
        by = i * rib_spacing  # -> glTF gz = -by = -i * 1.6
        r_out = 2.45 - i * 0.045
        r_in = r_out - 0.30
        bm = bmesh.new()
        # Ring built in XZ plane (normal along Y) so rotation around Y = glTF Z roll
        bm_add_ring(
            bm,
            center=(0.0, 0.0, 0.0),
            r_in=r_in,
            r_out=r_out,
            z0=-0.12,
            z1=0.12,
            segs=8,
            bevel=0.028,
            rot_euler=(math.pi * 0.5, 0.0, 0.0),
            phase=math.pi / 8.0,
        )
        # 4 inner prism guide fins seated cleanly inside the octagonal aperture
        for k in range(4):
            a = k * (math.pi * 0.5)
            r_fin = r_in - 0.07
            bm_add_box(
                bm,
                center=(math.cos(a) * r_fin, 0.0, math.sin(a) * r_fin),
                size=(0.14, 0.22, 0.07),
                rot_euler=(0.0, -a, 0.0),
                bevel=0.01,
            )
        finalize_bmesh_object(
            f"PortalRib_{i:02d}",
            bm,
            location=(0.0, by, 0.0),
            rotation=(0.0, i * twist_step, 0.0),
            materials=[mat_rib],
            smooth=False,
        )

    # 8 Longitudinal helical prism guide rails receding in glTF -Z (Blender +Y)
    total_len = (n_ribs - 1) * rib_spacing + 0.8
    steps = n_ribs
    for k in range(8):
        bm_rail = bmesh.new()
        base_ang = (k / 8.0) * math.tau + (math.pi / 8.0)
        spine = []
        for s in range(steps + 1):
            t = s / steps
            by = -0.3 + t * total_len
            idx_f = by / rib_spacing
            ang = base_ang - idx_f * twist_step
            r_rail = 2.28 - idx_f * 0.045
            spine.append(((math.cos(ang) * r_rail, by, math.sin(ang) * r_rail), 0.042, 0.042))
        bm_add_lofted_tube(
            bm_rail,
            spine,
            n_sides=6,
            smooth=False,
            ref_normal=Vector((0.0, 0.0, 1.0)),
        )
        finalize_bmesh_object(
            f"PortalRail_{k:02d}",
            bm_rail,
            materials=[mat_glow if k % 2 == 0 else mat_rib],
            smooth=False,
        )

    export_glb(out_dir, "portal_tunnel.glb")


# ---------------------------------------------------------------------------
# 5. citadel_island.glb (<= 45,000 tris)
# ---------------------------------------------------------------------------
def _make_landmark_palette(name: str, accent_rgb):
    """8-swatch architectural PBR palette for each Citadel pavilion."""
    swatches = [
        {"base": (0.91, 0.92, 0.90), "roughness": 0.58, "metallic": 0.02, "emit": (0.0, 0.0, 0.0)},  # 0: White limestone
        {"base": (0.76, 0.79, 0.78), "roughness": 0.68, "metallic": 0.04, "emit": (0.0, 0.0, 0.0)},  # 1: Travertine step/deck
        {"base": (0.11, 0.14, 0.14), "roughness": 0.28, "metallic": 0.82, "emit": (0.0, 0.0, 0.0)},  # 2: Dark anodized bronze
        {"base": (0.16, 0.34, 0.38), "roughness": 0.08, "metallic": 0.25, "emit": (0.04, 0.16, 0.18)},  # 3: Tinted glass
        {"base": accent_rgb,         "roughness": 0.16, "metallic": 0.18, "emit": accent_rgb},        # 4: Primary project glow
        {"base": (0.94, 0.96, 0.95), "roughness": 0.22, "metallic": 0.65, "emit": (0.0, 0.0, 0.0)},  # 5: Brushed aluminum
        {"base": (0.20, 0.48, 0.24), "roughness": 0.78, "metallic": 0.00, "emit": (0.0, 0.0, 0.0)},  # 6: Planter foliage
        {"base": (0.48, 0.36, 0.24), "roughness": 0.74, "metallic": 0.00, "emit": (0.0, 0.0, 0.0)},  # 7: Warm timber accent
    ]
    return make_swatch_palette_mat(f"Mat_{name}", swatches)


def _build_pavilion_vinyldeck(bm):
    # 0=limestone, 1=travertine, 2=bronze, 3=glass, 4=emerald glow, 5=aluminum
    # Stepped circular acoustic plaza deck
    bm_add_cylinder(bm, (0, 0, 0.04), 0.92, 0.88, 0.08, segs=18, mat_idx=1, bevel=0.01)
    bm_add_cylinder(bm, (0, 0, 0.11), 0.78, 0.76, 0.07, segs=18, mat_idx=0, bevel=0.01)
    # Acoustic glass backing crescent wall
    bm_add_ring(bm, (0, 0, 0), 0.62, 0.70, 0.14, 0.56, segs=12, mat_idx=3, start_angle=0.4, arc=math.pi * 1.15)
    # Swept architectural crescent roof canopy + support columns
    for a in (0.65, 1.55, 2.50, 3.40):
        bm_add_cylinder(bm, (math.cos(a) * 0.66, math.sin(a) * 0.66, 0.42), 0.035, 0.03, 0.56, segs=8, mat_idx=5)
    bm_add_ring(bm, (0, 0, 0), 0.26, 0.84, 0.68, 0.76, segs=14, mat_idx=0, bevel=0.012, start_angle=0.25, arc=math.pi * 1.35, rot_euler=(0.14, -0.08, 0.0))
    # Hero Turntable Platter + glowing emerald vinyl groove rings + cantilevered tonearm
    bm_add_cylinder(bm, (-0.06, -0.04, 0.22), 0.46, 0.46, 0.12, segs=24, mat_idx=2, bevel=0.015)
    bm_add_ring(bm, (-0.06, -0.04, 0.0), 0.34, 0.42, 0.27, 0.30, segs=24, mat_idx=4)
    bm_add_ring(bm, (-0.06, -0.04, 0.0), 0.14, 0.21, 0.27, 0.30, segs=20, mat_idx=4)
    bm_add_cylinder(bm, (-0.06, -0.04, 0.35), 0.055, 0.035, 0.16, segs=10, mat_idx=5)
    # Tonearm pivot tower + cantilevered tonearm boom
    bm_add_cylinder(bm, (0.44, 0.36, 0.30), 0.09, 0.075, 0.34, segs=10, mat_idx=2, bevel=0.01)
    bm_add_box(bm, (0.20, 0.14, 0.46), (0.62, 0.055, 0.045), rot_euler=(0.0, 0.12, 0.74), mat_idx=5, bevel=0.008)
    bm_add_box(bm, (0.01, -0.04, 0.39), (0.11, 0.08, 0.05), rot_euler=(0.0, 0.0, 0.74), mat_idx=4, bevel=0.006)


def _build_pavilion_cadence(bm):
    # Stepped chamfered rectangular keyboard studio deck
    bm_add_box(bm, (0, 0, 0.05), (1.42, 1.18, 0.10), mat_idx=1, bevel=0.025)
    bm_add_box(bm, (0, 0, 0.14), (1.22, 0.98, 0.08), mat_idx=0, bevel=0.02)
    # 3x3 Tactile mechanical keycap switch observatory array (glowing cyan shafts + sculpted keycaps)
    for row in range(3):
        for col in range(3):
            kx = (col - 1) * 0.30
            ky = (row - 1) * 0.26 - 0.04
            h_var = 0.04 if (row + col) % 2 == 0 else 0.09
            # Glowing switch base collar
            bm_add_box(bm, (kx, ky, 0.22), (0.21, 0.20, 0.08), mat_idx=4, bevel=0.008)
            # Sculpted tapered mechanical keycap
            pts = [(-0.105, -0.10), (0.105, -0.10), (0.105, 0.10), (-0.105, 0.10)]
            bm_add_prism(
                bm,
                pts,
                0.24 + h_var * 0.3,
                0.38 + h_var,
                mat_idx=2 if (row == 1 and col == 1) else 0,
                bevel=0.012,
                top_scale=0.68,
                origin=(kx, ky, 0.0),
                rot_euler=(0.08, 0.0, 0.0),
            )
    # Sweeping gull-wing studio roof canopy & glass curtain wall along back
    bm_add_box(bm, (0, 0.42, 0.50), (1.16, 0.06, 0.66), mat_idx=3)
    bm_add_box(bm, (-0.34, 0.08, 0.84), (0.68, 0.92, 0.07), rot_euler=(0.0, -0.22, 0.0), mat_idx=0, bevel=0.015)
    bm_add_box(bm, ( 0.34, 0.08, 0.84), (0.68, 0.92, 0.07), rot_euler=(0.0,  0.22, 0.0), mat_idx=0, bevel=0.015)
    bm_add_box(bm, (0.0, 0.08, 0.92), (0.18, 0.94, 0.05), mat_idx=4, bevel=0.008)


def _build_pavilion_kinema(bm):
    # Grand upper acropolis screening plaza + curved amphitheater colonnade
    bm_add_cylinder(bm, (0, 0, 0.06), 1.05, 0.98, 0.12, segs=20, mat_idx=1, bevel=0.015)
    bm_add_cylinder(bm, (0, 0, 0.16), 0.88, 0.85, 0.08, segs=20, mat_idx=0, bevel=0.01)
    # Curved crescent architectural theater shell (opening toward front -Y)
    bm_add_ring(bm, (0, 0, 0), 0.68, 0.84, 0.20, 0.72, segs=16, mat_idx=0, bevel=0.015, start_angle=-0.25, arc=math.pi * 1.25)
    bm_add_ring(bm, (0, 0, 0), 0.64, 0.72, 0.22, 0.68, segs=16, mat_idx=3, start_angle=-0.20, arc=math.pi * 1.15)
    # Cantilevered curved cinema halo roof
    bm_add_ring(bm, (0, 0, 0), 0.42, 0.92, 0.74, 0.82, segs=16, mat_idx=0, bevel=0.014, start_angle=-0.35, arc=math.pi * 1.40, rot_euler=(-0.12, 0.0, 0.0))
    # Hero Celestial Amber Globe + tilted orbital astrolabe rings
    bm_add_cylinder(bm, (0, -0.05, 0.28), 0.28, 0.18, 0.18, segs=12, mat_idx=2, bevel=0.01)
    bm_add_icosphere(bm, (0, -0.05, 0.68), radius=0.33, subdiv=2, mat_idx=4, smooth=False)
    bm_add_ring(bm, (0, -0.05, 0.68), 0.40, 0.46, -0.025, 0.025, segs=24, mat_idx=2, bevel=0.008, rot_euler=(0.55, 0.25, 0.0))
    bm_add_ring(bm, (0, -0.05, 0.68), 0.48, 0.53, -0.02, 0.02, segs=24, mat_idx=5, bevel=0.006, rot_euler=(-0.48, -0.45, 0.0))


def _build_pavilion_sketchsql(bm):
    # Stepped orthogonal terrace base
    bm_add_box(bm, (0, 0, 0.05), (1.36, 1.22, 0.10), mat_idx=1, bevel=0.02)
    bm_add_box(bm, (0, 0, 0.13), (1.18, 1.04, 0.06), mat_idx=0, bevel=0.015)
    # Twin interlocking cantilevered Schema Foundry towers (left taller, right stepped)
    bm_add_box(bm, (-0.28,  0.14, 0.56), (0.50, 0.52, 0.82), mat_idx=0, bevel=0.018)
    bm_add_box(bm, (-0.28,  0.14, 0.58), (0.42, 0.56, 0.54), mat_idx=3)
    bm_add_box(bm, ( 0.30, -0.10, 0.42), (0.48, 0.48, 0.54), mat_idx=0, bevel=0.018)
    bm_add_box(bm, ( 0.30, -0.10, 0.44), (0.52, 0.40, 0.34), mat_idx=3)
    # Cantilevered glass bridge & violet schema conduit pipes linking the nodes
    bm_add_box(bm, (0.02, 0.02, 0.52), (0.64, 0.22, 0.18), mat_idx=3, bevel=0.01)
    bm_add_box(bm, (0.02, 0.02, 0.64), (0.72, 0.07, 0.06), mat_idx=4, bevel=0.008)
    bm_add_box(bm, (-0.28, 0.14, 1.02), (0.56, 0.56, 0.06), mat_idx=2, bevel=0.01)
    bm_add_box(bm, (-0.28, 0.14, 1.12), (0.28, 0.28, 0.14), mat_idx=4, bevel=0.01)
    bm_add_box(bm, ( 0.30, -0.10, 0.74), (0.54, 0.54, 0.06), mat_idx=2, bevel=0.01)
    bm_add_box(bm, ( 0.30, -0.10, 0.84), (0.24, 0.24, 0.12), mat_idx=4, bevel=0.01)


def _build_pavilion_voxa(bm):
    # Elliptical stepped acoustic courtyard
    bm_add_cylinder(bm, (0, 0, 0.05), 0.94, 0.88, 0.10, segs=18, mat_idx=1, bevel=0.015)
    bm_add_cylinder(bm, (0, 0, 0.13), 0.78, 0.75, 0.06, segs=18, mat_idx=0, bevel=0.01)
    # 10 Rhythmic vertical waveform colonnade louvers arcing around the perimeter
    for k in range(10):
        a = (k / 10.0) * math.tau
        h_fin = 0.44 + 0.24 * math.sin(k * 1.25)
        bm_add_box(
            bm,
            center=(math.cos(a) * 0.62, math.sin(a) * 0.62, 0.16 + h_fin * 0.5),
            size=(0.07, 0.16, h_fin),
            rot_euler=(0.0, 0.0, a),
            mat_idx=0 if k % 2 == 0 else 5,
            bevel=0.01,
        )
    # Central Resonance Voice Spire + 4 glowing magenta acoustic halo rings
    bm_add_cylinder(bm, (0, 0, 0.58), 0.22, 0.12, 0.86, segs=12, mat_idx=3, bevel=0.01)
    for z_ring, r_ring in [(0.34, 0.34), (0.54, 0.30), (0.74, 0.25), (0.94, 0.19)]:
        bm_add_ring(bm, (0, 0, 0), r_ring - 0.045, r_ring, z_ring - 0.025, z_ring + 0.025, segs=18, mat_idx=4, bevel=0.006)
    bm_add_icosphere(bm, (0, 0, 1.10), radius=0.12, subdiv=1, mat_idx=4)


def _build_pavilion_unilens(bm):
    # Harborfront stepped limestone portico facing south (-Y)
    bm_add_box(bm, (0, 0, 0.05), (1.32, 1.12, 0.10), mat_idx=1, bevel=0.02)
    bm_add_box(bm, (0, 0.06, 0.14), (1.14, 0.92, 0.08), mat_idx=0, bevel=0.015)
    # Twin angled prismatic glass skylight wings
    bm_add_box(bm, (-0.36, 0.18, 0.40), (0.44, 0.64, 0.44), rot_euler=(0.0, 0.0, 0.18), mat_idx=3, bevel=0.012)
    bm_add_box(bm, ( 0.36, 0.18, 0.40), (0.44, 0.64, 0.44), rot_euler=(0.0, 0.0, -0.18), mat_idx=3, bevel=0.012)
    bm_add_box(bm, (-0.36, 0.18, 0.64), (0.50, 0.70, 0.06), rot_euler=(0.0, 0.22, 0.18), mat_idx=0, bevel=0.01)
    bm_add_box(bm, ( 0.36, 0.18, 0.64), (0.50, 0.70, 0.06), rot_euler=(0.0, -0.22, -0.18), mat_idx=0, bevel=0.01)
    # Central Horizon Compass Astrolabe Monument glowing teal (#14B8A6)
    bm_add_cylinder(bm, (0, -0.12, 0.28), 0.20, 0.14, 0.24, segs=12, mat_idx=2, bevel=0.01)
    bm_add_ring(bm, (0, -0.12, 0.64), 0.30, 0.36, -0.028, 0.028, segs=22, mat_idx=4, bevel=0.008, rot_euler=(math.pi * 0.5, 0.0, 0.28))
    bm_add_ring(bm, (0, -0.12, 0.64), 0.22, 0.27, -0.02, 0.02, segs=18, mat_idx=5, bevel=0.006, rot_euler=(0.45, 0.62, 0.0))
    bm_add_icosphere(bm, (0, -0.12, 0.64), radius=0.11, subdiv=1, mat_idx=4)


def build_citadel_island(out_dir: Path):
    reset_scene()

    # Palette for CitadelIslandBase (8 swatches)
    island_swatches = [
        {"base": (0.89, 0.90, 0.87), "roughness": 0.62, "metallic": 0.02, "emit": (0.0, 0.0, 0.0)},  # 0: Limestone terrace
        {"base": (0.64, 0.67, 0.65), "roughness": 0.78, "metallic": 0.02, "emit": (0.0, 0.0, 0.0)},  # 1: Cliff rock / slate
        {"base": (0.86, 0.80, 0.64), "roughness": 0.82, "metallic": 0.00, "emit": (0.0, 0.0, 0.0)},  # 2: Coastal beach sand
        {"base": (0.24, 0.52, 0.26), "roughness": 0.80, "metallic": 0.00, "emit": (0.0, 0.0, 0.0)},  # 3: Parkland grass / emerald tree
        {"base": (0.14, 0.38, 0.20), "roughness": 0.82, "metallic": 0.00, "emit": (0.0, 0.0, 0.0)},  # 4: Deep olive foliage
        {"base": (0.06, 0.88, 0.50), "roughness": 0.14, "metallic": 0.15, "emit": (0.06, 0.88, 0.50)}, # 5: Glowing emerald channel
        {"base": (0.12, 0.52, 0.56), "roughness": 0.18, "metallic": 0.10, "emit": (0.02, 0.16, 0.18)}, # 6: Lagoon turquoise water
        {"base": (0.48, 0.34, 0.20), "roughness": 0.74, "metallic": 0.00, "emit": (0.0, 0.0, 0.0)},  # 7: Dock timber & trunks
    ]
    mat_island = make_swatch_palette_mat("CitadelIslandMat", island_swatches)

    # Palette for CitadelCommandSpire (8 swatches)
    spire_swatches = [
        {"base": (0.93, 0.94, 0.92), "roughness": 0.50, "metallic": 0.04, "emit": (0.0, 0.0, 0.0)},   # 0: Dome white stone
        {"base": (0.76, 0.79, 0.78), "roughness": 0.62, "metallic": 0.05, "emit": (0.0, 0.0, 0.0)},   # 1: Stepped ring stone
        {"base": (0.10, 0.14, 0.14), "roughness": 0.24, "metallic": 0.85, "emit": (0.0, 0.0, 0.0)},   # 2: Dark spire mullions
        {"base": (0.08, 0.56, 0.40), "roughness": 0.10, "metallic": 0.20, "emit": (0.05, 0.58, 0.36)}, # 3: Emerald spire glass
        {"base": (0.08, 0.92, 0.54), "roughness": 0.12, "metallic": 0.15, "emit": (0.08, 0.92, 0.54)}, # 4: Bright emerald halo
        {"base": (0.92, 0.95, 0.94), "roughness": 0.20, "metallic": 0.75, "emit": (0.0, 0.0, 0.0)},   # 5: Chrome crown ribs
        {"base": (0.14, 0.42, 0.36), "roughness": 0.16, "metallic": 0.30, "emit": (0.02, 0.20, 0.16)}, # 6: Recessed dome glass
        {"base": (0.85, 0.88, 0.86), "roughness": 0.40, "metallic": 0.10, "emit": (0.0, 0.0, 0.0)},   # 7: Plaza trim
    ]
    mat_spire = make_swatch_palette_mat("CommandSpireMat", spire_swatches)

    # -----------------------------------------------------------------------
    # A. CitadelIslandBase (Terraced Octagonal Island + Channels + Docks + Trees)
    # -----------------------------------------------------------------------
    bm_base = bmesh.new()

    # 1. Scalloped octagonal cliff understructure + shallow turquoise lagoon shelf
    bm_add_cylinder(bm_base, (0, 0, -0.95), 2.5, 4.4, 0.95, segs=8, mat_idx=1, phase=math.pi / 8.0)
    bm_add_cylinder(bm_base, (0, 0, -0.25), 4.4, 5.55, 0.52, segs=16, mat_idx=1, bevel=0.06, phase=math.pi / 16.0)
    # Shallow coastal reef/water ring shelf
    bm_add_ring(bm_base, (0, 0, 0), 4.95, 5.95, -0.06, 0.02, segs=24, mat_idx=6)

    # Lobed octagonal headland promontories + sandy beach coves between lobes
    for k in range(8):
        ang = (k / 8.0) * math.tau
        lx, ly = math.cos(ang) * 4.55, math.sin(ang) * 4.55
        bm_add_cylinder(bm_base, (lx, ly, 0.10), 1.38, 1.32, 0.32, segs=8, mat_idx=0, bevel=0.03, phase=ang)
        # Sandy cove between lobes
        cang = ang + math.pi / 8.0
        cx, cy = math.cos(cang) * 4.75, math.sin(cang) * 4.75
        bm_add_cylinder(bm_base, (cx, cy, 0.02), 1.15, 1.05, 0.10, segs=10, mat_idx=2, bevel=0.02)

    # 2. Main island grass terrace deck + outer limestone promenade curb
    bm_add_cylinder(bm_base, (0, 0, 0.14), 5.25, 5.15, 0.24, segs=16, mat_idx=0, bevel=0.03)
    bm_add_cylinder(bm_base, (0, 0, 0.26), 4.82, 4.80, 0.06, segs=24, mat_idx=3)

    # 3. Outer Glowing Emerald Ring Canal + Inner Glowing Emerald Plaza Ring
    bm_add_ring(bm_base, (0, 0, 0), 3.88, 4.10, 0.27, 0.305, segs=32, mat_idx=5)
    bm_add_ring(bm_base, (0, 0, 0), 1.96, 2.16, 0.45, 0.50, segs=32, mat_idx=5)

    # 4. Elevated Circular Ring Boulevard Walkways (r=4.34..4.68, z=0.40) + 16 slim piers
    bm_add_ring(bm_base, (0, 0, 0), 4.32, 4.68, 0.36, 0.43, segs=32, mat_idx=0, bevel=0.015)
    for k in range(16):
        a = (k / 16.0) * math.tau
        bm_add_cylinder(bm_base, (math.cos(a) * 4.50, math.sin(a) * 4.50, 0.31), 0.08, 0.07, 0.16, segs=6, mat_idx=0)

    # 5. Concentric Central Stone Amphitheater Plaza (steps up toward Command Spire)
    bm_add_cylinder(bm_base, (0, 0, 0.36), 2.42, 2.34, 0.20, segs=24, mat_idx=0, bevel=0.02)
    bm_add_cylinder(bm_base, (0, 0, 0.52), 1.92, 1.86, 0.18, segs=24, mat_idx=0, bevel=0.02)
    bm_add_cylinder(bm_base, (0, 0, 0.66), 1.50, 1.44, 0.16, segs=24, mat_idx=1, bevel=0.02)

    # 6. Exact Landmark Plinth Pads & Radial Stone Walkways from Center
    landmarks = [
        ("landmark_vinyldeck", (-3.2, -1.8, 0.4), (0.06, 0.88, 0.50)),
        ("landmark_cadence",   ( 3.0, -1.6, 0.5), (0.22, 0.74, 0.97)),
        ("landmark_kinema",    ( 0.0,  2.8, 1.2), (0.96, 0.62, 0.04)),
        ("landmark_sketchsql", (-2.8,  1.6, 0.6), (0.66, 0.33, 0.97)),
        ("landmark_voxa",      ( 2.9,  1.5, 0.6), (0.93, 0.28, 0.60)),
        ("landmark_unilens",   ( 0.2, -3.2, 0.3), (0.08, 0.72, 0.65)),
    ]
    for name, (lx, ly, lz), _ in landmarks:
        # Radial stone walkway + inlaid glowing emerald conduit line
        dist = math.hypot(lx, ly)
        ang = math.atan2(ly, lx)
        mid_r = dist * 0.52
        bm_add_box(
            bm_base,
            center=(math.cos(ang) * mid_r, math.sin(ang) * mid_r, 0.30),
            size=(dist - 0.8, 0.48, 0.14),
            rot_euler=(0.0, 0.0, ang),
            mat_idx=0,
            bevel=0.015,
        )
        bm_add_box(
            bm_base,
            center=(math.cos(ang) * mid_r, math.sin(ang) * mid_r, 0.375),
            size=(dist - 1.1, 0.08, 0.02),
            rot_euler=(0.0, 0.0, ang),
            mat_idx=5,
        )

        # Stepped masonry pedestal whose top surface sits EXACTLY at lz!
        plinth_r = 1.18 if name == "landmark_kinema" else 1.02
        h_plinth = max(0.22, lz - 0.10)
        if name == "landmark_kinema":
            # Grand two-tier stepped acropolis terrace under Kinema
            bm_add_cylinder(bm_base, (lx, ly, 0.45), plinth_r + 0.34, plinth_r + 0.24, 0.44, segs=12, mat_idx=0, bevel=0.025)
            bm_add_cylinder(bm_base, (lx, ly, 0.92), plinth_r + 0.14, plinth_r, 0.56, segs=12, mat_idx=1, bevel=0.025)
            bm_add_ring(bm_base, (lx, ly, 0.0), plinth_r + 0.18, plinth_r + 0.25, 0.65, 0.68, segs=16, mat_idx=5)
        else:
            bm_add_cylinder(
                bm_base,
                center=(lx, ly, lz - h_plinth * 0.5),
                r_bot=plinth_r + 0.18,
                r_top=plinth_r,
                height=h_plinth,
                segs=10,
                mat_idx=1,
                bevel=0.025,
            )
        # Glowing emerald trim ring around plinth edge
        bm_add_ring(
            bm_base,
            center=(lx, ly, 0.0),
            r_in=plinth_r - 0.08,
            r_out=plinth_r + 0.01,
            z0=lz - 0.035,
            z1=lz - 0.002,
            segs=16,
            mat_idx=5,
        )
        # Grand acropolis stepped staircase leading up to Kinema (lz=1.2)
        if name == "landmark_kinema":
            for st in range(6):
                sz = 0.48 + st * 0.12
                sy = 1.44 + st * 0.16
                bm_add_box(bm_base, (0.0, sy, sz * 0.5), (0.86 - st * 0.04, 0.24, sz), mat_idx=0, bevel=0.01)

    # 7. Coastal Wooden Docks & Stylized Boats around island shoreline coves
    dock_angles = [-1.52, -0.78, 0.0, 0.82, 2.35, 3.12]
    for idx, dang in enumerate(dock_angles):
        dx = math.cos(dang) * 5.65
        dy = math.sin(dang) * 5.65
        bm_add_box(bm_base, (dx, dy, 0.08), (1.35, 0.38, 0.06), rot_euler=(0, 0, dang), mat_idx=7, bevel=0.008)
        # Mooring pilings
        for side in (-0.16, 0.16):
            px = math.cos(dang) * 6.18 - math.sin(dang) * side
            py = math.sin(dang) * 6.18 + math.cos(dang) * side
            bm_add_cylinder(bm_base, (px, py, 0.11), 0.035, 0.03, 0.22, segs=6, mat_idx=7)
        # Tiny stylized white/timber boat moored beside every other dock (clear of pier edges)
        if idx % 2 == 0:
            bx = math.cos(dang) * 6.12 - math.sin(dang) * 0.62
            by = math.sin(dang) * 6.12 + math.cos(dang) * 0.62
            pts_boat = [(-0.24, 0.0), (-0.09, -0.085), (0.13, -0.075), (0.26, 0.0), (0.13, 0.075), (-0.09, 0.085)]
            bm_add_prism(bm_base, pts_boat, 0.02, 0.11, mat_idx=0, bevel=0.008, top_scale=1.12, origin=(bx, by, 0.0), rot_euler=(0, 0, dang + 0.25))

    # 8. Stylized Architectural Trees (along garden sectors & ring promenade, avoiding walkways/landmarks)
    tree_rng = random.Random(404)
    placed_trees = []
    for attempt in range(180):
        if len(placed_trees) >= 38:
            break
        ang = (attempt / 180.0) * math.tau * 3.0 + tree_rng.uniform(-0.1, 0.1)
        rad = tree_rng.uniform(2.55, 4.25)
        tx, ty = math.cos(ang) * rad, math.sin(ang) * rad
        # Keep clear of all 6 landmark plinths & central plaza
        too_close = False
        for _, (lx, ly, _), _ in landmarks:
            if math.hypot(tx - lx, ty - ly) < 1.32:
                too_close = True
                break
        if too_close:
            continue
        # Keep clear of outer emerald canal ring (3.85..4.15)
        if 3.78 <= rad <= 4.18:
            continue
        # Keep clear of radial walkways
        for _, (lx, ly, _), _ in landmarks:
            lang = math.atan2(ly, lx)
            d_ang = abs((ang - lang + math.pi) % math.tau - math.pi)
            if d_ang * rad < 0.46:
                too_close = True
                break
        if too_close:
            continue
        if any(math.hypot(tx - px, ty - py) < 0.48 for px, py in placed_trees):
            continue
        placed_trees.append((tx, ty))

        scale_t = tree_rng.uniform(0.78, 1.25)
        z_ground = 0.28
        bm_add_cylinder(bm_base, (tx, ty, z_ground + 0.11 * scale_t), 0.04 * scale_t, 0.025 * scale_t, 0.24 * scale_t, segs=5, mat_idx=7)
        fol_mat = 3 if len(placed_trees) % 2 == 0 else 4
        bm_add_icosphere(bm_base, (tx, ty, z_ground + 0.28 * scale_t), radius=0.17 * scale_t, subdiv=1, mat_idx=fol_mat, scale=(1.0, 1.0, 1.15))
        bm_add_icosphere(bm_base, (tx + 0.06 * scale_t, ty - 0.04 * scale_t, z_ground + 0.36 * scale_t), radius=0.11 * scale_t, subdiv=1, mat_idx=3 if fol_mat == 4 else 4)

    finalize_bmesh_object("CitadelIslandBase", bm_base, materials=[mat_island], smooth=False, num_swatches=8)

    # -----------------------------------------------------------------------
    # B. CitadelCommandSpire (Central Tiered Ribbed Dome + Emerald Glass Spire)
    # -----------------------------------------------------------------------
    bm_spire = bmesh.new()
    # Stepped base collar + glowing emerald glass vaulted atrium bays
    bm_add_cylinder(bm_spire, (0, 0, 0.78), 1.44, 1.38, 0.14, segs=24, mat_idx=1, bevel=0.015)
    bm_add_cylinder(bm_spire, (0, 0, 1.05), 1.28, 1.10, 0.42, segs=16, mat_idx=6)

    # Tiered sculpted limestone lotus dome shell (lofted smooth radial contour)
    dome_profile = [
        (0.84, 1.35),
        (1.06, 1.26),
        (1.32, 1.06),
        (1.58, 0.82),
        (1.82, 0.58),
        (2.02, 0.48),
    ]
    dome_rings = []
    for dz, dr in dome_profile:
        ring = []
        for s in range(24):
            a = (s / 24.0) * math.tau
            rib_bump = 0.04 * math.cos(a * 8.0)
            ring.append(bm_spire.verts.new((math.cos(a) * (dr + rib_bump), math.sin(a) * (dr + rib_bump), dz)))
        dome_rings.append(ring)
    dome_faces = []
    for i in range(len(dome_rings) - 1):
        r0, r1 = dome_rings[i], dome_rings[i + 1]
        for s in range(24):
            sn = (s + 1) % 24
            f = bm_spire.faces.new([r0[s], r0[sn], r1[sn], r1[s]])
            f.material_index = 0
            dome_faces.append(f)
    dome_faces.append(bm_spire.faces.new(dome_rings[-1]))
    dome_faces[-1].material_index = 1
    bmesh.ops.recalc_face_normals(bm_spire, faces=dome_faces)

    # 8 Sweeping curved exterior lotus buttress ribs hugging the dome contour cleanly
    for k in range(8):
        a = (k / 8.0) * math.tau
        rib_spine = [
            ((math.cos(a) * 1.40, math.sin(a) * 1.40, 0.80), 0.095, 0.065),
            ((math.cos(a) * 1.30, math.sin(a) * 1.30, 1.08), 0.085, 0.060),
            ((math.cos(a) * 1.08, math.sin(a) * 1.08, 1.36), 0.072, 0.052),
            ((math.cos(a) * 0.82, math.sin(a) * 0.82, 1.64), 0.060, 0.044),
            ((math.cos(a) * 0.54, math.sin(a) * 0.54, 1.98), 0.048, 0.036),
        ]
        bm_add_lofted_tube(
            bm_spire,
            rib_spine,
            n_sides=6,
            mat_idx=0,
            smooth=False,
            ref_normal=Vector((math.cos(a), math.sin(a), 0.0)),
        )
        # Glowing emerald atrium archway strip between ribs at dome base
        a_mid = a + math.pi / 8.0
        bm_add_box(
            bm_spire,
            center=(math.cos(a_mid) * 1.24, math.sin(a_mid) * 1.24, 0.98),
            size=(0.12, 0.34, 0.24),
            rot_euler=(0.0, 0.0, a_mid),
            mat_idx=4,
            bevel=0.01,
        )

    # Glowing emerald dome crown ring + white balcony lip
    bm_add_ring(bm_spire, (0, 0, 0), 0.44, 0.64, 2.00, 2.14, segs=24, mat_idx=4, bevel=0.012)
    bm_add_ring(bm_spire, (0, 0, 0), 0.46, 0.68, 2.14, 2.21, segs=24, mat_idx=0, bevel=0.01)

    # Tall Glowing Emerald Glass Spire Tower (z=2.21 .. 4.95)
    bm_add_cylinder(bm_spire, (0, 0, 3.58), 0.43, 0.35, 2.74, segs=16, mat_idx=3)
    # Slim vertical structural mullions
    for k in range(8):
        a = (k / 8.0) * math.tau
        bm_add_box(
            bm_spire,
            center=(math.cos(a) * 0.40, math.sin(a) * 0.40, 3.58),
            size=(0.025, 0.025, 2.74),
            rot_euler=(0.0, 0.0, a),
            mat_idx=2,
        )
    # 7 Stacked glowing emerald collars with crisp white cantilevered balcony halos
    for i in range(7):
        t = i / 6.0
        zh = 2.42 + t * 2.34
        rh = 0.47 - t * 0.08
        bm_add_ring(bm_spire, (0, 0, 0), rh - 0.04, rh + 0.05, zh - 0.03, zh + 0.015, segs=16, mat_idx=4, bevel=0.006)
        bm_add_ring(bm_spire, (0, 0, 0), rh - 0.02, rh + 0.09, zh + 0.015, zh + 0.048, segs=16, mat_idx=0, bevel=0.008)

    # Crown observatory ring & glowing emerald beacon
    bm_add_ring(bm_spire, (0, 0, 0), 0.35, 0.56, 4.90, 5.04, segs=16, mat_idx=0, bevel=0.014)
    bm_add_cylinder(bm_spire, (0, 0, 5.16), 0.25, 0.16, 0.26, segs=12, mat_idx=4, bevel=0.01)

    finalize_bmesh_object("CitadelCommandSpire", bm_spire, materials=[mat_spire], smooth=False, num_swatches=8)

    # -----------------------------------------------------------------------
    # C. 6 Distinct Joined-Mesh Project Landmarks (Exact Coordinates & IDs)
    # -----------------------------------------------------------------------
    builders = {
        "landmark_vinyldeck": _build_pavilion_vinyldeck,
        "landmark_cadence": _build_pavilion_cadence,
        "landmark_kinema": _build_pavilion_kinema,
        "landmark_sketchsql": _build_pavilion_sketchsql,
        "landmark_voxa": _build_pavilion_voxa,
        "landmark_unilens": _build_pavilion_unilens,
    }
    for name, coords, accent in landmarks:
        mat_l = _make_landmark_palette(name, accent)
        bm_l = bmesh.new()
        builders[name](bm_l)
        finalize_bmesh_object(name, bm_l, location=coords, materials=[mat_l], smooth=False, num_swatches=8)

    export_glb(out_dir, "citadel_island.glb")


if __name__ == "__main__":
    out = parse_out_dir()
    build_loader_hand_monolith(out)
    build_glass_shards(out)
    build_shatter_shards(out)
    build_portal_tunnel(out)
    build_citadel_island(out)
    print("[SIGNAL//ZERO] All 5 RTX-3050-safe GLB assets built successfully.")
