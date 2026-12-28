# This file was generated with the assistance of an AI coding tool.
# facility.ifcdata and facility.brick.ttl: the same facility as a model and as a Brick graph, linked in both directions.
# python link.py <Brick.ttl>, with ifcopenshell, rdflib, pyshacl and packages/python of this repository. Brick.ttl is that of Brick 1.5.
import sys
from datetime import datetime, timezone

import ifcopenshell.api.library
import ifcopenshell.guid
import ifcopenshell.util.brick
import ifcopenshell.util.element as element
import ifcdata
import pyshacl
from rdflib import OWL, RDF, RDFS, SH, BNode, Graph, Literal, Namespace, URIRef

BRICK, REF, REC = Namespace("https://brickschema.org/schema/Brick#"), Namespace("https://brickschema.org/schema/Brick/ref#"), Namespace("https://w3id.org/rec#")
UNIT, LAB = Namespace("http://qudt.org/vocab/unit/"), Namespace("https://example.org/harbour-lab#")
WHO = "Facility team"

ifcdata.pack("facility.ifc", "facility.ifcdata")
file, graph = ifcdata.open("facility.ifcdata"), Graph()
for prefix, space in (("brick", BRICK), ("ref", REF), ("rec", REC), ("unit", UNIT), ("lab", LAB)):
    graph.bind(prefix, space)

# ---- From the model to Brick: the class, where it is, what it is a part of, and what it feeds ----

project = file.by_type("IfcProject")[0]
graph.add((LAB[project.GlobalId], RDF.type, REF.ifcProject))
graph.add((LAB[project.GlobalId], REF.ifcProjectID, Literal(project.GlobalId)))
graph.add((LAB[project.GlobalId], REF.ifcFileLocation, Literal("facility.ifcdata")))
library = ifcopenshell.api.library.add_library(file, name="facility.brick.ttl")
ifcopenshell.api.library.edit_library(file, library=library, attributes={"Location": "facility.brick.ttl"})
node = lambda one: LAB[one.GlobalId]


def tell(one):
    """Makes the node of an entity, and links both."""
    link = BNode()
    graph.add((node(one), RDF.type, URIRef(ifcopenshell.util.brick.get_brick_type(one))))
    graph.add((node(one), RDFS.label, Literal(getattr(one, "LongName", None) or one.Name)))
    graph.add((node(one), REF.hasExternalReference, link))
    graph.add((link, RDF.type, REF.IFCReference))
    graph.add((link, REF.ifcGlobalID, Literal(one.GlobalId)))
    graph.add((link, REF.ifcName, Literal(one.Name)))
    graph.add((link, REF.hasIfcProjectReference, LAB[project.GlobalId]))
    reference = ifcopenshell.api.library.add_reference(file, library=library)
    ifcopenshell.api.library.edit_reference(file, reference=reference, attributes={"Identification": str(node(one)), "Name": one.Name})
    ifcopenshell.api.library.assign_reference(file, products=[one], reference=reference)


places = [*file.by_type("IfcBuilding"), *file.by_type("IfcBuildingStorey"), *file.by_type("IfcSpace")]
passive = ("IfcFlowSegment", "IfcFlowFitting", "IfcAirTerminal", "IfcAudioVisualAppliance")  # ducts, pipes, cables, grilles and the display: the model has them, and no program controls them
equipment = [one for one in file.by_type("IfcDistributionElement") if not any(one.is_a(name) for name in passive)]
zones, systems = file.by_type("IfcZone"), file.by_type("IfcDistributionSystem")
for one in (*places, *equipment, *zones, *systems):
    tell(one)
for one in places:
    whole = element.get_aggregate(one)
    if whole and not whole.is_a("IfcSite"):
        graph.add((node(one), BRICK.isPartOf, node(whole)))
for zone in zones:
    for room in element.get_grouped_by(zone):
        graph.add((node(zone), BRICK.hasPart, node(room)))
for one in systems:
    for member in element.get_grouped_by(one):
        if member in equipment and not element.get_aggregate(member):
            graph.add((node(one), REC.includes, node(member)))
zone_of = {room: zone for zone in zones for room in element.get_grouped_by(zone)}
for one in equipment:
    whole = element.get_aggregate(one)
    if whole:
        graph.add((node(whole), BRICK.hasPart, node(one)))
    else:
        graph.add((node(one), BRICK.hasLocation, node(element.get_container(one))))
    for other in ifcopenshell.util.brick.get_element_feeds(one):  # along the ports, through all ducts and pipes
        to = zone_of.get(element.get_container(other)) if other.is_a("IfcAirTerminal") else other
        if to:  # what a part gives to something else comes from the whole
            graph.add((node(whole if whole and element.get_aggregate(to) != whole else one), BRICK.feeds, node(to)))
for group in systems:  # which automation panel reads and controls a device
    some = [one for one in element.get_grouped_by(group) if one in equipment]
    for panel in (one for one in some if one.is_a("IfcController")):
        for one in some:
            if one != panel:
                graph.add((node(panel), BRICK.controls, node(one)))
graph.add((node(file.by_type("IfcFlowMeter")[0]), BRICK.meters, node(file.by_type("IfcBuilding")[0])))

# ---- What only Brick knows: the points of each device, and where their values are ----

C, PART, FLOW, WATER = UNIT.DEG_C, UNIT.PERCENT, UNIT["M3-PER-HR"], UNIT["L-PER-SEC"]
MOTOR = [("On_Off_Status", "Runs", None), ("Electric_Power_Sensor", "Power", UNIT.KiloW)]
POINTS = {
    "Variable_Air_Volume_Box_With_Reheat": [("Supply_Air_Flow_Sensor", "Air", FLOW), ("Supply_Air_Flow_Setpoint", "Air wanted", FLOW), ("Damper_Position_Command", "Damper wanted", PART), ("Damper_Position_Sensor", "Damper", PART), ("Reheat_Command", "Reheat", PART)],
    "Thermostat": [("Zone_Air_Temperature_Sensor", "Temperature", C), ("Target_Zone_Air_Temperature_Setpoint", "Temperature wanted", C), ("Zone_CO2_Level_Sensor", "CO₂", UNIT.PPM), ("Occupancy_Count_Sensor", "People", UNIT.NUM)],
    "AHU": [("Supply_Air_Temperature_Sensor", "Supply air", C), ("Supply_Air_Temperature_Setpoint", "Supply air wanted", C), ("Return_Air_Temperature_Sensor", "Return air", C), ("Supply_Air_Flow_Sensor", "Air", FLOW), ("Supply_Air_Static_Pressure_Sensor", "Duct pressure", UNIT.PA)],
    "Outside_Damper": [("Damper_Position_Command", "Damper", PART)], "Exhaust_Damper": [("Damper_Position_Command", "Damper", PART)],
    "Final_Filter": [("Filter_Differential_Pressure_Sensor", "Pressure drop", UNIT.PA)],
    "Heat_Wheel": [("On_Off_Status", "Runs", None)],
    "Heating_Coil": [("Heating_Command", "Valve", PART)], "Cooling_Coil": [("Cooling_Command", "Valve", PART)],
    "Supply_Fan": [("Fan_Speed_Command", "Speed", PART), *MOTOR], "Return_Fan": [("Fan_Speed_Command", "Speed", PART), *MOTOR],
    "Chiller": [("Leaving_Chilled_Water_Temperature_Sensor", "Water out", C), *MOTOR], "Fan": [("On_Off_Status", "Runs", None)],
    "Chilled_Water_Pump": [("On_Off_Command", "Switched on", None), *MOTOR, ("Chilled_Water_Flow_Sensor", "Water", WATER)],
    "Hot_Water_Pump": [("On_Off_Command", "Switched on", None), *MOTOR, ("Hot_Water_Flow_Sensor", "Water", WATER)],
    "Condensing_Natural_Gas_Boiler": [("Leaving_Hot_Water_Temperature_Sensor", "Water out", C), ("On_Off_Status", "Runs", None), ("Thermal_Power_Sensor", "Heat", UNIT.KiloW)],
    "CRAC": [("Return_Air_Temperature_Sensor", "Room air", C), *MOTOR],
    "Building_Electrical_Meter": [("Electric_Power_Sensor", "Power", UNIT.KiloW)], "Inverter": [("Electric_Power_Sensor", "Power", UNIT.KiloW)],
    "Weather_Station": [("Outside_Air_Temperature_Sensor", "Outside", C), ("Solar_Irradiance_Sensor", "Sun", UNIT["W-PER-M2"])],
}
points = 0
for one in equipment:
    kind = str(graph.value(node(one), RDF.type)).split("#")[1]
    for name, label, unit in POINTS.get(kind, []):
        point, values = LAB[f"{one.GlobalId}.{name}"], BNode()
        series = f"{one.Name}/{name}".lower().replace(" ", "-")
        graph.add((node(one), BRICK.hasPoint, point))
        graph.add((point, RDF.type, BRICK[name]))
        graph.add((point, RDFS.label, Literal(label)))
        if unit:
            graph.add((point, BRICK.hasUnit, unit))
        graph.add((point, REF.hasExternalReference, values))
        graph.add((values, RDF.type, REF.TimeseriesReference))
        graph.add((values, REF.hasTimeseriesId, Literal(series)))
        points += 1
graph.serialize("facility.brick.ttl")

# ---- The .ifcdata keeps the links, and what the people of the building wrote down ----

file.save(who="link.py", when=datetime(2026, 1, 12, 9, 0, tzinfo=timezone.utc))
file.add_layer("Operations", owner=WHO, who=WHO)
file.layer = "Operations"
WORK = [
    ("2026-01-20T10:15:00", "AHU-1", "First inspection after the handover. No remarks."),
    ("2026-04-09T14:30:00", "CH-1", "Refrigerant checked before the summer. It is fine."),
    ("2026-06-24T08:40:00", "CHWP-1", "The bearing makes a noise. New one ordered. Use CHWP-2 if it stops."),
    ("2026-07-02T16:05:00", "VAV-1.07", "The actuator of the damper sticks. Moved it by hand, works again."),
]
for when, name, what in WORK:
    about = next(one for one in equipment if one.Name == name)
    file.begin_transaction(f"Log work on {name}", [about])
    done = file.create_entity("IfcTaskTime", ActualFinish=when)
    task = file.create_entity("IfcTask", GlobalId=ifcopenshell.guid.new(), Name=f"Work on {name}", Description=what, IsMilestone=False, TaskTime=done, PredefinedType="MAINTENANCE")
    file.create_entity("IfcRelAssignsToProduct", GlobalId=ifcopenshell.guid.new(), RelatedObjects=[task], RelatingProduct=about)
    file.end_transaction()
    file.save(who=WHO, when=datetime.fromisoformat(when).replace(tzinfo=timezone.utc))
file.layer = None
print("points", points, "equipment", len(equipment), "statements", len(graph), "versions", len(file.versions))

# ---- The rules of Brick, and the small part of its classes that this graph uses ----

rules, checked = Graph().parse(sys.argv[1]), Graph() + graph
for unit in set(graph.objects(None, BRICK.hasUnit)):  # what each unit is comes from QUDT, another file
    checked.add((unit, RDF.type, URIRef("http://qudt.org/schema/qudt/Unit")))
used = {kind for kind in graph.objects(None, RDF.type) if str(kind).startswith((str(BRICK), str(REC)))}
unknown = [str(kind) for kind in used if (kind, None, None) not in rules]
old = [str(kind) for kind in used if rules.value(kind, OWL.deprecated)]
_, report, _ = pyshacl.validate(checked, shacl_graph=rules, ont_graph=rules, advanced=True)
wrong = [r for r in report.subjects(RDF.type, SH.ValidationResult) if any(graph.predicate_objects(report.value(r, SH.focusNode)))]
print("classes", len(used), "not in Brick", unknown, "out of date", old)
print("rules of Brick that the graph breaks:", len(wrong), sorted({f"{report.value(r, SH.focusNode)} {report.value(r, SH.resultMessage)}" for r in wrong})[:12])

names, todo = Graph(), list(used)
names.bind("brick", BRICK), names.bind("rec", REC)
while todo:
    kind = todo.pop()
    for above in rules.objects(kind, RDFS.subClassOf):
        if str(above).startswith((str(BRICK), str(REC))) and (kind, RDFS.subClassOf, above) not in names:
            names.add((kind, RDFS.subClassOf, above))
            todo.append(above)
with open("brick.classes.ttl", "w", encoding="utf8", newline="\n") as out:
    out.write("# A part of Brick 1.5. Copyright (c) 2016-2026, Brick Consortium, Inc. All rights reserved. The license is in NOTICES.md.\n" + names.serialize())
print("classes above them", len(names))
