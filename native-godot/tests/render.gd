extends SceneTree
func _initialize(): call_deferred("go")
func go():
    var main=load("res://main.tscn").instantiate()
    root.add_child(main)
    var method=RenderingServer.get_current_rendering_method()
    var args=OS.get_cmdline_user_args()
    var sites=args if args.size() else ["0","1","2","3","4","5","6","7","8","9"]
    for s in sites:
        var pick=s.trim_prefix("view")
        main.travel(int(pick) if pick.is_valid_int() else 0)
        main.hud.landscape_view=s.begins_with("view")
        main.hud.perf=s=="perf"
        main.menu=s=="menu"
        for i in range(3): await process_frame
        await RenderingServer.frame_post_draw
        var f=ProjectSettings.globalize_path("res://../build/frames/")+method+s+".png"
        assert(root.get_texture().get_image().save_png(f)==OK)
        print(f," ",Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME)," draws, ",Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME)," prim")
    quit()
