# This file was generated with the assistance of an AI coding tool.
# The house and a Brick graph, linked in both directions as Bonsai does it. Sensors are invented.
# python brick.py <Brick.ttl>, with ifcopenshell, rdflib, pyshacl and packages/python of this repository.
import sys
from shutil import copy

import ifcopenshell.api.library
import ifcopenshell.guid
import ifcopenshell.util.brick
import ifcopenshell.util.element as element
import ifcdata
import pyshacl
from rdflib import RDF, RDFS, SH, BNode, Graph, Literal, Namespace, URIRef

BRICK, REF, HOUSE = Namespace("https://brickschema.org/schema/Brick#"), Namespace("https://brickschema.org/schema/Brick/ref#"), Namespace("https://example.org/house#")
copy("house.ifcdata", "house.linked.ifcdata")
file, graph = ifcdata.open("house.linked.ifcdata"), Graph()
for name, space in (("brick", BRICK), ("ref", REF), ("house", HOUSE), ("rec", "https://w3id.org/rec#")):
    graph.bind(name, space)

# A thermostat in the model: two entities, and the .ifcdata keeps them.
floor = next(s for s in file.by_type("IfcBuildingStorey") if s.Name == "Ground floor")
history = floor.OwnerHistory
thermostat = file.create_entity("IfcUnitaryControlElement", GlobalId="1diEAuOdv0$8NbJWSPjU8V", OwnerHistory=history, Name="Thermostat", PredefinedType="THERMOSTAT")
file.create_entity("IfcRelContainedInSpatialStructure", GlobalId=ifcopenshell.guid.new(), OwnerHistory=history, RelatedElements=[thermostat], RelatingStructure=floor)

# From the model to Brick: the class comes from the table of IfcOpenShell, the name of the node is the GlobalId.
project = file.by_type("IfcProject")[0]
graph.add((HOUSE[project.GlobalId], RDF.type, REF.ifcProject))
graph.add((HOUSE[project.GlobalId], REF.ifcProjectID, Literal(project.GlobalId)))
graph.add((HOUSE[project.GlobalId], REF.ifcFileLocation, Literal("house.ifc")))
library = ifcopenshell.api.library.add_library(file, name="house.brick.ttl")
ifcopenshell.api.library.edit_library(file, library=library, attributes={"Location": "house.brick.ttl"})
for one in (*file.by_type("IfcBuildingStorey"), thermostat):
    node, link = HOUSE[one.GlobalId], BNode()
    graph.add((node, RDF.type, URIRef(ifcopenshell.util.brick.get_brick_type(one))))
    graph.add((node, RDFS.label, Literal(one.Name)))
    graph.add((node, REF.hasExternalReference, link))
    graph.add((link, RDF.type, REF.IFCReference))
    graph.add((link, REF.ifcGlobalID, Literal(one.GlobalId)))
    graph.add((link, REF.hasIfcProjectReference, HOUSE[project.GlobalId]))
    # and back: the entity in the model knows its node in Brick
    reference = ifcopenshell.api.library.add_reference(file, library=library)
    ifcopenshell.api.library.edit_reference(file, reference=reference, attributes={"Identification": str(node), "Name": one.Name})
    ifcopenshell.api.library.assign_reference(file, products=[one], reference=reference)
graph.add((HOUSE[thermostat.GlobalId], BRICK.hasLocation, HOUSE[floor.GlobalId]))

# What only Brick knows: a sensor, and where its values are.
sensor, values = HOUSE["living-temperature"], BNode()
graph.add((sensor, RDF.type, BRICK.Air_Temperature_Sensor))
graph.add((sensor, RDFS.label, Literal("Temperature of the living room")))
graph.add((sensor, BRICK.isPointOf, HOUSE[thermostat.GlobalId]))
graph.add((sensor, REF.hasExternalReference, values))
graph.add((values, RDF.type, REF.TimeseriesReference))
graph.add((values, REF.hasTimeseriesId, Literal("house/ground/temperature")))
graph.serialize("house.brick.ttl")
print("saved", file.save(), "bytes; nodes", len(set(graph.subjects(RDF.type))), "triples", len(graph))

if len(sys.argv) > 1:
    rules = Graph().parse(sys.argv[1])
    _, report, _ = pyshacl.validate(graph, shacl_graph=rules, ont_graph=rules, advanced=True)
    wrong = [r for r in report.subjects(RDF.type, SH.ValidationResult) if any(graph.predicate_objects(report.value(r, SH.focusNode)))]
    print("rules of Brick that the graph breaks:", [str(report.value(r, SH.resultMessage)) for r in wrong])

# One question for both: the sensor is too cold. What is the outside of its floor made of?
question = """SELECT ?series ?guid WHERE {
  ?sensor a brick:Air_Temperature_Sensor ; brick:isPointOf/brick:hasLocation ?floor ; ref:hasExternalReference/ref:hasTimeseriesId ?series .
  ?floor ref:hasExternalReference/ref:ifcGlobalID ?guid . }"""
model = ifcdata.open("house.linked.ifcdata")
for series, guid in Graph().parse("house.brick.ttl").query(question):
    print("values of", series, "are on floor", guid)
    for one in element.get_contained(model.by_guid(str(guid))):
        said = next((v for k, v in element.get_psets(one).items() if k in ("Pset_WallCommon", "Pset_WindowCommon", "Pset_DoorCommon")), {})
        if said.get("IsExternal") is not False and "ThermalTransmittance" in said:
            print("  ", one.GlobalId, one.Name, said["ThermalTransmittance"], "W/m2K")
back = [r.RelatingLibrary.Identification for r in model.by_guid(thermostat.GlobalId).HasAssociations if r.is_a("IfcRelAssociatesLibrary")]
print("and back: the thermostat is", back)
model.write("house.linked.ifc")
