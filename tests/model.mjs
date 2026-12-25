// This file was generated with the assistance of an AI coding tool.

/**
 * Makes an `.ifc` out of a schema, and what it means. For each class it has as many entities as it takes for each
 * attribute to have each form that its type allows, so there is no form of a value that a file can have and this has
 * not. What it means comes from the schema and the grammar of a STEP file, not from a program that reads one.
 *
 * A value is null, a number, a string, true, false, 'UNKNOWN', an array, `{ id }` for an entity, or `{ type, value }`.
 */

import { readFileSync } from 'node:fs';

export const SCHEMAS = ['IFC2X3', 'IFC4', 'IFC4X3_ADD2'];

/** Each form of a simple type: how a STEP file writes it, and what it means. */
const real = [['0.', 0], ['-1.5E-3', -0.0015], ['3.141592653589793', Math.PI], ['1.E+30', 1e30], ['12345678.9', 12345678.9]];
const integer = [['0', 0], ['-7', -7], ['134217728', 134217728], ['-134217729', -134217729]];
const boolean = [['.T.', true], ['.F.', false]];
const FORMS = {
  real,
  integer,
  number: [...real, ...integer],
  boolean,
  logical: [...boolean, ['.U.', 'UNKNOWN']],
  binary: [['"0F1"', '11110001'], ['"21A"', '011010'], ['"0"', '']],
  string: [
    ["''", ''], ["'plain'", 'plain'], ["'it''s; #1=(/*'", "it's; #1=(/*"], ["'C:\\\\a'", 'C:\\a'], ["'\\X\\E9\\S\\i'", 'éé'],
    ["'\\X2\\00E9D83CDFE0\\X0\\ \\X4\\0001F3E0\\X0\\'", 'é🏠 🏠'], ["'日本'", '日本'], ["'a\nb'", 'a\nb'],
  ],
};

/** The lines of a table of `schema/`, from 1. See `schema/schema.py`. */
export function readSchema(identifier) {
  const text = readFileSync(new URL(`../schema/${identifier.toLowerCase()}.tsv`, import.meta.url), 'utf8');
  const lines = [null];
  for (const line of text.trimEnd().split('\n')) {
    const [step, parent, width, key, json] = line.split('\t');
    const [name, attributes, inverses, types, derived] = JSON.parse(json);
    const above = lines[Number(parent)];
    const one = {
      line: lines.length, step, name, above, key: key === '1',
      attributes: [...above?.attributes ?? [], ...attributes],
      inverses: [...above?.inverses ?? [], ...inverses],
      types: [...above?.types ?? [], ...types],
      derived: new Set([...above?.derived ?? [], ...derived]),
      kind: above?.kind ?? (step.startsWith('FILE_') ? 'header' : types[0]?.one ? (typeof types[0].one[0] === 'string' ? 'enumeration' : 'select') : attributes[0] === 'wrappedValue' ? 'type' : 'entity'),
      end: lines.length,
    };
    if (one.attributes.length !== Number(width)) throw new Error(`${name} has another count of attributes`);
    for (let up = above; up; up = up.above) up.end = one.line;
    lines.push(one);
  }
  return lines;
}

const GONE = '#99999999';

export function makeModel(schema, identifier) {
  const entities = schema.filter(one => one?.kind === 'entity');

  // the forms that a type allows. An entity is a function of the ids, which come later
  const known = new Map();
  const formsOf = type => {
    if (typeof type === 'string') return FORMS[type];
    if (Array.isArray(type)) {
      const [least, , of] = type;
      const items = formsOf(of);
      const some = Array.from({ length: Math.max(least, 1) }, (_, i) => items[i % items.length]);
      return [[], some, items, [...items, 'gone'], [items.at(-1), items.at(-1)]];
    }
    if (type.optional) return [['$', null], ...formsOf(type.optional)];
    const one = schema[type];
    if (one.kind === 'type') return formsOf(one.types[0]);
    if (known.has(one)) return known.get(one);
    const forms = [];
    known.set(one, forms);
    if (one.kind === 'enumeration') forms.push(...one.types[0].one.map(item => [`.${item}.`, item]));
    // the class itself, the last one below it, and one that the file does not have
    else if (one.kind === 'entity') forms.push({ first: one.line }, { last: one.end }, [GONE, null]);
    else for (const member of one.types[0].one) {
      const { kind, step, name } = schema[member];
      forms.push(...(kind === 'entity' || kind === 'select' ? formsOf(member) : formsOf(member).map(of => ({ step, name, of }))));
    }
    return forms;
  };

  const ids = new Map();
  let id = 0;
  for (const one of entities) {
    const count = Math.max(1, ...one.types.map(type => formsOf(type).length));
    ids.set(one.line, Array.from({ length: count }, () => (id += 1 + (id % 7 === 0) * 5000)));
  }

  /** How a file has a form, and what it means. `all` gets the id of each entity in it. */
  const say = (form, all) => {
    if (form.first ?? form.last) {
      const id = form.first ? ids.get(form.first)[0] : ids.get(form.last).at(-1);
      all.push(id);
      return [`#${id}`, { id }];
    }
    if (form.of) {
      const [text, value] = say(form.of, all);
      return [`${form.step}(${text})`, { type: form.name, value }];
    }
    if (typeof form[0] === 'string' && typeof form !== 'string') return form;
    const items = form.map(item => (item === 'gone' ? [GONE] : say(item, all)));
    return [`(${items.map(([text]) => text).join(',')})`, items.filter(([text]) => text !== GONE).map(([, value]) => value)];
  };

  const found = [];
  const body = [];
  for (const one of entities) for (const [i, id] of ids.get(one.line).entries()) {
    const all = one.types.map((type, k) => {
      const references = [];
      if (one.derived.has(k)) return ['*', null, references];
      if (one.key && k === 0) return [`'guid of ${id}'`, `guid of ${id}`, references];
      const forms = formsOf(type);
      return [...say(forms[i % forms.length], references), references];
    });
    found.push({ id, class: one, values: all.map(([, value]) => value), references: all.map(([, , references]) => references) });
    body.push(`#${id}=${one.step}(${all.map(([text]) => text).join(',')});`);
  }
  const header = { description: ['a', 'b;'], implementation_level: '2;1', name: 'it.ifc', time_stamp: '2026-12-25', author: ['é'], organization: [], preprocessor_version: 'p', originating_system: 'o', authorization: '' };
  const ifc = `ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('a','b;'),'2;1');\nFILE_NAME('it.ifc','2026-12-25',('\\X\\E9'),(),'p','o','');\nFILE_SCHEMA(('${identifier}'));\nENDSEC;\nDATA;\n${body.join('\n')}\nENDSEC;\nEND-ISO-10303-21;\n`;
  return { ifc, entities: found, header };
}

/** What each function of a package has to say about this model, in the form of JSON: see `packages/c/tests/dump.cpp`. */
export function expectedOf(schema, { entities, header }, identifier) {
  // what refers to each entity, in the order of IfcOpenShell
  const referring = new Map(entities.map(({ id }) => [id, []]));
  for (const { id, class: one, references } of entities) references.forEach((some, attribute) => {
    for (const to of some) referring.get(to).push({ id, line: one.line, name: one.step, attribute });
  });
  for (const all of referring.values()) all.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.attribute - b.attribute || a.id - b.id));
  // a page has the order of the file: in a class by the class of what an entity belongs to, and then by when a walk came to it.
  // What has a key begins a walk, then what nothing refers to, then what is left. It goes on to what has no key and no turn
  const byId = new Map(entities.map(one => [one.id, one]));
  const turns = new Map();
  const reach = (id, owner = byId.get(id).class.line) => {
    if (turns.has(id)) return;
    turns.set(id, [owner, turns.size]);
    for (const to of byId.get(id).references.flat()) if (!byId.get(to).class.key) reach(to, owner);
  };
  for (const one of entities) if (one.class.key) reach(one.id);
  for (const { id } of entities) if (!referring.get(id).length) reach(id);
  for (const { id } of entities) reach(id);
  const idsOf = some => some.map(({ id }) => id);
  return {
    schema: identifier,
    count: entities.length,
    header: ['description', 'implementation_level', 'name', 'time_stamp', 'author', 'organization', 'preprocessor_version', 'originating_system', 'authorization'].map(name => header[name]),
    // the name, how many, the ids, those without the classes below, and those from place 1 until 3
    types: schema.filter(one => one?.kind === 'entity').map(one => {
      const all = entities.filter(({ class: { line } }) => line >= one.line && line <= one.end);
      const page = [...all].sort((a, b) => a.class.line - b.class.line || turns.get(a.id)[0] - turns.get(b.id)[0] || turns.get(a.id)[1] - turns.get(b.id)[1]).slice(1, 3);
      return [one.name, all.length, idsOf(all), idsOf(entities.filter(entity => entity.class === one)), idsOf(page)];
    }),
    entities: entities.map(({ id, class: one, values }) => ({
      id, class: one.name, values,
      inverses: one.inverses.map(([, line, attribute]) => idsOf(referring.get(id).filter(from => from.attribute === attribute && from.line >= line && from.line <= schema[line].end))),
      references: referring.get(id).map(from => [from.id, from.attribute]),
    })),
  };
}
