class_name RebornAdaptiveScale
extends RefCounted
## Optional adaptive 3D resolution. OFF by default and never used by the benchmark: it must only be judged after fixed-resolution
## data from the device exists (a controller tuned on desktop software rendering means nothing).
##
## It lowers the internal scale when the rolling 95th-percentile frame time stays above [member down_ms] for [member down_after]
## seconds, raises it when the P95 stays below [member up_ms] for [member up_after] seconds, moves by [member step] of the linear
## scale at a time, waits [member cooldown] seconds between changes, and never leaves [min_mp, the preset's MP]. The dead band between
## the two thresholds is the hysteresis that stops the picture from breathing. The HUD is canvas items, so it stays sharp throughout.

var enabled := false
var down_ms := 36.0
var up_ms := 27.0
var down_after := 2.0
var up_after := 6.0
var cooldown := 3.0
var step := 0.06
var min_mp := 0.66
var min_frames := 45

var _over := 0.0
var _under := 0.0
var _since := 0.0


## Advance by [param dt]; [param max_mp] is the megapixel cap (the chosen preset). Returns true when it changed the scale.
func update(dt: float, vp: Viewport, perf: RebornPerfProbe, max_mp: float) -> bool:
	if not enabled:
		return false
	_since += dt
	var s := perf.window_stats()
	if int(s["n"]) < min_frames:
		return false
	var p95: float = s["p95_ms"]
	_over = _over + dt if p95 > down_ms else 0.0
	_under = _under + dt if p95 < up_ms else 0.0
	if _since < cooldown:
		return false
	var cur := vp.scaling_3d_scale
	var lo := RebornRenderScale.scale_for_megapixels(vp, min_mp)
	var hi := RebornRenderScale.scale_for_megapixels(vp, max_mp)
	var next := cur
	if _over >= down_after and cur > lo + 0.001:
		next = maxf(lo, cur * (1.0 - step))
	elif _under >= up_after and cur < hi - 0.001:
		next = minf(hi, cur * (1.0 + step))
	if absf(next - cur) < 0.001:
		return false
	RebornRenderScale.set_scale(vp, next)
	_over = 0.0
	_under = 0.0
	_since = 0.0
	perf.reset()
	return true


func reset() -> void:
	_over = 0.0
	_under = 0.0
	_since = 0.0
