<!-- This file was generated with the assistance of an AI coding tool. -->
# The house of the white paper

An invented house in all four forms: `.ifc`, `.ifcview`, `.ifcdata` and USD. Open `house.usda` in a program that reads USD. `house.with-rating.usda` and `house.with-change.usda` are the same house with one more layer.

To make the files again, build `packages/js` of this repository, and get Python with `ifcopenshell`, `usd-core`, `zstandard` and `numpy`. Then run this in this folder. Delete the `.usda` and `.usdc` files first.

```
python house.py                               # house.ifc
node ask.mjs                                  # house.ifcdata, rating.json, part.ifc, house-2.ifc
python stage.py house.ifcview house.ifcdata   # house.usda, house.shapes.usdc
python check.py house.usda                    # what is read without the shapes
python layers.py                              # the two layers, and all shapes against IfcOpenShell
```

`brick.py` links the house with a [Brick](https://brickschema.org) graph, `house.brick.ttl`. It needs `packages/python` of this repository, `ifcopenshell`, `rdflib` and `pyshacl`. With the file `Brick.ttl` of Brick 1.4, it also checks the rules of Brick.

```
python brick.py Brick.ttl                     # house.brick.ttl, house.linked.ifcdata, house.linked.ifc
```

`house.ifcview` was made from `house.ifc` with the program `ifcview`. `house-2.ifc` is `house.ifc` with the higher chimney, and `layers.py` needs it for its last check.
