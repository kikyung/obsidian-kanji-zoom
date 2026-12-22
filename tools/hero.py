#!/usr/bin/env python3
"""Render docs/hero.jpg: a magnifier over a printed study note.

    python3 tools/hero.py            # final image
    python3 tools/hero.py --draft    # quarter size, few samples, into the temp folder

Needs Blender 5 and Chrome (set BLENDER / CHROME to use other paths). The script runs twice:
first as plain Python to draw the two textures, then inside Blender to build and render the scene.
"""
import math
import os
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "hero.jpg"
SIZE = (1600, 800)

PAGE = (10.0, 7.5)
LENS = (0.62, 0.12, 0.5)
LENS_R = 1.95

CSS = """
*{box-sizing:border-box;margin:0}
body{background:#fff;color:#23212b;font-family:"Hiragino Sans","Noto Sans CJK JP",sans-serif}
rt{color:#6b6778;font-weight:400}
"""

PAGE_HTML = """
<style>body{width:2000px;height:1500px;padding:130px 150px;font-size:29px;line-height:2.15}
h1{font-size:44px;margin-bottom:34px}h2{font-size:33px;margin:44px 0 12px}
table{border-collapse:collapse;width:100%;font-size:27px;line-height:1.9}
td{border:1.5px solid #cfccd8;padding:5px 18px}.t{color:#6b6778}</style>
<h1>N3 — 行事・参加・申込み</h1>
<h2>① ～を問(と)わず</h2>
<p>1. 経験(けいけん)の有無(うむ)を問(と)わず、応募(おうぼ)できます。昼夜(ちゅうや)を問(と)わず、受付(うけつけ)しています。</p>
<p>2. 天気(てんき)を問(と)わず、祭(まつ)りは行(おこな)われます。国籍(こくせき)を問(と)わず歓迎(かんげい)します。</p>
<p>3. 年齢(ねんれい)を問(と)わず、誰(だれ)でも参加(さんか)できます。説明会(せつめいかい)に申(もう)し込(こ)んでください。</p>
<p>4. 季節(きせつ)を問(と)わず、多(おお)くの人(ひと)が訪(おとず)れます。男女(だんじょ)を問(と)わず募集(ぼしゅう)しています。</p>
<h2>② 単語</h2>
<table>
<tr><td>参加(さんか)</td><td>さんか</td><td>説明会(せつめいかい)に参加(さんか)します。</td></tr>
<tr><td>応募(おうぼ)</td><td>おうぼ</td><td>ネットで応募(おうぼ)しました。</td></tr>
<tr><td>募集(ぼしゅう)</td><td>ぼしゅう</td><td>ボランティアを募集(ぼしゅう)しています。</td></tr>
<tr><td>申込(もうしこ)み</td><td>もうしこみ</td><td>申込(もうしこ)みは今日(きょう)までです。</td></tr>
<tr><td>対象(たいしょう)</td><td>たいしょう</td><td>高校生(こうこうせい)が対象(たいしょう)です。</td></tr>
</table>
"""

LENS_HTML = """
<style>body{width:1200px;height:1200px;position:relative;overflow:hidden}
p{position:absolute;left:50%;transform:translateX(-50%);white-space:nowrap;font-size:210px;line-height:1;font-weight:500}
rt{font-size:.4em;padding-bottom:.12em}
.a{top:-60px;color:#8d8a99}.b{top:480px}.c{top:1010px;color:#8d8a99}
.k{background:#e4dbff;border-radius:22px;box-shadow:0 0 0 10px #e4dbff}</style>
<p class="a">は<ruby>行<rt>おこな</rt></ruby>われます</p>
<p class="b">でも<ruby><span class="k">参加</span><rt>さんか</rt></ruby>でき</p>
<p class="c">くの<ruby>人<rt>ひと</rt></ruby>が<ruby>訪<rt>おとず</rt></ruby></p>
"""


def draw_textures(folder):
    chrome = os.environ.get("CHROME", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
    for name, html, size in (("page", PAGE_HTML, "2000,1500"), ("lens", LENS_HTML, "1200,1200")):
        src = folder / f"{name}.html"
        src.write_text(f"<!doctype html><html lang=ja><meta charset=utf-8><style>{CSS}</style>{html}", encoding="utf-8")
        subprocess.run(
            [chrome, "--headless=new", "--hide-scrollbars", "--force-device-scale-factor=2",
             f"--user-data-dir={folder / 'chrome'}", f"--window-size={size}",
             f"--screenshot={folder / (name + '.png')}", src.as_uri()],
            check=True, capture_output=True,
        )


def main():
    draft = "--draft" in sys.argv
    folder = Path(tempfile.mkdtemp(prefix="kanji-zoom-hero-"))
    draw_textures(folder)
    out = folder / "draft.jpg" if draft else OUT
    blender = os.environ.get("BLENDER", "/Applications/Blender.app/Contents/MacOS/Blender")
    subprocess.run(
        [blender, "-b", "--factory-startup", "--python-exit-code", "1", "-P", __file__, "--",
         str(folder), str(out), "draft" if draft else "final"],
        check=True, stdout=subprocess.DEVNULL,
    )
    print(f"{out} ({out.stat().st_size // 1024} KB)")


# ---------------------------------------------------------------- inside Blender


def render(folder, out, draft):
    import bpy
    from mathutils import Vector

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene

    def material(name, color, rough=0.5, metal=0.0, image=None):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        bsdf = m.node_tree.nodes["Principled BSDF"]
        bsdf.inputs["Base Color"].default_value = (*color, 1)
        bsdf.inputs["Roughness"].default_value = rough
        bsdf.inputs["Metallic"].default_value = metal
        if image:
            tex = m.node_tree.nodes.new("ShaderNodeTexImage")
            tex.image = bpy.data.images.load(str(image))
            tex.interpolation = "Cubic"
            m.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        return m

    def finish(obj, mat, smooth=True):
        obj.data.materials.append(mat)
        if smooth:
            for p in obj.data.polygons:
                p.use_smooth = True
        return obj

    def sheet(name, mat, z, angle, offset=(0, 0), curl=0.0):
        nx, ny = 60, 45
        verts, faces, uvs = [], [], []
        for j in range(ny + 1):
            for i in range(nx + 1):
                u, v = i / nx, j / ny
                lift = curl * max(0.0, (u + v) - 1.35) ** 2
                verts.append(((u - 0.5) * PAGE[0], (v - 0.5) * PAGE[1], lift))
                uvs.append((u, v))
        for j in range(ny):
            for i in range(nx):
                a = j * (nx + 1) + i
                faces.append((a, a + 1, a + nx + 2, a + nx + 1))
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(verts, [], faces)
        layer = mesh.uv_layers.new()
        for loop in mesh.loops:
            layer.data[loop.index].uv = uvs[loop.vertex_index]
        obj = bpy.data.objects.new(name, mesh)
        scene.collection.objects.link(obj)
        obj.location = (*offset, z)
        obj.rotation_euler.z = math.radians(angle)
        return finish(obj, mat)

    desk = material("desk", (0.115, 0.075, 0.27), 0.55)
    paper = material("paper", (0.86, 0.85, 0.9), 0.85)
    printed = material("printed", (1, 1, 1), 0.8, image=folder / "page.png")
    steel = material("steel", (0.62, 0.61, 0.68), 0.18, 1.0)
    grip = material("grip", (0.2, 0.09, 0.55), 0.32)

    bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 0, -0.06))
    finish(bpy.context.object, desk, False)
    sheet("under 1", paper, -0.04, -5.5, (0.25, -0.1))
    sheet("under 2", paper, -0.02, 3.0, (-0.2, 0.08))
    sheet("note", printed, 0.0, 0.0, curl=1.6)

    # Lens: the enlarged text on a disc, under a thin clear dome that only adds reflections
    center = Vector(LENS)
    bpy.ops.mesh.primitive_circle_add(vertices=128, radius=LENS_R, fill_type="NGON", location=center, calc_uvs=True)
    view = material("view", (1, 1, 1), 0.6, image=folder / "lens.png")
    finish(bpy.context.object, view, False)

    glass = bpy.data.materials.new("glass")
    glass.use_nodes = True
    n, l = glass.node_tree.nodes, glass.node_tree.links
    n.clear()
    mix, clear = n.new("ShaderNodeMixShader"), n.new("ShaderNodeBsdfTransparent")
    gloss, fresnel = n.new("ShaderNodeBsdfGlossy"), n.new("ShaderNodeFresnel")
    gloss.inputs["Roughness"].default_value = 0.03
    fresnel.inputs["IOR"].default_value = 1.12
    l.new(fresnel.outputs[0], mix.inputs[0])
    l.new(clear.outputs[0], mix.inputs[1])
    l.new(gloss.outputs[0], mix.inputs[2])
    l.new(mix.outputs[0], n.new("ShaderNodeOutputMaterial").inputs[0])
    bpy.ops.mesh.primitive_uv_sphere_add(segments=128, ring_count=64, radius=1, location=center + Vector((0, 0, 0.01)))
    dome = finish(bpy.context.object, glass)
    dome.scale = (LENS_R, LENS_R, 0.3)
    dome.visible_shadow = False

    bpy.ops.mesh.primitive_torus_add(major_radius=LENS_R + 0.07, minor_radius=0.13, major_segments=160,
                                     minor_segments=32, location=center)
    ring = finish(bpy.context.object, steel)
    ring.scale.z = 1.5

    # Handle, away from the text towards the lower right, its end resting near the desk
    direction = Vector((math.cos(math.radians(-32)), math.sin(math.radians(-32)), -0.09)).normalized()

    def rod(start, length, radius, mat, bevel):
        mid = center + direction * (start + length / 2)
        bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=radius, depth=length, location=mid)
        obj = bpy.context.object
        obj.rotation_mode = "QUATERNION"
        obj.rotation_quaternion = direction.to_track_quat("Z", "Y")
        mod = obj.modifiers.new("bevel", "BEVEL")
        mod.width, mod.segments, mod.limit_method = bevel, 8, "ANGLE"
        return finish(obj, mat)

    rod(LENS_R + 0.12, 0.7, 0.14, steel, 0.02)
    rod(LENS_R + 0.7, 0.24, 0.25, steel, 0.05)
    rod(LENS_R + 0.9, 3.4, 0.29, grip, 0.14)

    def area(location, target, size, power, color):
        data = bpy.data.lights.new("area", "AREA")
        data.shape, data.size, data.energy, data.color = "DISK", size, power, color
        obj = bpy.data.objects.new("area", data)
        scene.collection.objects.link(obj)
        obj.location = location
        obj.rotation_euler = (Vector(target) - Vector(location)).to_track_quat("-Z", "Y").to_euler()

    area((-9, 5, 8), (0, 0, 0), 4.5, 1350, (1.0, 0.97, 0.93))
    area((8, -3, 7), (1, 0, 0), 6, 260, (0.8, 0.78, 1.0))
    world = bpy.data.worlds.new("world")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.62, 0.6, 0.78, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.35
    scene.world = world

    cam = bpy.data.cameras.new("camera")
    cam.lens = 50
    camera = bpy.data.objects.new("camera", cam)
    scene.collection.objects.link(camera)
    camera.location = (0.9, -7.6, 11.2)
    camera.rotation_euler = (Vector((0.95, -0.05, 0.2)) - camera.location).to_track_quat("-Z", "Y").to_euler()
    cam.dof.use_dof = True
    cam.dof.focus_distance = (center - camera.location).length
    cam.dof.aperture_fstop = 1.6
    scene.camera = camera

    scene.render.engine = "CYCLES"
    scene.cycles.samples = 32 if draft else 256
    scene.cycles.use_denoising = True
    prefs = bpy.context.preferences.addons["cycles"].preferences
    try:
        prefs.compute_device_type = "METAL"
        prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        scene.cycles.device = "GPU"
    except TypeError:
        pass
    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x, scene.render.resolution_y = SIZE
    scene.render.resolution_percentage = 50 if draft else 100
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 90
    scene.render.filepath = str(out)
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    if "bpy" in sys.modules:
        folder, out, mode = sys.argv[sys.argv.index("--") + 1:]
        render(Path(folder), Path(out), mode == "draft")
    else:
        main()
