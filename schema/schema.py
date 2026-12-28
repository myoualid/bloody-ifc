# This file was generated with the assistance of an AI coding tool.
"""Writes each IFC schema that IfcOpenShell has as a table: python schema.py <folder>

One line for each declaration. A class comes right after the one above it, so a class with all below it is
one range of lines. This order is the order of the rows of an .ifcdata. The schema of the header of a STEP
file comes last. The columns, separated by tabs:

1. the name as a STEP file has it
2. the line number of the one above it, from 1, or 0
3. how many attributes it has
4. 1 if its first attribute is the key of its entities: the GlobalId of each IfcRoot
5. JSON: the name, its own attributes, its own inverse attributes, the types of its own attributes, and the
   positions of the attributes that it derives, which a file has as *

An inverse attribute is its name, the line number of the class that refers, the position of the attribute of it
that does, and 1 if no more than one can: an element is in one storey. A type is one of these:

- "real", "integer", "number", "string", "boolean", "logical" or "binary"
- the line number of a declaration
- [least, most, type]: a list, with -1 for no limit
- {"optional": type}
- {"one": [...]}: the items of an enumeration, or the line numbers of a select. It is the only type of its line.
"""

import json
import sys
from pathlib import Path

import ifcopenshell.ifcopenshell_wrapper as wrapper

HEADER = "HEADER_SECTION_SCHEMA"


def write(schema_name: str, folder: Path) -> None:
    children: dict[str, list] = {}
    for declaration in wrapper.schema_by_name(schema_name).declarations():
        entity, named = declaration.as_entity(), declaration.as_type_declaration()
        above = entity.supertype() if entity else None
        if named and (declared := named.declared_type().as_named_type()):
            above = declared.declared_type()
        children.setdefault(above.name() if above else "", []).append(declaration)

    ordered: list = []  # the declaration and the names of what is above it, itself included

    def visit(name: str, above: tuple[str, ...]) -> None:
        for declaration in sorted(children.get(name, []), key=lambda one: one.name()):
            ordered.append((declaration, (*above, declaration.name())))
            visit(declaration.name(), (*above, declaration.name()))

    visit("", ())
    ordered += [(one, (one.name(),)) for one in wrapper.schema_by_name(HEADER).declarations() if one.as_entity()]
    number = {declaration.name(): i + 1 for i, (declaration, _) in enumerate(ordered)}

    def type_of(parameter):
        if simple := parameter.as_simple_type():
            return simple.declared_type()
        if many := parameter.as_aggregation_type():
            return [many.bound1(), many.bound2(), type_of(many.type_of_element())]
        named = parameter.as_named_type().declared_type()
        # the types of the header have no line: each is a string
        return number.get(named.name()) or type_of(named.as_type_declaration().declared_type())

    lines = []
    for declaration, line_of_descent in ordered:
        width, own, inverses, types, derived = 0, [], [], [], []
        if entity := declaration.as_entity():
            width = entity.attribute_count()
            above = entity.supertype().derived() if entity.supertype() else ()
            derived = [i for i, one in enumerate(entity.derived()) if one and not (i < len(above) and above[i])]
            for attribute in entity.attributes():
                own.append(attribute.name())
                kind = type_of(attribute.type_of_attribute())
                types.append({"optional": kind} if attribute.optional() else kind)
            for inverse in entity.inverse_attributes():
                source = inverse.entity_reference()
                position = source.attribute_index(inverse.attribute_reference())
                # without bounds it is not a set, but the one
                one = inverse.bound2() == 1 or inverse.bound1() == inverse.bound2() == -1
                inverses.append([inverse.name(), number[source.name()], position, *([1] if one else [])])
        elif named := declaration.as_type_declaration():
            width = 1
            own = ["wrappedValue"] if len(line_of_descent) == 1 else []
            types = [type_of(named.declared_type())] if own else []
        elif select := declaration.as_select_type():
            types = [{"one": [number[one.name()] for one in select.select_list()]}]
        else:
            width = 1
            own = ["wrappedValue"]
            types = [{"one": list(declaration.as_enumeration_type().enumeration_items())}]
        # a reference has 5 bits for the position of the attribute
        assert width <= 32, declaration.name()
        parent = number[line_of_descent[-2]] if len(line_of_descent) > 1 else 0
        reader = json.dumps([declaration.name(), own, inverses, types, derived], separators=(",", ":"))
        columns = [declaration.name().upper(), parent, width, int("IfcRoot" in line_of_descent), reader]
        lines.append("\t".join(map(str, columns)))

    (folder / f"{schema_name.lower()}.tsv").write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")
    print(schema_name, len(lines), "lines")


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    folder.mkdir(parents=True, exist_ok=True)
    for name in wrapper.schema_names():
        if name != HEADER:
            write(name, folder)
