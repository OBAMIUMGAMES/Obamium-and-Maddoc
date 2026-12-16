extends Node3D
const GEN = "res://generated/"
var fluid := FileAccess.get_file_as_bytes(GEN+"fluid.bin")
var levels := FileAccess.get_file_as_bytes(GEN+"fluidh.bin")
var materials := {}

func liquid(at: Vector3) -> Vector2:
    var i=roundi((at.x+1536)/3)+1025*roundi((at.z+2352)/3)
    if i<0 or i>=fluid.size() or fluid[i]==0: return Vector2(3,0)
    return Vector2(fluid[i],levels.decode_u16(i*2)*.02-40)

func shader(key: String, kind: String, params: Dictionary) -> ShaderMaterial:
    var m=ShaderMaterial.new()
    m.shader=load("res://shaders/"+kind+".gdshader")
    for p in params: m.set_shader_parameter(p,params[p])
    materials[key]=m
    return m

func _ready():
    var village=JSON.parse_string(FileAccess.get_file_as_string(GEN+"village.json"))
    var noise=FastNoiseLite.new()
    noise.frequency=.045
    noise.fractal_octaves=4
    var image=noise.get_seamless_image(256,256)
    image.generate_mipmaps()
    var field=ImageTexture.create_from_image(image)
    shader("village","basalt",{"stone":load(GEN+"colour.webp"),"relief":load(GEN+"normal.webp"),"layer_scale":PackedFloat32Array(village.layerScale)})
    shader("terrain","ground",{"ground":load(GEN+"ground.webp"),"ids":load(GEN+"ids.png"),"surface":load(GEN+"surface.png")})
    var kinds=["sea","fresh","lava","falls"]
    for i in kinds.size(): shader(kinds[i],"flow",{"mode":i,"field":field})
    for key in ["paint","bark","stone","leaf","cover","card","scan","scanbark"]:
        var tex={"cover":"cover.webp","card":"foliage.webp","scan":"rockdetail-c.jpg","scanbark":"barkdetail-c.jpg"}
        var params={"mode":{"cover":1,"card":1,"leaf":2,"scan":3,"scanbark":4}.get(key,0)}
        if tex.has(key): params.atlas=load(GEN+tex[key])
        shader(key,"props",params)
    var scene=load(GEN+"world.scn").instantiate()
    for item in scene.get_children():
        var mesh: ArrayMesh
        if item is MeshInstance3D: mesh=item.mesh
        elif item is MultiMeshInstance3D:
            mesh=item.multimesh.mesh
            item.multimesh.buffer=item.get_meta("placements")
            item.remove_meta("placements")
        else: continue
        for i in mesh.get_surface_count():
            mesh.surface_set_material(i,materials[mesh.surface_get_name(i)])
    add_child(scene)
    var sea=MeshInstance3D.new()
    sea.mesh=PlaneMesh.new()
    sea.mesh.size=Vector2(3500,3500)
    sea.mesh.subdivide_depth=192
    sea.mesh.subdivide_width=192
    sea.material_override=materials.sea
    sea.position=Vector3(700,-.025,-150)
    sea.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
    add_child(sea)
    var flare=shader("flame","flare",{"field":field})
    var quad=QuadMesh.new()
    quad.material=flare
    var p=village.place
    var tr=Transform3D(Basis(Vector3.UP,p.yaw),Vector3(p.at[0],p.y,p.at[1]))
    for f in village.emitters.flames:
        var fire=MeshInstance3D.new()
        fire.mesh=quad
        fire.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
        fire.visibility_range_end=120
        fire.position=tr*Vector3(f.at[0],f.at[1]+f.h*.7,f.at[2])
        fire.scale=Vector3(f.w*1.25,max(.6,f.h*1.7),1)
        add_child(fire)
    lights()

func lights():
    var env=Environment.new()
    env.background_mode=Environment.BG_SKY
    env.sky=Sky.new()
    env.sky.radiance_size=Sky.RADIANCE_SIZE_128
    var sky=ProceduralSkyMaterial.new()
    sky.sky_top_color=Color("1d5178")
    sky.sky_horizon_color=Color("ecc7a2")
    sky.ground_horizon_color=sky.sky_horizon_color
    sky.ground_bottom_color=Color("ad7360")
    sky.sky_curve=.29
    env.sky.sky_material=sky
    env.ambient_light_source=Environment.AMBIENT_SOURCE_COLOR
    env.ambient_light_color=Color("c4d5ef")
    env.ambient_light_energy=.75
    env.tonemap_mode=Environment.TONE_MAPPER_FILMIC
    env.tonemap_exposure=1.0
    env.fog_enabled=true
    env.fog_mode=Environment.FOG_MODE_DEPTH
    env.fog_depth_begin=36
    env.fog_depth_end=430
    env.fog_depth_curve=1.28
    env.fog_density=.92
    env.fog_light_color=Color("f1c79e")
    env.fog_sky_affect=.07
    var background=WorldEnvironment.new()
    background.environment=env
    add_child(background)
    var sun=DirectionalLight3D.new()
    sun.light_color=Color("ffe2ac")
    sun.light_energy=1.42
    sun.shadow_enabled=true
    sun.directional_shadow_max_distance=56
    sun.directional_shadow_mode=DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
    sun.shadow_normal_bias=.85
    add_child(sun)
    sun.look_at(Vector3(.67352,-.66913,.40407))
