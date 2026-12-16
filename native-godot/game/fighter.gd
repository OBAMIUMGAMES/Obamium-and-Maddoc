extends "res://actor.gd"

var meter:=0.0
var jump_count:=0
var swimming:=false
var hit_index:=0
var next_burst:=0.0
var cooldown:={}
var gait:=0.0
var buffered:=""
var expiry:=0.0
var queued:=false
var last_floor:=0.0
var roll_dir:=Vector3.ZERO
var moving:=false
var assist=0

func spawn(game,key,at,dir):
    var tune=game.tuning[key]
    setup(game,key,at,tune,tune.radius)
    model.scale=Vector3.ONE*cfg.height/cfg.sourceHeight
    turn(dir)
    if kind=="toaku": bind_swim()
    idle()

func bind_swim():
    var source=load("res://generated/tr_toaku.scn").instantiate()
    var player=source.find_child("AnimationPlayer",true,false)
    var lib=AnimationLibrary.new()
    for key in ["TR_Swim","TR_Tread"]:
        var clip=player.get_animation(key).duplicate()
        for i in range(clip.get_track_count()-1,-1,-1):
            var bone=clip.track_get_path(i).get_name(0)
            if skeleton.find_bone(bone)<0: clip.remove_track(i)
            else: clip.track_set_path(i,NodePath(str(model.get_path_to(skeleton))+":"+bone))
        lib.add_animation(key,clip)
    anim.add_animation_library("travel",lib)
    source.free()

func idle():
    if cfg.idle.has("at"): pose(cfg.clips[cfg.idle.clip],cfg.idle.at)
    else: pose(cfg.clips.Punch,cfg.idle.from+pingpong(age*cfg.idle.speed,cfg.idle.to-cfg.idle.from))

func request(button):
    if state=="punch" and button=="punch":
        queued=true
        return
    buffered=button
    expiry=age+.32

func target():
    var best=null
    var distance=cfg.kick.reach+1.55
    for foe in arena.enemies:
        if foe.hp<=0: continue
        var d=position.distance_to(foe.position)
        if d<distance and clear_to(foe):
            best=foe
            distance=d
    if best: turn(best.position-position)
    return best

func strike(move,radial=false):
    var count=0
    for foe in arena.enemies:
        if foe.hp<=0: continue
        var diff=foe.position-position
        if absf(diff.y)>2.35: continue
        diff.y=0
        var dir=diff.normalized()
        if diff.length()>move.reach+.42 or (not radial and dir.dot(facing)<cos(move.arc*.5)) or not clear_to(foe):continue
        foe.hit(move.damage,dir*move.knockback,move.lift)
        count+=1
        if state!="special": meter=minf(100,meter+7)
    if count>0:
        arena.impact(position+Vector3.UP*height*.42+facing*1.52,move.damage)
    elif state!="special": arena.sound("swing")

func hurt(damage,dir):
    if immune>0 or state in ["dead","special"]:return
    hp=maxf(0,hp-damage)
    meter=minf(100,meter+4)
    push=dir*6
    flash=.15
    immune=.5
    enter("hurt" if hp>0 else "dead")
    arena.shake=.16
    arena.sound("hurt")

func start_move(action,dir):
    var spec=arena.tuning.toaku.special
    if cooldown.get(action,0.0)>age:return false
    if action=="jump":
        if kind=="dreadnought":return false
        if is_on_floor() or swimming or (jump_count==0 and age-last_floor<.13):
            velocity.y=arena.tuning.toaku.jumpVelocity
            jump_count=1
        elif jump_count<2 and kind=="toaku":
            velocity.y=cfg.thrusterVelocity
            jump_count=2
            arena.pulse(position,.85,Color("79f6fc"))
        else:return false
        arena.sound("jump")
        return true
    if action=="special" and (meter<spec.meterMax or kind!="toaku"): return false
    if action=="kick" and not is_on_floor() and not swimming and kind=="toaku": action="dive"
    if action=="dodge":
        roll_dir=dir.normalized() if dir.length()>.1 else facing
        turn(roll_dir)
        cooldown.dodge=age+(cfg.dodge.end-cfg.dodge.start)/cfg.dodge.speed+cfg.dodge.cooldown
        arena.sound("swing")
    elif action=="special":
        meter=0
        next_burst=0
        arena.pulse(position,4,Color("ffb73c"))
        target()
    elif action=="dive": velocity.y=0
    else:
        cooldown[action]=age+cfg.cooldowns.get(action,.35)
        target()
    queued=false
    hit_index=0
    enter(action)
    return true

func update(dt,dir:Vector3,held:bool):
    tick(dt)
    var liquid=arena.world.liquid(position)
    swimming=liquid.x!=2 and position.y<liquid.y-height*.28 and velocity.y<3
    pivot.position.y=liquid.y-position.y+.08 if swimming and kind=="toaku" else 0.0
    if is_on_floor() or swimming:
        jump_count=0
        last_floor=age
    if liquid.x==2 and position.y<liquid.y+.08: hurt(45,Vector3.ZERO)
    if hp<=0:

        return
    if kind=="toaku" and state!="special":meter=minf(100,meter+cfg.special.meterPassive*dt)
    if state=="free":
        if buffered!="" and age<=expiry:
            if start_move(buffered,dir):buffered=""
        elif held:start_move("punch",dir)
    var motion=Vector3.ZERO
    moving=dir.length()>.05
    match state:
        "free":
            motion=dir*cfg.moveSpeed
            if moving:turn(dir,dt*cfg.get("turnRate",12))
            if swimming:
                motion*=.74
                velocity.y=clampf((liquid.y-height*.52-position.y)*6,-4,5)+dt*26
                if kind=="toaku":pose("travel/TR_Swim" if moving else "travel/TR_Tread",age,true)
                else:idle()
            elif velocity.y>1 or (not is_on_floor() and velocity.y< -1):
                pose(cfg.clips.Kick,.25 if jump_count==2 else (.15 if velocity.y>0 else .06))
            elif moving:
                gait+=dt*motion.length()/cfg.get("runClipSpeed",cfg.moveSpeed)
                pose(cfg.clips.Run,gait,true)
            else:idle()
        "punch":
            var p=cfg.punch
            var t=p.start+elapsed*p.speed
            pose(cfg.clips.Punch,t)
            var hit=p.hits[hit_index]
            if t>=hit.impact and assist!=hit_index+1:
                strike(hit)
                assist=hit_index+1
            if t>=hit.end:
                if (held or queued) and hit_index+1<p.hits.size():
                    hit_index+=1
                    queued=false
                    target()
                else: enter("free")
            elif t<hit.impact: motion=facing*1.25
        "kick":
            var k=cfg.kick
            var t=k.start+elapsed*k.speed
            pose(cfg.clips.Kick,t)
            var impact=k.impact if k.has("impact") else k.active[0]
            if t>=impact and hit_index==0:
                strike(k)
                hit_index=1
            if t<impact:motion=facing*3
            if t>=k.end:enter("free")
        "dodge":
            var d=cfg.dodge
            var t=d.start+elapsed*d.speed
            pose(cfg.clips.Dodge,t)
            if t>=d.invuln[0] and t<=d.invuln[1]:immune=.04
            motion=roll_dir*(8.4 if t<d.invuln[1] else 2.8)
            if t>=d.end:enter("free")
        "dive":
            pose(cfg.clips.Land,.08)
            velocity.y=0 if elapsed<cfg.slam.hang else cfg.slam.diveSpeed
            if is_on_floor() or swimming:
                var hit=cfg.slam.duplicate()
                hit.reach=cfg.slam.radius
                strike(hit,true)
                arena.pulse(position,cfg.slam.radius,Color("ffbb3c"))
                enter("land")
        "land":
            pose(cfg.clips.Land,.5+elapsed*2)
            if elapsed>.7:enter("free")
        "special":
            var s=cfg.special
            pose(cfg.clips.Punch,.5+fposmod(elapsed*2.7,.92))
            motion=facing*s.advanceSpeed
            if elapsed>=next_burst:
                strike({"damage":s.damagePerHit,"reach":s.reach,"arc":s.arc,"knockback":.8,"lift":0})
                next_burst+=s.hitInterval
            if elapsed>=s.duration:
                strike({"damage":s.finisherDamage,"reach":s.reach,"arc":s.arc,"knockback":s.finisherKnockback,"lift":s.finisherLift})
                arena.pulse(position,5,Color("ffc54c"))
                enter("free")
        "hurt":
            pose(cfg.clips.Punch,.27)
            if elapsed>.32:enter("free")
    if state!="punch":assist=0
    step_motion(motion,dt)
