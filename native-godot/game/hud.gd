extends Control

const GOLD=Color("ffc15b")
const HOT=Color("ff693a")
const PALE=Color("fff3dc")
const ICE=Color("67e7e0")
const DIM=Color("acbfca")
const INK=Color("0a141fea")
const LINE=Color("e4f6ff54")
const KEYS={KEY_SPACE:"jump",KEY_J:"punch",KEY_K:"kick",KEY_SHIFT:"dodge",KEY_L:"special"}
const ACTIONS=["jump","punch","kick","dodge","special"]
var game
var heading=preload("res://generated/Oxanium.ttf")
var label=preload("res://generated/Rajdhani.ttf")
var pointers:={}
var origin:=Vector2.ZERO
var stick:=Vector2.ZERO
var bot_stick:=Vector2.ZERO   # benchmark route: a scripted stick held by the diagnostics runner, zero in play
var perf:=false
var landscape_view:=false
var samples:=[]
var p95:=0.0
var last_frame:=0
var stats:=[]
var ui_scale:=1.0
var canvas:=Vector2(1280,720)
var inset:=32.0
var started:=0.0

func setup(g):
    game=g
    set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
    mouse_filter=Control.MOUSE_FILTER_IGNORE
    resized.connect(layout)
    layout()

func layout():
    ui_scale=maxf(.1,minf(size.x/1280,size.y/720))
    canvas=size/ui_scale
    if OS.has_feature("android"):
        var safe=DisplayServer.get_display_safe_area()
        var screen=DisplayServer.screen_get_size()
        inset=maxf(32,maxf(safe.position.x,screen.x-safe.end.x)*canvas.x/maxi(screen.x,1)+12)

func clear_inputs():
    pointers.clear()
    stick=Vector2.ZERO

func keyboard_look():
    return Vector2(int(Input.is_key_pressed(KEY_RIGHT))-int(Input.is_key_pressed(KEY_LEFT)),int(Input.is_key_pressed(KEY_DOWN))-int(Input.is_key_pressed(KEY_UP)))

func movement():
    var keyboard=Vector2(int(Input.is_key_pressed(KEY_D))-int(Input.is_key_pressed(KEY_A)),int(Input.is_key_pressed(KEY_S))-int(Input.is_key_pressed(KEY_W)))
    return (stick+keyboard+bot_stick).limit_length()

func punching():
    return pointers.values().has("punch") or Input.is_key_pressed(KEY_J)

func center(key):
    var anchor=canvas-Vector2(inset+111,128)
    match key:
        "punch":return anchor
        "kick":return anchor+Vector2(-112,-82)
        "jump":return anchor+Vector2(38,-144)
        "dodge":return anchor+Vector2(-143,45)
        "special":return anchor+Vector2(-91,-205)
    return Vector2.ZERO

func home():
    return Vector2(inset+118,canvas.y-150)

func radius(key):
    return 66.0 if key=="punch" else 48.0

func menu_box(id):
    var start=canvas*.5-Vector2(424,274)
    if id<10:return Rect2(start+Vector2((id%5)*172,106+floori(id/5.)*70),Vector2(162,58))
    if id<13:return Rect2(start+Vector2((id-10)*288,293),Vector2(272,58))
    if id==13:return Rect2(start+Vector2(0,397),Vector2(272,56))
    if id==14:return Rect2(start+Vector2(288,397),Vector2(272,56))
    return Rect2(start+Vector2(576,397),Vector2(272,56))

func toggle_menu():
    landscape_view=false
    game.menu=not game.menu
    clear_inputs()
    reset_stats()

func down(id,p):
    if game.has_method("diag_touch") and game.diag_touch(p,self):return
    if game.menu:
        for i in 16:
            if not menu_box(i).has_point(p):continue
            if i<10:game.travel(i)
            elif i<13:
                game.fighter=i-10
                game.travel(game.site)
            elif i==13:
                if game.has_method("cycle_scale"):game.cycle_scale()
                else:
                    game.test_scale=not game.test_scale
                    game.rescale()
                reset_stats()
            elif i==14:game.travel(game.site)
            else:toggle_menu()
            return
        return
    if p.y<100 and absf(p.x-canvas.x*.5)<165:
        landscape_view=not landscape_view
        return
    if p.y<99 and p.x>canvas.x-inset-108:
        toggle_menu()
        return
    if p.y<99 and p.x>canvas.x-inset-232:
        perf=not perf
        return
    for key in ACTIONS:
        if p.distance_to(center(key))<=radius(key)+9:
            pointers[id]=key
            game.hero.request(key)
            return
    if p.x<canvas.x*.42 and not pointers.values().has("stick"):
        pointers[id]="stick"
        origin=home() if home().distance_to(p)<126 else p
        drag(id,p,Vector2.ZERO)
    else:pointers[id]="camera"

func drag(id,p,delta):
    match pointers.get(id,""):
        "stick":
            stick=((p-origin)/73.).limit_length()
            if stick.length()<.09:stick=Vector2.ZERO
        "camera":game.look(delta)

func release(id):
    if pointers.get(id,"")=="stick":stick=Vector2.ZERO
    pointers.erase(id)

func _input(e):
    if not game or not game.hero:return
    if e is InputEventKey and e.pressed and not e.echo:
        if e.keycode==KEY_ESCAPE:toggle_menu()
        elif e.keycode==KEY_P:landscape_view=not landscape_view
        elif e.keycode==KEY_F3:perf=not perf
        elif e.keycode==KEY_R:game.travel(game.site)
        elif e.keycode>=KEY_1 and e.keycode<=KEY_9:game.travel(e.keycode-KEY_1)
        elif e.keycode==KEY_0:game.travel(9)
        elif not game.menu and KEYS.has(e.keycode):game.hero.request(KEYS[e.keycode])
    elif e is InputEventScreenTouch:
        if e.pressed:down(e.index,e.position/ui_scale)
        else:release(e.index)
    elif e is InputEventScreenDrag:drag(e.index,e.position/ui_scale,e.relative/ui_scale)
    elif e is InputEventMouseButton and e.button_index==MOUSE_BUTTON_LEFT:
        if e.pressed:down(-1,e.position/ui_scale)
        else:release(-1)
    elif e is InputEventMouseMotion:drag(-1,e.position/ui_scale,e.relative/ui_scale)

func _notification(what):
    if what==NOTIFICATION_APPLICATION_FOCUS_OUT and game:
        clear_inputs()
        game.menu=true

func reset_stats():
    if game and game.has_method("perf_reset"):game.perf_reset()
    samples.clear()
    last_frame=0
    started=Time.get_ticks_msec()*.001
    stats.clear()

func _process(_dt):
    if not game:return
    queue_redraw()
    if game.menu:return
    var now=Time.get_ticks_usec()
    if last_frame!=0:
        samples.append((now-last_frame)*.001)
        if samples.size()>180:samples.pop_front()
    last_frame=now
    if not perf or samples.is_empty() or (Engine.get_process_frames()%12!=0 and not stats.is_empty()):return
    if game.has_method("perf_stats"):
        stats=game.perf_stats()
        return
    var sorted=samples.duplicate()
    sorted.sort()
    p95=sorted[ceili(.95*sorted.size())-1]
    var vp=get_viewport()
    var dims=vp.get_texture().get_size()*vp.scaling_3d_scale
    var renderer="Mobile" if RenderingServer.get_current_rendering_method()=="mobile" else "Compatibility"
    stats=["%s    /    %d x %d" % [renderer,dims.x,dims.y],
        "%d FPS      P95  %.1f ms" % [Engine.get_frames_per_second(),p95],
        "%d draws      %.1fk primitives" % [Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME),Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME)*.001],
        "Godot static   %.1f MiB" % (Performance.get_monitor(Performance.MEMORY_STATIC)/1048576.),
        "P%d    %.0f s    %s" % [game.site+1,now*.000001-started,"0.66 MP test" if game.test_scale else "Native"]]
    if game.has_method("extra_stats"):stats.append_array(game.extra_stats())

func txt(s,p,px,color=PALE,centered=false,font=label):
    var at=p
    if centered:at.x-=font.get_string_size(s,HORIZONTAL_ALIGNMENT_LEFT,-1,px).x*.5
    draw_string(font,at,s,HORIZONTAL_ALIGNMENT_LEFT,-1,px,color)

func panel(rect:Rect2,bg=INK,edge=LINE,cut=10):
    var a=rect.position
    var b=rect.end
    var poly=PackedVector2Array([a+Vector2(cut,0),Vector2(b.x,a.y),b-Vector2(0,cut),b-Vector2(cut,0),Vector2(a.x,b.y),a+Vector2(0,cut)])
    draw_colored_polygon(poly,bg)
    poly.append(poly[0])
    draw_polyline(poly,edge,1.4,true)

func bar(p,w,h,t,color):
    draw_rect(Rect2(p,Vector2(w,h)),Color("334151"))
    draw_rect(Rect2(p,Vector2(maxf(0,w*t),h)),color)
    for i in range(1,10):
        var a=p+Vector2(w*i*.1,0)
        draw_line(a,a+Vector2(-2,h),INK,1.6)

func action(key):
    if key=="special" and game.fighter!=0:return
    if key=="jump" and game.fighter==2:return
    var p=center(key)
    var r=radius(key)
    var primary=key=="punch"
    var spec=key=="special"
    var f=game.hero
    var active=pointers.values().has(key) or f.state==key
    var border=ICE if spec else (GOLD if primary else PALE)
    draw_circle(p,r+4,Color("080f1ba0"),true,-1,true)
    draw_circle(p,r,Color("973418d9") if primary else Color("10222fc9"),true,-1,true)
    if active:draw_circle(p,r-2,Color(border,.31),true,-1,true)
    draw_arc(p,r,-PI*.82,PI*.95,64,border,2.4,true)
    draw_arc(p,r,-PI*.98,-PI*.86,12,border,4,true)
    var icon=p+Vector2(0,-11)
    if spec:
        if f.meter>0:draw_arc(p,r-6,-PI*.5,TAU*f.meter*.01-PI*.5,56,ICE,5,true)
        txt("%d" % f.meter,p+Vector2(0,1),26,ICE,true,heading)
    elif primary:
        for i in 4:
            var a=icon+Vector2(-23+i*12,-16+abs(i-1)*3)
            draw_rect(Rect2(a,Vector2(10,18)),PALE)
        draw_colored_polygon(PackedVector2Array([icon+Vector2(-23,7),icon+Vector2(22,7),icon+Vector2(16,21),icon+Vector2(-14,21)]),PALE)
    else:
        var angle={"jump":0.0,"kick":.82,"dodge":1.57}[key]
        for j in 2:
            var poly=PackedVector2Array()
            for pt in [Vector2(-14,2),Vector2(0,-9),Vector2(14,2)]:
                poly.append(icon+(pt+Vector2(0,j*11-4)).rotated(angle))
            draw_polyline(poly,PALE,4.6,true)
    var title={"punch":"STRIKE","jump":"BOOST" if f.jump_count==1 and game.fighter==0 else "JUMP","kick":"SLAM" if f.jump_count>0 and game.fighter==0 else "KICK","special":"IMPACT","dodge":"EVADE"}[key]
    txt(title,p+Vector2(0,37 if primary else 23),21 if primary else 18,border,true)

func draw_menu():
    draw_rect(Rect2(Vector2.ZERO,canvas),Color("03080fc9"))
    var corner=canvas*.5-Vector2(424,274)
    panel(Rect2(corner-Vector2(38,28),Vector2(924,596)),Color("0c1722fb"),Color("986641"),18)
    txt("MATA NUI",corner+Vector2(0,40),39,PALE,false,heading)
    txt("FIELD MENU    /    PAUSED",corner+Vector2(592,34),22,GOLD)
    txt("TRAVEL TO A TEST LOCATION",corner+Vector2(0,88),21,GOLD)
    txt("CHANGE FIGHTER   /   RESTART ENCOUNTER",corner+Vector2(0,275),21,GOLD)
    for i in 16:
        var selected=i==game.site or i==10+game.fighter or (i==13 and game.test_scale)
        var r=menu_box(i)
        var s=""
        if i<10:s="%02d  %s" % [i+1,game.SITES[i][0]]
        elif i<13:s=game.FIGHTERS[i-10].capitalize()
        else:s=[game.scale_label() if game.has_method("scale_label") else ("Scale   /   0.66 MP" if game.test_scale else "Scale   /   Native"),"Restart","Resume"][i-13]
        panel(r,Color("81351c") if selected else Color("182837"),GOLD if selected else LINE)
        txt(s,r.get_center()+Vector2(0,8),18 if i<10 else 24,PALE,true)
    txt("Left stick to move    /    Drag to look    /    Hold Strike for a combo    /    Kick in the air to slam",corner+Vector2(0,508),21,DIM)
    txt("Tap the location title to hide or restore controls. Travel resets the encounter.",corner+Vector2(0,536),20,DIM)

func _draw():
    if not game or not game.hero:return
    draw_set_transform(Vector2.ZERO,0,Vector2.ONE*ui_scale)
    var f=game.hero
    var w=canvas.x
    if game.menu:
        draw_menu()
        return
    if landscape_view:return
    if f.flash>0:draw_rect(Rect2(Vector2.ZERO,canvas),Color(1,.12,.02,f.flash))
    panel(Rect2(inset,25,326,89))
    txt(f.kind.to_upper(),Vector2(inset+17,58),26,PALE,false,heading)
    txt("%d / %d" % [f.hp,f.cfg.maxHp],Vector2(inset+214,56),21,GOLD)
    bar(Vector2(inset+17,69),292,14,f.hp/f.cfg.maxHp,HOT)
    if game.fighter==0:bar(Vector2(inset+17,91),292,6,f.meter*.01,ICE)
    panel(Rect2(w*.5-164,25,328,67),Color("0a141fd9"))
    var title="TA-KORO" if game.site<2 else game.SITES[game.site][0].to_upper()
    if game.has_method("hud_title"):title=game.hud_title()
    txt(title,Vector2(w*.5,54),24,PALE,true,heading)
    var sub="EXPLORE" if game.site>1 else ("AREA CLEARED" if game.defeated>=6 else "WAVE   %d / 3      •      BOHROK   %d / 6" % [game.wave+1,game.defeated])
    if game.has_method("hud_sub"):sub=game.hud_sub()
    txt(sub,Vector2(w*.5,80),19,GOLD,true)
    for i in 2:
        var box=Rect2(w-inset-222+i*116,25,106,58)
        panel(box)
        txt(["PERF","MENU"][i],box.get_center()+Vector2(0,8),22,ICE if i==0 and perf else PALE,true,heading)
    var last_tag=Vector2(-500,-500)
    for e in game.enemies:
        if e.hp<=0 or game.camera.is_position_behind(e.position):continue
        var pos=game.camera.unproject_position(e.position+Vector3.UP*2.35)/ui_scale
        if pos.y<117:continue
        if absf(pos.x-last_tag.x)<107 and absf(pos.y-last_tag.y)<42:pos.y=last_tag.y-43
        last_tag=pos
        var warning=e.state=="attack" and not e.struck
        var name_text="!" if warning else e.kind.to_upper()
        panel(Rect2(pos-Vector2(51,25),Vector2(102,37)),Color("891913e0") if warning else INK,LINE,5)
        txt(name_text,pos-Vector2(0,6),18,PALE,true)
        bar(pos+Vector2(-43,0),86,6,e.hp/e.cfg.maxHp,HOT)
    var p=origin if pointers.values().has("stick") else home()
    draw_circle(p,89,Color("0b182478"),true,-1,true)
    draw_arc(p,87,0,TAU,64,Color("fff4db93"),2,true)
    for i in 8:
        var dir=Vector2.RIGHT.rotated(i*TAU/8)
        draw_line(p+dir*73,p+dir*83,Color("fff4db96"),3,true)
    var knob=p+movement()*63
    draw_circle(knob,35,Color("162632e3"),true,-1,true)
    draw_arc(knob,34,0,TAU,48,GOLD,2,true)
    for key in ACTIONS:action(key)
    if perf:
        var px=21 if stats.size()<9 else 18
        var pitch=27 if stats.size()<9 else 22
        var wide=310.0
        for line in stats:wide=maxf(wide,label.get_string_size(line,HORIZONTAL_ALIGNMENT_LEFT,-1,px).x+30)
        panel(Rect2(inset,125,wide,19+pitch*stats.size()))
        for i in stats.size():txt(stats[i],Vector2(inset+15,146+pitch*i),px,ICE if i==2 else PALE)
    if game.has_method("diag_draw"):game.diag_draw(self)
    if f.state in ["special","dead"] or game.defeated==6:
        var text="MACHINEGUN IMPACT" if f.state=="special" else ("RESPAWNING" if f.hp<=0 else "AREA CLEARED")
        panel(Rect2(w*.5-194,canvas.y-91,388,54))
        txt(text,Vector2(w*.5,canvas.y-55),24,GOLD,true,heading)
