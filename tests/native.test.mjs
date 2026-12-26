// This file was generated with the assistance of an AI coding tool.

// Proves the program and the packages for C++ and Python, as ../packages/js/tests/schema.test.mjs proves the one for
// TypeScript: from the schemas and the grammar of a STEP file. It needs what `node build.mjs native` makes, and CXX and PYTHON
// if these are not clang++ and python.

import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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

describe('each form of each attribute of each class', () => {
  const cpp = join(root, 'out', windows ? 'dump.exe' : 'dump');
  const dump = (...paths) => run(PYTHON, [join(root, 'packages/python/tests/dump.py'), ...paths]);
  let inPython;

  before(async () => {
    for (const { model, path } of models) writeFileSync(path('.ifc'), model.ifc);
    inPython = await Promise.all(models.map(({ path }) => dump(path('.ifc'), path('.ifcdata'), path('.again.ifc'))));
  });
  after(() => rmSync(folder, { recursive: true }));

  for (const [i, one] of models.entries()) it(`${one.identifier} in Python, and the .ifc that it writes`, async () => {
    same(inPython[i], one);
    same(await dump(one.path('.again.ifc'), one.path('.again.ifcdata'), one.path('.last.ifc')), one);
    sameBytes(one.path('.last.ifc'), one.path('.again.ifc'));
  });

  it('all in C++', async () => {
    await run(CXX, [
      '-std=c++17', '-O1', '-Wall', '-Wextra', '-Werror', '-I', join(root, 'packages/c'), `-DIFCDATA_GENERATED="${join(root, 'out/generated.h').replaceAll('\\', '/')}"`,
      join(root, 'packages/c/tests/dump.cpp'), ...(windows ? [join(root, 'out/ifcdata.lib')] : ['-L', join(root, 'out'), '-lifcdata', `-Wl,-rpath,${join(root, 'out')}`]), '-o', cpp,
    ]);
    const lines = (await run(cpp, models.flatMap(({ path }) => ['.ifc', '.cpp.ifcdata', '.cpp.ifc'].map(path)))).split('\n');
    for (const [i, one] of models.entries()) {
      same(lines[i], one);
      sameBytes(one.path('.cpp.ifcdata'), one.path('.ifcdata'));
      sameBytes(one.path('.cpp.ifc'), one.path('.again.ifc'));
    }
  });

  it('all entity by entity, in Python, in C++ and in the program', async () => {
    for (const one of models) {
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
        child.stdin.end(`${changes}\nsave`);
        for await (const part of child.stdout.setEncoding('utf8')) assert.ok(!part.includes('{"error"'), part);
        await run(program, ['unpack', ...['.program.made.ifcdata', '.program.made.ifc'].map(path)]);
      };
      await Promise.all([dump('make', ...paths('python')), run(cpp, ['make', ...paths('cpp')]), inProgram()]);
      same(await dump(path('.cpp.made.ifc'), path('.made.ifcdata'), path('.made.ifc')), one);
      for (const ending of ['.ifcdata', '.ifc']) for (const by of ['python', 'program']) sameBytes(path(`.${by}.made${ending}`), path(`.cpp.made${ending}`));
    }
  });

  it('the program packs and unpacks', async () => {
    const [{ path }] = models;
    await run(program, ['pack', path('.ifc'), path('.program.ifcdata')]);
    sameBytes(path('.program.ifcdata'), path('.ifcdata'));
    await run(program, ['unpack', path('.program.ifcdata')]);
    sameBytes(path('.program.ifc'), path('.again.ifc'));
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
