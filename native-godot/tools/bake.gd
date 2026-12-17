extends SceneTree

var file: FileAccess
var world := Node3D.new()
var nav_src := NavigationMeshSourceGeometryData3D.new()
var nav_box := AABB(Vector3(783,12,-64),Vector3(175,63,240))
var solids := StaticBody3D.new()

func bytes(pair: Array) -> PackedByteArray:
    file.seek(int(pair[0]))
    return file.get_buffer(int(pair[1]))

func make_mesh(parts: Array) -> ArrayMesh:
    var mesh := ArrayMesh.new()
    for part in parts:
        var arr := []
        arr.resize(Mesh.ARRAY_MAX)
        arr[Mesh.ARRAY_VERTEX] = bytes(part.p).to_vector3_array()
        arr[Mesh.ARRAY_INDEX] = bytes(part.idx).to_int32_array()
        if part.n: arr[Mesh.ARRAY_NORMAL] = bytes(part.n).to_vector3_array()
        if part.c: arr[Mesh.ARRAY_COLOR] = bytes(part.c).to_color_array()
        if part.uv: arr[Mesh.ARRAY_TEX_UV] = bytes(part.uv).to_vector2_array()
        if part.uv2: arr[Mesh.ARRAY_TEX_UV2] = bytes(part.uv2).to_vector2_array()
        mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arr)
        mesh.surface_set_name(mesh.get_surface_count()-1,part.kind)
    return mesh

func put(obj: Node, parent: Node = world):
    if obj.name=="":obj.name="Part"+str(parent.get_child_count())
    parent.add_child(obj,true)
    obj.owner = world

func solid(faces: PackedVector3Array, nav: bool = false):
    var col := CollisionShape3D.new()
    var shape := ConcavePolygonShape3D.new()
    shape.backface_collision = true
    shape.set_faces(faces)
    col.shape = shape
    put(col,solids)
    if nav: nav_src.add_faces(faces,Transform3D.IDENTITY)

func bake():
    world.name="TaWahi"
    solids.name="Ground"
    put(solids)
    var data=JSON.parse_string(FileAccess.get_file_as_string("res://build/world.json"))
    file=FileAccess.open("res://build/world.dat",FileAccess.READ)
    var p=data.place
    var transform=Transform3D(Basis(Vector3.UP,p.yaw),Vector3(p.at[0],p.y,p.at[1]))
    for part in data.surfaces:
        var item=MeshInstance3D.new()
        item.mesh=make_mesh([part])
        item.name=part.get("name",part.kind)
        if part.has("lod"):
            item.transform=transform
            if part.kind=="village":
                item.visibility_range_begin=part.near
                item.visibility_range_end=part.far
                item.visibility_range_begin_margin=part.near*.08
                item.visibility_range_end_margin=part.far*.08
                if part.lod>0: item.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
        if part.kind=="terrain" or (part.kind=="village" and part.lod==0):
            var bounds=item.transform*item.mesh.get_aabb()
            solid(item.transform*item.mesh.get_faces(),nav_box.intersects(bounds))
        else:
            item.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
        put(item)
    for ramp in data.ramps:
        for i in range(1,ramp.points.size()):
            var a=ramp.points[i-1]
            var b=ramp.points[i]
            var start=transform*Vector3(a[0],a[2]+0.08,a[1])
            var end=transform*Vector3(b[0],b[2]+0.08,b[1])
            var side=(end-start).cross(Vector3.UP).normalized()*ramp.width*.5
            solid(PackedVector3Array([start-side,start+side,end+side,start-side,end+side,end-side]),true)
    var models={}
    for key in data.prototypes:
        models[key]=make_mesh(data.prototypes[key])
    for batch in data.batches:
        var levels=data.lods[batch.prototype]
        var base_mesh=models[levels[0]]
        var small=batch.prototype.begins_with("cover/")
        var scan=batch.prototype.begins_with("scan_rocks/")
        var low=base_mesh.get_aabb().size.y<2
        var end=60 if small else (135 if low else 230)
        var mid=Vector3.ZERO
        for t in batch.list: mid+=Vector3(t[0],t[1],t[2])
        mid/=batch.list.size()

        # The headless dummy renderer drops instance buffers. Serialize explicitly.
        var transforms=PackedFloat32Array()
        for i in batch.list.size():
            var t=batch.list[i]
            var at=Vector3(t[0],t[1],t[2])
            var r=Basis(Vector3.UP,t[4]).scaled(Vector3.ONE*t[3])
            var a=at-mid
            transforms.append_array(PackedFloat32Array([r.x.x,r.y.x,r.z.x,a.x,r.x.y,r.y.y,r.z.y,a.y,r.x.z,r.y.z,r.z.z,a.z]))
            if batch.collider>0 and batch.collider*t[3]>.32:
                var height:float=base_mesh.get_aabb().size.y*t[3]
                if height<0.7: continue
                var shape=CylinderShape3D.new()
                shape.height=height
                shape.radius=batch.collider*t[3]
                var col=CollisionShape3D.new()
                col.position=at+Vector3.UP*(height*.46)
                col.shape=shape
                put(col,solids)
        for level in levels.size():
            var group=MultiMeshInstance3D.new()
            var mm=MultiMesh.new()
            mm.transform_format=MultiMesh.TRANSFORM_3D
            mm.mesh=models[levels[mini(level+1,levels.size()-1) if scan and batch.collider==0 else level]]
            mm.instance_count=batch.list.size()
            group.position=mid
            var ranges=[0,24,49] if small else [0,35,78]
            group.visibility_range_begin=ranges[level]
            group.visibility_range_end=end if level==levels.size()-1 else ranges[level+1]
            group.visibility_range_begin_margin=3 if level>0 else 0
            group.visibility_range_end_margin=3
            if small or low or level>0:group.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
            group.set_meta("placements",transforms)
            group.multimesh=mm
            put(group)
    var nav=NavigationMesh.new()
    nav.filter_baking_aabb=nav_box
    nav.cell_size=.4
    nav.cell_height=.25
    nav.agent_height=2
    nav.agent_max_climb=.75
    nav.agent_radius=.8
    nav.agent_max_slope=48
    nav.vertices_per_polygon=6
    NavigationServer3D.bake_from_source_geometry_data(nav,nav_src)
    print("Baked ",nav.get_polygon_count()," navigation polygons, ",solids.get_child_count()," static shapes.")
    if nav.get_polygon_count()==0: return 1
    var region=NavigationRegion3D.new()
    region.navigation_mesh=nav
    region.name="CourtNavigation"
    put(region)
    var scene=PackedScene.new()
    if scene.pack(world)!=OK:return 1
    return ResourceSaver.save(scene,"res://game/generated/world.scn",ResourceSaver.FLAG_COMPRESS)

func _initialize():
    var result=bake()
    world.free()
    quit(result)
