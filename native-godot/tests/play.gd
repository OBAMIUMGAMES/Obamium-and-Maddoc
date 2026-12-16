extends SceneTree
var game
var hud
var failures:=0
func _initialize():call_deferred("go")
func check(ok,msg):
    if not ok:failures+=1
    print("PASS " if ok else "FAIL ",msg)
func wait_frames(n):
    for i in n:await physics_frame
func touch(id,p,pressed):
    var e=InputEventScreenTouch.new()
    e.position=p*hud.ui_scale
    e.index=id
    e.pressed=pressed
    hud._input(e)
func drag(id,p,delta):
    var e=InputEventScreenDrag.new()
    e.position=p*hud.ui_scale
    e.relative=delta*hud.ui_scale
    e.index=id
    hud._input(e)
func tap(key):
    touch(1,hud.center(key),true)
    touch(1,hud.center(key),false)

func go():
    game=load("res://main.tscn").instantiate()
    root.add_child(game)
    hud=game.hud
    await wait_frames(40)
    var h=game.hero
    var a=h.position
    check(h.is_on_floor() and absf(a.y-23.98)<.15,"grounded on bridge")
    touch(0,hud.home(),true)
    drag(0,hud.home()+Vector2.UP*74,Vector2.UP*74)
    await wait_frames(44)
    check(a.distance_to(h.position)>3.5,"touch travel")
    var yaw=game.yaw
    touch(2,Vector2(700,300),true)
    drag(2,Vector2(720,300),Vector2(20,0))
    check(game.yaw<yaw and hud.movement().y<-.95,"multi-touch orbit while running")
    touch(2,Vector2.ZERO,false)
    tap("jump")
    await wait_frames(19)
    var high=h.position.y
    check(high>a.y+1,"jump")
    tap("jump")
    await wait_frames(18)
    check(h.position.y>high+1 and h.jump_count==2,"boost jump")
    touch(0,Vector2.ZERO,false)
    tap("kick")
    await wait_frames(12)
    check(h.state=="dive","air kick to slam")
    await wait_frames(60)
    check(h.is_on_floor(),"land")
    game.travel(0)
    await wait_frames(28)
    h=game.hero
    touch(0,hud.home()+Vector2.UP*80,true)
    await wait_frames(74)
    touch(0,Vector2.ZERO,false)
    touch(1,hud.center("punch"),true)
    await wait_frames(220)
    touch(1,Vector2.ZERO,false)
    print("Combat ",h.position," vs ",game.enemies[0].position," / ",game.enemies[1].position," HP ",h.hp," kills ",game.defeated," meter ",h.meter)
    check(game.defeated>0,"source-timed strike combo KO")
    await wait_frames(100)
    tap("dodge")
    await wait_frames(27)
    check(h.state=="dodge" and h.immune>0,"dodge invulnerability")
    await wait_frames(60)
    h.meter=100
    tap("special")
    await wait_frames(11)
    check(h.state=="special" and h.meter==0,"charged Impact")
    await wait_frames(120)
    h.immune=0
    h.hurt(999,Vector3.ZERO)
    await wait_frames(86)
    check(game.hero.hp==400 and game.defeated==0,"KO and respawn")
    touch(3,Vector2(hud.canvas.x-hud.inset-45,50),true)
    check(game.menu,"open menu")
    touch(3,hud.menu_box(11).get_center(),true)
    check(game.test_scale,"optional cap")
    touch(3,hud.menu_box(1).get_center(),true)
    check(game.site==1 and not game.menu,"select location")
    for i in game.SITES.size():
        game.travel(i)
        await wait_frames(55)
        h=game.hero
        var head=h.skeleton.find_bone("mixamorig_Head")
        print("P",i+1," ",h.position," grounded ",h.is_on_floor()," swim ",h.swimming," head ",h.skeleton.global_transform*h.skeleton.get_bone_global_pose(head).origin," visible ",h.visible," span ",game.camera_span)
        check(h.visible and (h.is_on_floor() or h.swimming) and h.hp==400,"landmark "+str(i+1))
    game.hero.position=Vector3(294,-.4,-603)
    await wait_frames(40)
    var head=game.hero.skeleton.find_bone("mixamorig_Head")
    var world_head=game.hero.skeleton.global_transform*game.hero.skeleton.get_bone_global_pose(head).origin
    check(game.hero.swimming and world_head.y>game.world.liquid(game.hero.position).y,"swim at waterline")
    for f in [1,2]:
        game.fighter=f
        game.travel(0)
        await wait_frames(12)
        tap("kick")
        await wait_frames(25)
        check(game.hero.state=="kick","fighter "+game.hero.kind)
    print("FAILURES ",failures)
    quit(1 if failures>0 else 0)
