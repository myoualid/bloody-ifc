// This file was generated with the assistance of an AI coding tool.

// Three people work on one house: Ann is the architect, Ben the engineer, and Cleo the fire consultant. Each has a copy of the file, and
// a layer in it for what that person is responsible for.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import * as ifcdata from '../dist/index.js';

const house = new Uint8Array(readFileSync(new URL('../../../whitepaper/house/house.ifcdata', import.meta.url)));
const join = (...parts) => new Uint8Array(Buffer.concat(parts));
const named = (file, type, name) => file.byType(type).find(one => one.Name === name);
const wallOf = (file, name) => named(file, 'IfcWall', name);
/** The property of a wall or a door that has this name. */
const property = (element, name) => element.IsDefinedBy[0].RelatingPropertyDefinition.HasProperties.find(one => one.Name === name);
const rating = element => property(element, 'FireRating').NominalValue.wrappedValue;
/** The entity that has something in its list, and the thing in it: what `forget()` and `confirm()` take for one property. */
const ratingOf = wall => [wall.IsDefinedBy[0].RelatingPropertyDefinition, 'HasProperties', { member: property(wall, 'FireRating') }];
const titles = file => file.layers.map(one => one.title);
/** What does not say who made a save, or when. */
const about = ({ layer, id, attribute, member, why, by, newer, value, shown, who }) => ({ layer, id, attribute, member, why, by, newer, value, shown, who });

it('a file without layers has only the base', async () => {
  const file = await ifcdata.open(house);
  assert.deepEqual([file.layers, file.layer, file.covered], [[], null, []]);
  wallOf(file, 'South wall').Description = 'Render';
  file.save({ who: 'Ann' });
  wallOf(file, 'South wall').Description = 'Brick';
  file.putAside('Try');
  const [version, ...more] = file.versions;
  assert.deepEqual([version.layer, version.settles, version.drafts, more], [null, false, [], []]);
  assert.deepEqual(file.drafts.map(({ layer, drafts }) => [layer, drafts]), [[null, []]]);
  file.destroy();
});

describe('three people with a layer each', () => {
  let shared, ann, ben, cleo;
  const layers = {};
  const everybody = () => [ann, ben, cleo];
  /** Syncs a copy, and gives what that did. What is in the file is what it says. */
  const sync = async (file, options) => {
    const done = await file.sync(shared, options);
    assert.deepEqual(done.conflicts, []);
    shared = join(shared, done.append);
    const copy = await ifcdata.open(join(shared, done.own));
    assert.equal(copy.toString(), file.toString());
    for (const what of ['layers', 'covered', 'drafts', 'versions']) assert.deepEqual(copy[what], file[what], what);
    copy.destroy();
    return done;
  };
  /** Syncs until all copies are the same. */
  const together = async () => {
    for (const file of [...everybody(), ...everybody()]) await sync(file);
    for (const what of ['layers', 'covered']) for (const file of [ben, cleo]) assert.deepEqual(file[what], ann[what], what);
    for (const file of [ben, cleo]) assert.equal(file.toString(), ann.toString());
  };

  before(async () => {
    shared = house;
    [ann, ben, cleo] = [await ifcdata.open(house), await ifcdata.open(house), await ifcdata.open(house)];
  });
  after(() => { for (const file of everybody()) file.destroy(); });

  it('each person says something in a layer, and all have all of it', async () => {
    layers.ann = ann.addLayer('Architecture', { owner: 'Ann', who: 'Ann' });
    assert.match(layers.ann, /^[0-9a-f]{32}$/);
    assert.equal(ann.layer, null);
    ann.layer = 'Architecture';
    assert.deepEqual(ann.layer, { name: layers.ann, title: 'Architecture', owner: 'Ann', on: true, text: '' });
    wallOf(ann, 'South wall').ObjectType = 'White render';
    await sync(ann, { who: 'Ann' });

    await sync(ben);
    layers.ben = ben.addLayer('Structure', { owner: 'Ben', text: 'any program', who: 'Ben' });
    ben.layer = layers.ben;
    property(wallOf(ben, 'Inner wall'), 'LoadBearing').NominalValue = ben.create('IfcBoolean', [true]);
    await sync(ben, { who: 'Ben' });

    await sync(cleo);
    layers.cleo = cleo.addLayer('Fire', { owner: 'Cleo', who: 'Cleo' });
    cleo.layer = cleo.layers.at(-1);
    property(wallOf(cleo, 'East wall'), 'FireRating').NominalValue = cleo.create('IfcLabel', ['REI 90']);
    const storey = named(cleo, 'IfcBuildingStorey', 'Attic');
    const [contained] = storey.ContainsElements;
    cleo.beginTransaction('Add a smoke detector', [storey]);
    contained.RelatedElements = [...contained.RelatedElements, cleo.create('IfcSensor', { GlobalId: '1'.repeat(22), Name: 'Smoke detector' })];
    cleo.endTransaction();
    await sync(cleo, { who: 'Cleo' });

    await together();
    assert.deepEqual(ann.layers, [
      { name: layers.ann, title: 'Architecture', owner: 'Ann', on: true, text: '' },
      { name: layers.ben, title: 'Structure', owner: 'Ben', on: true, text: 'any program' },
      { name: layers.cleo, title: 'Fire', owner: 'Cleo', on: true, text: '' },
    ]);
    for (const file of everybody()) {
      assert.equal(wallOf(file, 'South wall').ObjectType, 'White render');
      assert.equal(property(wallOf(file, 'Inner wall'), 'LoadBearing').NominalValue.wrappedValue, true);
      assert.equal(rating(wallOf(file, 'East wall')), 'REI 90');
      assert.equal(named(file, 'IfcSensor', 'Smoke detector').ContainedInStructure[0].RelatingStructure.Name, 'Attic');
      assert.deepEqual(file.covered, []);
    }
    // each save that says something is of one layer
    assert.deepEqual(ann.versions.filter(one => !one.settles && one.actions.length).map(one => [one.who, one.layer]), [['Ann', layers.ann], ['Ben', layers.ben], ['Cleo', layers.cleo]]);
  });

  it('the stronger layer counts, nobody is asked, and what is covered is there to see', async () => {
    const id = wallOf(ann, 'South wall').id();
    wallOf(ben, 'South wall').Description = 'Concrete, 240 mm';
    await sync(ben);
    // she did not see that yet
    wallOf(ann, 'South wall').Description = 'Brick, 300 mm';
    const when = new Date(Date.now() + 1000);
    const { conflicts, covered } = await sync(ann, { when });
    assert.deepEqual([conflicts, covered], [[], [id]]);
    await together();
    for (const file of everybody()) {
      assert.equal(wallOf(file, 'South wall').Description, 'Concrete, 240 mm');
      assert.deepEqual(file.covered, [{
        layer: layers.ann, id, type: 'IfcWall', attribute: 'Description', member: null, why: 'covered', by: layers.ben, newer: true, value: 'Brick, 300 mm', shown: 'Concrete, 240 mm', who: 'Ann', when,
      }]);
    }
    // her save has what she said, and the one after it what counts
    const [hers, settled] = ann.versions.slice(-2);
    assert.deepEqual([hers.layer, hers.settles, settled.settles], [layers.ann, false, true]);
    const seen = [hers, settled].map(one => ann.at(one));
    assert.deepEqual(seen.map(one => wallOf(one, 'South wall').Description), ['Brick, 300 mm', 'Concrete, 240 mm']);
    for (const one of seen) one.destroy();

    // when Ben says something about it again, he saw what she said
    wallOf(ben, 'South wall').Description = 'Concrete, 200 mm';
    await sync(ben);
    await together();
    assert.deepEqual(ann.covered.map(one => [one.newer, one.value, one.shown]), [[false, 'Brick, 300 mm', 'Concrete, 200 mm']]);
  });

  it('two properties of one set are two things, and one property is one', async () => {
    const [hers, his] = [wallOf(ann, 'North wall'), wallOf(ben, 'North wall')];
    property(hers, 'IsExternal').NominalValue = ann.create('IfcBoolean', [false]);
    property(his, 'LoadBearing').NominalValue = ben.create('IfcBoolean', [false]);
    await together();
    assert.deepEqual(['IsExternal', 'LoadBearing'].map(name => property(his, name).NominalValue.wrappedValue), [false, false]);
    assert.equal(ann.covered.length, 1);
    property(his, 'FireRating').NominalValue = ben.create('IfcLabel', ['REI 120']);
    property(wallOf(cleo, 'North wall'), 'FireRating').NominalValue = cleo.create('IfcLabel', ['REI 30']);
    await together();
    assert.equal(rating(hers), 'REI 30');
    const [set] = hers.IsDefinedBy.map(one => one.RelatingPropertyDefinition);
    const covered = about(ann.covered.find(one => one.id === set.id()));
    assert.deepEqual(covered, {
      layer: layers.ben, id: set.id(), attribute: 'HasProperties', member: property(hers, 'FireRating').id(), why: 'covered', by: layers.cleo, newer: true,
      value: { NominalValue: { type: 'IfcLabel', value: 'REI 120' } }, shown: { NominalValue: { type: 'IfcLabel', value: 'REI 30' } }, who: 'Ben',
    });
  });

  it('a thing is in one storey, and the stronger layer says which', async () => {
    const move = (file, name) => {
      const canopy = named(file, 'IfcSlab', 'Canopy');
      const [from] = canopy.ContainedInStructure;
      from.RelatedElements = from.RelatedElements.filter(one => one !== canopy);
      const [to] = file.byType('IfcSpatialElement').find(one => one.Name === name).ContainsElements;
      to.RelatedElements = [...to.RelatedElements, canopy];
      return canopy;
    };
    const canopy = move(ann, 'Attic');
    move(ben, 'Garden');
    await together();
    assert.deepEqual(canopy.ContainedInStructure.map(one => one.RelatingStructure.Name), ['Garden']);
    const place = one => one.id === canopy.id() && one.attribute === 'ContainedInStructure';
    const [covered, ...more] = ann.covered.filter(one => one.id === canopy.id());
    assert.deepEqual([about(covered), more], [{
      layer: layers.ann, id: canopy.id(), attribute: 'ContainedInStructure', member: null, why: 'covered', by: layers.ben, newer: true,
      value: { id: named(ann, 'IfcBuildingStorey', 'Attic').id(), type: 'IfcBuildingStorey' }, shown: { id: named(ann, 'IfcSite', 'Garden').id(), type: 'IfcSite' }, who: 'Ann',
    }, []]);
    assert.deepEqual(['Architecture', 'Structure', 'Fire'].map(layer => ann.says(layer).filter(place).length), [1, 1, 0]);
  });

  it('a layer says that what is there is right, and then it stays', async () => {
    const wall = wallOf(cleo, 'South wall');
    const what = ratingOf(wall);
    const says = () => cleo.says('Fire').filter(one => one.id === what[0].id());
    // programs write back what they read, so that says nothing
    property(wall, 'FireRating').NominalValue = cleo.create('IfcLabel', ['REI 60']);
    cleo.save();
    assert.deepEqual(says(), []);
    cleo.confirm(...what);
    assert.ok(cleo.save({ who: 'Cleo' }).length > 0);
    assert.deepEqual(says().map(one => [one.attribute, one.member, one.who]), [['HasProperties', what[2].member.id(), 'Cleo']]);
    property(wallOf(ann, 'South wall'), 'FireRating').NominalValue = ann.create('IfcLabel', ['REI 30']);
    await together();
    assert.equal(rating(wall), 'REI 60');
    assert.ok(ann.covered.some(one => one.id === what[0].id() && one.value.NominalValue.value === 'REI 30' && one.shown.NominalValue.value === 'REI 60'));
  });

  it('two people in the same layer are asked, as without layers', async () => {
    await together();
    ann.layer = 'Structure';
    wallOf(ann, 'West wall').Description = 'of Ann';
    wallOf(ben, 'West wall').Description = 'of Ben';
    await sync(ann);
    assert.deepEqual((await ben.sync(shared)).conflicts.map(one => [one.id, one.why, one.attribute, one.who]), [[wallOf(ben, 'West wall').id(), 'same', 'Description', 'Ann']]);
    await sync(ben, { rest: 'theirs' });
    ann.layer = 'Architecture';
    await together();
    assert.equal(wallOf(cleo, 'West wall').Description, 'of Ann');
  });

  it('a layer goes off and on again, and the model is the same as before', async () => {
    const all = cleo.toString();
    const detector = named(cleo, 'IfcSensor', 'Smoke detector');
    const id = detector.id();
    cleo.changeLayer('Fire', { on: false });
    assert.deepEqual(cleo.layers.map(one => one.on), [true, true, false]);
    assert.equal(rating(wallOf(cleo, 'East wall')), 'REI 30');
    assert.equal(rating(wallOf(cleo, 'North wall')), 'REI 120');
    assert.equal(cleo.countOf('IfcSensor'), 0);
    assert.throws(() => cleo.byId(id), new RegExp(`#${id}`));
    cleo.save();
    cleo.changeLayer('Fire', { on: true });
    assert.equal(cleo.toString(), all);
    assert.equal(cleo.byId(id), detector);
    await together();
    assert.equal(ann.toString(), all);
  });

  it('nothing goes into another layer by itself when somebody switches the current one off', async () => {
    ann.changeLayer('Fire', { on: false });
    await sync(ann);
    await sync(cleo);
    assert.deepEqual([cleo.layer.title, cleo.layer.on], ['Fire', false]);
    const wall = wallOf(cleo, 'West wall');
    wall.Tag = 'W-0';
    assert.throws(() => cleo.save(), /Fire/);
    await assert.rejects(cleo.sync(shared), /Fire/);
    assert.equal(wall.Tag, 'W-0');
    // a draft is not in the model, so that works
    cleo.putAside('Later');
    assert.deepEqual([wall.Tag, cleo.drafts[0].layer], [null, layers.cleo]);
    cleo.drop('Later');
    // she switches it on again
    wall.Tag = 'W-1';
    cleo.changeLayer('Fire', { on: true });
    assert.equal(wall.Tag, 'W-1');
    assert.ok(cleo.says('Fire').some(one => one.id === wall.id() && one.attribute === 'Tag'));
    cleo.forget('Fire', wall, 'Tag');
    // or she says that it is of another one
    cleo.changeLayer('Fire', { on: false });
    wall.Tag = 'W-2';
    cleo.layer = 'Structure';
    cleo.save();
    assert.ok(cleo.says('Structure').some(one => one.id === wall.id() && one.attribute === 'Tag'));
    cleo.forget('Structure', wall, 'Tag');
    assert.equal(wall.Tag, null);
    cleo.changeLayer('Fire', { on: true });
    cleo.layer = 'Fire';
    await together();
  });

  it('the order of the layers says who counts', async () => {
    const all = ann.toString();
    const before = ann.covered.map(about);
    ann.changeLayer('Architecture', { above: 'Structure' });
    assert.deepEqual(titles(ann), ['Structure', 'Architecture', 'Fire']);
    assert.equal(wallOf(ann, 'South wall').Description, 'Brick, 300 mm');
    assert.deepEqual(ann.covered.filter(one => one.attribute === 'Description').map(one => [one.layer, one.by, one.value]), [[layers.ben, layers.ann, 'Concrete, 200 mm']]);
    ann.save();
    // "" is directly above the base
    ann.changeLayer(layers.ann, { above: '' });
    assert.deepEqual(titles(ann), ['Architecture', 'Structure', 'Fire']);
    assert.equal(ann.toString(), all);
    assert.deepEqual(ann.covered.map(about), before);
    ann.changeLayer('Fire', { title: 'Fire safety', owner: 'Cleo and Dan', text: 'x' });
    assert.deepEqual(ann.layers.at(-1), { name: layers.cleo, title: 'Fire safety', owner: 'Cleo and Dan', on: true, text: 'x' });
    ann.changeLayer(layers.cleo, { title: 'Fire' });
    ann.layer = 'Architecture';
    await together();
  });

  it('shows the model with only some of the layers', async () => {
    const [all, base, fire] = [ann.look(ann.layers), ann.look([]), ann.look(['Fire'])];
    assert.equal(all.toString(), ann.toString());
    const first = await ifcdata.open(house);
    assert.equal(base.toString(), first.toString());
    first.destroy();
    assert.equal(rating(wallOf(fire, 'East wall')), 'REI 90');
    assert.deepEqual([wallOf(fire, 'South wall').Description, wallOf(fire, 'South wall').ObjectType], [null, null]);
    assert.deepEqual(fire.layers.map(one => [one.title, one.on]), [['Architecture', false], ['Structure', false], ['Fire', true]]);
    wallOf(fire, 'South wall').Name = 'It';
    assert.throws(() => fire.save(), Error);
    for (const one of [all, base, fire]) one.destroy();
    assert.equal(wallOf(ann, 'South wall').Description, 'Concrete, 200 mm');
  });

  it('lists all that a layer says', () => {
    const said = ann.says('Fire');
    const [east, north] = ['East wall', 'North wall'].map(name => wallOf(ann, name));
    for (const wall of [east, north]) {
      const set = wall.IsDefinedBy[0].RelatingPropertyDefinition;
      const [one, ...more] = said.filter(({ id }) => id === set.id());
      assert.deepEqual([one.type, one.attribute, one.member, one.who, more], ['IfcPropertySet', 'HasProperties', property(wall, 'FireRating').id(), 'Cleo', []]);
      const version = ann.versions.find(({ name }) => name === one.version);
      assert.deepEqual([version.who, version.layer, version.when], ['Cleo', layers.cleo, one.when]);
    }
    const detector = named(ann, 'IfcSensor', 'Smoke detector');
    for (const attribute of [null, 'ContainedInStructure']) assert.ok(said.some(one => one.id === detector.id() && one.attribute === attribute), attribute);
    assert.ok(!said.some(one => one.id === wallOf(ann, 'South wall').id()));
  });

  it('a layer forgets what it said, and what a weaker one says counts', async () => {
    const wall = wallOf(ben, 'South wall');
    ben.forget('Structure', wall, 'Description', { who: 'Ben' });
    assert.equal(wall.Description, 'Brick, 300 mm');
    assert.ok(!ben.says('Structure').some(one => one.id === wall.id()));
    await together();
    assert.ok(!ann.covered.some(one => one.id === wall.id()));
    // one property of a set
    const north = wallOf(cleo, 'North wall');
    cleo.forget('Fire', ...ratingOf(north));
    assert.deepEqual([rating(north), rating(wallOf(cleo, 'East wall'))], ['REI 120', 'REI 90']);
    // what the layer made has all that it has from it
    const detector = named(cleo, 'IfcSensor', 'Smoke detector');
    assert.throws(() => cleo.forget('Fire', detector, 'Name'), Error);
    // all that it says about a thing
    const inner = wallOf(ben, 'Inner wall').IsDefinedBy[0].RelatingPropertyDefinition;
    ben.forget(layers.ben, inner.id());
    assert.equal(property(wallOf(ben, 'Inner wall'), 'LoadBearing').NominalValue.wrappedValue, false);
    await together();
  });

  it('an older version has the layers of then', async () => {
    const [then, stack, covered] = [ann.toString(), ann.layers, ann.covered];
    ann.nameVersion('Tender');
    ann.changeLayer('Structure', { on: false });
    ann.changeLayer('Fire', { above: '' });
    ann.layer = 'Architecture';
    wallOf(ann, 'South wall').Description = 'Wood';
    await sync(ann);
    assert.deepEqual(ann.layers.map(one => [one.title, one.on]), [['Fire', true], ['Architecture', true], ['Structure', false]]);
    const version = ann.versions.find(one => one.titles.includes('Tender'));
    const seen = [ann.at('Tender'), await ifcdata.open(shared.subarray(0, version.size))];
    for (const one of seen) {
      assert.equal(one.toString(), then);
      assert.deepEqual([one.layers, one.covered], [stack, covered]);
      one.destroy();
    }
    ann.changeLayer('Structure', { on: true });
    // only what this layer says goes back
    ann.layer = 'Structure';
    wallOf(ann, 'Inner wall').Description = 'Steel';
    ann.save();
    ann.layer = 'Architecture';
    ann.goBackTo('Tender', { layer: true, who: 'Ann' });
    assert.deepEqual(['South wall', 'Inner wall'].map(name => wallOf(ann, name).Description), ['Brick, 300 mm', 'Steel']);
    assert.deepEqual(titles(ann), ['Fire', 'Architecture', 'Structure']);
    // and now all of it, with the layers
    ann.goBackTo(version, { who: 'Ann' });
    assert.equal(ann.toString(), then);
    assert.deepEqual([ann.layers, ann.covered.map(about)], [stack, covered.map(about)]);
    await together();
  });

  it('a draft that somebody else takes is still of who made it', async () => {
    await together();
    wallOf(ben, 'West wall').Name = 'Party wall';
    const name = ben.putAside('Call it a party wall', { shared: true, who: 'Ben' });
    assert.deepEqual([ben.drafts[0].layer, ben.drafts[0].drafts], [layers.ben, []]);
    await together();

    // what is new here is of another layer
    wallOf(ann, 'East wall').Description = 'of the architect';
    assert.throws(() => ann.take('Call it a party wall'), Error);
    assert.equal(ann.layer.title, 'Architecture');
    ann.save({ who: 'Ann' });
    ann.changeLayer('Structure', { on: false });
    assert.throws(() => ann.take('Call it a party wall'), /Structure/);
    ann.changeLayer('Structure', { on: true });
    assert.deepEqual(ann.take('Call it a party wall').conflicts, []);
    assert.equal(ann.layer.title, 'Structure');
    // she goes on with it, and first puts it aside too
    const wall = wallOf(ann, 'Party wall');
    wall.Tag = 'W-1';
    ann.putAside('With a tag', { who: 'Ann' });
    const [draft] = ann.drafts.filter(one => one.title === 'With a tag');
    assert.deepEqual([draft.who, draft.layer, draft.actions.length], ['Ann', layers.ben, 2]);
    assert.deepEqual(draft.drafts.map(({ when, ...its }) => its), [{ name, title: 'Call it a party wall', who: 'Ben', actions: [0] }]);
    ann.take(draft);
    const when = new Date(1.8e12);
    ann.save({ who: 'Ann', when });
    const version = ann.versions.findLast(one => !one.settles);
    assert.deepEqual([version.who, version.when, version.layer], ['Ann', when, layers.ben]);
    assert.deepEqual(version.drafts.map(one => [one.title, one.who]), [['Call it a party wall', 'Ben'], ['With a tag', 'Ann']]);
    ann.layer = 'Architecture';
    await together();
    assert.equal(wallOf(cleo, 'Party wall').Tag, 'W-1');
  });

  it('a layer can start off', () => {
    const before = ann.toString();
    const name = ann.addLayer('Later', { owner: 'Ann', on: false, above: 'Architecture' });
    assert.deepEqual(ann.layers.map(one => [one.title, one.on]), [['Architecture', true], ['Later', false], ['Structure', true], ['Fire', true]]);
    assert.throws(() => { ann.layer = name; }, /Later/);
    ann.dropLayer(name);
    assert.equal(ann.toString(), before);
  });

  it('says what does not work', async () => {
    const nothing = /Nothing/;
    for (const wrong of [
      () => { ann.layer = 'Nothing'; }, () => ann.changeLayer('Nothing', { on: false }), () => ann.dropLayer('Nothing'), () => ann.says('Nothing'), () => ann.look(['Fire', 'Nothing']),
      () => ann.forget('Nothing', wallOf(ann, 'South wall')), () => ann.addLayer('More', { above: 'Nothing' }),
    ]) assert.throws(wrong, nothing);
    assert.deepEqual([titles(ann), ann.layer.title], [['Architecture', 'Structure', 'Fire'], 'Architecture']);
    const other = ann.addLayer('Fire');
    assert.throws(() => ann.changeLayer('Fire', { on: false }), /two layers 'Fire'/);
    ann.dropLayer(other);
    // the changes that are new are of the current layer, so it stays that until they are saved
    wallOf(ann, 'South wall').Tag = 'new';
    assert.throws(() => { ann.layer = 'Fire'; }, Error);
    ann.save();
    ann.layer = null;
    assert.equal(ann.layer, null);
    ann.changeLayer('Fire', { on: false });
    assert.throws(() => { ann.layer = 'Fire'; }, Error);
    ann.changeLayer('Fire', { on: true });
  });

  it('a layer that is taken out is only in the versions from before', async () => {
    ann.save();
    ann.layer = 'Fire';
    const before = ann.versions.length;
    ann.dropLayer('Fire', { who: 'Ann' });
    // null is the base, and it is not that by itself
    assert.deepEqual(ann.layer, { name: layers.cleo, title: '', owner: '', on: false, text: '' });
    ann.layer = null;
    assert.deepEqual([titles(ann), ann.countOf('IfcSensor'), rating(wallOf(ann, 'East wall'))], [['Architecture', 'Structure'], 0, 'REI 30']);
    await sync(ann);
    const version = ann.at(ann.versions[before - 1]);
    assert.deepEqual([titles(version), version.countOf('IfcSensor')], [['Architecture', 'Structure', 'Fire'], 1]);
    version.destroy();
    await sync(ben);
    assert.deepEqual([titles(ben), ben.toString()], [titles(ann), ann.toString()]);
  });

  it('answers no more when the file is closed', async () => {
    const file = await ifcdata.open(house);
    file.destroy();
    for (const ask of [() => file.layers, () => file.layer, () => { file.layer = null; }, () => file.covered, () => file.says('Fire'), () => file.look([]), () => file.addLayer('It')]) assert.throws(ask, /This file is closed/);
  });
});
