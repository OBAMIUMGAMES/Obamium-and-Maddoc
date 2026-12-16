extends SceneTree
func _initialize(): call_deferred("go")
func go():
    for key in ["toaku","tahu","dreadnought","tr_toaku","tahnok"]:
        var model=load("res://generated/"+key+".scn").instantiate()
        root.add_child(model)
        var anim=model.find_child("AnimationPlayer",true,false)
        var rigs=model.find_children("*","Skeleton3D",true,false)
        var aabb=AABB()
        for m in model.find_children("*","MeshInstance3D",true,false):
            aabb=aabb.merge(m.global_transform*m.get_aabb())
        print(key," ",aabb," ",rigs.size()," ", (str(rigs[0].get_path())+" "+str(rigs[0].get_bone_name(0))) if rigs.size() else "")
        if rigs.size():
            var s=rigs[0]
            print("rest ",s.global_transform, " local ",s.get_bone_rest(0), " head ",s.get_bone_global_pose(s.find_bone("mixamorig_Head")).origin if s.find_bone("mixamorig_Head")!=-1 else s.get_bone_name(1))
        if anim:
            print(anim.get_animation_list().slice(0,42)," ",anim.get_animation(anim.get_animation_list()[0]).track_get_path(0))
        model.free()
    quit()
