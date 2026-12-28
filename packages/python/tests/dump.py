# This file was generated with the assistance of an AI coding tool.
"""Shows all that a file has as this package says it, in JSON: python dump.py <file.ifc> <file.ifcdata> <again.ifc>

It is the same as ../../c/tests/dump.cpp, and ../../../tests/native.test.mjs compares both with what the file means.

python dump.py make <empty.ifc> <changes.txt> <file.ifcdata> <file.ifc> changes the empty one. Each line of the changes is
`create {"type": …}` or `set #12 Name "It"`. It saves them, opens the file again, and writes its .ifc."""

import json
import os
import shutil
import sys
from datetime import datetime, timezone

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
        # nobody says when it was, so the bytes are the same in each language
        assert file.save(when=datetime.fromtimestamp(0, timezone.utc)) > 0 and file.save() == 0
        walls = file.count("IfcWall")
        file.begin_transaction()
        file.createIfcWall()
        assert file.count("IfcWall") == walls + 1
        file.discard_transaction()
        assert file.count("IfcWall") == walls
    with ifcdata.open(path) as file:
        file.write(ifc)
        history(file, path)
    people(path)


def history(file, path):
    """A copy of the file has two more saves, and gives the version before them."""
    was = [str(one) for one in file]
    copy = path + ".copy"
    with open(path, "rb") as its, open(copy, "wb") as out:
        out.write(its.read())
    with ifcdata.open(copy) as file:
        assert [(one.who, one.when, len(one.actions)) for one in file.versions] == [("", None, 1)]
        wall = file.create_entity("IfcWall", Name="It")
        project = file.by_type("IfcProject")[0]
        new, old = wall.id(), project.id()
        file.begin_transaction('Take "it" away\n', [project])
        file.remove(project)
        file.end_transaction()
        when = datetime(2020, 2, 29, 12, 30, tzinfo=timezone.utc)
        file.save("Zoé", when)
        assert file.restore(old) == project and str(project) in was
        file.remove(wall)
        file.save()
        assert [str(one) for one in file] == was
        first, second, third = file.versions
        assert (second.who, second.when) == ("Zoé", when) and [(one.what, one.edits) for one in second.actions] == [("", 1), ('Take "it" away\n', 1)]
        assert second.actions[1].about == (old,) and len(second.name) == 64
        assert third.who == "Zoé" and third.when > when and [one.edits for one in third.actions] == [2]
    with open(copy, "rb") as its:
        version = its.read(second.size)
        assert its.read(third.size) and not its.read()
    with open(copy, "wb") as out:
        out.write(version)
    with ifcdata.open(copy) as file:
        assert file.by_id(new).Name == "It" and old not in ids(file.by_type("IfcProject")) and len(file.versions) == 2
        assert file.restore(old).id() == old


def people(path):
    """Two people have a copy of a file, and work on it together."""
    shared, copies = path + ".shared", [path + ".ann", path + ".bob"]
    if os.path.exists(shared):
        os.remove(shared)
    for copy in copies:
        shutil.copy(path, copy)
    with ifcdata.open(copies[0]) as ann, ifcdata.open(copies[1]) as bob:
        hers, his = ann.by_type("IfcProject")[0], bob.by_type("IfcProject")[0]
        old = his.Description
        hers.Description = "of Ann"
        first = ann.create_entity("IfcWall", Name="first")
        done = ann.sync(shared, who="Ann")
        # with the save that both copies have
        assert (done.conflicts, done.received, done.sent) == ([], 0, 2)
        second = bob.create_entity("IfcWall", Name="second")
        id, gone = second.id(), bob.create_entity("IfcWall", Name="gone")
        bob.save("Bob")
        bob.remove(gone)
        assert id == first.id()
        done = bob.sync(shared)
        assert (done.conflicts, done.received, done.sent) == ([], 1, 2)
        assert done.moved[id] == second.id() == id + 1 and second.Name == "second" and his.Description == "of Ann"
        assert set(done.changed) == {hers.id(), first.id()} and bob.by_id(id).Name == "first"
        assert ann.sync(shared).received == 2
        # both change the same
        hers.Description, his.Description = "one", "two"
        ann.sync(shared)
        done = bob.sync(shared)
        (asked,) = done.conflicts
        assert (asked.id, asked.why, asked.attribute, asked.who) == (his.id(), "same", "Description", "Ann") and his.Description == "two"
        # the save goes there too, although nothing is left of it
        assert bob.sync(shared, keep={asked.id: "theirs"}).sent == 1 and his.Description == "one"
        # a draft
        hers.Description = "maybe"
        name = ann.put_aside("Try", text="layer")
        assert hers.Description == "one" and [(one.name, one.title, one.text, one.shared, one.who) for one in ann.drafts] == [(name, "Try", "layer", False, "Ann")]
        with ann.at("Try") as there:
            assert there.by_id(hers.id()).Description == "maybe"
        edit = {"does": "set", "id": hers.id(), "type": "IfcProject", "attribute": "Description", "had": "one", "value": "maybe"}
        assert ann.edits(name) == [{"what": "", "about": [], "edits": [edit]}]
        ann.sync(shared)
        bob.sync(shared)
        assert bob.drafts == [] and len(ann.drafts) == 1
        assert ann.change_draft("Try", shared=True) != name
        ann.sync(shared)
        bob.sync(shared)
        his.Description = "else"
        bob.save()
        (asked,) = bob.take(bob.drafts[0]).conflicts
        assert asked.id == his.id() and his.Description == "else"
        assert bob.take("Try", rest="mine") == ([], {}) and his.Description == "maybe"
        bob.sync(shared)
        ann.sync(shared)
        assert ann.drafts == bob.drafts == [] and hers.Description == "maybe"
        # a version with a name
        ann.name_version("Tender")
        hers.Description = old
        ann.sync(shared)
        ann.go_back_to("Tender")
        ann.sync(shared)
        bob.sync(shared)
        assert hers.Description == his.Description == "maybe" and [one.titles for one in bob.versions if one.titles] == [("Tender",)]
        # and two programs have the shared file itself
        with ifcdata.open(shared) as one, ifcdata.open(shared) as other:
            one.by_id(hers.id()).Description = "in it"
            assert one.save() > 0
            other.create_entity("IfcWall", Name="too")
            assert "Another program saved to this file" in reason_of(other.save)
            assert other.sync().received == 1 and one.sync().received == 1
            assert one.to_string() == other.to_string()
        ann.sync(shared)
        bob.sync(shared)
        assert hers.Description == "in it" and ann.to_string() == bob.to_string()
    with open(shared, "rb") as its, open(copies[0], "rb") as copy:
        assert its.read() == copy.read()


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
