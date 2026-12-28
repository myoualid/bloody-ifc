<!-- This file was generated with the assistance of an AI coding tool. -->

# A small building with Brick

A page for the people who run a building. It joins an `.ifcdata` with a [Brick](https://brickschema.org) graph and with time series.
The building, the day and all values are invented, and the page says so. [The white paper](../whitepaper/index.html), section 12, explains the idea:
each source keeps what it knows best, and they are linked, not copied.

| Source | What it knows | File |
| --- | --- | --- |
| `.ifcdata` | What was built: rooms, windows, devices with maker, serial number and warranty, each duct and pipe with its ports. Also the work that people did, in a layer of its own | `facility.ifcdata`, 103 KB |
| Brick graph | What each device does, what feeds what, and its points with their units | `facility.brick.ttl`, 1,862 statements |
| Time series | One value for each minute and point. Here `simulation.js` makes them | none |

The Brick graph has the GlobalId of each device, and the model has the address of each node. Each point has the id of its series.

## Run it

Build `packages/js` once (`npm install` and `npm run build`), then:

```
cd packages/js
npm start
```

Open <http://localhost:8431/bms/>, or [the page on the website](https://myoualid.github.io/bloody-ifc/demo/bms/). The 3D view needs WebGPU, and it loads the viewer from the internet. Without them the page shows the drawing of
the system, which has the same devices and values.

## What to try

The page opens at 13:10. One of the pumps for chilled water stopped half an hour ago.

1. Choose the alarm "CHWP-1 stopped". The building shows the way from the pump to the rooms that get too warm. Brick knows which
   devices are on it, and the ports in the `.ifcdata` know each pipe and duct between them.
2. Start CHWP-2, and let the day go at 10 minutes per second. The rooms cool down, and the alarm becomes a notice.
3. Choose the alarm of VAV-1.07. Below "Work on it" is what somebody wrote about this damper twelve days before. Log a repair there: it goes into the
   layer "Operations" of the `.ifcdata`, and the file gets less than 1 KB longer.
4. Click a duct or a pipe. Brick does not know it, and the model does.
5. Open "Sources" to see who saved what, and to get the changed `.ifcdata` or an `.ifc`.

What you do stays in the storage of your browser. "Undo all I did here" in "Sources" removes it.

## Make the files again

| Step | Makes | Needs |
| --- | --- | --- |
| `python facility.py` | `facility.ifc`, IFC4X3 | ifcopenshell |
| `python shapes.py` | `facility.ifcview` | ifcopenshell, numpy, ifcview |
| `python link.py <Brick.ttl>` | `facility.ifcdata`, `facility.brick.ttl`, `brick.classes.ttl` | ifcopenshell, rdflib, pyshacl, `packages/python`, and the `Brick.ttl` of Brick 1.5 |

`link.py` also checks the graph with the rules of Brick 1.5. `node --test check.mjs` checks what the page does, without a page.

`facility.js` has everything that the page knows and `app.js` everything that it shows. `brick.js` reads the Turtle.
`brick.classes.ttl` is a part of Brick: [NOTICES.md](NOTICES.md) has its license.

## What it leaves out

- There are no return pipes. The model has only the pipes that go to a coil or a box.
- The simulation is a simple balance of heat and CO₂ for each room. It is there to give believable values, not to size a plant.
- Buttons such as "Start CHWP-2" change only the simulation. A real page would send them to the controllers.
- Times in the building have no time zone.
