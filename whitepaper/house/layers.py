# This file was generated with the assistance of an AI coding tool.
# Two layers on top of house.usda: the answer to a question (fire rating as a color), and the new shape of a changed element.
import json, time, os, numpy as np, ifcopenshell, ifcopenshell.geom
from pxr import Usd, UsdGeom, Sdf, Gf, Vt
stage = Usd.Stage.Open('house.usda', Usd.Stage.LoadNone); path = {p.GetAttribute('ifc:globalId').Get(): p.GetPath() for p in stage.GetPrimAtPath('/Model').GetAllChildren()}
rating = json.load(open('rating.json')); looks = {'REI 60': (.0, .195, .102), 'REI 30': (.694, .263, .0), 'EI 30': (.694, .263, .0)}
layer = Sdf.Layer.CreateNew('house.rating.usda') if not os.path.exists('house.rating.usda') else Sdf.Layer.FindOrOpen('house.rating.usda'); layer.Clear(); r = Usd.Stage.Open(layer)
for guid, (value, *_ ) in rating.items():
    a = UsdGeom.PrimvarsAPI(r.OverridePrim(path[guid])).CreatePrimvar('displayColor', Sdf.ValueTypeNames.Color3fArray, 'constant'); a.Set([Gf.Vec3f(*looks[value])])
layer.Save()
t = time.perf_counter(); part = ifcopenshell.open('part.ifc'); chimney = part.by_type('IfcChimney')[0]
s = ifcopenshell.geom.settings(); shape = ifcopenshell.geom.create_shape(s, chimney); v = np.array(shape.geometry.verts).reshape(-1, 3); f = np.array(shape.geometry.faces); print(f'engine: part to triangles {1000 * (time.perf_counter() - t):.0f} ms, {len(f) // 3} triangles')
layer = Sdf.Layer.CreateNew('house.change.usda') if not os.path.exists('house.change.usda') else Sdf.Layer.FindOrOpen('house.change.usda'); layer.Clear(); c = Usd.Stage.Open(layer)
c.CreateClassPrim('/New'); m = UsdGeom.Mesh.Define(c, '/New/M_0/Shape'); m.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(v.astype('f4'))); m.CreateFaceVertexIndicesAttr(Vt.IntArray.FromNumpy(f.astype('i4'))); m.CreateFaceVertexCountsAttr([3] * (len(f) // 3)); m.CreateSubdivisionSchemeAttr('none')
o = c.OverridePrim(path[chimney.GlobalId]); o.GetPayloads().SetPayloads([Sdf.Payload('', '/New/M_0')]); 
UsdGeom.PrimvarsAPI(o).CreatePrimvar('displayColor', Sdf.ValueTypeNames.Color3fArray, 'constant').Set([Gf.Vec3f(.694, .263, 0)]); layer.Save(); print('change layer', os.path.getsize('house.change.usda'), 'rating layer', os.path.getsize('house.rating.usda'))
for name in ('rating', 'change'):
    top = Sdf.Layer.CreateAnonymous('.usda'); top.subLayerPaths = [f'./house.{name}.usda', './house.usda']; top.defaultPrim = 'Model'; top.pseudoRoot.SetInfo('upAxis', 'Z'); top.pseudoRoot.SetInfo('metersPerUnit', 1.); top.Export(f'house.with-{name}.usda')
# the shapes in the stage against IfcOpenShell on the whole .ifc
def boxes(file):
    s = Usd.Stage.Open(file); c = UsdGeom.BBoxCache(Usd.TimeCode.Default(), ['default', 'render']); return {p.GetAttribute('ifc:globalId').Get(): c.ComputeWorldBound(p).ComputeAlignedRange() for p in s.GetPrimAtPath('/Model').GetAllChildren()}
for ifc, usd in (('house.ifc', 'house.usda'), ('house-2.ifc', 'house.with-change.usda')):
    got, worst, n = boxes(usd), 0, 0; g = ifcopenshell.open(ifc); s = ifcopenshell.geom.settings(); s.set('use-world-coords', True)
    for e in g.by_type('IfcElement'):
        if e.is_a('IfcOpeningElement'): continue
        v = np.array(ifcopenshell.geom.create_shape(s, e).geometry.verts).reshape(-1, 3); r = got[e.GlobalId]; worst = max(worst, np.abs(np.r_[v.min(0) - r.GetMin(), v.max(0) - r.GetMax()]).max()); n += 1
    print(ifc, usd, n, 'elements, largest difference', f'{1000 * worst:.4f} mm')
