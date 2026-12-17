class_name RebornDiagPanel
extends RefCounted
## Touch-driven diagnostics panel (DIAG button in the top bar): the independent subsystem switches, the benchmark suites, the
## results table and the export buttons. Drawn and hit-tested in HUD canvas units (1280-wide reference, see hud.gd), so it follows the
## same scaling as the rest of the HUD and needs no Control nodes (touch-to-mouse emulation is off in this project).
##
## A switch shows ON (production state) or OFF (that subsystem removed from the frame). These are measuring tools only.

const GOLD := Color("ffc15b")
const PALE := Color("fff3dc")
const ICE := Color("67e7e0")
const DIM := Color("acbfca")
const HOT := Color("ff693a")
const LINE := Color("e4f6ff54")
const ON_BG := Color("1d4d3f")
const OFF_BG := Color("6a2a1c")
const BTN_BG := Color("182837")

var game: Node3D
var open := false
var view_results := false
var page := 0
var msaa_labels := ["off", "2x", "4x"]
const ROWS_PER_PAGE := 18

var _boxes: Array = []   ## [Rect2, String id], rebuilt by layout()


func _init(g: Node3D) -> void:
	game = g


## Rebuild the hit boxes for a canvas of [param canvas] units.
func layout(canvas: Vector2) -> Rect2:
	_boxes.clear()
	var w := 1180.0
	var h := 640.0
	var r := Rect2((canvas.x - w) * 0.5, maxf(8.0, (canvas.y - h) * 0.5), w, h)
	var ax := r.position.x + 20.0
	var bx := ax + 380.0
	var cx := bx + 380.0
	var y0 := r.position.y + 62.0
	if not view_results:
		for i in RebornDiag.KEYS.size():
			var col := i / 9
			_boxes.append([Rect2((ax if col == 0 else bx), y0 + (i % 9) * 50.0, 360.0, 44.0), "sw:" + RebornDiag.KEYS[i]])
		_boxes.append([Rect2(ax, y0 + 9 * 50.0, 360.0, 44.0), "all_on"])
		_boxes.append([Rect2(bx, y0 + 9 * 50.0, 360.0, 44.0), "all_off"])
	else:
		_boxes.append([Rect2(ax, y0, 740.0, 460.0), "page"])
	var ids := ["run:sites", "run:resolution", "run:isolate", "run:buildup", "run:route", "run:full", "copy", "results", "msaa", "adapt", "close"]
	for i in ids.size():
		_boxes.append([Rect2(cx, y0 + i * 48.0, 360.0, 42.0), ids[i]])
	return r


## Handle a touch at [param p] (canvas units). Always consumes while the panel is open.
func touch(p: Vector2, canvas: Vector2) -> bool:
	layout(canvas)
	for b in _boxes:
		if (b[0] as Rect2).has_point(p):
			_press(String(b[1]))
			return true
	return true


func _press(id: String) -> void:
	if id.begins_with("sw:"):
		game.diag.toggle(id.substr(3))
	elif id == "all_on":
		game.diag.set_all(true)
	elif id == "all_off":
		game.diag.set_all(false)
	elif id.begins_with("run:"):
		open = false
		game.bench.start(id.substr(4))
	elif id == "copy":
		game.bench.copy_again()
	elif id == "results":
		view_results = not view_results
		page = 0
	elif id == "page":
		var pages := maxi(1, ceili(float(game.bench.rows.size()) / float(ROWS_PER_PAGE)))
		page = (page + 1) % pages
	elif id == "msaa":
		var vp: Viewport = game.get_viewport()
		var m := (int(vp.msaa_3d) + 1) % 3
		vp.msaa_3d = m as Viewport.MSAA
	elif id == "adapt":
		game.adaptive.enabled = not game.adaptive.enabled
		game.adaptive.reset()
	elif id == "close":
		open = false


func _label_for(id: String) -> String:
	if id.begins_with("sw:"):
		var k := id.substr(3)
		return "%s    %s" % [RebornDiag.LABELS[k], "ON" if game.diag.on[k] else "OFF"]
	match id:
		"all_on": return "ALL ON (production)"
		"all_off": return "ALL OFF (sky only)"
		"run:sites": return "RUN  Sites (10 biomes)"
		"run:resolution": return "RUN  Resolution sweep"
		"run:isolate": return "RUN  Isolate (this site)"
		"run:buildup": return "RUN  Build-up (this site)"
		"run:route": return "RUN  Walk route (4 sites)"
		"run:full": return "RUN  Full set (long)"
		"copy": return "COPY RESULTS"
		"results": return "TABLE" if not view_results else "SWITCHES"
		"msaa": return "MSAA 3D   %s" % msaa_labels[game.get_viewport().msaa_3d]
		"adapt": return "ADAPTIVE RES   %s" % ("ON" if game.adaptive.enabled else "off")
		"close": return "CLOSE"
	return id


## Draw the panel with the HUD [param hud] (must be called from its _draw).
func draw(hud: Control, canvas: Vector2) -> void:
	var r := layout(canvas)
	hud.draw_rect(Rect2(Vector2.ZERO, canvas), Color("03080fb0"))
	hud.panel(r, Color("0c1722fb"), Color("986641"), 18)
	hud.txt("DIAGNOSTICS", r.position + Vector2(24, 40), 30, PALE, false, hud.heading)
	hud.txt("measuring tools, not settings   /   %s" % game.diag.summary(), r.position + Vector2(300, 38), 18, DIM)
	for b in _boxes:
		var rect: Rect2 = b[0]
		var id: String = b[1]
		if id == "page":
			_draw_table(hud, rect)
			continue
		var bg := BTN_BG
		var edge := LINE
		if id.begins_with("sw:"):
			bg = ON_BG if game.diag.on[id.substr(3)] else OFF_BG
		elif id.begins_with("run:"):
			edge = GOLD
		elif id == "adapt" and game.adaptive.enabled:
			bg = ON_BG
		hud.panel(rect, bg, edge, 6)
		hud.txt(_label_for(id), rect.get_center() + Vector2(0, 7), 19, PALE, true)
	var by := r.position.y + r.size.y - 52.0
	var rows: Array = game.bench.rows
	hud.txt(_status_line(rows), Vector2(r.position.x + 20, by), 17, ICE)
	hud.txt(String(game.bench.last_export).left(150), Vector2(r.position.x + 20, by + 24), 15, DIM)


func _status_line(rows: Array) -> String:
	if rows.is_empty():
		return "No results yet. Pick a site (MENU), then run a suite; results are copied to the clipboard when it ends."
	return "Last run: %s, %d steps. COPY RESULTS puts them on the clipboard again." % [game.bench.suite, rows.size()]


func _draw_table(hud: Control, rect: Rect2) -> void:
	var rows: Array = game.bench.rows
	hud.panel(rect, Color("0a141fea"), LINE, 6)
	var x := rect.position.x + 10.0
	var y := rect.position.y + 24.0
	var cols := [0.0, 300.0, 362.0, 430.0, 498.0, 566.0, 626.0, 690.0]
	var heads := ["step", "FPS", "mean", "P95", "GPU", "draws", "primK", "MP"]
	for c in heads.size():
		hud.txt(heads[c], Vector2(x + cols[c], y), 15, GOLD, false, hud.label)
	var start := page * ROWS_PER_PAGE
	for i in ROWS_PER_PAGE:
		var k := start + i
		if k >= rows.size():
			break
		var row: Dictionary = rows[k]
		var gpu := "n/a" if float(row["gpu_ms"]) < 0.0 else "%.1f" % float(row["gpu_ms"])
		var cells := [String(row["label"]).left(40), "%.1f" % float(row["fps"]), "%.1f" % float(row["mean_ms"]), "%.1f" % float(row["p95_ms"]),
			gpu, "%.0f" % float(row["draws"]), "%.0f" % float(row["prims_k"]), "%.2f" % float(row["internal_mp"])]
		var colr := PALE if float(row["p95_ms"]) <= 33.4 else HOT
		for c in cells.size():
			hud.txt(cells[c], Vector2(x + cols[c], y + 22.0 + i * 23.0), 15, colr, false, hud.label)
	var pages := maxi(1, ceili(float(rows.size()) / float(ROWS_PER_PAGE)))
	hud.txt("page %d / %d   (tap the table for the next page)" % [page + 1, pages], Vector2(x, rect.end.y - 8.0), 15, DIM)


## Progress strip shown while a suite runs (the panel and PERF overlay are closed). Returns the STOP button rectangle.
func draw_progress(hud: Control, canvas: Vector2) -> Rect2:
	var b: RebornBench = game.bench
	var r := Rect2(canvas.x * 0.5 - 360.0, canvas.y - 138.0, 720.0, 104.0)
	hud.panel(r, Color("0a141fe8"), GOLD, 10)
	hud.txt("BENCHMARK  %s" % b.suite.to_upper(), r.position + Vector2(18, 30), 20, GOLD, false, hud.heading)
	hud.txt(String(b.status).left(88), r.position + Vector2(18, 58), 16, PALE)
	hud.draw_rect(Rect2(r.position + Vector2(18, 74), Vector2(520, 10)), Color("182837"))
	hud.draw_rect(Rect2(r.position + Vector2(18, 74), Vector2(520.0 * b.progress(), 10)), ICE)
	var stop := Rect2(r.end.x - 150.0, r.position.y + 18.0, 132.0, 68.0)
	hud.panel(stop, OFF_BG, HOT, 8)
	hud.txt("STOP", stop.get_center() + Vector2(0, 9), 26, PALE, true, hud.heading)
	return stop


## The DIAG button box for a top bar whose right edge is at [param w] - [param inset].
static func button_rect(w: float, inset: float) -> Rect2:
	return Rect2(w - inset - 338.0, 25.0, 106.0, 58.0)
