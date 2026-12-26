# This file was generated with the assistance of an AI coding tool.
# stage.py <name>.ifcview <name>.ifcdata: a USD stage from an .ifcview. The shapes go to <name>.shapes.usdc, each mesh once. The
# stage <name>.usda has one prim for each element, with its class, its GlobalId and a payload. Its path is the UUID in the GlobalId,
# because the numbers in an .ifc are different after each export.
import sys, struct, time, os, numpy as np, zstandard
from pxr import Usd, UsdGeom, Sdf, Gf, Vt
T = time.perf_counter(); view, data = sys.argv[1:3]; stem = view[:-8]; b = open(view, 'rb').read()
magic, version, endian, length = struct.unpack_from('<IIIQ', b); assert (magic, version) == (0x49465657, 19)
def block(at): comp, raw = struct.unpack_from('<QQ', b, at); return zstandard.decompress(b[at + 16:at + 16 + comp], raw), at + 16 + comp
geometry, at = block(20 + length); elements, _ = block(at)
def table(source, at, kind): n, = struct.unpack_from('<I', source, at); return np.frombuffer(source, kind, n, at + 4), at + 4 + n * kind.itemsize
meshes, at = table(geometry, 0, np.dtype([('v', '<u4'), ('nv', '<u4'), ('i', '<u4'), ('ni', '<u4'), ('lo', '<f4', 3), ('hi', '<f4', 3), ('first', '<u4'), ('n', '<u4'), ('l', '<u4'), ('nl', '<u4')]))
places, at = table(geometry, at, np.dtype([('mesh', '<u4'), ('object', '<u4'), ('t', '<f8', 3), ('m', '<f4', 9)]))
chunks, at = table(geometry, at + 4 + 18 * 8, np.dtype([('first', '<u4'), ('n', '<u4'), ('o', '<u8', 6)]))
things, at = table(elements, 0, np.dtype([('object', '<u4'), ('s', '<u4'), ('id', '<i4'), ('o', '<u4', 6)])); text = elements[at + 4:]
word = lambda o, n: text[o:o + n].decode('utf8')
def path(guid):  # 22 digits to the base of 64, as 32 to the base of 16
    n = 0
    for c in guid: n = n * 64 + '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$'.index(c)
    h = f'{n:032x}'; return f'_{h[:8]}_{h[8:12]}_{h[12:16]}_{h[16:20]}_{h[20:]}'
# each mesh once
shapes = Sdf.Layer.CreateNew(stem + '.shapes.usdc'); S = Usd.Stage.Open(shapes); UsdGeom.SetStageUpAxis(S, 'Z'); UsdGeom.SetStageMetersPerUnit(S, 1)
def spec(layer, parent, name, kind, over=False): return Sdf.PrimSpec(parent, name, Sdf.SpecifierOver if over else Sdf.SpecifierDef, kind)
def attribute(prim, name, kind, value, uniform=False, **info):
    a = Sdf.AttributeSpec(prim, name, kind, Sdf.VariabilityUniform if uniform else Sdf.VariabilityVarying); a.default = value
    for k, v in info.items(): a.SetInfo(k, v)
top = spec(shapes, shapes.pseudoRoot, 'Meshes', 'Scope'); V = Sdf.ValueTypeNames
for first, count, o in chunks:
    vertices = np.frombuffer(zstandard.decompress(b[20 + o[0]:20 + o[0] + o[1]], int(o[2])), np.dtype([('p', '<u2', 3), ('n', 'i1', 2), ('c', 'u1', 4)]))
    index = np.frombuffer(zstandard.decompress(b[20 + o[3]:20 + o[3] + o[4]], int(o[5])), '<u4'); v = i = 0
    with Sdf.ChangeBlock():
        for m in range(first, first + count):
            q = meshes[m]; part, face = vertices[v:v + q['nv']], index[i:i + q['ni']]; v += q['nv']; i += q['ni']
            if face.size and face.max() >= q['nv']: face = face - face.min()
            points = (q['lo'] + part['p'] / 65535. * (q['hi'] - q['lo'])).astype('f4')
            e = part['n'] / 127.; n = np.c_[e, 1 - np.abs(e).sum(1)]; low = n[:, 2] < 0  # octahedral normals
            n[low, :2] = (1 - np.abs(n[low][:, 1::-1])) * np.where(n[low, :2] < 0, -1, 1); n /= np.linalg.norm(n, axis=1)[:, None]
            root = spec(shapes, top, f'M_{m}', 'Xform'); mesh = spec(shapes, root, 'Shape', 'Mesh')
            attribute(mesh, 'points', V.Point3fArray, Vt.Vec3fArray.FromNumpy(points)); attribute(mesh, 'faceVertexIndices', V.IntArray, Vt.IntArray.FromNumpy(face.astype('i4')))
            attribute(mesh, 'faceVertexCounts', V.IntArray, Vt.IntArray(face.size // 3, 3)); attribute(mesh, 'subdivisionScheme', V.Token, 'none', True)
            attribute(mesh, 'normals', V.Normal3fArray, Vt.Vec3fArray.FromNumpy(n.astype('f4')), interpolation='vertex'); attribute(mesh, 'extent', V.Float3Array, Vt.Vec3fArray([Gf.Vec3f(*map(float, q['lo'])), Gf.Vec3f(*map(float, q['hi']))]))
            color = ((part['c'][:, :3] / 255.) ** 2.2).astype('f4'); alpha = (part['c'][:, 3] / 255.).astype('f4'); one = (part['c'] == part['c'][:1]).all()
            # one color is on the prim above, so that a stronger layer can give another one to one element
            attribute(root if one else mesh, 'primvars:displayColor', V.Color3fArray, Vt.Vec3fArray.FromNumpy(color[:1] if one else color), interpolation='constant' if one else 'vertex')
            if alpha.min() < 1: attribute(root if one else mesh, 'primvars:displayOpacity', V.FloatArray, Vt.FloatArray.FromNumpy(alpha[:1] if one else alpha), interpolation='constant' if one else 'vertex')
shapes.Save(); written = time.perf_counter()
# one prim for each element
out = stem + '.' + (sys.argv[3] if len(sys.argv) > 3 else 'usda'); layer = Sdf.Layer.CreateNew(out)
layer.defaultPrim = 'Model'; layer.pseudoRoot.SetInfo('upAxis', 'Z'); layer.pseudoRoot.SetInfo('metersPerUnit', 1.)
model = spec(layer, layer.pseudoRoot, 'Model', 'Xform'); model.SetInfo('kind', 'component'); model.SetInfo('assetInfo', {'identifier': Sdf.AssetPath('./' + os.path.basename(data)), 'name': os.path.basename(stem)})
by = {}
for p in places: by.setdefault(int(p['object']), []).append(p)
with Sdf.ChangeBlock():
    for r in things:
        own = by.get(int(r['object']), [])
        if not own: continue
        o = r['o']; e = spec(layer, model, path(word(*o[:2])), 'Xform'); e.SetInfo('displayName', word(*o[2:4]) or word(*o[4:6]))
        attribute(e, 'ifc:class', V.Token, word(*o[4:6]), True, custom=True); attribute(e, 'ifc:globalId', V.String, word(*o[:2]), True, custom=True)
        for k, p in enumerate(own):
            at = e if len(own) == 1 else spec(layer, e, f'Part_{k}', 'Xform'); a, t = p['m'].astype(float), p['t']
            attribute(at, 'xformOp:transform', V.Matrix4d, Gf.Matrix4d(*a[:3], 0, *a[3:6], 0, *a[6:], 0, *t, 1)); attribute(at, 'xformOpOrder', V.TokenArray, ['xformOp:transform'], True)
            at.instanceable = True; at.payloadList.Prepend(Sdf.Payload(f'./{os.path.basename(stem)}.shapes.usdc', f"/Meshes/M_{p['mesh']}"))
layer.Save(); T2 = time.perf_counter()
print(f"{len(meshes)} meshes, {len(places)} places, {len(things)} elements; shapes {os.path.getsize(stem + '.shapes.usdc'):,} B in {written - T:.1f} s, stage {os.path.getsize(out):,} B in {T2 - written:.1f} s; .ifcview {len(b):,} B")
