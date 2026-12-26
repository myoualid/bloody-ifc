// This file was generated with the assistance of an AI coding tool.

// Proves the store from the schemas and the grammar of a STEP file. No model is read. See ../../../tests/model.mjs. A file that
// is made of the .ifc has to give what the model means, and also one that is made entity by entity, attribute by attribute.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as ifcdata from '../dist/index.js';
import { expectedOf, makeModel, readSchema, SCHEMAS } from '../../../tests/model.mjs';

/** What an attribute can have, as IfcOpenShell names it. */
function typeNameOf(schema, type) {
  if (Array.isArray(type)) return `AGGREGATE OF ${typeNameOf(schema, type[2])}`;
  if (typeof type === 'string') return { string: 'STRING', real: 'DOUBLE', integer: 'INT', number: 'DOUBLE', boolean: 'BOOL', logical: 'LOGICAL', binary: 'BINARY' }[type];
  if (type.optional) return typeNameOf(schema, type.optional);
  const { kind, types } = schema[type];
  return kind === 'type' ? typeNameOf(schema, types[0]) : kind === 'enumeration' ? 'ENUMERATION' : 'ENTITY INSTANCE';
}

describe('each form of each attribute of each class', { concurrency: true }, () => {
  for (const identifier of SCHEMAS) {
    const schema = readSchema(identifier);
    const model = makeModel(schema, identifier);
    const expected = expectedOf(schema, model, identifier);
    const write = ifc => ifcdata.write(new TextEncoder().encode(ifc));

    it(`${identifier}, as the .ifc has it`, async () => {
      const file = await ifcdata.open(await write(model.ifc));
      assert.ok(file.toString() === model.ifc, 'the way back gives the same .ifc');
      check(schema, model, expected, identifier, file);
    });

    it(`${identifier}, entity by entity`, async () => {
      const empty = await write(model.ifc.replace(/DATA;[^]*(?=ENDSEC;)/, 'DATA;\n'));
      const file = await ifcdata.open(empty);
      assert.equal(file.count, 0);
      // what refers to an entity needs it, so first come all of them without attributes
      for (const { id, class: { name } } of model.entities) assert.equal(file.create(name, {}, id).id(), id);
      for (const { id, class: { attributes, derived }, values } of model.entities) {
        const entity = file.byId(id);
        values.forEach((value, i) => { if (!derived.has(i)) entity[attributes[i]] = value; });
      }
      const ifc = file.toIfc();
      const saved = new Blob([empty, file.save()]);
      assert.equal(file.save().length, 0);
      check(schema, model, expected, identifier, await ifcdata.open(await saved.arrayBuffer()), false);
      check(schema, model, expected, identifier, await ifcdata.open(await ifcdata.write(ifc)));
      check(schema, model, expected, identifier, file, false);
    });
  }
});

function check(schema, model, expected, identifier, file, isStored = true) {
  const idsOf = some => some.map(one => one.id());
  const same = (value, expected, where) => {
    if (Array.isArray(expected)) {
      assert.ok(Array.isArray(value) && value.length === expected.length, where);
      expected.forEach((one, i) => same(value[i], one, where));
    } else if (expected?.type) {
      assert.equal(value.isA(), expected.type, where);
      assert.equal(value.id(), 0);
      same(value.wrappedValue, expected.value, where);
    } else if (expected?.id) assert.equal(value, file.byId(expected.id), where);
    else assert.ok(Object.is(value, expected), `${where}: ${value} is not ${expected}`);
  };

  assert.equal(file.schema(), identifier.slice(0, 6));
  assert.equal(file.schemaIdentifier(), identifier);
  assert.equal(file.count, expected.count);
  assert.equal(file.maxId, expected.entities.at(-1).id);
  assert.deepEqual(file.ids, expected.entities.map(({ id }) => id));
  const { file_name, file_description } = file.stepHeader;
  assert.deepEqual({ ...file_description, ...file_name }, model.header);

  const byId = new Map(model.entities.map(one => [one.id, one]));
  for (const { id, values, inverses, references } of expected.entities) {
    const { class: one } = byId.get(id);
    const entity = file.byId(id);
    assert.equal(entity.isA(), one.name);
    assert.deepEqual(entity.attributes(), one.attributes);
    assert.deepEqual(entity.inverseAttributes(), one.inverses.map(([name]) => name));
    one.types.forEach((type, i) => assert.equal(entity.attributeType(i), one.derived.has(i) ? 'DERIVED' : typeNameOf(schema, type)));
    const all = entity.entries();
    values.forEach((value, i) => {
      same(entity.get(i), value, `#${id}.${one.attributes[i]}`);
      same(all[i][1], value, `#${id}.${one.attributes[i]}`);
      if (!one.derived.has(i)) same(entity[one.attributes[i]], value, `#${id}.${one.attributes[i]}`);
    });
    if (one.key) assert.equal(file.byGuid(values[0]), entity);
    assert.deepEqual(file.getInverse(entity, { allowDuplicate: true, withAttributeIndices: true }).map(([from, attribute]) => [from.id(), attribute]), references);
    one.inverses.forEach(([name], i) => assert.deepEqual(idsOf(entity[name]), inverses[i], `#${id}.${name}`));
  }

  assert.deepEqual(file.types(), expected.types.map(([name]) => name));
  for (const [name, count, all, exactly, page] of expected.types) {
    assert.equal(file.countOf(name), count);
    assert.deepEqual(idsOf(file.byType(name)), all);
    assert.deepEqual(idsOf(file.byTypeExclSubtypes(name)), exactly);
    // new entities come after the others, as they were made
    if (isStored) assert.deepEqual(idsOf(file.page(name, 1, 3)), page);
    else assert.deepEqual(idsOf([...file.page(name, 0, 1), ...file.page(name, 1, count + 9)]).sort((a, b) => a - b), all.toSorted((a, b) => a - b));
  }
  for (const one of schema) {
    if (one?.kind !== 'entity') continue;
    const [entity] = file.byTypeExclSubtypes(one.name);
    const above = new Set();
    for (let up = one; up; up = up.above) above.add(up);
    for (const other of schema) if (other) assert.equal(entity.isA(other.name), above.has(other), `${one.name} and ${other.name}`);
  }

  // all that an entity refers to, from what the model means: the ids, and the names of the types of values that have one
  const itemsOf = value => (Array.isArray(value) ? value.flatMap(itemsOf) : value?.id || value?.type ? [value] : []);
  const childrenOf = one => itemsOf(one.id ? byId.get(one.id).values : one.value);
  const near = (start, depth) => {
    const found = [];
    const seen = new Set();
    let level = [start];
    for (let deep = 0; level.length; deep++) {
      const next = [];
      for (const one of level) {
        if (one.id && seen.has(one.id)) continue;
        seen.add(one.id);
        found.push(one.id ?? one.type);
        if (deep !== depth) next.push(...childrenOf(one));
      }
      level = next;
    }
    return found;
  };
  const deep = (start, depth) => {
    const found = [];
    const seen = new Set();
    const visit = (one, left) => {
      if (one.id && seen.has(one.id)) return;
      seen.add(one.id);
      found.push(one.id ?? one.type);
      if (left !== 0) for (const child of childrenOf(one)) visit(child, left - 1);
    };
    visit(start, depth);
    return found;
  };
  const said = some => some.map(one => one.id() || one.isA());
  for (const { id } of model.entities.filter((_, i) => i % 97 === 0)) for (const depth of [0, 1, 3, 60]) {
    assert.deepEqual(said(file.traverseBreadthFirst(file.byId(id), depth)), near({ id }, depth), `#${id}, ${depth} deep`);
    assert.deepEqual(said(file.traverse(file.byId(id), depth)), deep({ id }, depth), `#${id}, ${depth} deep`);
  }
  file.destroy();
}
