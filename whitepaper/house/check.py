# This file was generated with the assistance of an AI coding tool.
# check.py <stage>: how long a stage takes to open without its shapes, and which files the USD library reads for that.
import sys, time, os; from pxr import Usd, UsdGeom, Sdf, Gf
path = sys.argv[1]; t = time.perf_counter(); s = Usd.Stage.Open(path, Usd.Stage.LoadNone); a = time.perf_counter()
kids = s.GetPrimAtPath('/Model').GetAllChildren(); names = lambda: [os.path.basename(l.realPath) for l in s.GetUsedLayers() if l.realPath]
print(f"open without shapes {1000 * (a - t):.0f} ms, {len(kids)} elements, layers {names()}, meshes {sum(p.IsA(UsdGeom.Mesh) for p in s.Traverse(Usd.TraverseInstanceProxies()))}")
t = time.perf_counter(); s.Load(kids[0].GetPath()); a = time.perf_counter(); print(f"load one {1000 * (a - t):.1f} ms, layers {names()}, meshes {sum(p.IsA(UsdGeom.Mesh) for p in s.Traverse(Usd.TraverseInstanceProxies()))}")
t = time.perf_counter(); s.Load(); a = time.perf_counter(); print(f"load all {1000 * (a - t):.0f} ms, prototypes {len(s.GetPrototypes())}")
