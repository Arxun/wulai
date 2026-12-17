"""在 Blender 4.5 LTS 里导入小武 GLB，渲染四视图并保存 .blend。
本机 macOS 13 上 Blender 自带 numpy 加载失败（Symbol not found: _cblas_caxpy$NEWLAPACK），
已把 numpy 1.26.4 装到 ~/Applications/blender-numpy-1.26.4，用外部 numpy 绕开：
  PYTHONPATH="$HOME/Applications/blender-numpy-1.26.4" \
    "$HOME/Applications/Blender.app/Contents/MacOS/Blender" --background --factory-startup \
    --python-use-system-env --python docs/models/render_xiaowu_blender.py
输出：xiaowu-blender-{front,three_quarter,side,back}.png 与 xiaowu.blend
"""
import bpy, math, os
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
GLB = os.path.join(ROOT, 'public/models/hero/xiaowu.glb')
OUT = os.path.dirname(os.path.abspath(__file__))

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=GLB)
meshes = [o for o in bpy.data.objects if o.type == 'MESH']
for o in meshes:
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    o.select_set(False)
# 合并检查
bb = [Vector(c) for o in meshes for c in o.bound_box]
minx, miny, minz = min(v.x for v in bb), min(v.y for v in bb), min(v.z for v in bb)
maxx, maxy, maxz = max(v.x for v in bb), max(v.y for v in bb), max(v.z for v in bb)
cx, cy = (minx + maxx) / 2, (miny + maxy) / 2
cz = (minz + maxz) / 2
height = maxz - minz
print('BOUNDS', (minx, miny, minz), (maxx, maxy, maxz), 'H', height)

scene = bpy.context.scene
# 世界背景
world = bpy.data.worlds.new('World') if not scene.world else scene.world
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes.get('Background')
if bg:
    bg.inputs[0].default_value = (0.82, 0.82, 0.82, 1)
    bg.inputs[1].default_value = 1.0

# 灯光
def add_area(name, loc, energy, size=4.0, color=(1,1,1)):
    d = bpy.data.lights.new(name, 'AREA'); d.energy = energy; d.size = size; d.color = color
    o = bpy.data.objects.new(name, d); scene.collection.objects.link(o)
    o.location = loc
    direction = Vector((cx, cy, cz)) - o.location
    o.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    return o
add_area('Key', (cx + 1.5, cy - 2.5, cz + 2.2), 180, 2.5, (1.0, 0.96, 0.92))
add_area('Fill', (cx - 2.0, cy - 2.0, cz + 1.0), 80, 2.5, (0.9, 0.95, 1.0))
add_area('Rim', (cx, cy + 2.5, cz + 2.0), 120, 2.0, (0.92, 0.96, 1.0))

# 相机（正交）
cam_data = bpy.data.cameras.new('Cam'); cam_data.type = 'ORTHO'
cam_data.ortho_scale = height * 1.16
cam = bpy.data.objects.new('Cam', cam_data); scene.collection.objects.link(cam); scene.camera = cam

def look_at(obj, target):
    direction = Vector(target) - obj.location
    obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()

# 引擎：EEVEE Next（Metal 可用时），否则 Cycles CPU
try:
    scene.render.engine = 'BLENDER_EEVEE_NEXT'
except Exception:
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 32
    scene.cycles.device = 'CPU'
scene.render.resolution_x = 540
scene.render.resolution_y = 720
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.film_transparent = False

views = {
    'front': (cx, cy - 3.2, cz),
    'three_quarter': (cx + 1.5, cy - 2.6, cz),
    'side': (cx + 3.2, cy, cz),
    'back': (cx, cy + 3.2, cz),
}
for name, loc in views.items():
    cam.location = loc
    look_at(cam, (cx, cy, cz))
    scene.render.filepath = os.path.join(OUT, f'xiaowu-blender-{name}.png')
    bpy.ops.render.render(write_still=True)
    print('RENDERED', scene.render.filepath)

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'xiaowu.blend'))
print('SAVED_BLEND')
