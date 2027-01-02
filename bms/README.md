<!-- This file was generated with the assistance of an AI coding tool. -->

# A small building with Brick

A page for the people who run a building. It joins an `.ifcdata` with a [Brick](https://brickschema.org) graph and with time series.
The building, the day and all values are invented, and the page says so. [The white paper](../whitepaper/index.html), section 12, explains the idea:
each source keeps what it knows best, and they are linked, not copied.

| Source | What it knows | File |
| --- | --- | --- |
| `.ifcdata` | What was built: rooms, windows, devices with maker, serial number and warranty, each pipe, duct, bend, tee and cable with its ports. Also the work that people did, in a layer of its own | `facility.ifcdata`, 243 KB |
| Brick graph | What each device does, what feeds what, what controls what, and its points with their units | `facility.brick.ttl`, 2,109 statements |
| Time series | One value for each minute and point. Here `simulation.js` makes them | none |

The Brick graph has the GlobalId of each device, and the model has the address of each node. Each point has the id of its series.

## Run it

Build `packages/js` once (`npm install` and `npm run build`), then:

```
cd packages/js
npm start
```

Open <http://localhost:8431/bms/>, or [the page on the website](https://myoualid.github.io/bloody-ifc/demo/bms/). The 3D view needs WebGPU, and the page loads the viewer and the library from npm. Without them the page shows the drawing of
the system, which has the same devices and values.

## What to try

The page opens at 13:10 with an open building and the list of alarms. One of the pumps for chilled water stopped half an hour ago.
The time stands still until you press play or do something.

1. Press "Start CHWP-2" at the first alarm. The button says beforehand when all rooms are back. After it, a card counts the rooms that are back, takes you
   to the time when the last one is, and has "Undo".
2. Open the alarm "CHWP-1 stopped". It says what happens if nobody acts. "Connections" shows the way from the pump to the warm rooms: Brick knows which
   devices are on it, and the ports in the `.ifcdata` know each pipe, duct and fitting between them.
3. Send a technician to VAV-1.07. The work goes into the layer "Operations" of the `.ifcdata` when it is done, and the file gets less than 1 KB longer.
   Below "Work on it" is what somebody wrote about this damper twelve days before. "Log work" adds something by hand.
4. Press "Control room" at the left. All values and commands come together at this desk. "Signal" at a device or a room shows its way there:
   conduit, cable tray, automation panel, computer.
5. The numbers at the top are the menu. "Comfort" lists the rooms with their day: tick some, and make them warmer or cooler together. "Air quality" and "Power"
   colour the building by CO₂ and by kW.
6. Choose one storey at the left, and switch its ducts, pipes and cables on or off. Press `/` to find a room or a device.
7. Open the sources, with the button beside the name of the building, to see who saved what, and to get the changed `.ifcdata` or an `.ifc`.

What you do stays in the storage of your browser. "Start this day over" below the alarms removes it.

A forecast is not a guess: the page simulates the rest of the day with and without the action, and compares the two. A real building needs a model of its
rooms for that.

## Make the files again

| Step | Makes | Needs |
| --- | --- | --- |
| `python facility.py`, which uses `mep.py` | `facility.ifc`, IFC4X3 | ifcopenshell |
| `python shapes.py` | `facility.ifcview` | ifcopenshell, numpy, ifcview |
| `python link.py <Brick.ttl>` | `facility.ifcdata`, `facility.brick.ttl`, `brick.classes.ttl` | ifcopenshell, rdflib, pyshacl, `packages/python`, and the `Brick.ttl` of Brick 1.5 |

`link.py` also checks the graph with the rules of Brick 1.5. `node --test check.mjs` checks what the page does, without a page.

`facility.js` has everything that the page knows and `app.js` everything that it shows. `brick.js` reads the Turtle.
`brick.classes.ttl` is a part of Brick: [NOTICES.md](NOTICES.md) has its license.

## Pipes and ducts

`mep.py` makes them the way they are built. A pipe or a duct is a straight piece with one port at each end. Between two pieces there is a fitting:
a bend at a corner, a tee at a branch, a reducer at a change of size, and a coupling or a flange at a joint. Pipes are at most 6 m long and ducts 1.5 m.

Two connected ports have the same place, axis and width direction, as IFC 4.3 asks for. `facility.py` stops with an error when two ends do not meet, or when a
piece is too short for its fittings. Fittings of the same shape and size share one type, and with it one shape.

A fitting must be wholly above or wholly below 2.2 m over its floor. The page opens the building at that height, and only straight vertical pieces can get longer there.

## What it leaves out

- There are no return pipes. The model has only the pipes that go to a coil or a box.
- Pipes and ducts go through walls without an opening. There are no valves, hangers or insulation, and cable trays have no fittings.
- The simulation is a simple balance of heat and CO₂ for each room. It is there to give believable values, not to size a plant.
- Buttons such as "Start CHWP-2" change only the simulation. A real page would send them to the controllers, and would first ask who you are.
- Times in the building have no time zone.
