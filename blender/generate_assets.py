"""
STRIKE ZONE — Blender 4.0 Tactical 3D Asset Generator
=====================================================
Generates high-craft, PBR-shaded, articulated .glb models in ../public/models/:
  Operators (articulated limbs, distinct silhouettes, TeamAccent material):
    op_vanguard.glb, op_breacher.glb, op_phantom.glb, op_ghost.glb
  Weapons (muzzle along -Y in Blender -> +Z in Three.js, grip near origin):
    gun_m416.glb, gun_akm.glb, gun_mp5.glb, gun_s12k.glb, gun_deagle.glb
  Map Architecture & Props (enterable buildings with real doors/windows):
    house_compound_2f.glb, house_villa_1f.glb, warehouse.glb, watchtower.glb
    container_blue.glb, container_red.glb, container_yellow.glb
    crate_wood.glb, crate_military.glb, sandbag_wall.glb, concrete_barrier.glb
    oil_drum_red.glb, oil_drum_blue.glb, jeep_wreck.glb, perimeter_wall.glb
    tree_palm.glb, tree_cypress.glb, rock_cluster.glb
    medkit_crate.glb, ammo_box.glb

Run headless:
    blender --background --python blender/generate_assets.py
"""

import os
import math
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
MODELS_DIR = os.path.normpath(os.path.join(SCRIPT_DIR, "..", "public", "models"))
os.makedirs(MODELS_DIR, exist_ok=True)


# ---------------------------------------------------------------------------
# Scene, Material & Geometry Helpers
# ---------------------------------------------------------------------------

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, roughness=0.55, metallic=0.0, emission=None, emission_strength=0.0, alpha=1.0):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        mat.blend_method = 'BLEND' if hasattr(mat, 'blend_method') else 'HASHED'
    if emission is not None and emission_strength > 0.0:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def add_bevel_box(name, size, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.015, segments=1, mat=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    scale_mat = Matrix.Diagonal((size[0], size[1], size[2], 1.0))
    bmesh.ops.transform(bm, matrix=scale_mat, verts=bm.verts)
    if bevel > 0.0:
        lim = min(size) * 0.38
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=min(bevel, lim),
            segments=segments,
            affect='EDGES',
            clamp_overlap=True,
        )
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    bpy.context.collection.objects.link(obj)
    if mat:
        obj.data.materials.append(mat)
    for p in mesh.polygons:
        p.use_smooth = segments >= 2
    return obj


def add_cyl(name, radius, depth, verts=16, loc=(0, 0, 0), rot=(0, 0, 0), mat=None, radius2=None, smooth=True):
    bm = bmesh.new()
    r2 = radius if radius2 is None else radius2
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=verts,
        radius1=radius,
        radius2=r2,
        depth=depth,
    )
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    bpy.context.collection.objects.link(obj)
    if mat:
        obj.data.materials.append(mat)
    for p in mesh.polygons:
        p.use_smooth = smooth
    return obj


def add_sphere(name, radius, loc=(0, 0, 0), scale=(1, 1, 1), segs=14, rings=10, mat=None, smooth=True):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=radius)
    bmesh.ops.transform(bm, matrix=Matrix.Diagonal((scale[0], scale[1], scale[2], 1.0)), verts=bm.verts)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    bpy.context.collection.objects.link(obj)
    if mat:
        obj.data.materials.append(mat)
    for p in mesh.polygons:
        p.use_smooth = smooth
    return obj


def add_wedge(name, size, loc=(0, 0, 0), rot=(0, 0, 0), mat=None):
    """Triangular prism ramp rising from -Y (low) to +Y (high)."""
    hx, hy, hz = size[0] * 0.5, size[1] * 0.5, size[2] * 0.5
    verts = [
        (-hx, -hy, -hz), (hx, -hy, -hz),
        (-hx, hy, -hz), (hx, hy, -hz),
        (-hx, hy, hz), (hx, hy, hz),
    ]
    faces = [
        (0, 1, 3, 2),
        (2, 3, 5, 4),
        (0, 4, 5, 1),
        (0, 2, 4),
        (1, 5, 3),
    ]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    bpy.context.collection.objects.link(obj)
    if mat:
        obj.data.materials.append(mat)
    return obj


def join_with_pivot(objs, name, pivot=(0, 0, 0)):
    """Join a list of objects into one mesh whose origin is placed cleanly at `pivot`."""
    objs = [o for o in objs if o is not None]
    if not objs:
        return None
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    joined = bpy.context.view_layer.objects.active
    joined.name = name
    # Shift vertices so object origin lands at `pivot` while world positions stay identical
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    px, py, pz = pivot
    offset = Vector((-px, -py, -pz))
    for v in joined.data.vertices:
        v.co += offset
    joined.data.update()
    joined.location = pivot
    return joined


def export_glb(filename, join_all=False):
    filepath = os.path.join(MODELS_DIR, filename)
    bpy.ops.object.select_all(action='DESELECT')
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    if join_all and len(meshes) > 1:
        for o in meshes:
            o.select_set(True)
        bpy.context.view_layer.objects.active = meshes[0]
        bpy.ops.object.join()
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        meshes = [bpy.context.view_layer.objects.active]
    for o in meshes:
        o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format='GLB',
        use_selection=True,
        export_yup=True,
        export_apply=False,
        export_materials='EXPORT',
        export_texcoords=True,
        export_normals=True,
    )
    print(f"[EXPORT] {filename} ({len(meshes)} mesh node(s))")


# ---------------------------------------------------------------------------
# Palette Factory
# ---------------------------------------------------------------------------

def get_common_mats():
    return {
        # Operator materials
        "skin": make_mat("Skin", (0.76, 0.56, 0.42), 0.72),
        "skin_dark": make_mat("SkinDark", (0.42, 0.28, 0.20), 0.72),
        "uniform_slate": make_mat("UniformSlate", (0.18, 0.22, 0.25), 0.85),
        "uniform_olive": make_mat("UniformOlive", (0.24, 0.28, 0.19), 0.85),
        "uniform_sand": make_mat("UniformSand", (0.48, 0.42, 0.31), 0.88),
        "uniform_charcoal": make_mat("UniformCharcoal", (0.11, 0.12, 0.14), 0.82),
        "armor_dark": make_mat("ArmorDark", (0.13, 0.14, 0.16), 0.48, 0.25),
        "armor_olive": make_mat("ArmorOlive", (0.21, 0.25, 0.18), 0.52, 0.18),
        "armor_sand": make_mat("ArmorSand", (0.55, 0.46, 0.33), 0.56, 0.12),
        "armor_titanium": make_mat("ArmorTitanium", (0.34, 0.37, 0.41), 0.35, 0.65),
        "leather": make_mat("Leather", (0.16, 0.11, 0.08), 0.65),
        "boot": make_mat("Boot", (0.09, 0.08, 0.07), 0.72),
        "visor": make_mat("Visor", (0.08, 0.12, 0.18), 0.10, 0.85),
        "visor_amber": make_mat("VisorAmber", (0.92, 0.58, 0.12), 0.12, 0.75, emission=(0.95, 0.55, 0.1), emission_strength=0.4),
        "nvg_glow": make_mat("NVGGlow", (0.18, 0.98, 0.45), 0.15, 0.1, emission=(0.15, 1.0, 0.42), emission_strength=2.2),
        "skull_bone": make_mat("SkullBone", (0.86, 0.84, 0.78), 0.62),
        "shell_red": make_mat("ShellRed", (0.78, 0.10, 0.08), 0.35, 0.1),
        "brass": make_mat("Brass", (0.82, 0.66, 0.24), 0.28, 0.88),
        # Shared dynamically tinted team accent material
        "team": make_mat("TeamAccent", (0.18, 0.52, 0.98), 0.38, 0.22, emission=(0.12, 0.42, 0.95), emission_strength=0.35),
        # Weapon materials
        "gun_black": make_mat("GunBlack", (0.09, 0.10, 0.11), 0.38, 0.78),
        "gun_steel": make_mat("GunSteel", (0.28, 0.30, 0.33), 0.28, 0.88),
        "gun_chrome": make_mat("GunChrome", (0.76, 0.78, 0.81), 0.18, 0.94),
        "gun_tan": make_mat("GunTan", (0.58, 0.48, 0.34), 0.52, 0.12),
        "gun_wood": make_mat("GunWood", (0.42, 0.21, 0.09), 0.48, 0.05),
        "gun_polymer": make_mat("GunPolymer", (0.14, 0.15, 0.16), 0.62, 0.08),
        "gun_reddot": make_mat("GunRedDot", (1.0, 0.12, 0.10), 0.1, 0.0, emission=(1.0, 0.14, 0.10), emission_strength=3.5),
        "gun_greenfiber": make_mat("GunGreenFiber", (0.2, 1.0, 0.3), 0.1, 0.0, emission=(0.2, 1.0, 0.3), emission_strength=3.0),
        "optic_glass": make_mat("OpticGlass", (0.12, 0.32, 0.42), 0.05, 0.1, alpha=0.38),
        # Map materials
        "stucco_warm": make_mat("StuccoWarm", (0.80, 0.71, 0.56), 0.88),
        "stucco_cream": make_mat("StuccoCream", (0.85, 0.80, 0.69), 0.86),
        "stucco_ochre": make_mat("StuccoOchre", (0.74, 0.58, 0.40), 0.88),
        "concrete": make_mat("Concrete", (0.56, 0.56, 0.54), 0.90),
        "concrete_dark": make_mat("ConcreteDark", (0.34, 0.35, 0.36), 0.92),
        "terracotta": make_mat("Terracotta", (0.68, 0.31, 0.20), 0.78),
        "trim_brown": make_mat("TrimBrown", (0.32, 0.22, 0.15), 0.75),
        "window_dark": make_mat("WindowDark", (0.12, 0.16, 0.20), 0.22, 0.45),
        "metal_blue": make_mat("MetalBlue", (0.16, 0.34, 0.54), 0.46, 0.58),
        "metal_red": make_mat("MetalRed", (0.64, 0.18, 0.16), 0.48, 0.55),
        "metal_yellow": make_mat("MetalYellow", (0.78, 0.56, 0.14), 0.48, 0.42),
        "metal_slate": make_mat("MetalSlate", (0.31, 0.36, 0.41), 0.45, 0.65),
        "metal_rust": make_mat("MetalRust", (0.48, 0.27, 0.17), 0.72, 0.42),
        "steel_dark": make_mat("SteelDark", (0.17, 0.19, 0.22), 0.42, 0.80),
        "wood_crate": make_mat("WoodCrate", (0.56, 0.41, 0.23), 0.82),
        "wood_dark": make_mat("WoodDark", (0.34, 0.23, 0.12), 0.84),
        "mil_olive": make_mat("MilOlive", (0.28, 0.34, 0.21), 0.62, 0.24),
        "sandbag": make_mat("Sandbag", (0.64, 0.55, 0.39), 0.94),
        "hazard_yellow": make_mat("HazardYellow", (0.92, 0.72, 0.12), 0.55, 0.08),
        "rubber": make_mat("Rubber", (0.08, 0.08, 0.09), 0.88),
        "palm_bark": make_mat("PalmBark", (0.42, 0.31, 0.20), 0.94),
        "foliage": make_mat("Foliage", (0.20, 0.44, 0.19), 0.78),
        "foliage_dark": make_mat("FoliageDark", (0.14, 0.32, 0.15), 0.82),
        "rock": make_mat("Rock", (0.58, 0.49, 0.38), 0.95),
        "white": make_mat("White", (0.94, 0.94, 0.94), 0.40),
        "med_red": make_mat("MedRed", (0.92, 0.16, 0.16), 0.35, 0.0, emission=(0.95, 0.15, 0.15), emission_strength=0.6),
        "ammo_glow": make_mat("AmmoGlow", (0.96, 0.72, 0.12), 0.35, 0.2, emission=(0.96, 0.72, 0.12), emission_strength=0.6),
    }


# ---------------------------------------------------------------------------
# Operators (4 Distinct Articulated Tactical Player Models)
# ---------------------------------------------------------------------------

def build_operator(variant):
    """
    Articulated operator facing -Y, feet at z=0, height ~1.78m.
    Exported with named pivot-centered parts: Head, Torso, ArmL, ArmR, LegL, LegR.
    """
    clear_scene()
    m = get_common_mats()

    # Palette per operator archetype
    if variant == "vanguard":
        uni, armor, skin = m["uniform_olive"], m["armor_dark"], m["skin"]
        boot, helmet_mat = m["boot"], m["armor_olive"]
    elif variant == "breacher":
        uni, armor, skin = m["uniform_slate"], m["armor_titanium"], m["skin_dark"]
        boot, helmet_mat = m["boot"], m["armor_dark"]
    elif variant == "phantom":
        uni, armor, skin = m["uniform_sand"], m["armor_sand"], m["skin"]
        boot, helmet_mat = m["leather"], m["uniform_sand"]
    else:  # ghost
        uni, armor, skin = m["uniform_charcoal"], m["armor_dark"], m["skin"]
        boot, helmet_mat = m["boot"], m["armor_dark"]

    # --- LEGS (pivot at hip z=0.86, x=+/-0.13) ---
    for side, sx in (("LegL", -0.13), ("LegR", 0.13)):
        parts = []
        thigh_w = 0.165 if variant == "breacher" else 0.14
        parts.append(add_bevel_box("thigh", (thigh_w, 0.155, 0.39), (sx, 0, 0.67), bevel=0.04, segments=2, mat=uni))
        # Knee pad
        parts.append(add_bevel_box("knee", (thigh_w * 0.76, 0.06, 0.11), (sx, -0.075, 0.49), bevel=0.02, segments=2, mat=armor))
        # Thigh holster / ammo pouch on right/left
        if side == "LegR":
            parts.append(add_bevel_box("holster", (0.06, 0.11, 0.18), (sx + 0.085, 0.0, 0.67), bevel=0.015, mat=m["leather"]))
        elif variant in ("breacher", "ghost"):
            parts.append(add_bevel_box("thighplate", (0.055, 0.13, 0.22), (sx - 0.085, 0.0, 0.68), bevel=0.015, mat=armor))
        # Team accent thigh strap
        parts.append(add_bevel_box("tstrap", (thigh_w + 0.015, 0.168, 0.045), (sx, 0, 0.61), bevel=0.008, mat=m["team"]))
        # Shin
        parts.append(add_bevel_box("shin", (thigh_w * 0.85, 0.135, 0.34), (sx, 0.01, 0.30), bevel=0.035, segments=2, mat=uni))
        # Combat boot
        parts.append(add_bevel_box("boot_shaft", (0.125, 0.145, 0.16), (sx, 0.01, 0.11), bevel=0.025, segments=2, mat=boot))
        parts.append(add_bevel_box("boot_foot", (0.13, 0.25, 0.09), (sx, -0.045, 0.045), bevel=0.025, segments=2, mat=boot))
        parts.append(add_bevel_box("boot_sole", (0.136, 0.26, 0.03), (sx, -0.045, 0.015), bevel=0.008, mat=m["rubber"]))
        join_with_pivot(parts, side, pivot=(sx, 0.0, 0.86))

    # --- TORSO (pivot at waist z=0.88) ---
    torso_parts = []
    tw = 0.42 if variant == "breacher" else (0.35 if variant == "phantom" else 0.38)
    # Pelvis & tactical belt
    torso_parts.append(add_bevel_box("pelvis", (tw * 0.92, 0.22, 0.18), (0, 0, 0.89), bevel=0.04, segments=2, mat=uni))
    torso_parts.append(add_bevel_box("belt", (tw * 0.98, 0.245, 0.065), (0, 0, 0.94), bevel=0.012, mat=m["leather"]))
    torso_parts.append(add_bevel_box("buckle", (0.075, 0.03, 0.055), (0, -0.125, 0.94), bevel=0.008, mat=m["armor_titanium"]))
    # Belt side pouches
    for bx in (-tw * 0.48, tw * 0.48):
        torso_parts.append(add_bevel_box("bpouch", (0.06, 0.11, 0.10), (bx, -0.01, 0.93), bevel=0.012, mat=armor))
    # Core chest/abdomen
    torso_parts.append(add_bevel_box("chest", (tw, 0.24, 0.46), (0, 0, 1.19), bevel=0.05, segments=2, mat=uni))
    # Plate carrier / armored vest
    vest_d = 0.30 if variant == "breacher" else 0.275
    torso_parts.append(add_bevel_box("vest", (tw * 0.95, vest_d, 0.38), (0, -0.008, 1.21), bevel=0.035, segments=2, mat=armor))
    # Shoulder straps
    for sx in (-0.12, 0.12):
        torso_parts.append(add_bevel_box("strap", (0.065, vest_d * 0.82, 0.09), (sx, 0, 1.40), bevel=0.012, mat=m["leather"]))
    # Team accent chest patch & back chevron bar (super clear team readability!)
    torso_parts.append(add_bevel_box("t_chest", (tw * 0.68, 0.026, 0.075), (0, -vest_d * 0.5 - 0.008, 1.31), bevel=0.006, mat=m["team"]))
    torso_parts.append(add_bevel_box("t_back", (tw * 0.62, 0.026, 0.09), (0, vest_d * 0.5 + 0.005, 1.29), bevel=0.006, mat=m["team"]))
    # Neck
    torso_parts.append(add_cyl("neck", 0.072, 0.12, verts=12, loc=(0, 0, 1.44), mat=skin))

    # Variant-specific chest & backpack silhouette gear
    if variant == "vanguard":
        # 3 front STANAG mag pouches
        for mx in (-0.095, 0.0, 0.095):
            torso_parts.append(add_bevel_box("magp", (0.072, 0.055, 0.13), (mx, -vest_d * 0.5 - 0.02, 1.15), bevel=0.01, mat=m["armor_olive"]))
        # Tactical backpack + radio whip antenna
        torso_parts.append(add_bevel_box("pack", (0.28, 0.14, 0.34), (0, vest_d * 0.5 + 0.055, 1.21), bevel=0.03, segments=2, mat=m["armor_olive"]))
        torso_parts.append(add_cyl("antenna", 0.010, 0.42, verts=8, loc=(0.11, vest_d * 0.5 + 0.07, 1.54), rot=(0.08, 0.05, 0), mat=m["steel_dark"]))
    elif variant == "breacher":
        # Heavy ballistic collar gorget
        torso_parts.append(add_bevel_box("collar", (0.34, 0.27, 0.12), (0, 0, 1.43), bevel=0.025, mat=armor))
        # Diagonal bandolier with red shotgun shells!
        for i in range(6):
            t = (i - 2.5) * 0.052
            torso_parts.append(add_cyl(f"sh_{i}", 0.014, 0.062, verts=8, loc=(t, -vest_d * 0.5 - 0.024, 1.17 + t * 0.65), rot=(0, 0.55, 0), mat=m["shell_red"]))
        # Heavy armored backpack unit
        torso_parts.append(add_bevel_box("pack", (0.34, 0.17, 0.36), (0, vest_d * 0.5 + 0.075, 1.22), bevel=0.035, segments=2, mat=armor))
        torso_parts.append(add_cyl("can1", 0.045, 0.24, verts=12, loc=(-0.11, vest_d * 0.5 + 0.17, 1.22), mat=m["team"]))
        torso_parts.append(add_cyl("can2", 0.045, 0.24, verts=12, loc=(0.11, vest_d * 0.5 + 0.17, 1.22), mat=m["gun_steel"]))
    elif variant == "phantom":
        # Wrapped tactical shemagh scarf around neck
        torso_parts.append(add_sphere("scarf", 0.135, loc=(0, -0.01, 1.42), scale=(1.18, 1.05, 0.65), mat=m["stucco_ochre"]))
        # Slim double SMG mag pouches
        for mx in (-0.085, 0.085):
            torso_parts.append(add_bevel_box("smgp", (0.09, 0.045, 0.12), (mx, -vest_d * 0.5 - 0.015, 1.16), bevel=0.01, mat=m["leather"]))
        # Compact radio pack
        torso_parts.append(add_bevel_box("rpack", (0.21, 0.10, 0.26), (0, vest_d * 0.5 + 0.04, 1.24), bevel=0.025, mat=m["leather"]))
        torso_parts.append(add_cyl("r_ant", 0.009, 0.32, verts=8, loc=(-0.08, vest_d * 0.5 + 0.05, 1.48), mat=m["steel_dark"]))
    else:  # ghost
        # Twin ammo drum pouches
        for mx in (-0.08, 0.08):
            torso_parts.append(add_cyl("drum", 0.062, 0.09, verts=12, loc=(mx, -vest_d * 0.5 - 0.025, 1.16), rot=(math.pi / 2, 0, 0), mat=m["gun_black"]))
        # Draped stealth cloak/mantle over upper shoulders & back
        torso_parts.append(add_bevel_box("mantle", (0.44, 0.06, 0.42), (0, vest_d * 0.5 + 0.03, 1.18), rot=(0.14, 0, 0), bevel=0.018, mat=m["uniform_charcoal"]))
        torso_parts.append(add_bevel_box("mantle_trim", (0.36, 0.025, 0.04), (0, vest_d * 0.5 + 0.08, 1.02), rot=(0.14, 0, 0), bevel=0.006, mat=m["team"]))

    join_with_pivot(torso_parts, "Torso", pivot=(0.0, 0.0, 0.88))

    # --- ARMS (pivot at shoulder z=1.36, x=+/- (tw*0.5 + 0.07)) ---
    arm_x = tw * 0.5 + 0.075
    for side, sx in (("ArmL", -arm_x), ("ArmR", arm_x)):
        parts = []
        # Shoulder pauldron armor (larger on Breacher)
        ps = (0.165, 0.165, 0.14) if variant == "breacher" else (0.135, 0.135, 0.115)
        parts.append(add_bevel_box("pauldron", ps, (sx, 0, 1.35), bevel=0.03, segments=2, mat=armor))
        # Team accent shoulder stripe
        sign = -1 if sx < 0 else 1
        parts.append(add_bevel_box("t_arm", (0.028, ps[1] * 0.88, 0.048), (sx + sign * ps[0] * 0.5, 0, 1.35), bevel=0.006, mat=m["team"]))
        # Upper arm
        parts.append(add_bevel_box("uarm", (0.11, 0.11, 0.25), (sx, 0, 1.21), bevel=0.03, segments=2, mat=uni))
        # Elbow pad
        parts.append(add_bevel_box("elbow", (0.095, 0.095, 0.075), (sx, 0.02, 1.08), bevel=0.02, mat=armor))
        # Forearm angled slightly forward
        parts.append(add_bevel_box("farm", (0.098, 0.24, 0.098), (sx * 0.96, -0.10, 1.05), bevel=0.028, segments=2, mat=uni))
        # Tactical glove
        parts.append(add_bevel_box("hand", (0.092, 0.11, 0.088), (sx * 0.93, -0.24, 1.05), bevel=0.025, segments=2, mat=m["armor_dark"]))
        join_with_pivot(parts, side, pivot=(sx, 0.0, 1.36))

    # --- HEAD (pivot at neck z=1.48) ---
    head_parts = []
    head_parts.append(add_sphere("skull", 0.118, loc=(0, 0, 1.59), scale=(0.95, 1.02, 1.08), segs=16, rings=12, mat=skin))
    if variant == "vanguard":
        # High-cut FAST ballistic helmet
        head_parts.append(add_sphere("helm", 0.136, loc=(0, 0.01, 1.625), scale=(1.02, 1.08, 0.92), segs=16, rings=10, mat=helmet_mat))
        head_parts.append(add_bevel_box("helm_rim", (0.25, 0.26, 0.055), (0, 0.01, 1.59), bevel=0.015, mat=helmet_mat))
        # Tinted tactical goggles
        head_parts.append(add_bevel_box("goggles", (0.20, 0.075, 0.078), (0, -0.095, 1.60), bevel=0.018, mat=m["visor"]))
        # NVG mount
        head_parts.append(add_bevel_box("nvg_m", (0.065, 0.045, 0.06), (0, -0.125, 1.675), bevel=0.008, mat=m["gun_black"]))
        # Headset earcups
        for ex in (-0.128, 0.128):
            head_parts.append(add_cyl("ear", 0.048, 0.045, verts=12, loc=(ex, 0.01, 1.57), rot=(0, math.pi / 2, 0), mat=m["armor_dark"]))
        # Team helmet band
        head_parts.append(add_bevel_box("t_helm", (0.265, 0.24, 0.032), (0, 0.015, 1.66), bevel=0.006, mat=m["team"]))
    elif variant == "breacher":
        # Heavy EOD blast helmet + thick armored visor shield
        head_parts.append(add_sphere("helm", 0.148, loc=(0, 0.01, 1.62), scale=(1.06, 1.10, 0.98), segs=16, rings=10, mat=helmet_mat))
        head_parts.append(add_bevel_box("jaw_guard", (0.24, 0.15, 0.11), (0, -0.075, 1.535), bevel=0.02, mat=m["armor_titanium"]))
        head_parts.append(add_bevel_box("blast_visor", (0.245, 0.045, 0.085), (0, -0.135, 1.61), bevel=0.01, mat=m["visor_amber"]))
        head_parts.append(add_bevel_box("brow", (0.265, 0.07, 0.04), (0, -0.125, 1.675), bevel=0.008, mat=m["team"]))
    elif variant == "phantom":
        # Face mask wrap + tactical hood/cap + glowing triple-lens NVG!
        head_parts.append(add_bevel_box("mask", (0.205, 0.18, 0.12), (0, -0.025, 1.545), bevel=0.03, segments=2, mat=m["uniform_sand"]))
        head_parts.append(add_sphere("hood", 0.138, loc=(0, 0.02, 1.63), scale=(1.02, 1.12, 0.96), segs=16, rings=10, mat=m["armor_sand"]))
        head_parts.append(add_bevel_box("t_helm", (0.23, 0.22, 0.032), (0, 0.0, 1.68), bevel=0.006, mat=m["team"]))
        # Dual/Triple NVG goggles glowing bright green
        head_parts.append(add_bevel_box("nvg_bar", (0.18, 0.06, 0.045), (0, -0.13, 1.635), bevel=0.008, mat=m["gun_black"]))
        for gx in (-0.062, 0.0, 0.062):
            head_parts.append(add_cyl("lens_body", 0.026, 0.07, verts=12, loc=(gx, -0.155, 1.622), rot=(math.pi / 2, 0, 0), mat=m["gun_black"]))
            head_parts.append(add_cyl("lens_glow", 0.020, 0.015, verts=12, loc=(gx, -0.19, 1.622), rot=(math.pi / 2, 0, 0), mat=m["nvg_glow"]))
    else:  # ghost
        # Balaclava + sculpted skull faceplate + comms headset
        head_parts.append(add_sphere("bala", 0.125, loc=(0, 0.0, 1.595), scale=(0.98, 1.04, 1.08), segs=14, rings=10, mat=m["uniform_charcoal"]))
        head_parts.append(add_bevel_box("skull_mask", (0.17, 0.065, 0.13), (0, -0.10, 1.555), bevel=0.02, segments=2, mat=m["skull_bone"]))
        head_parts.append(add_bevel_box("eye_visor", (0.185, 0.055, 0.05), (0, -0.105, 1.625), bevel=0.01, mat=m["visor"]))
        head_parts.append(add_sphere("helm", 0.136, loc=(0, 0.015, 1.64), scale=(1.01, 1.06, 0.88), segs=16, rings=10, mat=m["armor_dark"]))
        head_parts.append(add_bevel_box("t_helm", (0.25, 0.24, 0.032), (0, 0.01, 1.665), bevel=0.006, mat=m["team"]))
        for ex in (-0.128, 0.128):
            head_parts.append(add_cyl("ear", 0.048, 0.042, verts=12, loc=(ex, 0.01, 1.585), rot=(0, math.pi / 2, 0), mat=m["gun_steel"]))
        head_parts.append(add_cyl("mic", 0.009, 0.13, verts=8, loc=(-0.10, -0.075, 1.55), rot=(math.pi / 2, 0, -0.45), mat=m["gun_black"]))

    join_with_pivot(head_parts, "Head", pivot=(0.0, 0.0, 1.48))

    export_glb(f"op_{variant}.glb", join_all=False)


# ---------------------------------------------------------------------------
# Weapons (5 Crisp Tactical Firearms — muzzle pointing -Y, grip near origin)
# ---------------------------------------------------------------------------

def build_m416():
    clear_scene()
    m = get_common_mats()
    # Receiver
    add_bevel_box("upper", (0.058, 0.24, 0.078), (0, -0.06, 0.065), bevel=0.008, mat=m["gun_black"])
    add_bevel_box("lower", (0.054, 0.19, 0.064), (0, -0.04, 0.018), bevel=0.006, mat=m["gun_tan"])
    # Buffer tube & adjustable crane stock (+Y)
    add_cyl("buffer", 0.020, 0.20, verts=12, loc=(0, 0.14, 0.055), rot=(math.pi / 2, 0, 0), mat=m["gun_black"])
    add_bevel_box("stock", (0.048, 0.13, 0.13), (0, 0.22, 0.028), bevel=0.01, mat=m["gun_tan"])
    add_bevel_box("stock_pad", (0.052, 0.022, 0.14), (0, 0.29, 0.025), bevel=0.005, mat=m["rubber"])
    # Angled pistol grip
    add_bevel_box("grip", (0.036, 0.052, 0.13), (0, 0.015, -0.055), rot=(-0.28, 0, 0), bevel=0.008, mat=m["gun_polymer"])
    # Trigger guard
    add_bevel_box("tguard", (0.026, 0.07, 0.014), (0, -0.03, -0.038), bevel=0.003, mat=m["gun_black"])
    # Curved STANAG mag
    add_bevel_box("mag1", (0.034, 0.068, 0.12), (0, -0.105, -0.06), rot=(0.12, 0, 0), bevel=0.005, mat=m["gun_steel"])
    add_bevel_box("mag2", (0.034, 0.068, 0.10), (0, -0.128, -0.155), rot=(0.26, 0, 0), bevel=0.005, mat=m["gun_steel"])
    # Handguard (M-LOK tan shroud)
    add_bevel_box("handguard", (0.054, 0.28, 0.066), (0, -0.31, 0.062), bevel=0.009, mat=m["gun_tan"])
    # Top Picatinny rail ticks
    for i in range(14):
        add_bevel_box(f"rail_{i}", (0.030, 0.016, 0.010), (0, 0.04 - i * 0.034, 0.108), bevel=0.002, mat=m["gun_steel"])
    # Holographic sight (EOTech style)
    add_bevel_box("sight_base", (0.046, 0.095, 0.022), (0, -0.02, 0.118), bevel=0.004, mat=m["gun_black"])
    add_bevel_box("sight_hood_l", (0.008, 0.078, 0.056), (-0.022, -0.02, 0.152), bevel=0.002, mat=m["gun_black"])
    add_bevel_box("sight_hood_r", (0.008, 0.078, 0.056), (0.022, -0.02, 0.152), bevel=0.002, mat=m["gun_black"])
    add_bevel_box("sight_top", (0.052, 0.078, 0.010), (0, -0.02, 0.180), bevel=0.002, mat=m["gun_black"])
    add_bevel_box("sight_glass", (0.034, 0.006, 0.042), (0, -0.025, 0.152), bevel=0, mat=m["optic_glass"])
    add_sphere("red_dot", 0.0055, loc=(0, -0.022, 0.152), mat=m["gun_reddot"])
    # Barrel + flash hider (-Y)
    add_cyl("barrel", 0.014, 0.24, verts=12, loc=(0, -0.51, 0.062), rot=(math.pi / 2, 0, 0), mat=m["gun_steel"])
    add_cyl("muzzle", 0.019, 0.055, verts=10, loc=(0, -0.635, 0.062), rot=(math.pi / 2, 0, 0), mat=m["gun_black"])
    # Vertical foregrip
    add_cyl("fgrip", 0.016, 0.105, verts=10, loc=(0, -0.34, -0.018), rot=(-0.12, 0, 0), mat=m["gun_polymer"])
    # Front flip sight post
    add_bevel_box("fsight", (0.020, 0.024, 0.042), (0, -0.43, 0.12), bevel=0.003, mat=m["gun_black"])
    export_glb("gun_m416.glb", join_all=True)


def build_akm():
    clear_scene()
    m = get_common_mats()
    # Stamped steel receiver
    add_bevel_box("receiver", (0.056, 0.26, 0.088), (0, -0.06, 0.055), bevel=0.007, mat=m["gun_black"])
    add_bevel_box("dust_cover", (0.050, 0.24, 0.036), (0, -0.055, 0.104), bevel=0.010, segments=2, mat=m["gun_steel"])
    # Classic wooden buttstock
    add_bevel_box("stock", (0.044, 0.27, 0.095), (0, 0.195, 0.022), rot=(0.14, 0, 0), bevel=0.012, segments=2, mat=m["gun_wood"])
    add_bevel_box("stock_plate", (0.046, 0.016, 0.102), (0, 0.33, 0.004), bevel=0.004, mat=m["gun_steel"])
    # Grip
    add_bevel_box("grip", (0.035, 0.048, 0.135), (0, 0.025, -0.055), rot=(-0.30, 0, 0), bevel=0.008, mat=m["gun_wood"])
    # Wooden handguard (upper + lower)
    add_bevel_box("hguard_low", (0.052, 0.20, 0.052), (0, -0.28, 0.044), bevel=0.01, segments=2, mat=m["gun_wood"])
    add_bevel_box("hguard_top", (0.044, 0.17, 0.038), (0, -0.275, 0.088), bevel=0.01, segments=2, mat=m["gun_wood"])
    # Iconic banana magazine
    add_bevel_box("mag1", (0.034, 0.068, 0.12), (0, -0.115, -0.045), rot=(0.24, 0, 0), bevel=0.006, mat=m["gun_steel"])
    add_bevel_box("mag2", (0.034, 0.068, 0.115), (0, -0.155, -0.145), rot=(0.45, 0, 0), bevel=0.006, mat=m["gun_black"])
    # Gas tube & barrel
    add_cyl("gas_tube", 0.015, 0.22, verts=12, loc=(0, -0.42, 0.095), rot=(math.pi / 2, 0, 0), mat=m["gun_black"])
    add_cyl("barrel", 0.015, 0.38, verts=12, loc=(0, -0.49, 0.052), rot=(math.pi / 2, 0, 0), mat=m["gun_steel"])
    add_cyl("rod", 0.006, 0.36, verts=8, loc=(0, -0.47, 0.030), rot=(math.pi / 2, 0, 0), mat=m["gun_steel"])
    # Front sight tower & slant brake
    add_bevel_box("fsight_tower", (0.024, 0.032, 0.095), (0, -0.60, 0.098), bevel=0.004, mat=m["gun_black"])
    add_cyl("muzzle", 0.020, 0.045, verts=10, loc=(0, -0.695, 0.052), rot=(math.pi / 2, 0, 0), mat=m["gun_black"])
    # Rear iron sight block
    add_bevel_box("rsight", (0.032, 0.055, 0.036), (0, -0.18, 0.118), bevel=0.004, mat=m["gun_black"])
    export_glb("gun_akm.glb", join_all=True)


def build_mp5():
    clear_scene()
    m = get_common_mats()
    # Chunky compact SMG body
    add_bevel_box("body", (0.056, 0.32, 0.095), (0, -0.09, 0.055), bevel=0.010, mat=m["gun_polymer"])
    add_bevel_box("upper_rib", (0.044, 0.30, 0.022), (0, -0.09, 0.108), bevel=0.004, mat=m["gun_steel"])
    # Skeleton folding stock
    add_bevel_box("stock_top", (0.018, 0.22, 0.020), (0, 0.17, 0.078), bevel=0.003, mat=m["gun_steel"])
    add_bevel_box("stock_bot", (0.018, 0.22, 0.020), (0, 0.17, 0.018), rot=(-0.12, 0, 0), bevel=0.003, mat=m["gun_steel"])
    add_bevel_box("stock_pad", (0.042, 0.024, 0.11), (0, 0.285, 0.036), bevel=0.005, mat=m["rubber"])
    # Pistol grip
    add_bevel_box("grip", (0.036, 0.050, 0.125), (0, 0.015, -0.048), rot=(-0.24, 0, 0), bevel=0.008, mat=m["gun_black"])
    # Straight SMG stick mag
    add_bevel_box("mag", (0.030, 0.048, 0.20), (0, -0.115, -0.088), rot=(0.05, 0, 0), bevel=0.004, mat=m["gun_steel"])
    # Foregrip
    add_cyl("fgrip", 0.016, 0.095, verts=10, loc=(0, -0.22, -0.025), rot=(0, 0, 0), mat=m["gun_black"])
    # Compact red-dot tube optic
    add_bevel_box("optic_mount", (0.032, 0.055, 0.025), (0, -0.04, 0.125), bevel=0.003, mat=m["gun_black"])
    add_cyl("optic_tube", 0.021, 0.082, verts=14, loc=(0, -0.04, 0.155), rot=(math.pi / 2, 0, 0), mat=m["gun_black"])
    add_sphere("red_dot", 0.005, loc=(0, -0.04, 0.155), mat=m["gun_reddot"])
    # Suppressor barrel
    add_cyl("suppressor", 0.024, 0.21, verts=14, loc=(0, -0.35, 0.058), rot=(math.pi / 2, 0, 0), mat=m["gun_black"])
    add_cyl("supp_tip", 0.026, 0.018, verts=14, loc=(0, -0.45, 0.058), rot=(math.pi / 2, 0, 0), mat=m["gun_steel"])
    export_glb("gun_mp5.glb", join_all=True)


def build_s12k():
    clear_scene()
    m = get_common_mats()
    # Heavy shotgun receiver
    add_bevel_box("receiver", (0.064, 0.27, 0.095), (0, -0.06, 0.055), bevel=0.010, mat=m["gun_black"])
    add_bevel_box("eject", (0.012, 0.09, 0.040), (0.031, -0.06, 0.062), bevel=0.002, mat=m["gun_steel"])
    # Side shell saddle with 5 red shotgun shells!
    add_bevel_box("saddle", (0.016, 0.16, 0.052), (-0.036, -0.05, 0.050), bevel=0.003, mat=m["gun_polymer"])
    for i in range(5):
        sy = -0.108 + i * 0.028
        add_cyl(f"sh_{i}", 0.0105, 0.062, verts=10, loc=(-0.047, sy, 0.052), mat=m["shell_red"])
        add_cyl(f"shb_{i}", 0.0108, 0.016, verts=10, loc=(-0.047, sy, 0.022), mat=m["brass"])
    # Solid polymer buttstock + recoil pad
    add_bevel_box("stock", (0.052, 0.28, 0.105), (0, 0.20, 0.018), rot=(0.16, 0, 0), bevel=0.014, segments=2, mat=m["gun_polymer"])
    add_bevel_box("pad", (0.054, 0.024, 0.125), (0, 0.34, 0.00), bevel=0.006, mat=m["rubber"])
    # Pistol grip
    add_bevel_box("grip", (0.040, 0.055, 0.135), (0, 0.025, -0.055), rot=(-0.28, 0, 0), bevel=0.009, mat=m["gun_polymer"])
    # Long heavy barrel + perforated heat shield feel
    add_cyl("barrel", 0.021, 0.48, verts=14, loc=(0, -0.42, 0.072), rot=(math.pi / 2, 0, 0), mat=m["gun_steel"])
    add_cyl("shield", 0.027, 0.32, verts=12, loc=(0, -0.34, 0.076), rot=(math.pi / 2, 0, 0), mat=m["gun_black"])
    add_cyl("choke", 0.026, 0.048, verts=12, loc=(0, -0.665, 0.072), rot=(math.pi / 2, 0, 0), mat=m["gun_black"])
    # Under-barrel magazine tube + ribbed pump forend
    add_cyl("mag_tube", 0.019, 0.42, verts=12, loc=(0, -0.39, 0.026), rot=(math.pi / 2, 0, 0), mat=m["gun_black"])
    add_bevel_box("pump", (0.058, 0.175, 0.058), (0, -0.32, 0.020), bevel=0.014, segments=2, mat=m["gun_wood"])
    # Front fiber bead sight
    add_sphere("bead", 0.008, loc=(0, -0.64, 0.098), mat=m["gun_greenfiber"])
    export_glb("gun_s12k.glb", join_all=True)


def build_deagle():
    clear_scene()
    m = get_common_mats()
    # Heavy machined chrome/silver Desert Eagle slide
    add_bevel_box("slide", (0.048, 0.255, 0.062), (0, -0.09, 0.078), bevel=0.007, mat=m["gun_chrome"])
    add_bevel_box("barrel_rib", (0.036, 0.26, 0.018), (0, -0.095, 0.112), bevel=0.003, mat=m["gun_steel"])
    # Lower frame
    add_bevel_box("frame", (0.044, 0.23, 0.036), (0, -0.08, 0.036), bevel=0.005, mat=m["gun_black"])
    # Angled beefy grip + baseplate
    add_bevel_box("grip", (0.042, 0.068, 0.15), (0, 0.022, -0.045), rot=(-0.24, 0, 0), bevel=0.009, mat=m["gun_polymer"])
    add_bevel_box("mag_base", (0.044, 0.074, 0.018), (0, 0.040, -0.118), rot=(-0.24, 0, 0), bevel=0.003, mat=m["gun_steel"])
    # Trigger guard
    add_bevel_box("tguard", (0.026, 0.068, 0.012), (0, -0.04, -0.008), bevel=0.003, mat=m["gun_black"])
    # Under-barrel tactical laser/light module
    add_bevel_box("tac_light", (0.036, 0.085, 0.034), (0, -0.155, 0.006), bevel=0.006, mat=m["gun_black"])
    add_cyl("laser_lens", 0.008, 0.012, verts=10, loc=(0, -0.198, 0.006), rot=(math.pi / 2, 0, 0), mat=m["gun_reddot"])
    # Rear notch & front fiber green dot
    add_bevel_box("rsight_l", (0.012, 0.020, 0.016), (-0.012, 0.022, 0.118), bevel=0.002, mat=m["gun_black"])
    add_bevel_box("rsight_r", (0.012, 0.020, 0.016), (0.012, 0.022, 0.118), bevel=0.002, mat=m["gun_black"])
    add_sphere("fsight", 0.006, loc=(0, -0.21, 0.125), mat=m["gun_greenfiber"])
    export_glb("gun_deagle.glb", join_all=True)


def build_awm():
    """Iconic olive-drab bolt-action sniper rifle (AWM) with telescopic scope & bipod."""
    clear_scene()
    m = get_common_mats()
    # Olive-drab thumbhole chassis stock (+Y rear)
    add_bevel_box("chassis", (0.056, 0.48, 0.072), (0, -0.14, 0.036), bevel=0.010, mat=m["mil_olive"])
    add_bevel_box("stock_rear", (0.052, 0.25, 0.088), (0, 0.22, 0.025), bevel=0.012, mat=m["mil_olive"])
    add_bevel_box("cheek_riser", (0.044, 0.14, 0.032), (0, 0.19, 0.082), bevel=0.008, mat=m["gun_polymer"])
    add_bevel_box("buttpad", (0.054, 0.026, 0.125), (0, 0.35, 0.018), bevel=0.006, mat=m["rubber"])
    add_bevel_box("grip", (0.038, 0.052, 0.13), (0, 0.04, -0.055), rot=(-0.22, 0, 0), bevel=0.008, mat=m["gun_polymer"])
    # Heavy machined steel receiver + bolt handle
    add_bevel_box("receiver", (0.052, 0.24, 0.058), (0, -0.06, 0.082), bevel=0.008, mat=m["gun_black"])
    add_cyl("bolt_stem", 0.008, 0.062, verts=8, loc=(0.048, -0.01, 0.080), rot=(0, math.pi / 2 - 0.35, 0), mat=m["gun_chrome"])
    add_sphere("bolt_knob", 0.016, loc=(0.076, 0.00, 0.068), mat=m["gun_black"])
    # Detachable box magazine
    add_bevel_box("mag", (0.036, 0.085, 0.105), (0, -0.14, -0.036), bevel=0.005, mat=m["gun_steel"])
    # Long free-floating heavy sniper barrel + muzzle brake (-Y)
    add_cyl("barrel", 0.016, 0.66, verts=14, loc=(0, -0.50, 0.082), rot=(math.pi / 2, 0, 0), mat=m["gun_steel"])
    add_bevel_box("brake", (0.042, 0.075, 0.032), (0, -0.84, 0.082), bevel=0.005, mat=m["gun_black"])
    # Oversized telescopic sniper scope + dual mounts
    for my in (-0.13, -0.02):
        add_bevel_box(f"sm_{my}", (0.038, 0.032, 0.042), (0, my, 0.125), bevel=0.004, mat=m["gun_black"])
    add_cyl("scope_tube", 0.024, 0.22, verts=16, loc=(0, -0.07, 0.162), rot=(math.pi / 2, 0, 0), mat=m["gun_black"])
    add_cyl("scope_rear", 0.030, 0.085, verts=16, loc=(0, 0.065, 0.162), rot=(math.pi / 2, 0, 0), mat=m["gun_black"])
    add_cyl("scope_front", 0.036, 0.115, verts=16, loc=(0, -0.22, 0.162), rot=(math.pi / 2, 0, 0), mat=m["gun_black"])
    add_cyl("scope_lens", 0.030, 0.012, verts=16, loc=(0, -0.28, 0.162), rot=(math.pi / 2, 0, 0), mat=m["optic_glass"])
    # Turret dials
    add_cyl("tur_top", 0.015, 0.024, verts=12, loc=(0, -0.075, 0.194), mat=m["gun_steel"])
    add_cyl("tur_side", 0.014, 0.024, verts=12, loc=(0.028, -0.075, 0.162), rot=(0, math.pi / 2, 0), mat=m["gun_steel"])
    # Folded tactical front bipod
    add_bevel_box("bp_mount", (0.042, 0.048, 0.028), (0, -0.34, 0.005), bevel=0.004, mat=m["gun_black"])
    for sx in (-0.028, 0.028):
        add_cyl(f"bp_{sx}", 0.009, 0.21, verts=8, loc=(sx, -0.45, -0.008), rot=(math.pi / 2 + 0.08, 0, 0), mat=m["gun_steel"])
    export_glb("gun_awm.glb", join_all=True)


def build_usp():
    """Sleek suppressed tactical pistol (USP-S) with extended silencer & night sights."""
    clear_scene()
    m = get_common_mats()
    # Matte tactical slide
    add_bevel_box("slide", (0.040, 0.215, 0.048), (0, -0.075, 0.072), bevel=0.006, mat=m["gun_steel"])
    add_bevel_box("eject_port", (0.010, 0.056, 0.020), (0.019, -0.055, 0.084), bevel=0.002, mat=m["gun_black"])
    # Polymer lower frame
    add_bevel_box("frame", (0.038, 0.198, 0.032), (0, -0.068, 0.038), bevel=0.005, mat=m["gun_polymer"])
    # Extended tactical suppressor can (-Y)
    add_cyl("suppressor", 0.021, 0.215, verts=16, loc=(0, -0.285, 0.068), rot=(math.pi / 2, 0, 0), mat=m["gun_black"])
    add_cyl("supp_cap", 0.0225, 0.016, verts=16, loc=(0, -0.39, 0.068), rot=(math.pi / 2, 0, 0), mat=m["gun_steel"])
    # Angled tactical grip + extended mag plate
    add_bevel_box("grip", (0.036, 0.060, 0.135), (0, 0.018, -0.038), rot=(-0.20, 0, 0), bevel=0.008, mat=m["gun_polymer"])
    add_bevel_box("mag_base", (0.039, 0.064, 0.016), (0, 0.032, -0.104), rot=(-0.20, 0, 0), bevel=0.003, mat=m["gun_black"])
    # Trigger guard
    add_bevel_box("tguard", (0.022, 0.058, 0.010), (0, -0.035, 0.002), bevel=0.002, mat=m["gun_polymer"])
    # Crisp 3-dot green night sights
    for nx in (-0.010, 0.010):
        add_sphere(f"rs_{nx}", 0.0045, loc=(nx, 0.024, 0.101), mat=m["gun_greenfiber"])
    add_sphere("fsight", 0.0048, loc=(0, -0.172, 0.101), mat=m["gun_greenfiber"])
    export_glb("gun_usp.glb", join_all=True)


# ---------------------------------------------------------------------------
# Map Architecture (Enterable Houses, Warehouse, Watchtower, Cover Props)
# ---------------------------------------------------------------------------

def add_wall_with_opening(name, length, height, thick, axis, center, opening_w, opening_h, sill_h, mat, trim_mat=None):
    """
    Build a real solid wall with a true walk-through doorway (sill_h=0) or window opening (sill_h>0).
    axis='X' means wall runs along X; axis='Y' means wall runs along Y.
    """
    cx, cy, cz = center  # cz is bottom of wall
    hl = length * 0.5
    ho = opening_w * 0.5
    side_len = hl - ho
    if side_len > 0.05:
        for s in (-1, 1):
            off = s * (ho + side_len * 0.5)
            if axis == 'X':
                add_bevel_box(f"{name}_s{s}", (side_len, thick, height), (cx + off, cy, cz + height * 0.5), bevel=0.02, mat=mat)
            else:
                add_bevel_box(f"{name}_s{s}", (thick, side_len, height), (cx, cy + off, cz + height * 0.5), bevel=0.02, mat=mat)
    # Lintel above opening
    lintel_h = height - (sill_h + opening_h)
    if lintel_h > 0.05:
        if axis == 'X':
            add_bevel_box(f"{name}_top", (opening_w, thick, lintel_h), (cx, cy, cz + sill_h + opening_h + lintel_h * 0.5), bevel=0.02, mat=mat)
        else:
            add_bevel_box(f"{name}_top", (thick, opening_w, lintel_h), (cx, cy, cz + sill_h + opening_h + lintel_h * 0.5), bevel=0.02, mat=mat)
    # Sill below window
    if sill_h > 0.05:
        if axis == 'X':
            add_bevel_box(f"{name}_bot", (opening_w, thick, sill_h), (cx, cy, cz + sill_h * 0.5), bevel=0.02, mat=mat)
        else:
            add_bevel_box(f"{name}_bot", (thick, opening_w, sill_h), (cx, cy, cz + sill_h * 0.5), bevel=0.02, mat=mat)
    # Optional wooden/dark frame trim around opening
    if trim_mat:
        frame_t = thick + 0.07
        if axis == 'X':
            add_bevel_box(f"{name}_fl", (0.12, frame_t, opening_h), (cx - ho, cy, cz + sill_h + opening_h * 0.5), bevel=0.01, mat=trim_mat)
            add_bevel_box(f"{name}_fr", (0.12, frame_t, opening_h), (cx + ho, cy, cz + sill_h + opening_h * 0.5), bevel=0.01, mat=trim_mat)
            add_bevel_box(f"{name}_ft", (opening_w + 0.24, frame_t, 0.14), (cx, cy, cz + sill_h + opening_h + 0.05), bevel=0.01, mat=trim_mat)
            if sill_h > 0.05:
                add_bevel_box(f"{name}_fb", (opening_w + 0.28, frame_t + 0.08, 0.12), (cx, cy, cz + sill_h - 0.03), bevel=0.01, mat=trim_mat)
        else:
            add_bevel_box(f"{name}_fl", (frame_t, 0.12, opening_h), (cx, cy - ho, cz + sill_h + opening_h * 0.5), bevel=0.01, mat=trim_mat)
            add_bevel_box(f"{name}_fr", (frame_t, 0.12, opening_h), (cx, cy + ho, cz + sill_h + opening_h * 0.5), bevel=0.01, mat=trim_mat)
            add_bevel_box(f"{name}_ft", (frame_t, opening_w + 0.24, 0.14), (cx, cy, cz + sill_h + opening_h + 0.05), bevel=0.01, mat=trim_mat)
            if sill_h > 0.05:
                add_bevel_box(f"{name}_fb", (frame_t + 0.08, opening_w + 0.28, 0.12), (cx, cy, cz + sill_h - 0.03), bevel=0.01, mat=trim_mat)


def build_house_compound_2f():
    """Two-story enterable tactical compound house: 10m x 8m footprint, exterior stairs to roof deck."""
    clear_scene()
    m = get_common_mats()
    W, D, H = 10.0, 8.0, 3.3
    T = 0.36
    # Concrete foundation slab
    add_bevel_box("slab", (W + 0.6, D + 0.6, 0.18), (0, 0, 0.09), bevel=0.02, mat=m["concrete"])
    # Ground floor walls with open doors front/back and wide windows on sides
    add_wall_with_opening("w_front", W, H, T, 'X', (0, -D * 0.5 + T * 0.5, 0.18), 2.2, 2.35, 0.0, m["stucco_warm"], m["trim_brown"])
    add_wall_with_opening("w_back", W, H, T, 'X', (0, D * 0.5 - T * 0.5, 0.18), 2.2, 2.35, 0.0, m["stucco_warm"], m["trim_brown"])
    add_wall_with_opening("w_left", D - T * 2, H, T, 'Y', (-W * 0.5 + T * 0.5, 0, 0.18), 2.0, 1.35, 0.95, m["stucco_warm"], m["trim_brown"])
    add_wall_with_opening("w_right", D - T * 2, H, T, 'Y', (W * 0.5 - T * 0.5, 0, 0.18), 2.0, 1.35, 0.95, m["stucco_warm"], m["trim_brown"])
    # Decorative corner pilasters
    for cx in (-W * 0.5, W * 0.5):
        for cy in (-D * 0.5, D * 0.5):
            add_bevel_box("pil", (0.54, 0.54, H + 0.1), (cx, cy, 0.18 + H * 0.5), bevel=0.02, mat=m["concrete"])
    # Awning over front doorway
    add_bevel_box("awning", (3.2, 1.3, 0.12), (0, -D * 0.5 - 0.55, 2.75), rot=(0.18, 0, 0), bevel=0.02, mat=m["terracotta"])
    for ax in (-1.3, 1.3):
        add_cyl("aw_pole", 0.045, 2.55, verts=8, loc=(ax, -D * 0.5 - 1.05, 1.38), mat=m["steel_dark"])
    # Second-floor / roof terrace slab
    roof_z = 0.18 + H
    add_bevel_box("deck", (W + 0.4, D + 0.4, 0.28), (0, 0, roof_z + 0.14), bevel=0.02, mat=m["concrete_dark"])
    # Parapet waist-high tactical cover walls on roof (leave gap on +X edge for stair landing!)
    pz = roof_z + 0.28
    add_bevel_box("par_f", (W + 0.16, 0.30, 1.05), (0, -D * 0.5 + 0.12, pz + 0.525), bevel=0.02, mat=m["stucco_cream"])
    add_bevel_box("par_b", (W + 0.16, 0.30, 1.05), (0, D * 0.5 - 0.12, pz + 0.525), bevel=0.02, mat=m["stucco_cream"])
    add_bevel_box("par_l", (0.30, D - 0.64, 1.05), (-W * 0.5 + 0.12, 0, pz + 0.525), bevel=0.02, mat=m["stucco_cream"])
    add_bevel_box("par_r1", (0.30, 3.4, 1.05), (W * 0.5 - 0.12, -2.0, pz + 0.525), bevel=0.02, mat=m["stucco_cream"])
    # Parapet terracotta coping cap
    add_bevel_box("cap_f", (W + 0.36, 0.42, 0.11), (0, -D * 0.5 + 0.12, pz + 1.11), bevel=0.015, mat=m["terracotta"])
    add_bevel_box("cap_b", (W + 0.36, 0.42, 0.11), (0, D * 0.5 - 0.12, pz + 1.11), bevel=0.015, mat=m["terracotta"])
    add_bevel_box("cap_l", (0.42, D - 0.42, 0.10), (-W * 0.5 + 0.12, 0, pz + 1.105), bevel=0.015, mat=m["terracotta"])
    # Rooftop small shed / sniper box + water tank + AC unit
    add_bevel_box("rbox", (3.2, 2.8, 2.35), (-2.6, 1.8, pz + 1.175), bevel=0.02, mat=m["stucco_cream"])
    add_bevel_box("rbox_roof", (3.5, 3.1, 0.16), (-2.6, 1.8, pz + 2.43), bevel=0.02, mat=m["terracotta"])
    add_cyl("tank", 0.62, 1.35, verts=14, loc=(-3.2, 1.8, pz + 3.18), mat=m["metal_blue"])
    add_bevel_box("ac", (0.95, 0.58, 0.72), (3.1, 2.4, pz + 0.36), bevel=0.02, mat=m["concrete"])
    # Exterior staircase along +X side rising from -Y (y=-3.2) to +Y landing (y=+2.2)
    steps = 12
    stair_x = W * 0.5 + 0.95
    for i in range(steps):
        t = (i + 0.5) / steps
        sy = -3.4 + t * 5.2
        sz = (i + 1) / steps * (roof_z + 0.28)
        add_bevel_box(f"st_{i}", (1.55, 0.52, sz), (stair_x, sy, sz * 0.5), bevel=0.015, mat=m["concrete"])
    # Stair landing at top (+X, +Y)
    add_bevel_box("landing", (1.65, 2.2, 0.26), (stair_x, 2.8, roof_z + 0.15), bevel=0.02, mat=m["concrete_dark"])
    add_bevel_box("land_rail", (0.10, 2.2, 0.95), (stair_x + 0.78, 2.8, pz + 0.48), bevel=0.01, mat=m["steel_dark"])
    export_glb("house_compound_2f.glb", join_all=True)


def build_house_villa_1f():
    """Single-story enterable tactical stucco house with sloped terracotta roof overhang."""
    clear_scene()
    m = get_common_mats()
    W, D, H = 8.4, 7.0, 3.2
    T = 0.34
    add_bevel_box("slab", (W + 1.0, D + 1.8, 0.18), (0, -0.4, 0.09), bevel=0.02, mat=m["concrete"])
    add_wall_with_opening("wf", W, H, T, 'X', (0, -D * 0.5 + T * 0.5, 0.18), 2.1, 2.3, 0.0, m["stucco_ochre"], m["trim_brown"])
    add_wall_with_opening("wb", W, H, T, 'X', (0, D * 0.5 - T * 0.5, 0.18), 2.1, 2.3, 0.0, m["stucco_ochre"], m["trim_brown"])
    add_wall_with_opening("wl", D - T * 2, H, T, 'Y', (-W * 0.5 + T * 0.5, 0, 0.18), 1.9, 1.3, 0.95, m["stucco_ochre"], m["trim_brown"])
    add_wall_with_opening("wr", D - T * 2, H, T, 'Y', (W * 0.5 - T * 0.5, 0, 0.18), 1.9, 1.3, 0.95, m["stucco_ochre"], m["trim_brown"])
    # Porch pillars
    for px in (-3.6, -1.6, 1.6, 3.6):
        add_bevel_box("pp", (0.28, 0.28, H), (px, -D * 0.5 - 1.1, 0.18 + H * 0.5), bevel=0.02, mat=m["stucco_cream"])
    # Roof slab + sloped terracotta overhang gables
    rz = 0.18 + H
    add_bevel_box("rbase", (W + 1.2, D + 2.8, 0.24), (0, -0.4, rz + 0.12), bevel=0.02, mat=m["concrete_dark"])
    add_bevel_box("rslope_l", (W * 0.5 + 0.9, D + 2.9, 0.18), (-W * 0.25 - 0.1, -0.4, rz + 0.72), rot=(0, -0.24, 0), bevel=0.02, mat=m["terracotta"])
    add_bevel_box("rslope_r", (W * 0.5 + 0.9, D + 2.9, 0.18), (W * 0.25 + 0.1, -0.4, rz + 0.72), rot=(0, 0.24, 0), bevel=0.02, mat=m["terracotta"])
    add_bevel_box("ridge", (0.42, D + 3.0, 0.26), (0, -0.4, rz + 1.24), bevel=0.04, mat=m["terracotta"])
    # AC box on side wall
    add_bevel_box("ac", (0.42, 0.85, 0.62), (W * 0.5 + 0.2, 1.8, 1.9), bevel=0.02, mat=m["concrete"])
    export_glb("house_villa_1f.glb", join_all=True)


def build_warehouse():
    """Classic BGMI TDM center steel open-bay warehouse (16m x 12m x 6.2m)."""
    clear_scene()
    m = get_common_mats()
    W, D, H = 16.0, 11.4, 5.4
    T = 0.34
    # Concrete floor slab (slightly wider than walls, zero z-fighting)
    add_bevel_box("floor", (W + 0.5, D + 0.5, 0.16), (0, 0, 0.08), bevel=0.02, mat=m["concrete"])
    # Side walls along Y (inset cleanly between wf/wb so corners never z-fight!)
    add_wall_with_opening("wl", D - T * 2 - 0.02, H, T, 'Y', (-W * 0.5 + T * 0.5, 0, 0.16), 3.4, 3.0, 0.0, m["metal_slate"], m["steel_dark"])
    add_wall_with_opening("wr", D - T * 2 - 0.02, H, T, 'Y', (W * 0.5 - T * 0.5, 0, 0.16), 3.4, 3.0, 0.0, m["metal_slate"], m["steel_dark"])
    # End walls along X (at y=+/-D/2) with huge 6.2m open truck bays!
    add_wall_with_opening("wf", W, H, T, 'X', (0, -D * 0.5 + T * 0.5, 0.16), 6.2, 3.8, 0.0, m["stucco_cream"], m["metal_blue"])
    add_wall_with_opening("wb", W, H, T, 'X', (0, D * 0.5 - T * 0.5, 0.16), 6.2, 3.8, 0.0, m["stucco_cream"], m["metal_red"])
    # Exterior corrugated steel ribs on side walls
    for i in range(-5, 6):
        ry = i * 1.0
        if abs(ry) < 2.0:
            continue
        for sx in (-W * 0.5 - 0.07, W * 0.5 + 0.07):
            add_bevel_box(f"rib_{sx}_{i}", (0.12, 0.22, H - 0.04), (sx, ry, 0.16 + H * 0.5), bevel=0.01, mat=m["steel_dark"])
    # Interior steel I-beam columns (clear of outer wall skin)
    for cx in (-W * 0.5 + 0.56, W * 0.5 - 0.56):
        for cy in (-D * 0.5 + 0.56, -2.1, 2.1, D * 0.5 - 0.56):
            add_bevel_box("col", (0.34, 0.34, H - 0.04), (cx, cy, 0.16 + H * 0.5), bevel=0.02, mat=m["steel_dark"])
    # Pitched industrial roof with translucent center skylight strip
    rz = 0.16 + H
    add_bevel_box("rl", (W * 0.5 + 0.8, D + 1.0, 0.20), (-W * 0.25 - 0.15, 0, rz + 0.65), rot=(0, -0.16, 0), bevel=0.02, mat=m["metal_slate"])
    add_bevel_box("rr", (W * 0.5 + 0.8, D + 1.0, 0.20), (W * 0.25 + 0.15, 0, rz + 0.65), rot=(0, 0.16, 0), bevel=0.02, mat=m["metal_slate"])
    add_bevel_box("ridge_cap", (0.7, D + 1.1, 0.22), (0, 0, rz + 1.32), bevel=0.03, mat=m["steel_dark"])
    # Overhead steel trusses
    for ty in (-3.6, 0.0, 3.6):
        add_bevel_box(f"truss_{ty}", (W - 0.6, 0.24, 0.28), (0, ty, rz - 0.12), bevel=0.01, mat=m["steel_dark"])
    export_glb("warehouse.glb", join_all=True)


def build_watchtower():
    """Elevated tactical watchtower with steel legs, deck, sandbag parapet & roof canopy."""
    clear_scene()
    m = get_common_mats()
    S = 3.2
    deck_z = 3.2
    # 4 corner steel legs
    for lx in (-S * 0.45, S * 0.45):
        for ly in (-S * 0.45, S * 0.45):
            add_bevel_box("leg", (0.20, 0.20, deck_z + 2.4), (lx, ly, (deck_z + 2.4) * 0.5), bevel=0.015, mat=m["steel_dark"])
    # Cross braces
    for side_y in (-S * 0.45, S * 0.45):
        add_bevel_box("xb1", (S * 1.1, 0.09, 0.09), (0, side_y, 1.55), rot=(0, 0.68, 0), bevel=0.01, mat=m["steel_dark"])
        add_bevel_box("xb2", (S * 1.1, 0.09, 0.09), (0, side_y, 1.55), rot=(0, -0.68, 0), bevel=0.01, mat=m["steel_dark"])
    # Wooden/steel platform deck
    add_bevel_box("deck", (S + 0.35, S + 0.35, 0.20), (0, 0, deck_z), bevel=0.02, mat=m["wood_dark"])
    # Parapet sandbag walls on 3 sides + low gap
    add_bevel_box("pf", (S + 0.2, 0.28, 1.0), (0, -S * 0.48, deck_z + 0.6), bevel=0.05, mat=m["sandbag"])
    add_bevel_box("pb", (S + 0.2, 0.28, 1.0), (0, S * 0.48, deck_z + 0.6), bevel=0.05, mat=m["sandbag"])
    add_bevel_box("pl", (0.28, S, 1.0), (-S * 0.48, 0, deck_z + 0.6), bevel=0.05, mat=m["sandbag"])
    add_bevel_box("pr", (0.28, S, 1.0), (S * 0.48, 0, deck_z + 0.6), bevel=0.05, mat=m["sandbag"])
    # Roof canopy
    add_bevel_box("roof", (S + 0.85, S + 0.85, 0.16), (0, 0, deck_z + 2.48), rot=(0.06, 0, 0), bevel=0.02, mat=m["metal_rust"])
    export_glb("watchtower.glb", join_all=True)


def build_container(color_key, filename):
    clear_scene()
    m = get_common_mats()
    cmat = m[color_key]
    L, W, H = 5.8, 2.4, 2.55
    add_bevel_box("core", (W, L, H), (0, 0, H * 0.5), bevel=0.03, mat=cmat)
    # Corrugation vertical ribs on long sides
    for i in range(-9, 10):
        ry = i * 0.27
        for sx in (-W * 0.5 - 0.025, W * 0.5 + 0.025):
            add_bevel_box(f"rib_{i}", (0.06, 0.13, H - 0.22), (sx, ry, H * 0.5), bevel=0.01, mat=cmat)
    # Roof ribs
    for i in range(-8, 9):
        add_bevel_box(f"rrib_{i}", (W - 0.22, 0.13, 0.05), (0, i * 0.30, H + 0.02), bevel=0.01, mat=cmat)
    # Heavy steel corner frames
    for cx in (-W * 0.5, W * 0.5):
        for cy in (-L * 0.5, L * 0.5):
            add_bevel_box("cpost", (0.16, 0.16, H + 0.04), (cx, cy, H * 0.5), bevel=0.015, mat=m["steel_dark"])
    # Locking door bars on front & back
    for sy in (-L * 0.5 - 0.03, L * 0.5 + 0.03):
        for bx in (-0.36, 0.36):
            add_cyl("bar", 0.026, H - 0.28, verts=8, loc=(bx, sy, H * 0.5), mat=m["steel_dark"])
    export_glb(filename, join_all=True)


def build_crate_wood():
    clear_scene()
    m = get_common_mats()
    S = 1.32
    add_bevel_box("inner", (S - 0.12, S - 0.12, S - 0.12), (0, 0, S * 0.5), bevel=0.02, mat=m["wood_crate"])
    # Outer edge frames
    for z in (0.07, S - 0.07):
        add_bevel_box("fx", (S, S, 0.14), (0, 0, z), bevel=0.015, mat=m["wood_dark"])
    for x in (-S * 0.5 + 0.07, S * 0.5 - 0.07):
        for y in (-S * 0.5 + 0.07, S * 0.5 - 0.07):
            add_bevel_box("cp", (0.14, 0.14, S), (x, y, S * 0.5), bevel=0.015, mat=m["wood_dark"])
    # Diagonal cross braces on 4 faces
    for y in (-S * 0.5 + 0.05, S * 0.5 - 0.05):
        add_bevel_box("db", (S * 1.15, 0.08, 0.12), (0, y, S * 0.5), rot=(0, 0.78, 0), bevel=0.01, mat=m["wood_dark"])
    for x in (-S * 0.5 + 0.05, S * 0.5 - 0.05):
        add_bevel_box("db", (0.08, S * 1.15, 0.12), (x, 0, S * 0.5), rot=(0.78, 0, 0), bevel=0.01, mat=m["wood_dark"])
    export_glb("crate_wood.glb", join_all=True)


def build_crate_military():
    clear_scene()
    m = get_common_mats()
    add_bevel_box("body", (1.45, 0.88, 0.64), (0, 0, 0.32), bevel=0.025, mat=m["mil_olive"])
    add_bevel_box("lid", (1.52, 0.94, 0.12), (0, 0, 0.68), bevel=0.02, mat=m["armor_olive"])
    for lx in (-0.42, 0.42):
        add_bevel_box("latch", (0.09, 0.06, 0.20), (lx, -0.45, 0.56), bevel=0.01, mat=m["brass"])
        add_bevel_box("latch2", (0.09, 0.06, 0.20), (lx, 0.45, 0.56), bevel=0.01, mat=m["brass"])
    add_bevel_box("stripe", (1.47, 0.90, 0.06), (0, 0, 0.32), bevel=0.005, mat=m["hazard_yellow"])
    export_glb("crate_military.glb", join_all=True)


def build_sandbag_wall():
    clear_scene()
    m = get_common_mats()
    rows = 4
    for r in range(rows):
        n = 5 if r % 2 == 0 else 4
        span = 3.0 if r % 2 == 0 else 2.4
        z = 0.14 + r * 0.25
        for i in range(n):
            x = -span * 0.5 + (i + 0.5) * (span / n)
            y_jit = 0.04 if (i + r) % 2 == 0 else -0.04
            add_bevel_box(f"b_{r}_{i}", (0.64, 0.50, 0.27), (x, y_jit, z), bevel=0.09, segments=2, mat=m["sandbag"])
    export_glb("sandbag_wall.glb", join_all=True)


def build_concrete_barrier():
    clear_scene()
    m = get_common_mats()
    # Jersey barrier profile (wide base, tapered middle, flat top)
    add_bevel_box("base", (3.2, 0.78, 0.34), (0, 0, 0.17), bevel=0.03, mat=m["concrete"])
    add_bevel_box("mid", (3.2, 0.54, 0.42), (0, 0, 0.50), bevel=0.03, mat=m["concrete"])
    add_bevel_box("top", (3.2, 0.32, 0.36), (0, 0, 0.88), bevel=0.03, mat=m["concrete"])
    # Hazard caution stripes
    for sx in (-1.0, 0.0, 1.0):
        add_bevel_box("haz", (0.45, 0.35, 0.12), (sx, 0, 0.90), bevel=0.005, mat=m["hazard_yellow"])
    export_glb("concrete_barrier.glb", join_all=True)


def build_oil_drum(mat_key, filename):
    clear_scene()
    m = get_common_mats()
    add_cyl("drum", 0.31, 0.96, verts=16, loc=(0, 0, 0.48), mat=m[mat_key])
    for rz in (0.04, 0.32, 0.64, 0.92):
        add_cyl(f"rib_{rz}", 0.332, 0.04, verts=16, loc=(0, 0, rz), mat=m[mat_key])
    add_cyl("band", 0.316, 0.14, verts=16, loc=(0, 0, 0.48), mat=m["white"])
    add_cyl("cap", 0.042, 0.04, verts=10, loc=(0.14, 0.0, 0.97), mat=m["steel_dark"])
    export_glb(filename, join_all=True)


def build_jeep_wreck():
    """Detailed armored tactical jeep for courtyard cover."""
    clear_scene()
    m = get_common_mats()
    # Lower chassis
    add_bevel_box("chassis", (1.92, 4.15, 0.46), (0, 0, 0.62), bevel=0.06, mat=m["mil_olive"])
    # Sloped hood (-Y front)
    add_bevel_box("hood", (1.76, 1.50, 0.50), (0, -1.25, 0.98), rot=(0.08, 0, 0), bevel=0.05, mat=m["mil_olive"])
    add_bevel_box("grille", (1.28, 0.12, 0.36), (0, -2.02, 0.95), bevel=0.02, mat=m["steel_dark"])
    # Bullbar front bumper
    add_bevel_box("bumper", (2.06, 0.24, 0.26), (0, -2.14, 0.64), bevel=0.03, mat=m["steel_dark"])
    # Rear armored cabin
    add_bevel_box("cabin", (1.84, 2.30, 0.66), (0, 0.72, 1.06), bevel=0.05, mat=m["mil_olive"])
    # Windshield frame & roof cage
    add_bevel_box("wshield", (1.72, 0.12, 0.62), (0, -0.35, 1.58), rot=(-0.22, 0, 0), bevel=0.02, mat=m["window_dark"])
    add_bevel_box("roof", (1.78, 1.85, 0.12), (0, 0.62, 1.92), bevel=0.03, mat=m["armor_olive"])
    for rx in (-0.82, 0.82):
        add_bevel_box("rp_b", (0.10, 0.10, 0.65), (rx, 1.48, 1.62), bevel=0.015, mat=m["steel_dark"])
        add_bevel_box("rp_m", (0.10, 0.10, 0.65), (rx, 0.45, 1.62), bevel=0.015, mat=m["steel_dark"])
    # Turret hatch ring
    add_cyl("turret", 0.46, 0.16, verts=14, loc=(0, 0.68, 2.04), mat=m["steel_dark"])
    # 4 chunky knobby tires + hubcaps
    for wx in (-0.98, 0.98):
        for wy in (-1.38, 1.32):
            add_cyl(f"t_{wx}_{wy}", 0.46, 0.34, verts=16, loc=(wx, wy, 0.46), rot=(0, math.pi / 2, 0), mat=m["rubber"])
            add_cyl(f"h_{wx}_{wy}", 0.24, 0.36, verts=12, loc=(wx, wy, 0.46), rot=(0, math.pi / 2, 0), mat=m["steel_dark"])
    # Rear spare tire
    add_cyl("spare", 0.42, 0.26, verts=14, loc=(0, 2.15, 1.05), rot=(math.pi / 2, 0, 0), mat=m["rubber"])
    export_glb("jeep_wreck.glb", join_all=True)


def build_perimeter_wall():
    clear_scene()
    m = get_common_mats()
    add_bevel_box("wall", (6.0, 0.52, 3.0), (0, 0, 1.5), bevel=0.03, mat=m["concrete"])
    for px in (-3.0, 3.0):
        add_bevel_box("pillar", (0.76, 0.76, 3.45), (px, 0, 1.725), bevel=0.03, mat=m["concrete_dark"])
        add_bevel_box("post", (0.08, 0.08, 0.72), (px, 0.12, 3.75), rot=(0.35, 0, 0), bevel=0.01, mat=m["steel_dark"])
    add_bevel_box("cap", (6.1, 0.66, 0.18), (0, 0, 3.06), bevel=0.02, mat=m["stucco_warm"])
    export_glb("perimeter_wall.glb", join_all=True)


def build_tree_palm():
    clear_scene()
    m = get_common_mats()
    # Curved segmented trunk
    segs = 7
    x = 0.0
    for i in range(segs):
        t = i / segs
        r1 = 0.28 - t * 0.08
        r2 = 0.26 - t * 0.08
        z = i * 0.86 + 0.43
        dx = math.sin(t * 1.1) * 0.09
        x += dx
        add_cyl(f"tr_{i}", r1, 0.92, verts=9, loc=(x, 0, z), rot=(0, math.sin(t * 1.1) * 0.12, 0), mat=m["palm_bark"], radius2=r2, smooth=False)
    top = Vector((x, 0, segs * 0.86 + 0.1))
    # Coconuts
    for i in range(3):
        a = i * (2 * math.pi / 3)
        add_sphere(f"nut_{i}", 0.16, loc=(top.x + math.cos(a) * 0.22, top.y + math.sin(a) * 0.22, top.z - 0.15), mat=m["wood_dark"], segs=8, rings=6)
    # 7 arched palm fronds
    for i in range(7):
        a = i * (2 * math.pi / 7)
        for s in range(3):
            dist = 0.75 + s * 0.92
            droop = 0.18 + s * 0.28
            fz = top.z + 0.12 - s * s * 0.24
            fw = 0.68 - s * 0.14
            fl = 1.18
            fx = top.x + math.cos(a) * dist
            fy = top.y + math.sin(a) * dist
            add_bevel_box(f"fr_{i}_{s}", (fl, fw, 0.06), (fx, fy, fz), rot=(0, droop, a), bevel=0.015, mat=m["foliage"] if s < 2 else m["foliage_dark"])
    export_glb("tree_palm.glb", join_all=True)


def build_tree_cypress():
    clear_scene()
    m = get_common_mats()
    add_cyl("trunk", 0.22, 1.5, verts=10, loc=(0, 0, 0.75), mat=m["palm_bark"])
    # Layered organic canopy spheres
    clusters = [
        ((0, 0, 2.3), 1.05, (1.0, 1.0, 1.25), m["foliage_dark"]),
        ((0.45, 0.35, 2.7), 0.78, (1.0, 1.0, 1.15), m["foliage"]),
        ((-0.45, -0.32, 2.5), 0.80, (1.0, 1.0, 1.15), m["foliage"]),
        ((0, 0, 3.65), 0.88, (0.95, 0.95, 1.3), m["foliage"]),
        ((0, 0, 4.7), 0.56, (0.9, 0.9, 1.35), m["foliage_dark"]),
    ]
    for i, (loc, rad, scl, mat) in enumerate(clusters):
        add_sphere(f"fol_{i}", rad, loc=loc, scale=scl, segs=10, rings=8, mat=mat, smooth=False)
    export_glb("tree_cypress.glb", join_all=True)


def build_rock_cluster():
    clear_scene()
    m = get_common_mats()
    rocks = [
        ((0, 0, 0.65), 1.1, (1.35, 1.05, 0.78)),
        ((0.95, 0.45, 0.42), 0.75, (1.1, 0.95, 0.68)),
        ((-0.85, -0.35, 0.36), 0.65, (1.2, 0.9, 0.65)),
    ]
    for i, (loc, rad, scl) in enumerate(rocks):
        add_sphere(f"rk_{i}", rad, loc=loc, scale=scl, segs=8, rings=6, mat=m["rock"], smooth=False)
    export_glb("rock_cluster.glb", join_all=True)


def build_medkit_crate():
    clear_scene()
    m = get_common_mats()
    add_bevel_box("case", (0.72, 0.52, 0.36), (0, 0, 0.22), bevel=0.04, mat=m["white"])
    add_bevel_box("cross_h", (0.34, 0.11, 0.04), (0, 0, 0.41), bevel=0.005, mat=m["med_red"])
    add_bevel_box("cross_v", (0.11, 0.34, 0.04), (0, 0, 0.41), bevel=0.005, mat=m["med_red"])
    add_bevel_box("cross_fh", (0.28, 0.04, 0.09), (0, -0.265, 0.22), bevel=0.005, mat=m["med_red"])
    add_bevel_box("cross_fv", (0.09, 0.04, 0.22), (0, -0.265, 0.22), bevel=0.005, mat=m["med_red"])
    add_bevel_box("handle", (0.28, 0.06, 0.08), (0, 0.27, 0.26), bevel=0.015, mat=m["steel_dark"])
    export_glb("medkit_crate.glb", join_all=True)


def build_ammo_box():
    clear_scene()
    m = get_common_mats()
    add_bevel_box("box", (0.66, 0.36, 0.38), (0, 0, 0.20), bevel=0.025, mat=m["mil_olive"])
    add_bevel_box("lid", (0.70, 0.40, 0.08), (0, 0, 0.41), bevel=0.015, mat=m["armor_olive"])
    add_bevel_box("band", (0.68, 0.38, 0.075), (0, 0, 0.22), bevel=0.005, mat=m["ammo_glow"])
    add_bevel_box("handle", (0.28, 0.05, 0.06), (0, 0, 0.47), bevel=0.01, mat=m["brass"])
    export_glb("ammo_box.glb", join_all=True)


# ---------------------------------------------------------------------------
# Main Build Entrypoint
# ---------------------------------------------------------------------------

def main():
    print("=== STRIKE ZONE: Generating Blender 4.0 .glb Assets ===")
    for op in ("vanguard", "breacher", "phantom", "ghost"):
        build_operator(op)

    build_m416()
    build_akm()
    build_mp5()
    build_s12k()
    build_awm()
    build_deagle()
    build_usp()

    build_house_compound_2f()
    build_house_villa_1f()
    build_warehouse()
    build_watchtower()
    build_container("metal_blue", "container_blue.glb")
    build_container("metal_red", "container_red.glb")
    build_container("metal_yellow", "container_yellow.glb")
    build_crate_wood()
    build_crate_military()
    build_sandbag_wall()
    build_concrete_barrier()
    build_oil_drum("metal_red", "oil_drum_red.glb")
    build_oil_drum("metal_blue", "oil_drum_blue.glb")
    build_jeep_wreck()
    build_perimeter_wall()
    build_tree_palm()
    build_tree_cypress()
    build_rock_cluster()
    build_medkit_crate()
    build_ammo_box()
    print("=== DONE! All .glb models exported to", MODELS_DIR, "===")


if __name__ == "__main__":
    main()
