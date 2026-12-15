"""
SIGNAL // ZERO V6 — Blender 5.1+ Dark-Architectural Citadel & Submerged Colossus Builder
Hardware: NVIDIA RTX 3050 Laptop (4GB VRAM) + Blender 5.1+

Upgrades V5 assets cleanly in place:
  1. Re-materials citadel_island.glb from pastel low-poly into dark obsidian, brushed basalt,
     satin titanium, and mineral emerald (#1FB885) architectural channels.
  2. Removes landmark_unilens clutter and clears VinylDeck's obstructing white roof canopy so
     the 33.33 RPM turntable platter & tonearm are 100% visible from hero inspection cameras.
  3. Adds a clean 6th meta shrine plinth (landmark_signal_zero) + 2-row 6-key mechanical
     keyboard deck (landmark_cadence_keys) + orbital ring on Kinema.
  4. Generates citadel_submerged_hand.glb (colossal underwater hand cradling the island seabed)
     from loader_hand_monolith.glb, preserving the 17-bone armature.
  5. Generates citadel_vinyl_underworld.glb (inverted neon-vinyl platter & tonearm assembly).

Usage:
    blender --background --factory-startup --python-exit-code 1 --python blender/upgrade_v6_citadel.py -- --models app/public/assets/models
"""

import sys
import math
from pathlib import Path
import bpy


def parse_args():
    argv = sys.argv
    extra = argv[argv.index("--") + 1:] if "--" in argv else []
    if "--models" in extra and extra.index("--models") + 1 < len(extra):
        return Path(extra[extra.index("--models") + 1]).resolve()
    return Path("app/public/assets/models").resolve()


def make_mat(name, base_color, metallic=0.15, roughness=0.35, coat=0.0, emission=(0, 0, 0, 1), emission_strength=0.0):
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


def export_glb(filepath: Path, export_skins: bool = False, export_apply: bool = True):
    bpy.ops.export_scene.gltf(
        filepath=str(filepath),
        export_format="GLB",
        export_yup=True,
        export_apply=export_apply,
        export_skins=export_skins,
        export_normals=True,
        export_texcoords=True,
        export_image_format="WEBP",
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )


def upgrade_citadel_island(models_dir: Path):
    citadel_path = models_dir / "citadel_island.glb"
    if not citadel_path.exists():
        raise FileNotFoundError(f"Missing V5 baseline model: {citadel_path}")

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(citadel_path))

    # V6 Dark Architectural Palette
    mat_obsidian = make_mat("V6_ObsidianStone", (0.045, 0.065, 0.062, 1.0), metallic=0.22, roughness=0.34, coat=0.35)
    mat_basalt = make_mat("V6_BrushedBasalt", (0.10, 0.125, 0.12, 1.0), metallic=0.18, roughness=0.46)
    mat_titanium = make_mat("V6_SatinTitanium", (0.34, 0.38, 0.37, 1.0), metallic=0.72, roughness=0.26, coat=0.4)
    mat_emerald_glow = make_mat(
        "V6_MineralEmerald",
        (0.08, 0.52, 0.38, 1.0),
        metallic=0.1,
        roughness=0.18,
        emission=(0.12, 0.72, 0.52, 1.0),
        emission_strength=1.45,
    )
    mat_amber_glow = make_mat(
        "V6_MoltenAmber",
        (0.65, 0.32, 0.10, 1.0),
        metallic=0.2,
        roughness=0.22,
        emission=(0.91, 0.51, 0.16, 1.0),
        emission_strength=1.25,
    )
    mat_keycap = make_mat("V6_KeycapMatte", (0.07, 0.09, 0.09, 1.0), metallic=0.1, roughness=0.38, coat=0.25)

    # 1. Remove UniLens pavilion meshes & obstructing VinylDeck canopy roofs
    to_remove = []
    for obj in list(bpy.context.scene.objects):
        lname = obj.name.lower()
        if "unilens" in lname:
            to_remove.append(obj)
        elif "vinyldeck" in lname and any(k in lname for k in ("roof", "canopy", "arch", "hood")):
            to_remove.append(obj)

    for obj in to_remove:
        bpy.data.objects.remove(obj, do_unlink=True)
    print(f"[V6-CITADEL] Removed {len(to_remove)} UniLens / obstructing canopy meshes.")

    # 2. Re-material existing island architecture to Dark Obsidian + Mineral Emerald
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH":
            continue
        lname = obj.name.lower()
        # Preserve foliage/trees with darker botanical tone; re-skin stone/plaza/pavilion shells
        if any(k in lname for k in ("tree", "foliage", "bush")):
            for slot in obj.material_slots:
                if slot.material and slot.material.use_nodes:
                    bsdf = slot.material.node_tree.nodes.get("Principled BSDF")
                    if bsdf:
                        bsdf.inputs["Base Color"].default_value = (0.06, 0.22, 0.16, 1.0)
                        bsdf.inputs["Roughness"].default_value = 0.65
            continue

        if any(k in lname for k in ("ring", "glow", "strip", "beacon", "emissive", "neon")):
            obj.data.materials.clear()
            obj.data.materials.append(mat_emerald_glow)
        elif any(k in lname for k in ("kinema", "globe", "sphere")):
            obj.data.materials.clear()
            obj.data.materials.append(mat_amber_glow if "globe" in lname or "sphere" in lname else mat_basalt)
        elif any(k in lname for k in ("spire", "tower", "foundry")):
            obj.data.materials.clear()
            obj.data.materials.append(mat_titanium)
        elif any(k in lname for k in ("base", "island", "terrace", "cliff", "ground", "ring_walk")):
            obj.data.materials.clear()
            obj.data.materials.append(mat_obsidian)
        else:
            obj.data.materials.clear()
            obj.data.materials.append(mat_basalt)

    # 3. Add clean 6th Meta Shrine ("SIGNAL // ZERO" obsidian monolith plinth in the former UniLens slot)
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.82, depth=0.22, location=(-2.3, -2.2, 0.35))
    plinth = bpy.context.active_object
    plinth.name = "landmark_signal_zero_plinth"
    plinth.data.materials.append(mat_obsidian)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(-2.3, -2.2, 1.05))
    monolith = bpy.context.active_object
    monolith.name = "landmark_signal_zero"
    monolith.scale = (0.42, 0.14, 0.95)
    monolith.rotation_euler = (0.0, 0.0, math.radians(32))
    monolith.data.materials.append(mat_titanium)

    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.58,
        minor_radius=0.035,
        location=(-2.3, -2.2, 1.05),
        rotation=(math.radians(72), 0.0, math.radians(32)),
    )
    halo = bpy.context.active_object
    halo.name = "landmark_signal_zero_halo"
    halo.data.materials.append(mat_emerald_glow)

    # 4. Add explicit 2-row x 3-col mechanical keycap cluster for Cadence live typing
    key_origin = (2.85, -1.75, 0.72)
    key_idx = 0
    for row in range(2):
        for col in range(3):
            kx = key_origin[0] + (col - 1) * 0.34
            ky = key_origin[1] + (row - 0.5) * 0.34
            bpy.ops.mesh.primitive_cube_add(size=0.26, location=(kx, ky, key_origin[2]))
            key = bpy.context.active_object
            key.name = f"cadence_key_{key_idx}"
            key.scale = (1.0, 1.0, 0.55)
            key.data.materials.append(mat_keycap)
            key_idx += 1

    export_glb(citadel_path, export_skins=False, export_apply=True)
    print(f"[V6-CITADEL] Exported upgraded dark-architectural Citadel -> {citadel_path}")


def build_submerged_colossus_hand(models_dir: Path):
    hand_path = models_dir / "loader_hand_monolith.glb"
    if not hand_path.exists():
        print(f"[V6-COLOSSUS] Skipping: {hand_path} not found.")
        return

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(hand_path))

    mat_submerged = make_mat(
        "V6_SubmergedColossus",
        base_color=(0.03, 0.14, 0.12, 1.0),
        metallic=0.35,
        roughness=0.28,
        coat=0.65,
        emission=(0.08, 0.65, 0.46, 1.0),
        emission_strength=0.32,
    )

    for obj in bpy.context.scene.objects:
        if obj.type == "MESH":
            obj.data.materials.clear()
            obj.data.materials.append(mat_submerged)
            with bpy.context.temp_override(active_object=obj, selected_objects=[obj]):
                bpy.ops.object.shade_smooth()

    out_path = models_dir / "citadel_submerged_hand.glb"
    export_glb(out_path, export_skins=True, export_apply=False)
    print(f"[V6-COLOSSUS] Exported submerged rigged colossus hand -> {out_path}")


def build_vinyl_underworld(models_dir: Path):
    """Creates a dedicated hero 33.33 RPM vinyl deck assembly for the inverted VinylDeck dimension."""
    bpy.ops.wm.read_factory_settings(use_empty=True)

    mat_chassis = make_mat("VinylChassis", (0.04, 0.05, 0.05, 1.0), metallic=0.45, roughness=0.25, coat=0.5)
    mat_vinyl = make_mat("VinylRecord", (0.015, 0.015, 0.018, 1.0), metallic=0.15, roughness=0.14, coat=0.9)
    mat_label = make_mat(
        "VinylLabelEmerald",
        (0.10, 0.55, 0.40, 1.0),
        metallic=0.1,
        roughness=0.25,
        emission=(0.12, 0.72, 0.52, 1.0),
        emission_strength=0.9,
    )
    mat_arm = make_mat("VinylTonearm", (0.78, 0.80, 0.82, 1.0), metallic=0.92, roughness=0.18)

    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=2.6, depth=0.32, location=(0, 0, 0))
    chassis = bpy.context.active_object
    chassis.name = "vinyl_underworld_chassis"
    chassis.data.materials.append(mat_chassis)

    bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=2.25, depth=0.08, location=(0, 0, 0.22))
    platter = bpy.context.active_object
    platter.name = "vinyl_underworld_platter"
    platter.data.materials.append(mat_vinyl)

    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.72, depth=0.095, location=(0, 0, 0.225))
    label = bpy.context.active_object
    label.name = "vinyl_underworld_label"
    label.parent = platter
    label.data.materials.append(mat_label)

    # Tonearm assembly
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.22, depth=0.35, location=(2.15, -1.25, 0.34))
    pivot = bpy.context.active_object
    pivot.name = "vinyl_tonearm_pivot"
    pivot.data.materials.append(mat_arm)

    bpy.ops.mesh.primitive_cylinder_add(
        vertices=16,
        radius=0.045,
        depth=2.45,
        location=(1.35, -0.35, 0.44),
        rotation=(math.radians(90), 0.0, math.radians(38)),
    )
    arm = bpy.context.active_object
    arm.name = "vinyl_tonearm_bar"
    arm.parent = pivot
    arm.data.materials.append(mat_arm)

    out_path = models_dir / "citadel_vinyl_underworld.glb"
    export_glb(out_path, export_skins=False, export_apply=True)
    print(f"[V6-VINYL] Exported inverted VinylDeck underworld -> {out_path}")


if __name__ == "__main__":
    m_dir = parse_args()
    upgrade_citadel_island(m_dir)
    build_submerged_colossus_hand(m_dir)
    build_vinyl_underworld(m_dir)
