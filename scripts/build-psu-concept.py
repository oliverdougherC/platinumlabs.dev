"""Build the visual enclosure study with numpy, manifold3d 4, DracoPy and Pillow."""
from io import BytesIO
import json
import struct
from pathlib import Path

import numpy as np
import DracoPy
from PIL import Image
from manifold3d import Manifold as Solid

ROOT = Path("assets/models")
source = next(ROOT.glob("*/*/3d/pl115-concept.glb")).read_bytes()
size = struct.unpack_from("<I", source, 12)[0]
original = json.loads(source[20:20+size])
payload = bytearray()
doc = {
    "asset": {"version": "2.0", "generator": "Platinum Labs enclosure study"},
    "scene": 0, "scenes": [{"nodes": []}], "nodes": [], "meshes": [],
    "bufferViews": [], "accessors": [], "materials": [],
    "extensionsUsed": ["KHR_draco_mesh_compression"],
    "extensionsRequired": ["KHR_draco_mesh_compression"]
}


def store(key, value):
    doc[key].append(value)
    return len(doc[key]) - 1


def buffer(data):
    view = store("bufferViews", dict(buffer=0, byteOffset=len(payload), byteLength=len(data)))
    payload.extend(data)
    payload.extend(bytes(-len(payload) % 4))
    return view


def material(name, rgb, metallic=0, roughness=.42):
    return store("materials", {"name": name, "doubleSided": True, "pbrMetallicRoughness": {
        "baseColorFactor": [*rgb, 1], "metallicFactor": metallic, "roughnessFactor": roughness}})


def part(name, primitive, **transform):
    index = store("meshes", dict(name=name, primitives=[primitive]))
    doc["scenes"][0]["nodes"].append(store("nodes", dict(name=name, mesh=index, **transform)))


def solid(name, geometry, finish):
    mesh = geometry.calculate_normals(38).to_mesh()
    v = mesh.vert_properties
    p = np.ascontiguousarray(v[:, :3] / 1000, dtype='<f4')
    normals = np.ascontiguousarray(v[:, 3:], dtype='<f4')
    assert len(p) < 65536 and len(p) > 0 and normals.shape == p.shape
    pos = store("accessors", dict(bufferView=buffer(p.tobytes()), count=len(p), componentType=5126,
                                  type="VEC3", min=p.min(0).tolist(), max=p.max(0).tolist()))
    normal = store("accessors", dict(bufferView=buffer(normals.tobytes()), count=len(p),
                                     componentType=5126, type="VEC3"))
    tris = mesh.tri_verts.astype('<u2')
    idx = store("accessors", dict(bufferView=buffer(tris.tobytes()), count=tris.size,
                                  componentType=5123, type="SCALAR"))
    part(name, dict(material=finish, attributes=dict(POSITION=pos, NORMAL=normal), indices=idx))


def copy_part(prefix, name, finish=None):
    # Reuse the original encoder knob and machined flutes.
    node = next(n for n in original["nodes"] if n["name"].startswith(prefix))
    prim = original["meshes"][node["mesh"]]["primitives"][0]
    ext = prim["extensions"]["KHR_draco_mesh_compression"]
    raw = original["bufferViews"][ext["bufferView"]]
    offset = 28 + size + raw["byteOffset"]
    ext["bufferView"] = buffer(source[offset:offset+raw["byteLength"]])
    for k, a in prim["attributes"].items():
        prim["attributes"][k] = store("accessors", original["accessors"][a])
    prim["indices"] = store("accessors", original["accessors"][prim["indices"]])
    if finish is None:
        mat = original["materials"][prim["material"]]
        mat.pop("extensions", None)
        finish = store("materials", mat)
    prim["material"] = finish
    part(name, prim, **{k: node[k] for k in ("rotation", "translation") if k in node})


def display():
    # Each lit cell in the supplied study is a quad. Map the corners back
    # to their exact native addresses so the browser can filter subpixel gaps.
    node = next(n for n in original["nodes"] if "PL power-on" in n["name"])
    ext = original["meshes"][node["mesh"]]["primitives"][0]["extensions"]
    raw = original["bufferViews"][ext["KHR_draco_mesh_compression"]["bufferView"]]
    offset = 28 + size + raw["byteOffset"]
    points = DracoPy.decode(source[offset:offset+raw["byteLength"]]).points * 1000
    u = np.floor((34.9 - points[:, 2]) / 55.01 * 128).astype(int)
    v = np.floor((c * points[:, 0] - .5 * points[:, 1] - 16.839) / 27.49 * 64).astype(int)
    pixels = np.zeros((64,128,4), dtype=np.uint8)
    pixels[v,u] = 255
    assert np.count_nonzero(pixels[:,:,3]) == 1389
    png = BytesIO()
    Image.fromarray(pixels).save(png, format="PNG")
    doc["images"] = [dict(bufferView=buffer(png.getvalue()), mimeType="image/png")]
    doc["textures"] = [dict(source=0, sampler=0)]
    doc["samplers"] = [dict(magFilter=9728, minFilter=9987, wrapS=33071, wrapT=33071)]
    mat = doc["materials"][white]
    mat["alphaMode"] = "BLEND"
    mat["pbrMetallicRoughness"]["baseColorTexture"] = {"index": 0}
    vertices = np.array([[-34.9,-16.839,60.49],[-34.9,-44.329,60.49],
                         [20.11,-44.329,60.49],[20.11,-16.839,60.49]])
    p = (vertices @ np.array([[0,0,-1],[-c,.5,0],[.5,c,0]]) / 1000).astype('<f4')
    uv = np.array([[0,0],[0,1],[1,1],[1,0]],dtype='<f4')
    pos = store("accessors",dict(bufferView=buffer(p.tobytes()),count=4,componentType=5126,
                                 type="VEC3", min=p.min(0).tolist(),max=p.max(0).tolist()))
    tex = store("accessors",dict(bufferView=buffer(uv.tobytes()),count=4,componentType=5126,type="VEC2"))
    idx = store("accessors",dict(bufferView=buffer(bytes([0,1,2,0,2,3])),count=6,componentType=5121,type="SCALAR"))
    part("Pixels",dict(material=white,attributes=dict(POSITION=pos,TEXCOORD_0=tex),indices=idx))


# Local dimensions are millimetres. +X is forward, +Y is up.
def block(x, y, z, dx, dy, dz):
    return Solid.cube((dx, dy, dz), center=True).translate((x, y, z))


def rounded(x, y, z, w, h, depth, radius):
    ends = [Solid.cylinder(depth, radius, quality=28, center=True).translate(
        (x+i*(w/2-radius), y+j*(h/2-radius), z)) for i in [-1, 1] for j in [-1, 1]]
    return Solid.batch_hull(ends)


def disk(x, y, z, r, depth):
    return Solid.cylinder(depth, r, quality=64, center=True).translate((x, y, z))


def fillet(poly, half_width, radius):
    core = Solid.hull_points([(x, y, z) for x, y in poly for z in [-half_width, half_width]])
    return core.minkowski_sum(Solid.sphere(radius, 32))


# The display/encoder panel is inclined 30 degrees in the CAD assembly.
c = np.sqrt(.75)
def face(g):
    return g.transform([[0, -c, .5, 0], [0, .5, c, 0], [-1, 0, 0, 0]])


def front(g):
    return g.rotate((0, 90, 0))


silver = material("Satin alloy", [.59, .604, .635], .58, .34)
graphite = material("Graphite", [.033, .038, .045], .47, .38)
black = material("Gasket", [.004, .005, .006], .03, .56)
trim = material("Bezel", [.013, .015, .019], .34, .28)
amber = material("Output key", [.98, .185, .018], .14, .29)
steel = material("Steel", [.42, .44, .46], .84, .24)
led = material("Status lens", [.005, .07, .035], .05, .23)
white = material("Startup", [1, 1, 1])

# Split the case just above the output jack. The base has open space for
# the bottom cooler and a recessed bank of ventilation slots on each side.
base = fillet([(-81.6,-18.6),(81.6,-18.6),(81.6,9.3),(-81.6,9.3)],51.6,2.4)
base -= block(0, 7, 0, 163, 51, 103)
base -= front(rounded(1.2, 4.2, 82, 18.2, 11.3, 10, 2.1))
base -= front(rounded(16, 1.2, -82, 13, 6.7, 10, 3.1))
for j in range(16):
    base -= rounded(-47+4.2*j, -6.4, 0, 1.9, 14, 114, .95)
solid("Tray", base, graphite)
solid("TrayBacking", block(-16, -6, 50.9, 71, 16, .5) + block(-16, -6, -50.9, 71, 16, .5), black)
feet = [disk(x, z, 22.3, 5, 3.2).rotate((90, 0, 0))
        for x in [-68, 68] for z in [-41, 41]]
solid("TrayFeet", sum(feet[1:], feet[0]), black)

# Rounded wedge with a thin raised lip, vent slots and real openings.
# Its inclined face is 62.6 mm along the panel normal.
slope = .214
r = 2.4
def profile(edge, floor, plane, intercept):
    ridge = (plane - c*intercept) / (.5 + c*slope)
    return [(-edge, floor), (edge, floor), (edge, (plane-edge*.5)/c),
            (ridge, intercept+ridge*slope), (-edge, intercept-edge*slope)]


outer = profile(84-r, 12.1+r, 62.6-r, 45-r*np.hypot(1,slope))
lid = fillet(outer, 54-r, r)
lid -= Solid.hull_points([(x,y,z) for x,y in profile(81.8, 9, 60.9, 43) for z in [-51.8,51.8]])
window = rounded(-7.4, -30.6, 62, 59.2, 31.4, 8, 2)
lid -= face(window)
lid -= face(disk(38.2, -22.77, 62, 5.4, 9))
lid -= face(disk(38.1, -44.27, 62, 5.2, 9))
lid -= face(disk(38.2, -34.87, 62, 1, 9))
for j in range(13):
    x = -56 + j*4.5
    lid -= rounded(x, 0, -44, 2.15, 75, 30, 1.075).rotate((90,0,0))
solid("Lid", lid, silver)
solid("LidVent", block(-29, -1, 0, 65, 1, 81).rotate((0,0,np.degrees(np.arctan(slope)))).translate((0,41.7,0)),black)
seal = block(0, 11.9, 0, 164, 1.6, 104) - block(0,11.9,0,162,3,102)
solid("LidSeal", seal, black)
bezel = rounded(-7.4,-30.6,62.9,67,38.6,1.1,3.5) - window
solid("LidBezel", face(bezel), trim)
liner = rounded(-7.4,-30.6,61.65,60,32.5,2.5,2.4)-rounded(-7.4,-30.6,61.65,56.2,28.6,5,1.2)
solid("LidLiner",face(liner),black)
solid("LidLens", face(disk(38.2,-34.87,62.5,.94,.8)),led)
solid("LidSocket",face(disk(38.2,-22.77,62.74,7.45,.45)-disk(38.2,-22.77,62,4.3,4)),black)
solid("LidKeywell",face(disk(38.1,-44.27,62.67,5.7,.5)-disk(38.1,-44.27,62,4.85,5)),trim)

cap = disk(38.1, -44.27, 60, 3.95, 7) + disk(38.1,-44.27,63.52,4.65,1.6)
cap += Solid.cylinder(.45,4.65,4.2,quality=64).translate((38.1,-44.27,64.32))
solid("Key",face(cap),amber)
glyph = (disk(38.1,-44.27,64.79,2.14,.06)-disk(38.1,-44.27,64.79,1.68,1))
glyph -= block(38.1,-42.15,64.8,1.5,2,2)
glyph += rounded(38.1,-43.05,64.79,.46,2.8,.06,.23)
solid("KeyMark",face(glyph),black)

for i, n in enumerate(n for n in original["nodes"] if n["name"].startswith("Knob")):
    copy_part(n["name"], "Dial"+str(i))
display()
doc["buffers"] = [dict(byteLength=len(payload))]
text = json.dumps(doc, separators=(",",":")).encode()
text += b" " * (-len(text) % 4)
header = struct.pack("<4sIIII", b"glTF", 2, 28+len(text)+len(payload), len(text), 0x4E4F534A)
output = ROOT / "pl115-enclosure.glb"
output.write_bytes(header + text + struct.pack("<II", len(payload), 0x004E4942) + payload)
print(output, output.stat().st_size, "bytes")

