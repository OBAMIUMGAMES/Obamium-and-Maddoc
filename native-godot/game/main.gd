extends Node3D
const Landscape=preload("res://landscape.gd")
const SITES=[
    ["Entrance bridge",Vector3(858.5,23.99,14.8),-.252],
    ["Village court",Vector3(858.5,30.01,83),-.38],
    ["Caldera",Vector3(850,30.01,94),1.18],
    ["Ta-Beach",Vector3(936,1.58,-135),-.5],
    ["Naho Falls",Vector3(294,.1,-603),.07],
    ["Charred Forest",Vector3(591,62.66,57),3.12]
]
var world=Landscape.new()
var camera=Camera3D.new()
var site=0

func _ready():
    add_child(world)
    add_child(camera)
    camera.fov=61
    camera.far=540
    camera.near=.16
    travel(0)

func travel(index):
    site=index
    var pos=SITES[site][1]
    var yaw=SITES[site][2]
    camera.position=pos-Vector3(sin(yaw),0,cos(yaw))*9.5+Vector3.UP*4.6
    camera.look_at(pos+Vector3.UP*2.15)
