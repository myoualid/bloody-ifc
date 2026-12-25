// This file was generated with the assistance of an AI coding tool.

// Proves the store from the schemas and the grammar of a STEP file. No model is read. See ../../../tests/model.mjs.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as ifcdata from '../dist/index.js';
import { expectedOf, makeModel, readSchema, SCHEMAS } from '../../../tests/model.mjs';

describe('each form of each attribute of each class', { concurrency: true }, () => {
  for (const identifier of SCHEMAS) it(identifier, async () => {
    const schema = readSchema(identifier);
    const model = makeModel(schema, identifier);
    const expected = expectedOf(schema, model, identifier);
    const file = await ifcdata.open(await ifcdata.write(new TextEncoder().encode(model.ifc)));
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
      assert.deepEqual(idsOf(file.page(name, 1, 3)), page);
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
  });
});
