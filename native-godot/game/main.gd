extends Node3D
const Landscape=preload("res://landscape.gd")
const SITES=[
    ["Entrance bridge",Vector3(858.5,23.99,14.8),-.252],
    ["Village court",Vector3(858.5,30.01,83),-.38],
    ["Caldera",Vector3(834,30.01,118),-1.42],
    ["Ta-Beach",Vector3(936,1.58,-135),-.5],
    ["Naho Falls",Vector3(324,.22,-594),-.78],
    ["Charred Forest",Vector3(591,62.66,57),3.12],
    ["Naho meadow",Vector3(360,40.5,-430),-.6],
    ["Ga-Beach",Vector3(591,.22,-588),-1.56],
    ["Motara dunes",Vector3(591,11.1,-1362),-2.37],
    ["Po quarry",Vector3(426,21.8,-1275),-.28]
]
var world=Landscape.new()
var camera=Camera3D.new()
var site=0

const Fighter=preload("res://fighter.gd")
const Foe=preload("res://bohrok.gd")
const Hud=preload("res://hud.gd")
const FIGHTERS=["toaku","tahu","dreadnought"]
const WAVES=[["tahnok","pahrak"],["nuhvok","kohrak"],["gahlok","lehvak"]]
var tuning=JSON.parse_string(FileAccess.get_file_as_string("res://generated/tuning.json"))
var hero
var fighter:=0
var enemies:=[]
var defeated:=0
var wave:=0
var respawn_at:=0.0
var time:=0.0
var yaw:=0.0
var pitch:=.25
var shake:=0.0
var hud=Hud.new()
var sounds:={}
var players:=[]
var sound_index:=0
var camera_span:=9.5
var test_scale:=false
var menu:=false

func _ready():
    add_child(world)
    add_child(camera)
    camera.fov=61
    camera.far=540
    camera.near=.15
    setup_audio()
    var layer=CanvasLayer.new()
    add_child(layer)
    layer.add_child(hud)
    hud.setup(self)
    travel(0)
    get_viewport().size_changed.connect(rescale)
    rescale()

func rescale():
    var vp=get_viewport()
    var area=vp.get_texture().get_size()
    if area.x>0:vp.scaling_3d_scale=minf(1,sqrt(660000.0/(area.x*area.y))) if test_scale else 1.0

func travel(index):
    menu=false
    hud.clear_inputs()
    site=index
    defeated=0
    wave=0
    respawn_at=0
    yaw=SITES[site][2]
    pitch=[.24,.24,.21,.14,.075,.19,.22,.21,.115,.115][site]
    if hero:hero.free()
    hero=Fighter.new()
    add_child(hero)
    hero.spawn(self,FIGHTERS[fighter],SITES[site][1],forward())
    for enemy in enemies:enemy.free()
    enemies.clear()
    if site<2:spawn_wave()
    camera_span=9.5
    follow(0.0)
    hud.reset_stats()

func spawn_wave():
    for enemy in enemies:enemy.free()
    enemies.clear()
    var origin=SITES[site][1] if wave==0 else hero.position
    var look=forward()
    for i in 2:
        var foe=Foe.new()
        add_child(foe)
        var at=origin+look*(12+i*4)+look.cross(Vector3.UP)*(1.55 if i==0 else -1.65)
        if wave>0:
            var map=get_world_3d().navigation_map
            if NavigationServer3D.map_get_iteration_id(map)>0:
                at=NavigationServer3D.map_get_closest_point(map,at)
        elif site==1:
            at=[Vector3(852,30.05,90),Vector3(859,30.1,94)][i]
        foe.spawn(self,WAVES[wave][i],at)
        enemies.append(foe)

func forward():
    return Vector3(sin(yaw),0,cos(yaw))

func look(delta):
    yaw-=delta.x*.0046
    pitch=clampf(pitch+delta.y*.004,-.29,1.08)

func follow(dt):
    var aim=hero.position+Vector3.UP*(hero.height*.59)
    var boom=Vector3.UP*sin(pitch)-forward()*cos(pitch)
    var length=9.75*maxf(1,hero.height/3.6)
    var ray=PhysicsRayQueryParameters3D.create(aim,aim+boom*length,1)
    var hit=get_world_3d().direct_space_state.intersect_ray(ray)
    if hit:length=maxf(.6,aim.distance_to(hit.position)-.28)
    camera_span=length if dt==0 else minf(length,camera_span+dt*14)
    camera.position=aim+boom*camera_span
    camera.position.y=maxf(.3,camera.position.y)
    camera.look_at(aim)
    camera.h_offset=sin(time*81)*shake
    camera.v_offset=cos(time*54)*shake*.64
    shake=maxf(0,shake-dt*.72)
    hero.visible=camera_span>1.3

func _physics_process(dt):
    if menu:return
    time+=dt
    look(hud.keyboard_look()*dt*415)
    var stick=hud.movement()
    var aim=forward()
    hero.update(dt,aim.cross(Vector3.UP)*stick.x-aim*stick.y,hud.punching())
    var p=hero.position
    var north=p.z< -760 and p.x>=200 and p.x<=952
    if (hero.hp<=0 and hero.elapsed>1.3) or p.x<104 or p.x>1240 or (p.z< -760 and not north) or p.z< -1624 or p.z>472 or p.y< -8:
        travel(site)
        return
    for enemy in enemies:enemy.update(dt)
    if site<2 and wave<2 and defeated==(wave+1)*2:
        if respawn_at==0:respawn_at=time+2.2
        if time>respawn_at:
            wave+=1
            respawn_at=0
            spawn_wave()
    follow(dt)

func impact(at,damage):
    shake=maxf(shake,minf(.18,damage*.004))
    pulse(at,.62+damage*.009,Color("fff1a4"),true)
    sound("hit")

func pulse(at,radius,tint,vertical=false):
    var ring=MeshInstance3D.new()
    ring.mesh=TorusMesh.new()
    ring.mesh.rings=24
    ring.mesh.ring_segments=5
    ring.mesh.outer_radius=1
    ring.mesh.inner_radius=.93
    var m=StandardMaterial3D.new()
    m.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED
    m.albedo_color=tint
    m.transparency=BaseMaterial3D.TRANSPARENCY_ALPHA
    m.blend_mode=BaseMaterial3D.BLEND_MODE_ADD
    ring.material_override=m
    ring.position=at+Vector3.UP*.14
    ring.scale=Vector3.ONE*.2
    if vertical:ring.rotation.x=PI*.5
    ring.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
    add_child(ring)
    var tween=create_tween()
    tween.tween_property(ring,"scale",Vector3.ONE*radius,.27).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
    tween.parallel().tween_property(m,"albedo_color:a",0.0,.27)
    tween.tween_callback(ring.queue_free)

func setup_audio():
    var rng=RandomNumberGenerator.new()
    rng.seed=930
    for key in ["swing","hit","hurt","jump"]:
        var audio=AudioStreamWAV.new()
        var bytes=PackedByteArray()
        var frames=5400
        bytes.resize(frames*2)
        var low=0.
        for i in frames:
            var t=i/float(frames)
            low=lerpf(low,rng.randf_range(-1,1),.3)
            var v=low*sin(PI*t)*.6
            if key=="hit" or key=="hurt":
                var freq=115 if key=="hit" else 71
                v=(low*.8+.55*sin(TAU*freq*t*(.46-.21*t)))*exp(-t*5)
            if key=="jump":v+=.19*sin(t*(85+t*132))*sin(t*PI)
            bytes.encode_s16(i*2,roundi(clamp(v,-1.,1.)*21000))
        audio.format=AudioStreamWAV.FORMAT_16_BITS
        audio.mix_rate=24000
        audio.data=bytes
        sounds[key]=audio
    for i in 5:
        var player=AudioStreamPlayer.new()
        add_child(player)
        players.append(player)

func sound(key):
    var player=players[sound_index]
    sound_index=(sound_index+1)%players.size()
    player.stream=sounds[key]
    player.play()
