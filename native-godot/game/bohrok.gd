extends "res://actor.gd"

var common
var rig
var path:=PackedVector3Array()
var repath:=0.0
var cursor:=0
var cooldown:=0.0
var roll_angle:=0.0
var rolling:=false
var active:=false
var struck:=false

func spawn(game,key,at):
    common=game.tuning.bohrok.common
    setup(game,key,at,game.tuning.bohrok.types[key],common.radius)
    rig=model.get_meta("rig")
    model.scale=Vector3.ONE*rig.scale
    model.position=-Vector3(0,rig.cy,rig.cz)*rig.scale
    pivot.position=-model.position
    turn(game.hero.position-at)
    pose("idle",0)

func hit(damage,knock,lift):
    active=true
    hp=maxf(hp-damage,0)
    push=knock*common.knockMul
    velocity.y=lift
    flash=.095
    enter("hurt" if hp>0 else "dead")
    if hp<=0:
        collision_layer=0
        collision_mask=1
        arena.defeated+=1
        arena.pulse(position,1.8,Color("ff7c37"))

func route(goal:Vector3):
    var map=get_world_3d().navigation_map
    if age>repath and NavigationServer3D.map_get_iteration_id(map)>0:
        path=NavigationServer3D.map_get_path(map,position,goal,true)
        repath=age+.36
        cursor=0
    while cursor<path.size() and (path[cursor]-position).slide(Vector3.UP).length()<.83:
        cursor+=1
    var dest=path[cursor] if cursor<path.size() else goal
    return (dest-position).slide(Vector3.UP).normalized()

func update(dt):
    tick(dt)
    var hero=arena.hero
    var diff=hero.position-position
    var distance=diff.length()
    var dir=diff.slide(Vector3.UP).normalized()
    if distance<10:active=true
    var move=Vector3.ZERO
    pivot.rotation.x=0
    pivot.position.y=rig.cy*rig.scale
    match state:
        "dead":
            pose("death",elapsed)
            if elapsed>.72:visible=false
            if elapsed>1:return
        "hurt":
            pose("hit",elapsed)
            if elapsed>.31:enter("free")
        "attack":
            pose("attack",elapsed/common.attackTime*anim.get_animation("attack").length)
            if not struck and elapsed>=rig.impact*common.attackTime:
                struck=true
                if distance<rig.reach+hero.cfg.radius+.65 and facing.dot(dir)>.35 and clear_to(hero):
                    hero.hurt(cfg.damage,dir)
            if elapsed>=common.attackTime:enter("free")
        "free":
            if not active or distance>44 or hero.hp<=0:
                pose("idle",age,true)
            elif distance<common.attackRange+.18 and clear_to(hero):
                turn(dir,dt*9)
                pose("idle",age,true)
                if age>cooldown:
                    struck=false
                    cooldown=age+common.attackCooldown
                    enter("attack")
            else:
                var travel=dir if distance<5 and clear_to(hero) else route(hero.position)
                turn(travel,dt*common.turnRate)
                if distance>common.closeAt:rolling=true
                if distance<common.openAt:rolling=false
                if rolling:
                    move=travel*common.rollSpeed
                    roll_angle+=dt*common.rollSpeed/(rig.radius*rig.scale)
                    pivot.rotation.x=roll_angle
                    pivot.position.y=rig.radius*rig.scale
                    pose("ball",0)
                else:
                    move=travel*common.walkSpeed
                    pose("walk",age,true)
    step_motion(move,dt)
    var liquid=arena.world.liquid(position)
    if hp>0 and (position.y< -4 or (liquid.x==2 and position.y<liquid.y+.09)): hit(hp,Vector3.ZERO,0)
