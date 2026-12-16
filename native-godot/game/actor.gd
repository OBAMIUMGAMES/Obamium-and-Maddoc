extends CharacterBody3D

var arena
var kind:String
var cfg:Dictionary
var model:Node3D
var anim:AnimationPlayer
var skeleton:Skeleton3D
var pivot:=Node3D.new()
var hp:=0.0
var height:=0.0
var push:=Vector3.ZERO
var facing:=Vector3.FORWARD
var elapsed:=0.0
var age:=0.0
var state:="free"
var mats:Array=[]
var lit:=false
var flash:=0.0
var immune:=0.0
var last_clip:=""
var clip_time:=0.0

func setup(game, key, at, params, radius):
    arena=game
    kind=key
    cfg=params
    height=cfg.height
    hp=cfg.maxHp
    position=at+Vector3.UP*.08
    collision_layer=2
    collision_mask=3
    floor_snap_length=.46
    floor_max_angle=deg_to_rad(50)
    floor_constant_speed=true
    var col=CollisionShape3D.new()
    col.shape=CapsuleShape3D.new()
    col.shape.radius=radius
    col.shape.height=height
    col.position.y=height*.5
    add_child(col)
    add_child(pivot)
    model=load("res://generated/"+kind+".scn").instantiate()
    pivot.add_child(model)
    anim=model.find_child("AnimationPlayer",true,false)
    skeleton=model.find_children("*","Skeleton3D",true,false)[0]
    for part in model.find_children("*","MeshInstance3D",true,false):
        part.extra_cull_margin=4
        for i in part.mesh.get_surface_count():
            var src=part.mesh.surface_get_material(i)
            if src is StandardMaterial3D:
                var mat=src.duplicate()
                var style=cfg.get("material",{})
                mat.metallic=style.get("metalness",src.metallic)
                mat.roughness=style.get("roughness",src.roughness)
                if style.has("color"):mat.albedo_color=Color.hex((int(style.color)<<8)|255)
                mats.append(mat)
                part.set_surface_override_material(i,mat)

func enter(action:String):
    elapsed=0
    state=action

func pose(key:String, time:float, loop=false):
    if last_clip!=key:
        anim.play(key)
        anim.pause()
        last_clip=key
    var n=anim.get_animation(key).length
    clip_time=fposmod(time,n) if loop else clampf(time,0,n)
    anim.seek(clip_time,true)
    if cfg.has("clips") and key in [cfg.clips.Kick,cfg.clips.Dodge,cfg.clips.get("Land",""),"travel/TR_Swim","travel/TR_Tread"]:
        var p=skeleton.get_bone_rest(0).origin
        p.y=skeleton.get_bone_pose_position(0).y
        skeleton.set_bone_pose_position(0,p)

func turn(dir:Vector3,amount=1.0):
    if dir.length_squared()<.001:return
    rotation.y=lerp_angle(rotation.y,atan2(dir.x,dir.z),clampf(amount,0,1))
    facing=Vector3(sin(rotation.y),0,cos(rotation.y))

func tick(dt):
    age+=dt
    elapsed+=dt
    flash=maxf(0,flash-dt)
    immune=maxf(0,immune-dt)
    if lit!=(flash>0):
        lit=flash>0
        for mat in mats:
            mat.emission_enabled=lit
            mat.emission=Color("ff7137")
            mat.emission_energy_multiplier=1.3

func step_motion(motion:Vector3,dt):
    velocity.x=motion.x+push.x
    velocity.z=motion.z+push.z
    push=push.move_toward(Vector3.ZERO,dt*32)
    velocity.y=maxf(velocity.y-dt*arena.tuning.arena.gravity,-50)
    # Step onto shallow treads. Require clearance up, across and down.
    if is_on_floor() and motion.length_squared()>.01 and velocity.y<=0:
        var delta=motion.normalized()*(motion.length()*dt+.09)
        if test_move(global_transform,delta):
            var up=Vector3.UP*.48
            var above=global_transform.translated(up)
            if not test_move(global_transform,up) and not test_move(above,delta):
                var down=KinematicCollision3D.new()
                if test_move(above.translated(delta),-up,down) and down.get_normal().y>.69:
                    position.y+=.48+down.get_travel().y
    move_and_slide()

func clear_to(other):
    var begin=position+Vector3.UP*height*.46
    var end=other.position+Vector3.UP*other.height*.46
    return get_world_3d().direct_space_state.intersect_ray(PhysicsRayQueryParameters3D.create(begin,end,1)).is_empty()
