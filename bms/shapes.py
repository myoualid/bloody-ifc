# This file was generated with the assistance of an AI coding tool.
# facility.ifcview: the shapes of facility.ifc, for the viewer.
# python shapes.py, with ifcopenshell, numpy and the Python package of ifcview.
import multiprocessing

import ifcopenshell
import ifcopenshell.geom
import ifcview
import numpy as np

model, out, meshes = ifcopenshell.open("facility.ifc"), ifcview.Writer(), {}
settings = ifcopenshell.geom.settings()
settings.set("weld-vertices", False)  # each surface has its own normals, so edges stay sharp and pipes look round
triangles = 0
for shape in ifcopenshell.geom.iterate(settings, model, multiprocessing.cpu_count(), exclude=("IfcOpeningElement", "IfcSpace")):
    mesh = shape.geometry
    if mesh.id not in meshes:
        faces = np.array(mesh.faces, np.uint32)
        looks = np.array([[*m.diffuse.components, 1 - (m.transparency if m.transparency == m.transparency else 0)] for m in mesh.materials])
        colours = np.zeros((len(mesh.verts) // 3, 4), np.uint8)
        colours[faces.reshape(-1, 3)] = np.round(looks[np.array(mesh.material_ids)] * 255)[:, None, :]
        meshes[mesh.id] = out.add_mesh(np.array(mesh.verts, np.float32), np.array(mesh.normals, np.float32), colours.ravel(), faces)
        triangles += len(faces) // 3
    out.add_instance(meshes[mesh.id], out.add_element(shape.name, shape.type, shape.guid, shape.id), list(shape.transformation.matrix))
out.save("facility.ifcview")
print(out.element_count, "elements", out.mesh_count, "meshes", triangles, "triangles")
