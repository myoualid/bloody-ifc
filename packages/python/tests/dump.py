# This file was generated with the assistance of an AI coding tool.
"""Shows all that a file has as this package says it, in JSON: python dump.py <file.ifc> <file.ifcdata> <again.ifc>

It is the same as ../../c/tests/dump.cpp, and ../../../tests/native.test.mjs compares both with what the file means.

python dump.py make <empty.ifc> <changes.txt> <file.ifcdata> <file.ifc> changes the empty one. Each line of the changes is
`create {"type": …}` or `set #12 Name "It"`. It saves them, opens the file again, and writes its .ifc."""

import json
import sys

import ifcdata


def say(value):
    if isinstance(value, ifcdata.Entity):
        return {"id": value.id()} if value.id() else {"type": value.is_a(), "value": say(value.wrappedValue)}
    return list(map(say, value)) if isinstance(value, tuple) else value


def ids(entities):
    return [one.id() for one in entities]


def reason_of(ask, *of):
    try:
        ask(*of)
    except RuntimeError as error:
        return str(error)


def make(empty, changes, path, ifc):
    ifcdata.pack(empty, path)
    with ifcdata.open(path) as file, open(changes, encoding="utf-8") as lines:

        def value_of(said):
            if isinstance(said, dict):
                return file.by_id(said["id"]) if "id" in said else file.create_entity(said["type"], value_of(said["value"]))
            return tuple(map(value_of, said)) if isinstance(said, list) else said

        for line in lines:
            what, rest = line.split(" ", 1)
            if what == "create":
                file.create_entity(**json.loads(rest))
            else:
                one, name, value = rest.split(" ", 2)
                setattr(file.by_id(int(one[1:])), name, value_of(json.loads(value)))
        assert file.save() > 0 and file.save() == 0
        walls = file.count("IfcWall")
        file.begin_transaction()
        file.createIfcWall()
        assert file.count("IfcWall") == walls + 1
        file.discard_transaction()
        assert file.count("IfcWall") == walls
    with ifcdata.open(path) as file:
        file.write(ifc)


if sys.argv[1] == "make":
    make(*sys.argv[2:])
    sys.exit()
assert ifcdata.pack(sys.argv[1], sys.argv[2]) > 0
with ifcdata.open(sys.argv[2]) as file:
    file.write(sys.argv[3])
    header = [*vars(file.header.file_description).values(), *vars(file.header.file_name).values()]
    entities = []
    for one in file:
        info = one.get_info()
        assert info.pop("id") == one.id() and info.pop("type") == one.is_a()
        for i, (name, value) in enumerate(info.items()):
            assert one[i] == value and one.attribute_name(i) == name
            assert getattr(one, name) == value or one.is_a("IfcGeometricRepresentationSubContext")
        if one.is_a("ifcroot"):
            assert file[one.GlobalId] == one
        entities.append({
            "id": one.id(),
            "class": one.is_a(),
            "values": say(tuple(one)),
            "inverses": [ids(getattr(one, name)) for name in one._class.inverses],
            "references": [[by.id(), i] for by, i in file.get_inverse(one, allow_duplicate=True, with_attribute_indices=True)],
        })
    said = {
        "schema": file.schema_identifier,
        "count": len(file),
        "header": say(tuple(header)),
        "types": [
            [name, file.count(name), ids(file.by_type(name)), ids(file.by_type(name, include_subtypes=False)), ids(file.page(name, 1, 3))]
            for name in file.types()
        ],
        "entities": entities,
        "reasons": "; ".join([
            reason_of(file.count, "IfcNothing"), reason_of(file.count, "file_name"), reason_of(file.by_id, 4000000000), reason_of(ifcdata.open, "nothing.ifcdata"),
        ]),
    }
sys.stdout.reconfigure(encoding="utf-8")
print(json.dumps(said, ensure_ascii=False))
