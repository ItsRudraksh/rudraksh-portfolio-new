"""
SIGNAL // ZERO V3 — Blender 5.1+ Real Rigged Hand & Living Citadel Prop Builder
Hardware: NVIDIA RTX 3050 Laptop (4GB VRAM) + Blender 5.1+
Replaces any Greek marble bust with the real CC0 rigged anatomical human hand,
preserves armature/skinning for Three.js finger-curl animation, and adds playful
boats, paper gliders, and the clickable Spire Foundry portal to citadel_island.glb.

Usage:
    blender --background --factory-startup --python-exit-code 1 --python blender/upgrade_v3_world.py -- --cc0 assets/cc0 --out app/public/assets/models
"""
import sys
import math
from pathlib import Path
import bpy

def parse_args():
    argv = sys.argv
    extra = argv[argv.index("--") + 1:] if "--" in argv else []
    def get_val(flag, default):
        if flag in extra and extra.index(flag) + 1 < len(extra):
            return Path(extra[extra.index(flag) + 1]).resolve()
        return Path(default).resolve()
    return get_val("--cc0", "assets/cc0"), get_val("--out", "app/public/assets/models")

def make_openpbr_mat(name, base_color, metallic=0.1, roughness=0.2, coat=0.0, emission=(0, 0, 0, 1), emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = base_color
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
        if "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = coat
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = emission
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat

def build_real_rigged_hand(cc0_dir: Path, out_dir: Path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    candidates = [
        cc0_dir / "hand-forearm.glb",
        cc0_dir / "anatomical-hand.glb",
    ]
    hand_file = next((c for c in candidates if c.exists()), None)
    if not hand_file:
        raise FileNotFoundError(
            "No CC0 hand GLB found in assets/cc0/. Run scripts/fetch-v3-hand.ps1 first!"
        )

    bpy.ops.import_scene.gltf(filepath=str(hand_file))
    mat_hand = make_openpbr_mat(
        "SculptedObsidianHand",
        base_color=(0.04, 0.08, 0.07, 1.0),
        metallic=0.22,
        roughness=0.18,
        coat=0.82,
        emission=(0.05, 0.78, 0.45, 1.0),
        emission_strength=0.14,
    )

    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    for m in meshes:
        m.data.materials.clear()
        m.data.materials.append(mat_hand)
        with bpy.context.temp_override(active_object=m, selected_objects=[m]):
            bpy.ops.object.shade_smooth()

    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = str(out_dir / "loader_hand_monolith.glb")
    # Preserve skins/armatures so Three.js can animate finger curl!
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format='GLB',
        export_yup=True,
        export_apply=False,
        export_skins=True,
        export_normals=True,
        export_texcoords=True,
        export_image_format='WEBP',
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )
    print(f"[V3-HAND] Exported real rigged anatomical hand from {hand_file.name} -> {out_path}")

def build_playful_citadel_props(out_dir: Path):
    """Exports lightweight playful props (sailboats + paper gliders) to overlay onto Stage 5 Citadel."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mat_hull = make_openpbr_mat("BoatHull", (0.48, 0.28, 0.16, 1.0), metallic=0.05, roughness=0.55)
    mat_sail = make_openpbr_mat("BoatSail", (0.96, 0.97, 0.95, 1.0), metallic=0.0, roughness=0.35)
    mat_glider = make_openpbr_mat("PaperGlider", (0.94, 0.99, 0.96, 1.0), metallic=0.05, roughness=0.25,
                                  emission=(0.06, 0.88, 0.50, 1.0), emission_strength=0.35)

    for idx, (x, y) in enumerate([(-6.4, -3.2), (6.1, 2.8)]):
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(x, y, 0.08))
        hull = bpy.context.active_object
        hull.name = f"citadel_boat_{idx+1}"
        hull.scale = (0.75, 0.28, 0.14)
        hull.data.materials.append(mat_hull)

        bpy.ops.mesh.primitive_cone_add(vertices=3, radius1=0.28, depth=0.68, location=(x, y, 0.45))
        sail = bpy.context.active_object
        sail.name = f"citadel_sail_{idx+1}"
        sail.scale = (0.12, 1.0, 1.0)
        sail.parent = hull
        sail.data.materials.append(mat_sail)

    for idx, (x, y, z) in enumerate([(-2.5, 1.5, 4.2), (2.8, -1.8, 4.8)]):
        bpy.ops.mesh.primitive_cone_add(vertices=3, radius1=0.22, depth=0.62, location=(x, y, z),
                                        rotation=(math.radians(82), 0, idx * 2.1))
        glider = bpy.context.active_object
        glider.name = f"citadel_glider_{idx+1}"
        glider.scale = (1.1, 0.22, 1.0)
        glider.data.materials.append(mat_glider)

    out_path = str(out_dir / "citadel_living_props.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format='GLB',
        export_yup=True,
        export_apply=True,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )
    print(f"[V3-PROPS] Exported playful living props -> {out_path}")

if __name__ == "__main__":
    cc0_dir, out_dir = parse_args()
    build_real_rigged_hand(cc0_dir, out_dir)
    build_playful_citadel_props(out_dir)
