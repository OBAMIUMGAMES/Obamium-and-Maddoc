class_name TerrainBlock
extends RefCounted
## One decoded terrain block: a streaming sector or the island-wide far layer.
##
## The binary layout is written by tools/reborn/terrain/export_sectors.py. All arrays are
## row-major with the row index running toward +Z (south).

const MAGIC := "MNRS"

var n: int = 0                       ## samples along X
var nz: int = 0                      ## samples along Z
var cell: float = 2.0                ## metres between samples
var x0: float = 0.0                  ## world X of sample column 0
var z0: float = 0.0                  ## world Z of sample row 0
var hmin: float = 0.0
var hmax: float = 0.0
var heights := PackedFloat32Array()
var normal_rg := PackedByteArray()
var mask_rgba := PackedByteArray()
var valid := false


## Parse a block from raw file bytes. Safe to call on a worker thread.
static func parse(bytes: PackedByteArray) -> TerrainBlock:
	var b := TerrainBlock.new()
	if bytes.size() < 36 or bytes.slice(0, 4).get_string_from_ascii() != MAGIC or bytes.decode_u32(4) != 2:
		return b
	b.n = bytes.decode_u32(8)
	b.nz = bytes.decode_u32(12)
	b.cell = bytes.decode_float(16)
	b.x0 = bytes.decode_float(20)
	b.z0 = bytes.decode_float(24)
	b.hmin = bytes.decode_float(28)
	b.hmax = bytes.decode_float(32)
	var count := b.n * b.nz
	var o := 36
	b.heights = bytes.slice(o, o + count * 4).to_float32_array()
	o += count * 4
	b.normal_rg = bytes.slice(o, o + count * 2)
	o += count * 2
	b.mask_rgba = bytes.slice(o, o + count * 4)
	b.valid = b.heights.size() == count and b.normal_rg.size() == count * 2 and b.mask_rgba.size() == count * 4
	return b


## Bilinear height at world (x, z), or NAN when outside this block.
func height_at(x: float, z: float) -> float:
	var fx := (x - x0) / cell
	var fz := (z - z0) / cell
	if fx < 0.0 or fz < 0.0 or fx > n - 1 or fz > nz - 1:
		return NAN
	var ix := mini(int(fx), n - 2)
	var iz := mini(int(fz), nz - 2)
	var tx := fx - ix
	var tz := fz - iz
	var h00 := heights[iz * n + ix]
	var h10 := heights[iz * n + ix + 1]
	var h01 := heights[(iz + 1) * n + ix]
	var h11 := heights[(iz + 1) * n + ix + 1]
	return lerpf(lerpf(h00, h10, tx), lerpf(h01, h11, tx), tz)


## Terrain surface normal at world (x, z) from the stored x/z components.
func normal_at(x: float, z: float) -> Vector3:
	var ix := clampi(roundi((x - x0) / cell), 0, n - 1)
	var iz := clampi(roundi((z - z0) / cell), 0, nz - 1)
	var i := (iz * n + ix) * 2
	var nx := normal_rg[i] / 255.0 * 2.0 - 1.0
	var nz := normal_rg[i + 1] / 255.0 * 2.0 - 1.0
	var ny := sqrt(maxf(0.0, 1.0 - nx * nx - nz * nz))
	return Vector3(nx, ny, nz)


## Mask channels at world (x, z), each 0..1: r slope, g moisture, b sediment, a cliff. Zero outside this block.
func mask_at(x: float, z: float) -> Color:
	var ix := clampi(roundi((x - x0) / cell), 0, n - 1)
	var iz := clampi(roundi((z - z0) / cell), 0, nz - 1)
	var i := (iz * n + ix) * 4
	return Color(mask_rgba[i] / 255.0, mask_rgba[i + 1] / 255.0, mask_rgba[i + 2] / 255.0, mask_rgba[i + 3] / 255.0)


func make_height_texture() -> ImageTexture:
	return ImageTexture.create_from_image(Image.create_from_data(n, nz, false, Image.FORMAT_RF, heights.to_byte_array()))


func make_normal_texture() -> ImageTexture:
	return ImageTexture.create_from_image(Image.create_from_data(n, nz, false, Image.FORMAT_RG8, normal_rg))


func make_mask_texture() -> ImageTexture:
	return ImageTexture.create_from_image(Image.create_from_data(n, nz, false, Image.FORMAT_RGBA8, mask_rgba))
