"""
SIGNAL // ZERO — Pass-2 Blender 5.1+ Headless Upgrade & OptiX AO Baking Pipeline
Hardware Target: NVIDIA RTX 3050 Laptop (4GB GDDR6 VRAM, OptiX/CUDA) + Ryzen 5 5600H
Blender Target: 5.1+ (OpenPBR Principled BSDF, temp_override, native WebP + Draco)

Usage:
    blender --background --factory-startup --python-exit-code 1 --python blender/upgrade_v2_assets.py -- --cc0 assets/cc0 --out app/public/assets/models --textures app/public/assets/textures
"""
import json
import math
import random
import struct
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

POLY_BUDGETS = {
    "loader_hand_monolith.glb": 18000,
    "glass_shards.glb": 6000,
    "shatter_shards.glb": 12000,
    "portal_tunnel.glb": 10000,
    "citadel_island.glb": 45000,
}


def parse_args():
    argv = sys.argv
    extra = argv[argv.index("--") + 1:] if "--" in argv else []

    def get_val(flag, default):
        if flag in extra and extra.index(flag) + 1 < len(extra):
            return Path(extra[extra.index(flag) + 1]).resolve()
        return Path(default).resolve()

    return (
        get_val("--cc0", "assets/cc0"),
        get_val("--out", "app/public/assets/models"),
        get_val("--textures", "app/public/assets/textures"),
    )


def configure_optix_4gb(scene):
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'GPU'
    scene.cycles.samples = 64
    scene.cycles.max_bounces = 4
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.use_denoising = True
    for denoiser in ('OPENIMAGEDENOISE', 'OPTIX'):
        try:
            scene.cycles.denoiser = denoiser
            break
        except Exception:
            continue
    scene.cycles.use_auto_tile = True
    scene.cycles.tile_size = 512

    cprefs = bpy.context.preferences.addons['cycles'].preferences
    for dev_type in ('OPTIX', 'CUDA'):
        try:
            cprefs.compute_device_type = dev_type
            cprefs.get_devices()
            gpu_found = False
            for dev in cprefs.devices:
                dev.use = (dev.type != 'CPU')
                if dev.use:
                    gpu_found = True
            if gpu_found:
                break
        except Exception:
            continue


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    configure_optix_4gb(bpy.context.scene)


def set_input(node, name, value):
    for inp in node.inputs:
        if inp.name == name:
            inp.default_value = value
            return True
    return False


def make_openpbr_mat(
    name,
    base_color,
    metallic=0.1,
    roughness=0.25,
    emission=(0.0, 0.0, 0.0, 1.0),
    emission_strength=0.0,
    coat=0.0,
    coat_roughness=0.05,
    transmission=0.0,
    ior=1.45,
):
    mat = bpy.data.materials.new(name=name)
    if getattr(mat, "node_tree", None) is None:
        mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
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


def apply_weighted_normals(obj, sharp_angle_deg=38.0):
    """Smooth low-angle bevel transitions while keeping crisp architectural planes."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.edges.ensure_lookup_table()
    thresh = math.radians(sharp_angle_deg)
    for f in bm.faces:
        f.smooth = True
    for e in bm.edges:
        if len(e.link_faces) == 2:
            ang = e.link_faces[0].normal.angle(e.link_faces[1].normal, 0.0)
            e.smooth = (ang < thresh)
        else:
            e.smooth = False
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()

    wn = obj.modifiers.new(name="WeightedNormal", type='WEIGHTED_NORMAL')
    wn.keep_sharp = True
    with bpy.context.temp_override(active_object=obj, selected_objects=[obj]):
        bpy.ops.object.modifier_apply(modifier=wn.name)


def add_bevel_and_weighted_normal(obj, width=0.018, segments=2, sharp_angle_deg=38.0):
    bev = obj.modifiers.new(name="Bevel", type='BEVEL')
    bev.width = width
    bev.segments = segments
    bev.limit_method = 'ANGLE'
    bev.angle_limit = math.radians(32.0)
    bev.use_clamp_overlap = True
    with bpy.context.temp_override(active_object=obj, selected_objects=[obj]):
        bpy.ops.object.modifier_apply(modifier=bev.name)
    apply_weighted_normals(obj, sharp_angle_deg=sharp_angle_deg)


def ensure_uv_layer(obj, name="UVMap"):
    if not obj.data.uv_layers:
        uv = obj.data.uv_layers.new(name=name)
    else:
        uv = obj.data.uv_layers[0]
        uv.name = name
    obj.data.uv_layers.active = uv
    uv.active_render = True
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    uv_layer = bm.loops.layers.uv.verify()
    has_nonzero = any(
        abs(loop[uv_layer].uv.x) > 1e-5 or abs(loop[uv_layer].uv.y) > 1e-5
        for f in bm.faces
        for loop in f.loops
    )
    if not has_nonzero:
        for f in bm.faces:
            for loop in f.loops:
                co = loop.vert.co
                loop[uv_layer].uv = (co.x * 0.25 + 0.5, co.z * 0.25 + 0.5)
        bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()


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
    print(f"[PASS2-POLY] {filename}: {total_tris} tris (ceiling={ceiling})")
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
        export_image_format='WEBP',
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )
    size_kb = Path(filepath).stat().st_size / 1024.0
    print(f"[PASS2-GLB] Exported {filepath} ({size_kb:.1f} KB)")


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
        edges = [
            e for e in bm.edges
            if e.verts[0] in vert_set and e.verts[1] in vert_set
            and len(e.link_faces) == 2
            and e.link_faces[0].normal.angle(e.link_faces[1].normal, 0.0) > 0.2
        ]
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
    cap_bevel_only=False,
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
    new_faces = [
        bm.faces.new(list(reversed(bot))),
        bm.faces.new(top),
    ]
    for i in range(n):
        j = (i + 1) % n
        new_faces.append(bm.faces.new([bot[i], bot[j], top[j], top[i]]))
    for f in new_faces:
        f.material_index = mat_idx
        f.smooth = smooth
    bmesh.ops.recalc_face_normals(bm, faces=new_faces)

    if bevel > 0.0:
        if cap_bevel_only:
            edges = [
                e for e in bm.edges
                if e.verts[0] in vert_set and e.verts[1] in vert_set
                and abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-4
            ]
        else:
            edges = [e for e in bm.edges if e.verts[0] in vert_set and e.verts[1] in vert_set]
        _apply_local_transform(all_verts, origin=origin, rot_euler=rot_euler)
        _bevel_edges(bm, edges, bevel, bevel_segs)
    else:
        _apply_local_transform(all_verts, origin=origin, rot_euler=rot_euler)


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
    pts = [
        (math.cos(phase + (i / segs) * math.tau) * r_bot, math.sin(phase + (i / segs) * math.tau) * r_bot)
        for i in range(segs)
    ]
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
        cap_bevel_only=(segs >= 8),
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
    bevel_segs=1,
    start_angle=0.0,
    arc=math.tau,
    rot_euler=None,
    phase=0.0,
):
    closed = arc >= (math.tau - 1e-4)
    steps = segs if closed else segs + 1
    in_bot, in_top, out_bot, out_top = [], [], [], []
    for i in range(steps):
        t = i / segs
        ang = phase + start_angle + t * arc
        c, s = math.cos(ang), math.sin(ang)
        in_bot.append(bm.verts.new((c * r_in, s * r_in, z0)))
        in_top.append(bm.verts.new((c * r_in, s * r_in, z1)))
        out_bot.append(bm.verts.new((c * r_out, s * r_out, z0)))
        out_top.append(bm.verts.new((c * r_out, s * r_out, z1)))

    all_verts = in_bot + in_top + out_bot + out_top
    vert_set = set(all_verts)
    new_faces = []
    for i in range(segs):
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
        edges = [
            e for e in bm.edges
            if e.verts[0] in vert_set and e.verts[1] in vert_set
            and len(e.link_faces) == 2
            and e.link_faces[0].normal.angle(e.link_faces[1].normal, 0.0) > 0.2
        ]
        _bevel_edges(bm, edges, bevel, bevel_segs)


def bm_add_lofted_tube(
    bm,
    rings,
    n_sides=10,
    mat_idx=0,
    cap_start=True,
    cap_end=True,
    smooth=True,
    ref_normal=Vector((0.0, -1.0, 0.0)),
):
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
        tip_dir = (p_end - Vector(rings[-2][0])).normalized() if k_len >= 2 else Vector((0.0, 0.0, 1.0))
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
# Swatch Palette + UVMap + Cycles OptiX AO Baking
# ---------------------------------------------------------------------------
def make_swatch_palette_mat(name, swatches):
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
    if getattr(mat, "node_tree", None) is None:
        mat.use_nodes = True
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    bsdf = nodes.get("Principled BSDF")

    uv0_node = nodes.new("ShaderNodeUVMap")
    uv0_node.uv_map = "UVMap"

    tex_base = nodes.new("ShaderNodeTexImage")
    tex_base.image = img_base
    tex_base.interpolation = 'Closest'
    links.new(uv0_node.outputs["UV"], tex_base.inputs["Vector"])
    links.new(tex_base.outputs["Color"], bsdf.inputs["Base Color"])

    tex_emit = nodes.new("ShaderNodeTexImage")
    tex_emit.image = img_emit
    tex_emit.interpolation = 'Closest'
    links.new(uv0_node.outputs["UV"], tex_emit.inputs["Vector"])
    links.new(tex_emit.outputs["Color"], bsdf.inputs["Emission Color"])
    set_input(bsdf, "Emission Strength", 1.0)

    tex_mr = nodes.new("ShaderNodeTexImage")
    tex_mr.image = img_mr
    tex_mr.interpolation = 'Closest'
    links.new(uv0_node.outputs["UV"], tex_mr.inputs["Vector"])
    sep = nodes.new("ShaderNodeSeparateColor")
    links.new(tex_mr.outputs["Color"], sep.inputs["Color"])
    links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])

    return mat


def bake_swatch_uvs_to_single_material(bm, num_swatches: int):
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
    weighted_normals=False,
    sharp_angle_deg=38.0,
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
    if mesh.uv_layers:
        mesh.uv_layers[0].name = "UVMap"
        mesh.uv_layers[0].active_render = True

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = Vector(location)
    obj.rotation_euler = Euler(rotation, 'XYZ')
    if materials:
        for m in materials:
            obj.data.materials.append(m)

    if weighted_normals:
        apply_weighted_normals(obj, sharp_angle_deg=sharp_angle_deg)
    return obj


def _get_or_create_gltf_output_tree():
    ng = bpy.data.node_groups.get("glTF Material Output")
    if ng is None:
        ng = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
    has_occ = any(
        item.in_out == 'INPUT' and item.name == 'Occlusion'
        for item in ng.interface.items_tree
    )
    if not has_occ:
        ng.interface.new_socket(name="Occlusion", in_out='INPUT', socket_type='NodeSocketFloat')
    return ng


def bake_ao_for_object(obj, ao_res=1024):
    """Bakes Cycles OptiX AO into UVMap_AO (uv1) and wires glTF Occlusion output."""
    scene = bpy.context.scene
    if not obj.data.uv_layers:
        obj.data.uv_layers.new(name="UVMap")
    else:
        obj.data.uv_layers[0].name = "UVMap"

    ao_img = bpy.data.images.new(f"{obj.name}_AO", width=ao_res, height=ao_res, alpha=False)
    ao_img.colorspace_settings.name = 'Non-Color'
    if not obj.active_material:
        obj.data.materials.append(make_openpbr_mat(f"Mat_{obj.name}", (0.85, 0.87, 0.86, 1.0)))

    mat = obj.active_material
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links

    uv_ao_node = nodes.new('ShaderNodeUVMap')
    uv_ao_node.uv_map = "UVMap_AO"

    tex_node = nodes.new('ShaderNodeTexImage')
    tex_node.name = "AO_Bake_Tex"
    tex_node.image = ao_img
    links.new(uv_ao_node.outputs["UV"], tex_node.inputs["Vector"])

    gltf_ng = _get_or_create_gltf_output_tree()
    gltf_group = nodes.get("glTF Material Output")
    if gltf_group is None:
        gltf_group = nodes.new("ShaderNodeGroup")
        gltf_group.name = "glTF Material Output"
        gltf_group.node_tree = gltf_ng
    links.new(tex_node.outputs["Color"], gltf_group.inputs["Occlusion"])

    # Activate square AO image BEFORE smart_project and disable aspect squashing from 256x32 swatches
    nodes.active = tex_node

    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    ao_uv = obj.data.uv_layers.get("UVMap_AO") or obj.data.uv_layers.new(name="UVMap_AO")
    obj.data.uv_layers.active = ao_uv
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(
        angle_limit=1.15,
        island_margin=0.02,
        correct_aspect=False,
        scale_to_bounds=False,
    )
    bpy.ops.object.mode_set(mode='OBJECT')

    # Verify UVMap_AO covers healthy [0..1] extents (not squashed by 256x32 swatch aspect)
    bm_chk = bmesh.new()
    bm_chk.from_mesh(obj.data)
    uv_chk = bm_chk.loops.layers.uv["UVMap_AO"]
    us = [l[uv_chk].uv.x for f in bm_chk.faces for l in f.loops]
    vs = [l[uv_chk].uv.y for f in bm_chk.faces for l in f.loops]
    u_span = max(us) - min(us)
    v_span = max(vs) - min(vs)
    bm_chk.free()
    assert u_span > 0.45 and v_span > 0.45, f"{obj.name} UVMap_AO squashed: u_span={u_span:.3f}, v_span={v_span:.3f}"

    scene.cycles.bake_type = 'AO'
    scene.render.bake.margin = 12
    scene.render.bake.use_selected_to_active = False
    scene.render.bake.use_clear = False

    # Pre-fill with neutral light gray so distant mipmaps never bleed 0.0 black from unbaked gutters
    ao_img.pixels.foreach_set([0.78, 0.78, 0.78, 1.0] * (ao_res * ao_res))
    bpy.ops.object.bake(type='AO')
    r_chan = list(ao_img.pixels)[0::4]
    ao_mean = sum(r_chan) / max(1, len(r_chan))
    ao_max = max(r_chan)
    assert ao_max > 0.80 and ao_mean > 0.08, f"{obj.name} baked AO looks degenerate: mean={ao_mean:.3f}, max={ao_max:.3f}"
    ao_img.pack()

    uv0 = obj.data.uv_layers["UVMap"]
    obj.data.uv_layers.active = uv0
    uv0.active_render = True
    print(f"[PASS2-AO] Baked {ao_res}px OptiX AO into UVMap_AO -> TEXCOORD_1 for {obj.name} (uv_span={u_span:.2f}x{v_span:.2f}, mean={ao_mean:.3f}, max={ao_max:.3f})")


# ---------------------------------------------------------------------------
# 1. loader_hand_monolith.glb (<= 18,000 tris)
# ---------------------------------------------------------------------------
def upgrade_sculptural_focal_monolith(cc0_dir: Path, out_dir: Path):
    """Normalizes CC0 marble bust to height 2.4 centered at (0,0,0), upright +Z, facing +Z in Three.js (-Y Blender)."""
    reset_scene()
    bust_candidates = sorted(list(cc0_dir.glob("*bust*.gltf")) + list(cc0_dir.glob("*bust*.glb")))
    mat_obsidian = make_openpbr_mat(
        "SculptedEmeraldObsidian",
        base_color=(0.025, 0.06, 0.05, 1.0),
        metallic=0.35,
        roughness=0.14,
        coat=0.85,
        emission=(0.0052, 0.7454, 0.2159, 1.0),
        emission_strength=0.18,
    )

    if bust_candidates:
        bpy.ops.import_scene.gltf(filepath=str(bust_candidates[0]))
        meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
        bust = meshes[0]
        bust.name = "SculptedBustMonolith"
        bust.data.name = "SculptedBustMonolith"
        with bpy.context.temp_override(active_object=bust, selected_objects=[bust]):
            bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
            if bust.data.has_custom_normals:
                bpy.ops.mesh.customdata_custom_splitnormals_clear()

        # Weld UV-seam split vertices cleanly so MatCap/Fresnel normals are silky continuous
        bm = bmesh.new()
        bm.from_mesh(bust.data)
        bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=1e-5)
        for f in bm.faces:
            f.smooth = True
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))

        # Normalize scale first so height = 2.32, centered at origin
        min_z = min(v.co.z for v in bm.verts)
        max_z = max(v.co.z for v in bm.verts)
        bust_h = max(1e-5, max_z - min_z)
        s = 2.30 / bust_h
        for v in bm.verts:
            v.co *= s

        # Add a sleek subtle beveled obsidian collar ring flush beneath the turned pedestal
        min_z_s = min(v.co.z for v in bm.verts)
        # Estimate base radius at bottom 3% of pedestal
        base_verts = [v.co for v in bm.verts if v.co.z <= min_z_s + 0.08]
        bx_c = sum(v.x for v in base_verts) / max(1, len(base_verts))
        by_c = sum(v.y for v in base_verts) / max(1, len(base_verts))
        base_r = max(0.32, max(math.hypot(v.x - bx_c, v.y - by_c) for v in base_verts))
        collar_h = 0.11
        bm_add_cylinder(
            bm,
            center=(bx_c, by_c, min_z_s - collar_h * 0.45),
            r_bot=base_r * 1.12,
            r_top=base_r * 1.03,
            height=collar_h,
            segs=32,
            bevel=0.014,
            bevel_segs=2,
            smooth=False,
        )

        # Center combined bounding box at (0, 0, 0) and ensure total height = 2.40
        min_v = Vector((min(v.co.x for v in bm.verts), min(v.co.y for v in bm.verts), min(v.co.z for v in bm.verts)))
        max_v = Vector((max(v.co.x for v in bm.verts), max(v.co.y for v in bm.verts), max(v.co.z for v in bm.verts)))
        center = (min_v + max_v) * 0.5
        total_h = max_v.z - min_v.z
        norm_s = 2.40 / max(1e-5, total_h)
        # Subtle +0.10 rad (~5.7 deg) alignment so gaze locks right onto camera (+Z Three.js / -Y Blender)
        rot_align = Euler((0.0, 0.0, 0.10), 'XYZ').to_matrix().to_4x4()
        for v in bm.verts:
            v.co = rot_align @ ((v.co - center) * norm_s)

        # Keep bust 100% smooth; keep sharp cap rims only on the collar plinth
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bm.to_mesh(bust.data)
        bm.free()
        bust.data.update()

        bust.data.materials.clear()
        bust.data.materials.append(mat_obsidian)
        ensure_uv_layer(bust, "UVMap")
        with bpy.context.temp_override(active_object=bust, selected_objects=[bust]):
            bpy.ops.object.shade_smooth()
        print(f"[PASS2] Normalized CC0 bust ({bust_candidates[0].name}) -> height=2.40, centered=(0,0,0), facing +Z(3js)")
    else:
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=4, radius=1.0, location=(0, 0, 0))
        core = bpy.context.active_object
        core.name = "SculptedMonolith"
        core.scale = (0.68, 0.68, 1.20)
        bpy.ops.object.transform_apply(scale=True)
        for v in core.data.vertices:
            twist = v.co.z * 0.85
            nx = v.co.x * math.cos(twist) - v.co.y * math.sin(twist)
            ny = v.co.x * math.sin(twist) + v.co.y * math.cos(twist)
            ridge = 0.08 * math.sin(v.co.z * 5.0) * math.cos(math.atan2(ny, nx) * 3.0)
            v.co.x = nx + v.normal.x * ridge
            v.co.y = ny + v.normal.y * ridge
        with bpy.context.temp_override(active_object=core, selected_objects=[core]):
            bpy.ops.object.shade_smooth()
        core.data.materials.append(mat_obsidian)
        ensure_uv_layer(core, "UVMap")

    export_glb(out_dir, "loader_hand_monolith.glb")


# ---------------------------------------------------------------------------
# 2. glass_shards.glb (<= 6,000 tris)
# ---------------------------------------------------------------------------
def upgrade_glass_shards(out_dir: Path):
    """Sleek asymmetric beveled crystal prisms with Weighted Normals for razor-sharp specular caustics."""
    reset_scene()
    rng = random.Random(202602)
    mat = make_openpbr_mat(
        "PrismGlass",
        (0.96, 0.98, 1.0, 1.0),
        metallic=0.05,
        roughness=0.03,
        coat=1.0,
        transmission=0.92,
        ior=1.52,
    )
    for i in range(16):
        ang = (i / 16.0) * math.tau
        rad = rng.uniform(1.35, 3.05)
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=rng.choice([5, 6, 7]),
            radius=rng.uniform(0.24, 0.56),
            depth=rng.uniform(0.10, 0.22),
            location=(math.cos(ang) * rad, math.sin(ang) * rad * 0.62, rng.uniform(-1.3, 1.3)),
            rotation=(rng.uniform(0, 3.14), rng.uniform(0, 3.14), rng.uniform(0, 3.14)),
        )
        obj = bpy.context.active_object
        obj.name = f"GlassPrism_{i:02d}"
        obj.data.name = obj.name
        obj.scale = (rng.uniform(0.7, 1.5), rng.uniform(1.2, 2.2), 1.0)
        with bpy.context.temp_override(active_object=obj, selected_objects=[obj]):
            bpy.ops.object.transform_apply(scale=True)
        add_bevel_and_weighted_normal(obj, width=0.022, segments=3)
        ensure_uv_layer(obj, "UVMap")
        obj.data.materials.append(mat)
    export_glb(out_dir, "glass_shards.glb")


# ---------------------------------------------------------------------------
# 3. shatter_shards.glb (<= 12,000 tris)
# ---------------------------------------------------------------------------
def _clip_polygon_halfplane(poly, p0, n_vec):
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


def upgrade_shatter_shards(out_dir: Path):
    """Voronoi fracture crystal shards across 16:9 glass barrier with crisp 2-segment bevels & Draco compression."""
    reset_scene()
    rng = random.Random(9001)
    mat = make_openpbr_mat(
        "ShatterCrystal",
        (0.86, 1.0, 0.94, 1.0),
        metallic=0.15,
        roughness=0.05,
        transmission=0.88,
        ior=1.50,
        coat=0.85,
    )

    w_half, h_half = 2.72, 1.56
    seeds = []
    cols, rows = 7, 6
    for r in range(rows):
        for c in range(cols):
            gx = -w_half + ((c + 0.5) / cols) * (2.0 * w_half) + rng.uniform(-0.17, 0.17)
            gz = -h_half + ((r + 0.5) / rows) * (2.0 * h_half) + rng.uniform(-0.12, 0.12)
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

        cx = sum(p[0] for p in poly) / len(poly)
        cz = sum(p[1] for p in poly) / len(poly)
        shrink = 0.935
        local_pts = [((p[0] - cx) * shrink, (p[1] - cz) * shrink) for p in poly]

        thick = rng.uniform(0.045, 0.08)
        bm = bmesh.new()
        bm_add_prism(
            bm,
            local_pts,
            -thick * 0.5,
            thick * 0.5,
            bevel=0.010,
            bevel_segs=2,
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
            weighted_normals=True,
        )

    export_glb(out_dir, "shatter_shards.glb")


# ---------------------------------------------------------------------------
# 4. portal_tunnel.glb (<= 10,000 tris)
# ---------------------------------------------------------------------------
def upgrade_portal_tunnel(out_dir: Path):
    """Dark metallic chamfered obsidian ribs + emerald emissive strips extending along -Z in Three.js (+Y Blender)."""
    reset_scene()
    mat_rib = make_openpbr_mat(
        "ObsidianTunnelMetal",
        base_color=(0.03, 0.045, 0.04, 1.0),
        metallic=0.92,
        roughness=0.14,
        coat=0.6,
    )
    mat_strip = make_openpbr_mat(
        "EmeraldSignalStrip",
        base_color=(0.0052, 0.7454, 0.2159, 1.0),
        metallic=0.1,
        roughness=0.2,
        emission=(0.0052, 0.7454, 0.2159, 1.0),
        emission_strength=3.0,
    )

    n_ribs = 16
    rib_spacing = 1.55
    twist_step = 0.18

    for i in range(n_ribs):
        # Blender +Y maps to Three.js -Z after export_yup=True
        by = i * rib_spacing
        r_out = 2.45 - (i * 0.035)
        r_in = r_out - 0.28

        bm_rib = bmesh.new()
        bm_add_ring(
            bm_rib,
            center=(0.0, 0.0, 0.0),
            r_in=r_in,
            r_out=r_out,
            z0=-0.13,
            z1=0.13,
            segs=8,
            bevel=0.024,
            bevel_segs=1,
            rot_euler=(math.pi * 0.5, 0.0, 0.0),
            phase=math.pi / 8.0,
        )
        # 4 chamfered inner architectural fin brackets
        for k in range(4):
            a = k * (math.pi * 0.5)
            r_fin = r_in - 0.06
            bm_add_box(
                bm_rib,
                center=(math.cos(a) * r_fin, 0.0, math.sin(a) * r_fin),
                size=(0.14, 0.22, 0.06),
                rot_euler=(0.0, -a, 0.0),
                bevel=0.010,
                bevel_segs=1,
            )
        finalize_bmesh_object(
            f"ObsidianRib_{i:02d}",
            bm_rib,
            location=(0.0, by, 0.0),
            rotation=(0.0, i * twist_step, 0.0),
            materials=[mat_rib],
            smooth=False,
            weighted_normals=True,
        )

        bm_strip = bmesh.new()
        bm_add_ring(
            bm_strip,
            center=(0.0, 0.0, 0.0),
            r_in=r_in - 0.03,
            r_out=r_in + 0.035,
            z0=-0.024,
            z1=0.024,
            segs=8,
            bevel=0.0,
            rot_euler=(math.pi * 0.5, 0.0, 0.0),
            phase=math.pi / 8.0,
        )
        finalize_bmesh_object(
            f"SignalStrip_{i:02d}",
            bm_strip,
            location=(0.0, by - 0.06, 0.0),
            rotation=(0.0, i * twist_step, 0.0),
            materials=[mat_strip],
            smooth=False,
        )

    export_glb(out_dir, "portal_tunnel.glb")


# ---------------------------------------------------------------------------
# 5. citadel_island.glb (<= 45,000 tris) + 6. citadel_contact_shadow.webp
# ---------------------------------------------------------------------------
def _make_landmark_palette(name: str, accent_rgb):
    swatches = [
        {"base": (0.91, 0.92, 0.90), "roughness": 0.58, "metallic": 0.02, "emit": (0.0, 0.0, 0.0)},
        {"base": (0.76, 0.79, 0.78), "roughness": 0.68, "metallic": 0.04, "emit": (0.0, 0.0, 0.0)},
        {"base": (0.11, 0.14, 0.14), "roughness": 0.28, "metallic": 0.82, "emit": (0.0, 0.0, 0.0)},
        {"base": (0.16, 0.34, 0.38), "roughness": 0.08, "metallic": 0.25, "emit": (0.04, 0.16, 0.18)},
        {"base": accent_rgb,         "roughness": 0.16, "metallic": 0.18, "emit": accent_rgb},
        {"base": (0.94, 0.96, 0.95), "roughness": 0.22, "metallic": 0.65, "emit": (0.0, 0.0, 0.0)},
        {"base": (0.20, 0.48, 0.24), "roughness": 0.78, "metallic": 0.00, "emit": (0.0, 0.0, 0.0)},
        {"base": (0.48, 0.36, 0.24), "roughness": 0.74, "metallic": 0.00, "emit": (0.0, 0.0, 0.0)},
    ]
    return make_swatch_palette_mat(f"Mat_{name}", swatches)


def _build_pavilion_vinyldeck(bm):
    bm_add_cylinder(bm, (0, 0, 0.04), 0.92, 0.88, 0.08, segs=18, mat_idx=1, bevel=0.014, bevel_segs=2)
    bm_add_cylinder(bm, (0, 0, 0.11), 0.78, 0.76, 0.07, segs=18, mat_idx=0, bevel=0.012, bevel_segs=2)
    bm_add_ring(bm, (0, 0, 0), 0.62, 0.70, 0.14, 0.56, segs=12, mat_idx=3, start_angle=0.4, arc=math.pi * 1.15)
    for a in (0.65, 1.55, 2.50, 3.40):
        bm_add_cylinder(bm, (math.cos(a) * 0.66, math.sin(a) * 0.66, 0.42), 0.035, 0.03, 0.56, segs=8, mat_idx=5)
    bm_add_ring(bm, (0, 0, 0), 0.26, 0.84, 0.68, 0.76, segs=14, mat_idx=0, bevel=0.014, bevel_segs=2, start_angle=0.25, arc=math.pi * 1.35, rot_euler=(0.14, -0.08, 0.0))
    bm_add_cylinder(bm, (-0.06, -0.04, 0.22), 0.46, 0.46, 0.12, segs=24, mat_idx=2, bevel=0.016, bevel_segs=2)
    bm_add_ring(bm, (-0.06, -0.04, 0.0), 0.34, 0.42, 0.27, 0.30, segs=24, mat_idx=4)
    bm_add_ring(bm, (-0.06, -0.04, 0.0), 0.14, 0.21, 0.27, 0.30, segs=20, mat_idx=4)
    bm_add_cylinder(bm, (-0.06, -0.04, 0.35), 0.055, 0.035, 0.16, segs=10, mat_idx=5)
    bm_add_cylinder(bm, (0.44, 0.36, 0.30), 0.09, 0.075, 0.34, segs=10, mat_idx=2, bevel=0.012, bevel_segs=2)
    bm_add_box(bm, (0.20, 0.14, 0.46), (0.62, 0.055, 0.045), rot_euler=(0.0, 0.12, 0.74), mat_idx=5, bevel=0.008, bevel_segs=2)
    bm_add_box(bm, (0.01, -0.04, 0.39), (0.11, 0.08, 0.05), rot_euler=(0.0, 0.0, 0.74), mat_idx=4, bevel=0.006, bevel_segs=2)


def _build_pavilion_cadence(bm):
    bm_add_box(bm, (0, 0, 0.05), (1.42, 1.18, 0.10), mat_idx=1, bevel=0.024, bevel_segs=2)
    bm_add_box(bm, (0, 0, 0.14), (1.22, 0.98, 0.08), mat_idx=0, bevel=0.020, bevel_segs=2)
    for row in range(3):
        for col in range(3):
            kx = (col - 1) * 0.30
            ky = (row - 1) * 0.26 - 0.04
            h_var = 0.04 if (row + col) % 2 == 0 else 0.09
            bm_add_box(bm, (kx, ky, 0.22), (0.21, 0.20, 0.08), mat_idx=4, bevel=0.008, bevel_segs=1)
            pts = [(-0.105, -0.10), (0.105, -0.10), (0.105, 0.10), (-0.105, 0.10)]
            bm_add_prism(
                bm,
                pts,
                0.24 + h_var * 0.3,
                0.38 + h_var,
                mat_idx=2 if (row == 1 and col == 1) else 0,
                bevel=0.014,
                bevel_segs=2,
                top_scale=0.68,
                origin=(kx, ky, 0.0),
                rot_euler=(0.08, 0.0, 0.0),
            )
    bm_add_box(bm, (0, 0.42, 0.50), (1.16, 0.06, 0.66), mat_idx=3)
    bm_add_box(bm, (-0.34, 0.08, 0.84), (0.68, 0.92, 0.07), rot_euler=(0.0, -0.22, 0.0), mat_idx=0, bevel=0.015, bevel_segs=2)
    bm_add_box(bm, (0.34, 0.08, 0.84), (0.68, 0.92, 0.07), rot_euler=(0.0, 0.22, 0.0), mat_idx=0, bevel=0.015, bevel_segs=2)
    bm_add_box(bm, (0.0, 0.08, 0.92), (0.18, 0.94, 0.05), mat_idx=4, bevel=0.010, bevel_segs=2)


def _build_pavilion_kinema(bm):
    bm_add_cylinder(bm, (0, 0, 0.06), 1.05, 0.98, 0.12, segs=20, mat_idx=1, bevel=0.016, bevel_segs=2)
    bm_add_cylinder(bm, (0, 0, 0.16), 0.88, 0.85, 0.08, segs=20, mat_idx=0, bevel=0.012, bevel_segs=2)
    bm_add_ring(bm, (0, 0, 0), 0.68, 0.84, 0.20, 0.72, segs=16, mat_idx=0, bevel=0.016, bevel_segs=2, start_angle=-0.25, arc=math.pi * 1.25)
    bm_add_ring(bm, (0, 0, 0), 0.64, 0.72, 0.22, 0.68, segs=16, mat_idx=3, start_angle=-0.20, arc=math.pi * 1.15)
    bm_add_ring(bm, (0, 0, 0), 0.42, 0.92, 0.74, 0.82, segs=16, mat_idx=0, bevel=0.016, bevel_segs=2, start_angle=-0.35, arc=math.pi * 1.40, rot_euler=(-0.12, 0.0, 0.0))
    bm_add_cylinder(bm, (0, -0.05, 0.28), 0.28, 0.18, 0.18, segs=12, mat_idx=2, bevel=0.012, bevel_segs=2)
    bm_add_icosphere(bm, (0, -0.05, 0.68), radius=0.33, subdiv=2, mat_idx=4, smooth=False)
    bm_add_ring(bm, (0, -0.05, 0.68), 0.40, 0.46, -0.025, 0.025, segs=24, mat_idx=2, bevel=0.010, bevel_segs=2, rot_euler=(0.55, 0.25, 0.0))
    bm_add_ring(bm, (0, -0.05, 0.68), 0.48, 0.53, -0.02, 0.02, segs=24, mat_idx=5, bevel=0.008, bevel_segs=2, rot_euler=(-0.48, -0.45, 0.0))


def _build_pavilion_sketchsql(bm):
    bm_add_box(bm, (0, 0, 0.05), (1.36, 1.22, 0.10), mat_idx=1, bevel=0.022, bevel_segs=2)
    bm_add_box(bm, (0, 0, 0.13), (1.18, 1.04, 0.06), mat_idx=0, bevel=0.016, bevel_segs=2)
    bm_add_box(bm, (-0.28, 0.14, 0.56), (0.50, 0.52, 0.82), mat_idx=0, bevel=0.020, bevel_segs=2)
    bm_add_box(bm, (-0.28, 0.14, 0.58), (0.42, 0.56, 0.54), mat_idx=3)
    bm_add_box(bm, (0.30, -0.10, 0.42), (0.48, 0.48, 0.54), mat_idx=0, bevel=0.020, bevel_segs=2)
    bm_add_box(bm, (0.30, -0.10, 0.44), (0.52, 0.40, 0.34), mat_idx=3)
    bm_add_box(bm, (0.02, 0.02, 0.52), (0.64, 0.22, 0.18), mat_idx=3, bevel=0.012, bevel_segs=2)
    bm_add_box(bm, (0.02, 0.02, 0.64), (0.72, 0.07, 0.06), mat_idx=4, bevel=0.010, bevel_segs=2)
    bm_add_box(bm, (-0.28, 0.14, 1.02), (0.56, 0.56, 0.06), mat_idx=2, bevel=0.012, bevel_segs=2)
    bm_add_box(bm, (-0.28, 0.14, 1.12), (0.28, 0.28, 0.14), mat_idx=4, bevel=0.012, bevel_segs=2)
    bm_add_box(bm, (0.30, -0.10, 0.74), (0.54, 0.54, 0.06), mat_idx=2, bevel=0.012, bevel_segs=2)
    bm_add_box(bm, (0.30, -0.10, 0.84), (0.24, 0.24, 0.12), mat_idx=4, bevel=0.012, bevel_segs=2)


def _build_pavilion_voxa(bm):
    bm_add_cylinder(bm, (0, 0, 0.05), 0.94, 0.88, 0.10, segs=18, mat_idx=1, bevel=0.016, bevel_segs=2)
    bm_add_cylinder(bm, (0, 0, 0.13), 0.78, 0.75, 0.06, segs=18, mat_idx=0, bevel=0.012, bevel_segs=2)
    for k in range(10):
        a = (k / 10.0) * math.tau
        h_fin = 0.44 + 0.24 * math.sin(k * 1.25)
        bm_add_box(
            bm,
            center=(math.cos(a) * 0.62, math.sin(a) * 0.62, 0.16 + h_fin * 0.5),
            size=(0.07, 0.16, h_fin),
            rot_euler=(0.0, 0.0, a),
            mat_idx=0 if k % 2 == 0 else 5,
            bevel=0.012,
            bevel_segs=1,
        )
    bm_add_cylinder(bm, (0, 0, 0.58), 0.22, 0.12, 0.86, segs=12, mat_idx=3, bevel=0.012, bevel_segs=2)
    for z_ring, r_ring in [(0.34, 0.34), (0.54, 0.30), (0.74, 0.25), (0.94, 0.19)]:
        bm_add_ring(bm, (0, 0, 0), r_ring - 0.045, r_ring, z_ring - 0.025, z_ring + 0.025, segs=18, mat_idx=4, bevel=0.008, bevel_segs=2)
    bm_add_icosphere(bm, (0, 0, 1.10), radius=0.12, subdiv=1, mat_idx=4)


def _build_pavilion_unilens(bm):
    bm_add_box(bm, (0, 0, 0.05), (1.32, 1.12, 0.10), mat_idx=1, bevel=0.022, bevel_segs=2)
    bm_add_box(bm, (0, 0.06, 0.14), (1.14, 0.92, 0.08), mat_idx=0, bevel=0.016, bevel_segs=2)
    bm_add_box(bm, (-0.36, 0.18, 0.40), (0.44, 0.64, 0.44), rot_euler=(0.0, 0.0, 0.18), mat_idx=3, bevel=0.014, bevel_segs=2)
    bm_add_box(bm, (0.36, 0.18, 0.40), (0.44, 0.64, 0.44), rot_euler=(0.0, 0.0, -0.18), mat_idx=3, bevel=0.014, bevel_segs=2)
    bm_add_box(bm, (-0.36, 0.18, 0.64), (0.50, 0.70, 0.06), rot_euler=(0.0, 0.22, 0.18), mat_idx=0, bevel=0.012, bevel_segs=2)
    bm_add_box(bm, (0.36, 0.18, 0.64), (0.50, 0.70, 0.06), rot_euler=(0.0, -0.22, -0.18), mat_idx=0, bevel=0.012, bevel_segs=2)
    bm_add_cylinder(bm, (0, -0.12, 0.28), 0.20, 0.14, 0.24, segs=12, mat_idx=2, bevel=0.012, bevel_segs=2)
    bm_add_ring(bm, (0, -0.12, 0.64), 0.30, 0.36, -0.028, 0.028, segs=22, mat_idx=4, bevel=0.008, bevel_segs=2, rot_euler=(math.pi * 0.5, 0.0, 0.28))
    bm_add_ring(bm, (0, -0.12, 0.64), 0.22, 0.27, -0.02, 0.02, segs=18, mat_idx=5, bevel=0.006, bevel_segs=2, rot_euler=(0.45, 0.62, 0.0))
    bm_add_icosphere(bm, (0, -0.12, 0.64), radius=0.11, subdiv=1, mat_idx=4)


def _add_organic_cluster_tree(bm_base, tx, ty, scale_t, rng, idx):
    """Multi-cluster layered organic canopy tree (3-4 overlapping foliage clusters + warm timber trunk & fork)."""
    z_ground = 0.28
    # Primary tapered warm timber trunk
    trunk_h = 0.28 * scale_t
    bm_add_cylinder(
        bm_base,
        (tx, ty, z_ground + trunk_h * 0.5),
        0.044 * scale_t,
        0.022 * scale_t,
        trunk_h,
        segs=6,
        mat_idx=7,
        rot_euler=(rng.uniform(-0.08, 0.08), rng.uniform(-0.08, 0.08), rng.uniform(0, math.tau)),
    )
    # Secondary timber branch fork
    b_ang = rng.uniform(0, math.tau)
    bm_add_cylinder(
        bm_base,
        (tx + math.cos(b_ang) * 0.05 * scale_t, ty + math.sin(b_ang) * 0.05 * scale_t, z_ground + 0.20 * scale_t),
        0.020 * scale_t,
        0.011 * scale_t,
        0.16 * scale_t,
        segs=5,
        mat_idx=7,
        rot_euler=(math.sin(b_ang) * 0.55, -math.cos(b_ang) * 0.55, 0.0),
    )

    # 3-4 overlapping organic canopy clusters with varied emerald (3) & olive (4) tones
    base_mat = 3 if idx % 2 == 0 else 4
    alt_mat = 4 if base_mat == 3 else 3
    n_clusters = 4 if idx % 3 == 0 else 3
    cluster_specs = [
        ((0.0, 0.0, 0.32), 0.165, (1.12, 1.04, 0.88), base_mat),
        ((0.085, 0.055, 0.26), 0.125, (1.05, 1.15, 0.82), alt_mat),
        ((-0.080, -0.045, 0.28), 0.120, (1.15, 0.96, 0.86), base_mat),
        ((0.015, -0.050, 0.41), 0.105, (0.96, 1.05, 0.94), alt_mat),
    ]
    yaw = rng.uniform(0, math.tau)
    cy, sy = math.cos(yaw), math.sin(yaw)
    for c_idx in range(n_clusters):
        (ox, oy, oz), rad, sc, fmat = cluster_specs[c_idx]
        rx = (ox * cy - oy * sy) * scale_t
        ry = (ox * sy + oy * cy) * scale_t
        bm_add_icosphere(
            bm_base,
            (tx + rx, ty + ry, z_ground + oz * scale_t),
            radius=rad * scale_t,
            subdiv=1,
            mat_idx=fmat,
            scale=sc,
            rot_euler=(rng.uniform(-0.2, 0.2), rng.uniform(-0.2, 0.2), yaw + c_idx * 0.9),
            smooth=False,
        )


def _bake_contact_shadow_webp(citadel_objs, textures_dir: Path):
    """
    Creates a temporary 14.0x14.0 horizontal plane matching Three.js PlaneGeometry(14, 14) rotated -PI/2 on X,
    bakes 1024x1024 Cycles OptiX AO from all Citadel structures above it, converts to soft cool-slate
    with radial vignette fade to pure white (1.0) for r > 5.8, and exports WebP < 150 KB.
    """
    scene = bpy.context.scene
    # Place just above the 0.290 grass cylinder so open lawn/ocean receives clean white (1.0)
    # while dome, spire, steps, plinths, pavilions, and trees above cast grounded shadows.
    plane_z = 0.294

    bm = bmesh.new()
    v0 = bm.verts.new((-7.0, -7.0, plane_z))
    v1 = bm.verts.new((7.0, -7.0, plane_z))
    v2 = bm.verts.new((7.0, 7.0, plane_z))
    v3 = bm.verts.new((-7.0, 7.0, plane_z))
    face = bm.faces.new([v0, v1, v2, v3])
    uv_layer = bm.loops.layers.uv.verify()
    # Exact Three.js PlaneGeometry(14,14).rotateX(-PI/2) mapping:
    # Blender (-7,-7)->(0,0) [Three.js -7,+7], (+7,-7)->(1,0) [+7,+7], (+7,+7)->(1,1) [+7,-7], (-7,+7)->(0,1) [-7,-7]
    for loop in face.loops:
        co = loop.vert.co
        loop[uv_layer].uv = ((co.x + 7.0) / 14.0, (co.y + 7.0) / 14.0)
    face.normal_update()
    if face.normal.z < 0.0:
        face.normal_flip()
    assert face.normal.z > 0.99, f"Expected +Z normal on shadow plane, got {face.normal}"

    mesh = bpy.data.meshes.new("ContactShadowReceiver")
    bm.to_mesh(mesh)
    bm.free()

    plane_obj = bpy.data.objects.new("ContactShadowReceiver", mesh)
    bpy.context.collection.objects.link(plane_obj)

    res = 1024
    shadow_img = bpy.data.images.new("CitadelContactShadow", width=res, height=res, alpha=False)
    mat = bpy.data.materials.new("ContactShadowMat")
    if getattr(mat, "node_tree", None) is None:
        mat.use_nodes = True
    nodes = mat.node_tree.nodes
    tex_node = nodes.new("ShaderNodeTexImage")
    tex_node.image = shadow_img
    nodes.active = tex_node
    plane_obj.data.materials.append(mat)

    # Temporarily ensure island base remains visible, bake AO on the plane from objects above it
    if scene.world is None:
        scene.world = bpy.data.worlds.new("AO_World")
    scene.world.light_settings.distance = 3.2
    scene.cycles.samples = 64
    scene.cycles.bake_type = 'AO'
    scene.render.bake.margin = 0
    scene.render.bake.use_selected_to_active = False
    scene.render.bake.use_clear = True

    bpy.ops.object.select_all(action='DESELECT')
    plane_obj.select_set(True)
    bpy.context.view_layer.objects.active = plane_obj
    bpy.ops.object.bake(type='AO')

    # Post-process buffer: soft box blur + cool-slate shadow remap (0.43..1.0) + radial vignette fade r > 5.8 -> 1.0
    raw = list(shadow_img.pixels)
    lum = [raw[i * 4] for i in range(res * res)]

    # Fast 2-pass 5-tap separable blur for velvety contact penumbra
    def blur_1d(src, horiz=True):
        dst = [0.0] * (res * res)
        weights = (0.12, 0.22, 0.32, 0.22, 0.12)
        for y in range(res):
            row = y * res
            for x in range(res):
                acc = 0.0
                for k, w in enumerate(weights):
                    off = k - 2
                    if horiz:
                        sx = min(res - 1, max(0, x + off))
                        acc += src[row + sx] * w
                    else:
                        sy = min(res - 1, max(0, y + off))
                        acc += src[sy * res + x] * w
                dst[row + x] = acc
        return dst

    soft = blur_1d(blur_1d(lum, horiz=True), horiz=False)
    soft = blur_1d(blur_1d(soft, horiz=True), horiz=False)

    def smoothstep(e0, e1, x):
        t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
        return t * t * (3.0 - 2.0 * t)

    # Cool-slate shadow floor (0.44, 0.49, 0.56) -> white (1.0, 1.0, 1.0)
    slate = (0.44, 0.49, 0.56)
    out_px = [1.0] * (res * res * 4)
    for py in range(res):
        wy = ((py + 0.5) / res - 0.5) * 14.0
        row = py * res
        for px in range(res):
            wx = ((px + 0.5) / res - 0.5) * 14.0
            r = math.hypot(wx, wy)
            # Soft radial vignette fade near island perimeter (r 5.3 -> 6.05 => pure 1.0 for r >= 6.05)
            fade = smoothstep(5.30, 6.05, r)
            ao_val = max(0.0, min(1.0, soft[row + px]))
            # Subtle lift so penumbra stays in 0.44..0.85 range
            ao_curved = ao_val ** 0.78
            lit = ao_curved + (1.0 - ao_curved) * fade
            p4 = (row + px) * 4
            out_px[p4] = slate[0] + (1.0 - slate[0]) * lit
            out_px[p4 + 1] = slate[1] + (1.0 - slate[1]) * lit
            out_px[p4 + 2] = slate[2] + (1.0 - slate[2]) * lit
            out_px[p4 + 3] = 1.0

    shadow_img.pixels.foreach_set(out_px)

    textures_dir.mkdir(parents=True, exist_ok=True)
    out_webp = textures_dir / "citadel_contact_shadow.webp"
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.look = 'None'
    scene.render.image_settings.file_format = 'WEBP'
    scene.render.image_settings.quality = 88
    shadow_img.save_render(str(out_webp), scene=scene)
    size_kb = out_webp.stat().st_size / 1024.0
    print(f"[PASS2-SHADOW] Exported {out_webp} ({size_kb:.1f} KB)")

    bpy.data.objects.remove(plane_obj, do_unlink=True)


def upgrade_citadel_island(out_dir: Path, textures_dir: Path):
    """Builds upgraded Citadel island + landmarks, bakes Cycles OptiX AO into UVMap_AO, exports GLB + contact shadow WebP."""
    reset_scene()
    scene = bpy.context.scene
    if scene.world is None:
        scene.world = bpy.data.worlds.new("CitadelWorld")
    scene.world.light_settings.distance = 2.4

    island_swatches = [
        {"base": (0.89, 0.90, 0.87), "roughness": 0.62, "metallic": 0.02, "emit": (0.0, 0.0, 0.0)},
        {"base": (0.64, 0.67, 0.65), "roughness": 0.78, "metallic": 0.02, "emit": (0.0, 0.0, 0.0)},
        {"base": (0.86, 0.80, 0.64), "roughness": 0.82, "metallic": 0.00, "emit": (0.0, 0.0, 0.0)},
        {"base": (0.24, 0.52, 0.26), "roughness": 0.80, "metallic": 0.00, "emit": (0.0, 0.0, 0.0)},
        {"base": (0.14, 0.38, 0.20), "roughness": 0.82, "metallic": 0.00, "emit": (0.0, 0.0, 0.0)},
        {"base": (0.06, 0.88, 0.50), "roughness": 0.14, "metallic": 0.15, "emit": (0.06, 0.88, 0.50)},
        {"base": (0.12, 0.52, 0.56), "roughness": 0.18, "metallic": 0.10, "emit": (0.02, 0.16, 0.18)},
        {"base": (0.48, 0.34, 0.20), "roughness": 0.74, "metallic": 0.00, "emit": (0.0, 0.0, 0.0)},
    ]
    mat_island = make_swatch_palette_mat("CitadelIslandMat", island_swatches)

    spire_swatches = [
        {"base": (0.93, 0.94, 0.92), "roughness": 0.50, "metallic": 0.04, "emit": (0.0, 0.0, 0.0)},
        {"base": (0.76, 0.79, 0.78), "roughness": 0.62, "metallic": 0.05, "emit": (0.0, 0.0, 0.0)},
        {"base": (0.10, 0.14, 0.14), "roughness": 0.24, "metallic": 0.85, "emit": (0.0, 0.0, 0.0)},
        {"base": (0.08, 0.56, 0.40), "roughness": 0.10, "metallic": 0.20, "emit": (0.05, 0.58, 0.36)},
        {"base": (0.08, 0.92, 0.54), "roughness": 0.12, "metallic": 0.15, "emit": (0.08, 0.92, 0.54)},
        {"base": (0.92, 0.95, 0.94), "roughness": 0.20, "metallic": 0.75, "emit": (0.0, 0.0, 0.0)},
        {"base": (0.14, 0.42, 0.36), "roughness": 0.16, "metallic": 0.30, "emit": (0.02, 0.20, 0.16)},
        {"base": (0.85, 0.88, 0.86), "roughness": 0.40, "metallic": 0.10, "emit": (0.0, 0.0, 0.0)},
    ]
    mat_spire = make_swatch_palette_mat("CommandSpireMat", spire_swatches)

    # A. CitadelIslandBase
    bm_base = bmesh.new()
    bm_add_cylinder(bm_base, (0, 0, -0.95), 2.5, 4.4, 0.95, segs=8, mat_idx=1, phase=math.pi / 8.0)
    bm_add_cylinder(bm_base, (0, 0, -0.25), 4.4, 5.55, 0.52, segs=16, mat_idx=1, bevel=0.04, bevel_segs=2, phase=math.pi / 16.0)
    bm_add_ring(bm_base, (0, 0, 0), 4.95, 5.95, -0.06, 0.02, segs=24, mat_idx=6)

    for k in range(8):
        ang = (k / 8.0) * math.tau
        lx, ly = math.cos(ang) * 4.55, math.sin(ang) * 4.55
        bm_add_cylinder(bm_base, (lx, ly, 0.10), 1.38, 1.32, 0.32, segs=8, mat_idx=0, bevel=0.024, bevel_segs=2, phase=ang)
        cang = ang + math.pi / 8.0
        cx, cy = math.cos(cang) * 4.75, math.sin(cang) * 4.75
        bm_add_cylinder(bm_base, (cx, cy, 0.02), 1.15, 1.05, 0.10, segs=10, mat_idx=2, bevel=0.018, bevel_segs=2)

    bm_add_cylinder(bm_base, (0, 0, 0.14), 5.25, 5.15, 0.24, segs=16, mat_idx=0, bevel=0.024, bevel_segs=2)
    bm_add_cylinder(bm_base, (0, 0, 0.26), 4.82, 4.80, 0.06, segs=24, mat_idx=3)

    bm_add_ring(bm_base, (0, 0, 0), 3.88, 4.10, 0.27, 0.305, segs=32, mat_idx=5)
    bm_add_ring(bm_base, (0, 0, 0), 1.96, 2.16, 0.45, 0.50, segs=32, mat_idx=5)

    bm_add_ring(bm_base, (0, 0, 0), 4.32, 4.68, 0.36, 0.43, segs=32, mat_idx=0, bevel=0.016, bevel_segs=2)
    for k in range(16):
        a = (k / 16.0) * math.tau
        bm_add_cylinder(bm_base, (math.cos(a) * 4.50, math.sin(a) * 4.50, 0.31), 0.08, 0.07, 0.16, segs=6, mat_idx=0)

    bm_add_cylinder(bm_base, (0, 0, 0.36), 2.42, 2.34, 0.20, segs=24, mat_idx=0, bevel=0.020, bevel_segs=2)
    bm_add_cylinder(bm_base, (0, 0, 0.52), 1.92, 1.86, 0.18, segs=24, mat_idx=0, bevel=0.020, bevel_segs=2)
    bm_add_cylinder(bm_base, (0, 0, 0.66), 1.50, 1.44, 0.16, segs=24, mat_idx=1, bevel=0.020, bevel_segs=2)

    landmarks = [
        ("landmark_vinyldeck", (-3.2, -1.8, 0.4), (0.06, 0.88, 0.50)),
        ("landmark_cadence",   ( 3.0, -1.6, 0.5), (0.22, 0.74, 0.97)),
        ("landmark_kinema",    ( 0.0,  2.8, 1.2), (0.96, 0.62, 0.04)),
        ("landmark_sketchsql", (-2.8,  1.6, 0.6), (0.66, 0.33, 0.97)),
        ("landmark_voxa",      ( 2.9,  1.5, 0.6), (0.93, 0.28, 0.60)),
        ("landmark_unilens",   ( 0.2, -3.2, 0.3), (0.08, 0.72, 0.65)),
    ]
    for name, (lx, ly, lz), _ in landmarks:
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
            bevel_segs=2,
        )
        bm_add_box(
            bm_base,
            center=(math.cos(ang) * mid_r, math.sin(ang) * mid_r, 0.375),
            size=(dist - 1.1, 0.08, 0.02),
            rot_euler=(0.0, 0.0, ang),
            mat_idx=5,
        )

        plinth_r = 1.18 if name == "landmark_kinema" else 1.02
        h_plinth = max(0.22, lz - 0.10)
        if name == "landmark_kinema":
            bm_add_cylinder(bm_base, (lx, ly, 0.45), plinth_r + 0.34, plinth_r + 0.24, 0.44, segs=12, mat_idx=0, bevel=0.024, bevel_segs=2)
            bm_add_cylinder(bm_base, (lx, ly, 0.92), plinth_r + 0.14, plinth_r, 0.56, segs=12, mat_idx=1, bevel=0.024, bevel_segs=2)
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
                bevel=0.024,
                bevel_segs=2,
            )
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
        if name == "landmark_kinema":
            for st in range(6):
                sz = 0.48 + st * 0.12
                sy = 1.44 + st * 0.16
                bm_add_box(bm_base, (0.0, sy, sz * 0.5), (0.86 - st * 0.04, 0.24, sz), mat_idx=0, bevel=0.012, bevel_segs=2)

    dock_angles = [-1.52, -0.78, 0.0, 0.82, 2.35, 3.12]
    for idx, dang in enumerate(dock_angles):
        dx = math.cos(dang) * 5.65
        dy = math.sin(dang) * 5.65
        bm_add_box(bm_base, (dx, dy, 0.08), (1.35, 0.38, 0.06), rot_euler=(0, 0, dang), mat_idx=7, bevel=0.012, bevel_segs=2)
        for side in (-0.16, 0.16):
            px = math.cos(dang) * 6.18 - math.sin(dang) * side
            py = math.sin(dang) * 6.18 + math.cos(dang) * side
            bm_add_cylinder(bm_base, (px, py, 0.11), 0.035, 0.03, 0.22, segs=6, mat_idx=7)
        if idx % 2 == 0:
            bx = math.cos(dang) * 6.12 - math.sin(dang) * 0.62
            by = math.sin(dang) * 6.12 + math.cos(dang) * 0.62
            pts_boat = [(-0.24, 0.0), (-0.09, -0.085), (0.13, -0.075), (0.26, 0.0), (0.13, 0.075), (-0.09, 0.085)]
            bm_add_prism(bm_base, pts_boat, 0.02, 0.11, mat_idx=0, bevel=0.010, bevel_segs=2, top_scale=1.12, origin=(bx, by, 0.0), rot_euler=(0, 0, dang + 0.25))

    # Multi-cluster layered organic trees (28 lush trees -> <= 45,000 total island tris)
    tree_rng = random.Random(404)
    placed_trees = []
    for attempt in range(200):
        if len(placed_trees) >= 28:
            break
        ang = (attempt / 200.0) * math.tau * 3.0 + tree_rng.uniform(-0.1, 0.1)
        rad = tree_rng.uniform(2.55, 4.25)
        tx, ty = math.cos(ang) * rad, math.sin(ang) * rad
        too_close = False
        for _, (lx, ly, _), _ in landmarks:
            if math.hypot(tx - lx, ty - ly) < 1.32:
                too_close = True
                break
        if too_close or (3.78 <= rad <= 4.18):
            continue
        for _, (lx, ly, _), _ in landmarks:
            lang = math.atan2(ly, lx)
            d_ang = abs((ang - lang + math.pi) % math.tau - math.pi)
            if d_ang * rad < 0.46:
                too_close = True
                break
        if too_close or any(math.hypot(tx - px, ty - py) < 0.50 for px, py in placed_trees):
            continue
        placed_trees.append((tx, ty))
        scale_t = tree_rng.uniform(0.82, 1.24)
        _add_organic_cluster_tree(bm_base, tx, ty, scale_t, tree_rng, len(placed_trees))

    obj_base = finalize_bmesh_object(
        "CitadelIslandBase",
        bm_base,
        materials=[mat_island],
        smooth=False,
        num_swatches=8,
        weighted_normals=True,
        sharp_angle_deg=36.0,
    )

    # B. CitadelCommandSpire
    bm_spire = bmesh.new()
    bm_add_cylinder(bm_spire, (0, 0, 0.78), 1.44, 1.38, 0.14, segs=24, mat_idx=1, bevel=0.016, bevel_segs=2)
    bm_add_cylinder(bm_spire, (0, 0, 1.05), 1.28, 1.10, 0.42, segs=16, mat_idx=6)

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
            f.smooth = True
            dome_faces.append(f)
    cap_f = bm_spire.faces.new(dome_rings[-1])
    cap_f.material_index = 1
    dome_faces.append(cap_f)
    bmesh.ops.recalc_face_normals(bm_spire, faces=dome_faces)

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
        a_mid = a + math.pi / 8.0
        bm_add_box(
            bm_spire,
            center=(math.cos(a_mid) * 1.24, math.sin(a_mid) * 1.24, 0.98),
            size=(0.12, 0.34, 0.24),
            rot_euler=(0.0, 0.0, a_mid),
            mat_idx=4,
            bevel=0.012,
            bevel_segs=1,
        )

    bm_add_ring(bm_spire, (0, 0, 0), 0.44, 0.64, 2.00, 2.14, segs=24, mat_idx=4, bevel=0.014, bevel_segs=2)
    bm_add_ring(bm_spire, (0, 0, 0), 0.46, 0.68, 2.14, 2.21, segs=24, mat_idx=0, bevel=0.012, bevel_segs=2)

    bm_add_cylinder(bm_spire, (0, 0, 3.58), 0.43, 0.35, 2.74, segs=16, mat_idx=3)
    for k in range(8):
        a = (k / 8.0) * math.tau
        bm_add_box(
            bm_spire,
            center=(math.cos(a) * 0.40, math.sin(a) * 0.40, 3.58),
            size=(0.025, 0.025, 2.74),
            rot_euler=(0.0, 0.0, a),
            mat_idx=2,
        )
    for i in range(7):
        t = i / 6.0
        zh = 2.42 + t * 2.34
        rh = 0.47 - t * 0.08
        bm_add_ring(bm_spire, (0, 0, 0), rh - 0.04, rh + 0.05, zh - 0.03, zh + 0.015, segs=16, mat_idx=4, bevel=0.008, bevel_segs=1)
        bm_add_ring(bm_spire, (0, 0, 0), rh - 0.02, rh + 0.09, zh + 0.015, zh + 0.048, segs=16, mat_idx=0, bevel=0.012, bevel_segs=2)

    bm_add_ring(bm_spire, (0, 0, 0), 0.35, 0.56, 4.90, 5.04, segs=16, mat_idx=0, bevel=0.016, bevel_segs=2)
    bm_add_cylinder(bm_spire, (0, 0, 5.16), 0.25, 0.16, 0.26, segs=12, mat_idx=4, bevel=0.012, bevel_segs=2)

    obj_spire = finalize_bmesh_object(
        "CitadelCommandSpire",
        bm_spire,
        materials=[mat_spire],
        smooth=False,
        num_swatches=8,
        weighted_normals=True,
        sharp_angle_deg=36.0,
    )

    # C. 6 Project Landmarks at Exact Coordinates
    builders = {
        "landmark_vinyldeck": _build_pavilion_vinyldeck,
        "landmark_cadence": _build_pavilion_cadence,
        "landmark_kinema": _build_pavilion_kinema,
        "landmark_sketchsql": _build_pavilion_sketchsql,
        "landmark_voxa": _build_pavilion_voxa,
        "landmark_unilens": _build_pavilion_unilens,
    }
    landmark_objs = []
    for name, coords, accent in landmarks:
        mat_l = _make_landmark_palette(name, accent)
        bm_l = bmesh.new()
        builders[name](bm_l)
        obj_l = finalize_bmesh_object(
            name,
            bm_l,
            location=coords,
            materials=[mat_l],
            smooth=False,
            num_swatches=8,
            weighted_normals=True,
            sharp_angle_deg=36.0,
        )
        landmark_objs.append(obj_l)

    # Verify Citadel polycount ceiling before investing in Cycles OptiX AO bakes
    scene_triangle_report("citadel_island.glb")

    # D. Cycles OptiX AO Bake (1024px base/spire, 512px landmarks) into UVMap_AO -> TEXCOORD_1
    bake_ao_for_object(obj_base, ao_res=1024)
    bake_ao_for_object(obj_spire, ao_res=1024)
    for obj_l in landmark_objs:
        bake_ao_for_object(obj_l, ao_res=512)

    export_glb(out_dir, "citadel_island.glb")

    # E. Bake Grounded Top-Down Contact Shadow WebP (1024x1024, < 150 KB)
    _bake_contact_shadow_webp([obj_base, obj_spire] + landmark_objs, textures_dir)


def verify_exported_glbs(out_dir: Path, textures_dir: Path):
    print("\n=== PASS-2 BINARY GLB & ARTIFACT VERIFICATION ===")
    for p in sorted(out_dir.glob("*.glb")):
        data = p.read_bytes()
        magic, ver, _ = struct.unpack("<III", data[:12])
        assert magic == 0x46546C67 and ver == 2, f"Invalid GLB header for {p}"
        clen, _ = struct.unpack("<II", data[12:20])
        gltf = json.loads(data[20:20 + clen].decode("utf-8"))
        ext = gltf.get("extensionsUsed", [])
        draco_ok = "KHR_draco_mesh_compression" in ext
        assert draco_ok, f"{p.name} missing Draco compression!"

        if p.name == "citadel_island.glb":
            assert p.stat().st_size <= 1_500_000, f"{p.name} exceeds 1.5 MB: {p.stat().st_size}"
            for m in gltf.get("meshes", []):
                attrs = m["primitives"][0]["attributes"]
                assert "TEXCOORD_0" in attrs and "TEXCOORD_1" in attrs, f"{m['name']} missing TEXCOORD_0/1: {attrs}"
            for mat in gltf.get("materials", []):
                occ = mat.get("occlusionTexture")
                assert occ is not None and occ.get("texCoord") == 1, f"{mat['name']} missing occlusionTexture(texCoord=1): {occ}"

        print(f"  OK {p.name}: {p.stat().st_size / 1024.0:.1f} KB, ext={ext}")

    shadow_path = textures_dir / "citadel_contact_shadow.webp"
    assert shadow_path.exists(), "Missing citadel_contact_shadow.webp!"
    assert shadow_path.stat().st_size < 150_000, f"Shadow WebP >= 150KB: {shadow_path.stat().st_size}"
    print(f"  OK {shadow_path.name}: {shadow_path.stat().st_size / 1024.0:.1f} KB")


if __name__ == "__main__":
    cc0_dir, out_dir, textures_dir = parse_args()
    upgrade_sculptural_focal_monolith(cc0_dir, out_dir)
    upgrade_glass_shards(out_dir)
    upgrade_shatter_shards(out_dir)
    upgrade_portal_tunnel(out_dir)
    upgrade_citadel_island(out_dir, textures_dir)
    verify_exported_glbs(out_dir, textures_dir)
    print("[SIGNAL//ZERO PASS-2] All 5 GLBs + contact shadow WebP upgraded & verified!")
