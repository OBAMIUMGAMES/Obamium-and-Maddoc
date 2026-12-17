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
    shader("terrain","ground",{"field":field,"ground":load(GEN+"ground.webp"),"ids":load(GEN+"ids.png"),"surface":load(GEN+"surface.png")})
    var kinds=["sea","fresh","lava","falls"]
    for i in kinds.size(): shader(kinds[i],"flow",{"mode":i,"field":field})
    for key in ["paint","bark","stone","leaf","cover","card","scan","scanbark"]:
        var tex={"cover":"cover.webp","card":"foliage.webp","scan":"rockdetail-c.jpg","scanbark":"barkdetail-c.jpg"}
        var params={"mode":{"cover":1,"card":1,"leaf":2,"scan":3,"scanbark":4,"stone":5,"bark":6}.get(key,0)}
        if tex.has(key): params.atlas=load(GEN+tex[key])
        if key in ["scan","scanbark"]:
            params.relief=load(GEN+tex[key].replace("-c.","-n."))
        if key in ["stone","bark","scan"]:params.detail=materials.terrain.get_shader_parameter("ground")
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
    var flare=shader("flame","flare",{"field":field})
    var quad=QuadMesh.new()
    quad.material=flare
    var p=village.place
    var tr=Transform3D(Basis(Vector3.UP,p.yaw),Vector3(p.at[0],p.y,p.at[1]))
    var flames=[]
    for f in village.emitters.flames:
        var at=tr*Vector3(f.at[0],f.at[1]+f.h*.7,f.at[2])
        flames.append(Transform3D(Basis.from_scale(Vector3(f.w*1.25,max(.6,f.h*1.7),1)),at))
    billboards(quad,flames,190)
    var mist=QuadMesh.new()
    mist.material=shader("spray","mist",{"field":field})
    var spray=[]
    for i in 12:
        var at=Vector3(282+i*2.65,2.1+sin(i*1.4),-586+cos(i*2.)*1.6)
        spray.append(Transform3D(Basis.from_scale(Vector3(10,6+sin(i)*3,1)),at))
    billboards(mist,spray,145)
    lights(field)

func lights(field):
    var env=Environment.new()
    env.background_mode=Environment.BG_SKY
    env.sky=Sky.new()
    env.sky.radiance_size=Sky.RADIANCE_SIZE_128
    var sky=shader("sky","horizon",{"field":field})
    env.sky.sky_material=sky
    env.ambient_light_source=Environment.AMBIENT_SOURCE_COLOR
    env.ambient_light_color=Color("c4d5ef")
    env.ambient_light_energy=.58
    env.tonemap_mode=Environment.TONE_MAPPER_FILMIC
    env.tonemap_exposure=1.0
    env.fog_enabled=true
    env.fog_mode=Environment.FOG_MODE_DEPTH
    env.fog_depth_begin=36
    env.fog_depth_end=315
    env.fog_depth_curve=1.28
    env.fog_density=.92
    env.fog_light_color=Color("debfa7")
    env.fog_sky_affect=.07
    var background=WorldEnvironment.new()
    background.environment=env
    add_child(background)
    var sun=DirectionalLight3D.new()
    sun.light_color=Color("ffe2ac")
    sun.light_energy=1.28
    sun.shadow_enabled=true
    sun.directional_shadow_max_distance=56
    sun.directional_shadow_mode=DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
    sun.shadow_normal_bias=1.18
    add_child(sun)
    sun.look_at(Vector3(.67352,-.66913,.40407))

# Spatially local emitters share a single draw and never cast solid shadows.
func billboards(quad,transforms,reach):
    var item=MultiMeshInstance3D.new()
    var mm=MultiMesh.new()
    mm.transform_format=MultiMesh.TRANSFORM_3D
    mm.mesh=quad
    mm.instance_count=transforms.size()
    for i in transforms.size():mm.set_instance_transform(i,transforms[i])
    item.multimesh=mm
    item.extra_cull_margin=6
    item.visibility_range_end=reach
    item.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
    add_child(item)
