// This file was generated with the assistance of an AI coding tool.

// Proves the program and the packages for C++ and Python, as ../packages/js/tests/schema.test.mjs proves the one for
// TypeScript: from the schemas and the grammar of a STEP file. It needs what `node build.mjs native` makes, and CXX and PYTHON
// if these are not clang++ and python.

import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { expectedOf, makeModel, readSchema, SCHEMAS } from './model.mjs';

const { CXX = 'clang++', PYTHON = 'python' } = process.env;
const windows = process.platform === 'win32';
const root = fileURLToPath(new URL('..', import.meta.url));
const program = join(root, 'out', windows ? 'ifcdata.exe' : 'ifcdata');
const folder = mkdtempSync(join(tmpdir(), 'ifcdata-'));
const run = async (name, args) => (await promisify(execFile)(name, args, { cwd: folder, maxBuffer: 2 ** 30, env: { ...process.env, PYTHONPATH: join(root, 'packages/python') } })).stdout;

/** What it said, with the digits of a binary value as in the model. */
const parsed = text => JSON.parse(text, (_, value) => (typeof value?.digits === 'string' ? Array.from(value.digits.slice(1), digit => parseInt(digit, 16).toString(2).padStart(4, '0')).join('').slice(Number(value.digits[0])) : value));

const models = SCHEMAS.map(identifier => {
  const schema = readSchema(identifier);
  const model = makeModel(schema, identifier);
  return { identifier, model, expected: expectedOf(schema, model, identifier), path: ending => join(folder, `${identifier} é${ending}`) };
});
const same = (text, { identifier, expected }) => {
  const said = parsed(text);
  assert.equal(said.reasons, `${identifier} has no class 'IfcNothing'; ${identifier} has no class 'file_name'; This file has no #4000000000; nothing.ifcdata cannot be read`);
  for (const [i, one] of expected.entities.entries()) assert.deepEqual(said.entities[i], one);
  assert.deepEqual(said, { ...expected, reasons: said.reasons });
};
const sameBytes = (one, other) => assert.ok(readFileSync(one).equals(readFileSync(other)), `${one} is not ${other}`);

// a virus scanner can hold each start of a new program for many seconds, so what does not need another test runs beside it
describe('each form of each attribute of each class', { concurrency: 4 }, () => {
  const cpp = join(root, 'out', windows ? 'dump.exe' : 'dump');
  const dump = (...paths) => run(PYTHON, [join(root, 'packages/python/tests/dump.py'), ...paths]);
  let inPython;

  before(async () => {
    for (const { model, path } of models) writeFileSync(path('.ifc'), model.ifc);
    const compiled = run(CXX, [
      '-std=c++17', '-O1', '-Wall', '-Wextra', '-Werror', '-I', join(root, 'packages/c'), `-DIFCDATA_GENERATED="${join(root, 'out/generated.h').replaceAll('\\', '/')}"`,
      join(root, 'packages/c/tests/dump.cpp'), ...(windows ? [join(root, 'out/ifcdata.lib')] : ['-L', join(root, 'out'), '-lifcdata', `-Wl,-rpath,${join(root, 'out')}`]), '-o', cpp,
    ]);
    inPython = await Promise.all(models.map(({ path }) => dump(path('.ifc'), path('.ifcdata'), path('.again.ifc'))));
    await compiled;
  });
  after(() => rmSync(folder, { recursive: true }));

  for (const [i, one] of models.entries()) it(`${one.identifier} in Python, and the .ifc that it writes`, () => {
    same(inPython[i], one);
    sameBytes(one.path('.again.ifc'), one.path('.ifc'));
  });

  it('all in C++', async () => {
    const lines = (await run(cpp, models.flatMap(({ path }) => ['.ifc', '.cpp.ifcdata', '.cpp.ifc'].map(path)))).split('\n');
    for (const [i, one] of models.entries()) {
      same(lines[i], one);
      sameBytes(one.path('.cpp.ifcdata'), one.path('.ifcdata'));
      sameBytes(one.path('.cpp.ifc'), one.path('.ifc'));
    }
  });

  it('all entity by entity, in Python, in C++ and in the program', async () => {
    await Promise.all(models.map(async one => {
      const { model, path } = one;
      writeFileSync(path('.empty.ifc'), model.ifc.replace(/DATA;[^]*(?=ENDSEC;)/, 'DATA;\n'));
      // what refers to an entity needs it, so first come all of them without attributes
      const changes = [
        ...model.entities.map(({ id, class: { name: type } }) => `create ${JSON.stringify({ type, id })}`),
        ...model.entities.flatMap(({ id, class: { attributes, derived }, values }) => values.flatMap((value, i) => (value === null || derived.has(i) ? [] : [`set #${id} ${attributes[i]} ${JSON.stringify(value)}`]))),
      ].join('\n');
      writeFileSync(path('.changes.txt'), changes);
      const paths = by => ['.empty.ifc', '.changes.txt', `.${by}.made.ifcdata`, `.${by}.made.ifc`].map(path);
      const inProgram = async () => {
        await run(program, ['pack', ...['.empty.ifc', '.program.made.ifcdata'].map(path)]);
        const child = spawn(program, [path('.program.made.ifcdata')]);
        child.stdin.end(`${changes}\nsave {"when":0}`);
        for await (const part of child.stdout.setEncoding('utf8')) assert.ok(!part.includes('{"error"'), part);
        await run(program, ['unpack', ...['.program.made.ifcdata', '.program.made.ifc'].map(path)]);
      };
      await Promise.all([dump('make', ...paths('python')), run(cpp, ['make', ...paths('cpp')]), inProgram()]);
      same(await dump(path('.cpp.made.ifc'), path('.made.ifcdata'), path('.made.ifc')), one);
      for (const ending of ['.ifcdata', '.ifc']) for (const by of ['python', 'program']) sameBytes(path(`.${by}.made${ending}`), path(`.cpp.made${ending}`));
    }));
  });

  it('the program packs and unpacks', async () => {
    const [{ path }] = models;
    await run(program, ['pack', path('.ifc'), path('.program.ifcdata')]);
    sameBytes(path('.program.ifcdata'), path('.ifcdata'));
    await run(program, ['unpack', path('.program.ifcdata')]);
    sameBytes(path('.program.ifc'), path('.ifc'));
  });

  it('the program says what each save did, and brings an entity back', async () => {
    const [{ path }] = models;
    const file = path('.history.ifcdata');
    await run(program, ['pack', path('.ifc'), file]);
    // the changes go to its input: some virus scanners start a new program two times, and then a change in its arguments is there twice
    const ask = async (...asked) => {
      const child = spawn(program, [file]);
      child.stdin.end(asked.join('\n'));
      let text = '';
      for await (const part of child.stdout.setEncoding('utf8')) text += part;
      return text.trim().split('\n').map(line => JSON.parse(line));
    };
    const before = Date.now();
    const [{ id }] = await ask('create {"type":"IfcWall","Name":"It"}', 'save');
    const [wall, , , gone, nowhere, back, size, nothing, wrong] = await ask(
      `get #${id}`, `remove #${id}`, 'save', `get #${id}`, 'restore IfcWall', `restore #${id}`, 'save {"who": "Zoé \\"Z\\"", "when": 1800000000000}', 'save', 'save {"when": "now"}',
    );
    assert.equal(wall.Name, 'It');
    assert.deepEqual([back, nothing], [wall, 0]);
    for (const { error } of [gone, nowhere, wrong]) assert.equal(typeof error, 'string');
    const versions = JSON.parse(await run(program, [file, 'versions']));
    assert.deepEqual(versions.map(one => [one.who, one.actions]), ['', '', 'Zoé "Z"'].map(who => [who, [{ what: '', about: [], edits: 1 }]]));
    assert.equal(versions[2].when, 1800000000000);
    assert.equal(versions[2].size - versions[1].size, size);
    assert.ok(versions[0].when >= before && versions[1].when <= Date.now());
    // each of them is a file too
    writeFileSync(file, readFileSync(file).subarray(0, versions[1].size));
    assert.deepEqual(await ask('versions'), [versions.slice(0, 2)]);
    await assert.rejects(run(program, [file, 'get', `#${id}`]));
  });

  it('the program brings what two people did together', async () => {
    const [{ path }] = models;
    const [shared, ann, bob] = ['.people.ifcdata', '.people.ann.ifcdata', '.people.bob.ifcdata'].map(path);
    for (const file of [ann, bob]) copyFileSync(path('.ifcdata'), file);
    // both are open all the time, and answer one question after the other
    const people = [ann, bob].map(file => {
      const child = spawn(program, [file]);
      const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
      const ask = async question => {
        child.stdin.write(`${question}\n`);
        return JSON.parse((await lines.next()).value);
      };
      const sync = async answers => ask(`sync ${JSON.stringify(shared.replaceAll('\\', '/'))}${answers ? ` ${JSON.stringify(answers)}` : ''}`);
      return { ask, sync, end: () => new Promise(done => { child.on('close', done); child.stdin.end(); }) };
    });
    const [hers, his] = people;
    const { id } = await hers.ask('create {"type":"IfcWall","Name":"It"}');
    assert.deepEqual(await hers.sync({ who: 'Ann' }), { conflicts: [], moved: [], changed: [], received: 0, sent: 1, covered: [] });
    assert.deepEqual(await his.sync({ who: 'Bob' }), { conflicts: [], moved: [], changed: [id], received: 1, sent: 0, covered: [] });
    // both change the same
    await hers.ask(`set #${id} Name "of Ann"`);
    await his.ask(`set #${id} Name "of Bob"`);
    await hers.sync();
    const { conflicts: [{ when, ...conflict }] } = await his.sync();
    assert.deepEqual(conflict, { id, why: 'same', attribute: 'Name', mine: '', theirs: '', who: 'Ann' });
    assert.ok(Math.abs(when - Date.now()) < 600000);
    assert.deepEqual((await his.sync({ keep: { [id]: 'mine' } })).conflicts, []);
    assert.deepEqual((await hers.sync()).changed, [id]);
    assert.equal((await hers.ask(`get #${id}`)).Name, 'of Bob');
    // a version with a name
    assert.equal(await hers.ask('name {"title":"Tender 1"}'), null);
    await hers.ask(`set #${id} Name "after"`);
    assert.ok(await hers.ask('save') > 0);
    assert.equal(await hers.ask('back "Tender 1"'), null);
    assert.equal((await hers.ask(`get #${id}`)).Name, 'of Bob');
    await hers.ask('save');
    // a draft
    await hers.ask(`set #${id} Name "maybe"`);
    const name = await hers.ask('aside {"title":"Try","who":"Zoé"}');
    const [draft] = await hers.ask('drafts');
    assert.deepEqual([draft.name, draft.title, draft.who, draft.shared, draft.text, draft.actions], [name, 'Try', 'Zoé', false, '', [{ what: '', about: [], edits: 1 }]]);
    assert.deepEqual(await hers.ask('edits Try'), [{ what: '', about: [], edits: [{ does: 'set', id, type: 'IfcWall', attribute: 'Name', had: 'of Bob', value: 'maybe' }] }]);
    assert.equal((await hers.ask(`get #${id}`)).Name, 'of Bob');
    await hers.sync();
    await his.sync();
    assert.deepEqual(await his.ask('drafts'), []);
    assert.deepEqual(await hers.ask('take {"name":"Try"}'), { conflicts: [], moved: [] });
    assert.equal((await hers.ask(`get #${id}`)).Name, 'maybe');
    await hers.sync();
    await his.sync();
    assert.deepEqual(await hers.ask('drafts'), []);
    assert.deepEqual((await his.ask('versions')).filter(one => one.titles.length).map(one => [one.who, one.titles]), [['Bob', ['Tender 1']]]);
    for (const wrong of ['sync', 'take {"name":"Try"}', 'back nothing', 'name {"name":"nothing","title":"x"}']) assert.equal(typeof (await hers.ask(wrong)).error, 'string');
    await Promise.all(people.map(one => one.end()));
    for (const file of [ann, bob]) sameBytes(file, shared);
  });

  it('the program has layers above the base', async () => {
    const [{ path }] = models;
    const file = path('.layers.ifcdata');
    copyFileSync(path('.ifcdata'), file);
    const child = spawn(program, [file]);
    const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
    const ask = async question => {
      child.stdin.write(`${question}\n`);
      return JSON.parse((await lines.next()).value);
    };
    const { id } = await ask('create {"type":"IfcWall","Name":"It"}');
    assert.deepEqual(await ask('layers'), []);
    const fire = await ask('layer {"title":"Fire","owner":"Cleo","who":"Ann"}');
    const steel = await ask(`layer {"title":"Steel work","above":"Fire","text":"{}"}`);
    assert.deepEqual(await ask('layers'), [
      { name: fire, title: 'Fire', owner: 'Cleo', on: true, text: '' },
      { name: steel, title: 'Steel work', owner: '', on: true, text: '{}' },
    ]);
    assert.equal(await ask('into "Steel work"'), steel);
    await ask(`set #${id} Name "of steel"`);
    await ask('save {"who":"Ben"}');
    // the change can come with it
    assert.equal((await ask(`into Fire set #${id} Name "of fire"`)).Name, 'of fire');
    await ask('save {"who":"Cleo"}');
    assert.equal((await ask(`get #${id}`)).Name, 'of steel');
    const [{ when, ...covered }] = await ask('covered');
    assert.ok(Math.abs(when - Date.now()) < 600000);
    assert.deepEqual(covered, { layer: fire, id, type: 'IfcWall', attribute: 'Name', member: null, why: 'covered', by: steel, newer: true, value: 'of fire', shown: 'of steel', who: 'Cleo' });
    const versions = await ask('versions');
    assert.deepEqual((await ask('says "Steel work"')).map(one => [one.id, one.attribute, one.who, versions.some(({ name, layer }) => name === one.version && layer === steel)]), [[id, 'Name', 'Ben', true]]);
    await ask(`layer {"name":"${steel}","on":false}`);
    assert.equal((await ask(`get #${id}`)).Name, 'of fire');
    assert.equal((await ask('versions')).at(-1).settles, true);
    // the layer of a draft, and the draft in the version that has it
    await ask(`set #${id} Name "maybe"`);
    await ask('aside {"title":"Try","who":"Zoé"}');
    assert.deepEqual((await ask('drafts')).map(one => [one.title, one.layer, one.drafts]), [['Try', fire, []]]);
    await ask('take {"name":"Try"}');
    await ask('save {"who":"Cleo"}');
    const { who, layer, drafts: [draft] } = (await ask('versions')).at(-1);
    assert.deepEqual([who, layer, draft.title, draft.who, draft.actions], ['Cleo', fire, 'Try', 'Zoé', [0]]);
    assert.equal(await ask('into ""'), null);
    assert.equal(await ask(`forget {"layer":"Fire","id":${id},"attribute":"Name"}`), null);
    assert.equal((await ask(`get #${id}`)).Name, 'It');
    for (const wrong of ['into nothing', 'into Fire into Fire', 'says nothing', `forget {"layer":"Fire","id":${id}}`, 'layer {"name":"nothing"}']) assert.equal(typeof (await ask(wrong)).error, 'string');
    child.stdin.end();
    await new Promise(done => { child.on('close', done); });
  });

  for (const { identifier, model, expected, path } of models) {
    it(`${identifier} in the program`, async () => {
      // all questions go to one that stays open
      const asked = ['about', 'nothing'];
      const answers = [
        { schema: identifier, entities: expected.count, last_id: expected.entities.at(-1).id, header: model.header, classes: Object.fromEntries(expected.types.map(([name, , , exactly]) => [name, exactly.length])) },
        { error: 'there is no question or change nothing. See ifcdata --help' },
      ];
      const ask = (question, answer) => {
        asked.push(question);
        answers.push(answer);
      };
      const classes = new Map(model.entities.map(one => [one.id, one.class]));
      const brief = id => ({ id, type: classes.get(id).name });
      const full = value => (Array.isArray(value) ? value.map(full) : value?.id ? brief(value.id) : value?.type ? { type: value.type, value: full(value.value) } : value);
      const whole = ({ id, class: name, values }) => ({ id, type: name, ...Object.fromEntries(classes.get(id).attributes.map((attribute, i) => [attribute, full(values[i])])) });
      const byId = new Map(expected.entities.map(one => [one.id, one]));
      for (const one of expected.entities) {
        ask(`get #${one.id}`, whole(one));
        ask(`inverse #${one.id}`, one.references.map(([id, attribute]) => ({ ...brief(id), attribute: classes.get(id).attributes[attribute] })));
      }
      for (const [name, count, all, [id]] of expected.types) {
        ask(`count ${name}`, count);
        if (count < 30) ask(`get ${name.toUpperCase()}`, all.map(id => whole(byId.get(id))));
        const one = classes.get(id);
        ask(`class ${name}`, { name, is: function up(one) { return one ? [one.step, ...up(one.above)] : []; }(one), attributes: one.attributes, inverse: one.inverses.map(([inverse]) => inverse) });
        one.inverses.forEach(([inverse], i) => ask(`inverse #${id} ${inverse}`, byId.get(id).inverses[i].map(brief)));
      }
      const child = spawn(program, [path('.ifcdata')]);
      child.stdin.end(asked.join('\n'));
      let text = '';
      for await (const part of child.stdout.setEncoding('utf8')) text += part;
      const said = text.split('\n');
      assert.equal(said.length, asked.length + 1);
      asked.forEach((question, i) => assert.deepEqual(JSON.parse(said[i]), answers[i], question));
    });
  }
});
