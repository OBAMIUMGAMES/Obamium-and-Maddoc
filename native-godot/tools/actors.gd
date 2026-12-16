extends SceneTree

func _initialize():
    var plan = JSON.parse_string(FileAccess.get_file_as_string("res://build/interchange.json"))
    var count := 0
    var clips := 0
    for entry in plan:
        var doc := GLTFDocument.new()
        var state := GLTFState.new()
        state.handle_binary_image = GLTFState.HANDLE_BINARY_IMAGE_MODE_EMBED_AS_UNCOMPRESSED
        var path: String = entry.path
        var err := doc.append_from_buffer(FileAccess.get_file_as_bytes("res://build/interchange/"+path),"",state)
        if err or state.get_animations().size() != entry.animations.size():
            printerr("Parse mismatch: ",path, " ",err)
            quit(1)
            return
        clips += state.get_animations().size()
        count += 1
        if not path.begins_with("models/"):
            continue
        var root := doc.generate_scene(state,60,false,false)
        if not root:
            quit(1)
            return
        root.name = path.get_file().get_basename()
        # Tool-mode builds may return importer-only nodes. Ship real runtime meshes.
        for imported in root.find_children("*","ImporterMeshInstance3D",true,false):
            var model := MeshInstance3D.new()
            model.mesh = imported.mesh.get_mesh()
            model.skin = imported.skin
            model.skeleton = imported.skeleton_path
            model.transform = imported.transform
            model.name = imported.name
            imported.replace_by(model)
            model.owner = root
            imported.free()
        var player := root.find_child("AnimationPlayer",true,false) as AnimationPlayer
        if entry.animations.size()>0 and (not player or player.get_animation_list().size()!=entry.animations.size()):
            printerr("Missing animations on ",path)
            quit(1)
            return
        if path.begins_with("models/bohrok/") or path in ["models/toaku.glb","models/tahu.glb","models/dreadnought.glb","models/traversal/toaku.glb"]:
            if "traversal" not in path and root.find_children("*","MeshInstance3D",true,false).is_empty():
                printerr("Missing actor geometry: ",path)
                quit(1)
                return
            var packed := PackedScene.new()
            var filename := ("tr_" if "traversal" in path else "") + path.get_file().get_basename()+".scn"
            if packed.pack(root) or ResourceSaver.save(packed, "res://game/generated/"+filename,ResourceSaver.FLAG_COMPRESS|ResourceSaver.FLAG_BUNDLE_RESOURCES):
                quit(1)
                return
        root.free()
    print("GODOT_INTERCHANGE ", count, " GLBs / ", clips, " animations")
    quit(0 if count==33 and clips==123 else 1)
