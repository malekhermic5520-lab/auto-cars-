import bpy, json, math, os
from mathutils import Vector

with open("props.json", "r") as f:
    data = json.load(f)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

engines = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items]
scene.render.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in engines else ('BLENDER_EEVEE' if 'BLENDER_EEVEE' in engines else 'CYCLES')
if hasattr(scene, 'eevee'):
    scene.eevee.taa_render_samples = 4
    if hasattr(scene.eevee, 'use_raytracing'):
        scene.eevee.use_raytracing = False
    if hasattr(scene.eevee, 'use_shadows'):
        scene.eevee.use_shadows = False
if scene.render.engine == 'CYCLES':
    scene.cycles.samples = 4
    scene.cycles.use_denoising = False

scene.render.resolution_x = 720
scene.render.resolution_y = 1280
scene.render.fps = 20
scene.frame_start = 1
scene.frame_end = 800

world = bpy.data.worlds.new("DayWorld")
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes.get("Background")
if bg:
    bg.inputs[0].default_value = (0.45, 0.75, 1.0, 1.0)
    bg.inputs[1].default_value = 1.6

sun_data = bpy.data.lights.new(name="Sun", type='SUN')
sun_data.energy = 4.5
sun_obj = bpy.data.objects.new(name="Sun", object_data=sun_data)
scene.collection.objects.link(sun_obj)
sun_obj.rotation_euler = (math.radians(55), math.radians(20), math.radians(35))

def import_and_fit(filepath, target_size, loc, rot_z=0):
    if not os.path.exists(filepath):
        return None
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=filepath)
    imported = [o for o in bpy.context.scene.objects if o not in before]
    if not imported:
        return None
    parent = bpy.data.objects.new(filepath + "_root", None)
    scene.collection.objects.link(parent)
    for o in imported:
        if o.type == 'MESH' and len(o.data.polygons) > 8000:
            mod = o.modifiers.new(name="FastMesh", type='DECIMATE')
            mod.ratio = 8000.0 / len(o.data.polygons)
        if o.parent is None:
            o.parent = parent
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(b) for o in imported if o.type == 'MESH' for b in o.bound_box]
    if pts:
        min_v = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
        max_v = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
        size = max((max_v - min_v).x, (max_v - min_v).y, (max_v - min_v).z, 0.001)
        scale = target_size / size
        parent.scale = (scale, scale, scale)
        bpy.context.view_layer.update()
        pts2 = [o.matrix_world @ Vector(b) for o in imported if o.type == 'MESH' for b in o.bound_box]
        center_x = (min(p.x for p in pts2) + max(p.x for p in pts2)) / 2
        center_y = (min(p.y for p in pts2) + max(p.y for p in pts2)) / 2
        min_z = min(p.z for p in pts2)
        parent.location = (loc[0] - center_x, loc[1] - center_y, loc[2] - min_z)
    parent.rotation_euler[2] = rot_z
    return parent

bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -0.02))
ground = bpy.context.active_object
mat_g = bpy.data.materials.new("Grass")
mat_g.use_nodes = True
bsdf_g = next((n for n in mat_g.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
if bsdf_g:
    bsdf_g.inputs[0].default_value = (0.12, 0.28, 0.09, 1)
ground.data.materials.append(mat_g)

bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 40, 0))
road = bpy.context.active_object
road.scale = (14, 160, 1)
mat_r = bpy.data.materials.new("Asphalt")
mat_r.use_nodes = True
bsdf_r = next((n for n in mat_r.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
if bsdf_r:
    bsdf_r.inputs[0].default_value = (0.08, 0.09, 0.11, 1)
road.data.materials.append(mat_r)

track = import_and_fit("public/track.glb", 45.0, (0, 35, 0))
engine = import_and_fit("public/engine.glb", 2.4, (0, 0, 0))
car1 = import_and_fit("public/car1.glb", 4.4, (-2.3, 0, 0))
car2 = import_and_fit("public/car2.glb", 4.4, (2.3, 0, 0))

for obj in [engine]:
    if obj:
        for child in [obj] + list(obj.children_recursive):
            child.hide_render = False
            child.keyframe_insert("hide_render", frame=1)
            child.hide_render = True
            child.keyframe_insert("hide_render", frame=201)

for obj in [car1, car2, track]:
    if obj:
        for child in [obj] + list(obj.children_recursive):
            child.hide_render = True
            child.keyframe_insert("hide_render", frame=1)
            child.hide_render = False
            child.keyframe_insert("hide_render", frame=201)

if engine:
    engine.rotation_euler[2] = 0
    engine.keyframe_insert("rotation_euler", frame=1)
    engine.rotation_euler[2] = math.radians(360)
    engine.keyframe_insert("rotation_euler", frame=200)

c1_win = data.get("car1Hp", 900) >= data.get("car2Hp", 800)
if car1:
    car1.location.y = 0
    car1.keyframe_insert("location", frame=600)
    car1.location.y = 85 if c1_win else 68
    car1.keyframe_insert("location", frame=800)

if car2:
    car2.location.y = 0
    car2.keyframe_insert("location", frame=600)
    car2.location.y = 85 if not c1_win else 68
    car2.keyframe_insert("location", frame=800)

target = bpy.data.objects.new("CamTarget", None)
scene.collection.objects.link(target)
cam_data = bpy.data.cameras.new("Cam")
cam_data.lens = 32
cam = bpy.data.objects.new("Cam", cam_data)
scene.collection.objects.link(cam)
scene.camera = cam
cns = cam.constraints.new(type='TRACK_TO')
cns.target = target
cns.track_axis = 'TRACK_NEGATIVE_Z'
cns.up_axis = 'UP_Y'

target.location = (0, 0, 1.0)
target.keyframe_insert("location", frame=1)
cam.location = (3.8, -3.8, 2.2)
cam.keyframe_insert("location", frame=1)
cam.location = (-3.8, -3.8, 2.5)
cam.keyframe_insert("location", frame=200)

target.location = (-2.3, 0, 0.9)
target.keyframe_insert("location", frame=201)
cam.location = (-5.5, -4.5, 1.8)
cam.keyframe_insert("location", frame=201)
cam.location = (-4.5, 4.5, 2.0)
cam.keyframe_insert("location", frame=400)

target.location = (2.3, 0, 0.9)
target.keyframe_insert("location", frame=401)
cam.location = (5.5, -4.5, 1.8)
cam.keyframe_insert("location", frame=401)
cam.location = (4.5, 4.5, 2.0)
cam.keyframe_insert("location", frame=600)

target.location = (0, 5, 0.9)
target.keyframe_insert("location", frame=601)
cam.location = (0, -7.5, 2.4)
cam.keyframe_insert("location", frame=601)
target.location = (0, 82, 0.9)
target.keyframe_insert("location", frame=800)
cam.location = (0, 68, 2.6)
cam.keyframe_insert("location", frame=800)

os.makedirs("frames", exist_ok=True)
scene.render.image_settings.file_format = 'PNG'
scene.render.filepath = os.path.abspath("frames/frame_")
bpy.ops.render.render(animation=True)

