extends SceneTree
func _initialize(): call_deferred("probe")
func probe():
    var scene=load("res://generated/world.scn").instantiate()
    root.add_child(scene)
    var count=0
    for item in scene.get_children():
        if item is MultiMeshInstance3D:
            if item.visibility_range_begin==0:count+=item.multimesh.instance_count
            assert(item.get_meta("placements").size()==item.multimesh.instance_count*12)
    assert(count==13590)
    for i in range(4): await physics_frame
    var space=scene.get_world_3d().direct_space_state
    var map=scene.get_world_3d().navigation_map
    await create_timer(1).timeout
    print("nav ", NavigationServer3D.map_get_iteration_id(map)," ",NavigationServer3D.map_get_regions(map).size())
    for v in [Vector3(858.5,35,14.8),Vector3(858.5,41,83),Vector3(834,58,118),Vector3(936,8,-135),Vector3(285,8,-588),Vector3(591,200,57),Vector3(884,45,-84),Vector3(850,44,55),Vector3(855,42,90)]:
        var ray=space.intersect_ray(PhysicsRayQueryParameters3D.create(v,v+Vector3.DOWN*245))
        print(v, " ground ",ray.get("position"), " normal ",ray.get("normal")," nav ", NavigationServer3D.map_get_closest_point(map,v))
    var path=NavigationServer3D.map_get_path(map,Vector3(858.5,24,14.8),Vector3(855.5,24,27),true)
    print("Bridge path ",path)
    assert(path.size()>=2 and path[-1].distance_to(Vector3(855.5,24,27))<1)
    quit()
