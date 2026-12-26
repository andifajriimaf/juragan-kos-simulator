import bpy as b, mathutils as mu, math as m, os

b.ops.wm.read_factory_settings(use_empty=True)
S = b.context.scene
S.render.fps = 30
import sys, tempfile, subprocess
from pathlib import Path

model = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
video = model.with_suffix(".mp4")
tmp = tempfile.TemporaryDirectory()
b.ops.import_scene.gltf(filepath=str(model))
rig = next(o for o in S.objects if o.type == "ARMATURE")
rig.animation_data.use_nla = False
print([(a.name, a.frame_range[:]) for a in b.data.actions])
S.render.engine = "CYCLES"
S.cycles.use_denoising = False
S.cycles.samples = 4
S.cycles.max_bounces = 1
S.render.use_persistent_data = True
S.world = b.data.worlds.new("Sky")
S.world.color = (0.96, 0.88, 0.77)


def aim(o):
    o.rotation_euler = (
        (mu.Vector((0, 0, 0.88)) - o.location).to_track_quat("-Z", "Y").to_euler()
    )


b.ops.object.camera_add(location=(2, -5, 1.6))
S.camera = b.context.object
aim(S.camera)
S.camera.data.type = "ORTHO"
S.camera.data.ortho_scale = 2.06
for pos, en in [((-2, -3, 4), 240), ((2, 1, 3), 180)]:
    b.ops.object.light_add(type="AREA", location=pos)
    o = b.context.object
    aim(o)
    o.data.energy = en
    o.data.size = 3
b.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -0.005))
S.render.resolution_x = 384
S.render.resolution_y = 480
for name, N, step, angle in [("Idle", 96, 3, 0.24), ("Walk", 26, 1, 1.13)]:
    rig.animation_data.action = next(a for a in b.data.actions if name in a.name)
    S.camera.location = (6 * m.sin(angle), -6 * m.cos(angle), 1.63)
    aim(S.camera)
    for i in range(0, N, step):
        S.frame_set(i)
        S.render.filepath = str(
            Path(tmp.name) / (name + str(i // step).zfill(3) + ".png")
        )
        b.ops.render.render(write_still=True)

subprocess.run(
    [
        "ffmpeg",
        "-n",
        "-loglevel",
        "error",
        "-stream_loop",
        "1",
        "-framerate",
        "10",
        "-i",
        "Idle%03d.png",
        "-stream_loop",
        "7",
        "-framerate",
        "30",
        "-i",
        "Walk%03d.png",
        "-filter_complex",
        "[0:v]fps=30[a];[a][1:v]hstack,hqdn3d=5:4:4:3",
        "-t",
        "6.3",
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        "-crf",
        "17",
        str(video),
    ],
    cwd=tmp.name,
    check=True,
)
tmp.cleanup()
