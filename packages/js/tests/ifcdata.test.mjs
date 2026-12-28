// This file was generated with the assistance of an AI coding tool.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { gzipSync } from 'node:zlib';
import { EntityInstance, File, init, schemaByName } from '@aeco-dev/ifcopenshell';
import { addPset, editPset } from '@aeco-dev/ifcopenshell/api/pset';
import * as geom from '@aeco-dev/ifcopenshell/geom';
import { getContainer, getLayers, getMaterials, getPsets, getType, getTypes } from '@aeco-dev/ifcopenshell/util/element';
import { getPlacement } from '@aeco-dev/ifcopenshell/util/placement';
import { isRepresentationOfContext } from '@aeco-dev/ifcopenshell/util/representation';
import { calculateUnitScale } from '@aeco-dev/ifcopenshell/util/unit';
import * as ifcdata from '../dist/index.js';

const IFC = `ISO-10303-21;
HEADER;
FILE_DESCRIPTION(('ViewDefinition [ReferenceView]'),'2;1');
FILE_NAME('house.ifc','2026-12-25T00:00:00',$,('Caf\\X2\\00E9\\X0\\'),'x','y','');
FILE_SCHEMA(('IFC4'));
ENDSEC;
DATA;
/* A comment with a ; and a ' in it */
#1=IFCPROJECT('0000000000000000000001',$,'House',$,$,$,$,(#4),#2);
#2=IFCUNITASSIGNMENT((#3));
#3=IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.);
#4=IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,#5,$);
#5=IFCAXIS2PLACEMENT3D(#6,$,$);
#6=IFCCARTESIANPOINT((0.,-2.5,1E3));
#7=IFCBUILDINGSTOREY('0000000000000000000007',$,'Ground',$,$,$,$,$,.ELEMENT.,0.);
#10=IFCWALL('0000000000000000000010',$,'It''s a wall \\S\\i \\X\\E9 \\X2\\D83CDFE0\\X0\\ \\\\','a
b',$,#20,#21,'T-1',.SOLIDWALL.);
#11=IFCWALLTYPE('0000000000000000000011',$,'Brick',$,$,(#18),$,$,$,.STANDARD.);
#12=IFCRELDEFINESBYTYPE('0000000000000000000012',$,$,$,(#10),#11);
#13=IFCRELCONTAINEDINSPATIALSTRUCTURE('0000000000000000000013',$,$,$,(#10),#7);
#14=IFCPROPERTYSET('0000000000000000000014',$,'Pset_WallCommon',$,(#15,#16,#17));
#15=IFCPROPERTYSINGLEVALUE('IsExternal',$,IFCBOOLEAN(.T.),$);
#16=IFCPROPERTYSINGLEVALUE('ThermalTransmittance',$,IFCTHERMALTRANSMITTANCEMEASURE(0.24),$);
#17=IFCPROPERTYENUMERATEDVALUE('Status',$,(IFCLABEL('NEW'),IFCLABEL('EXISTING')),$);
#18=IFCPROPERTYSET('0000000000000000000018',$,'Pset_WallCommon',$,(#19));
#19=IFCPROPERTYSINGLEVALUE('Combustible',$,IFCLOGICAL(.U.),$);
#20=IFCLOCALPLACEMENT($,#5);
#21=IFCPRODUCTDEFINITIONSHAPE($,$,(#22));
#22=IFCSHAPEREPRESENTATION(#4,'Body','SweptSolid',(#23));
#23=IFCEXTRUDEDAREASOLID(#24,#5,#26,3000.);
#24=IFCRECTANGLEPROFILEDEF(.AREA.,$,$,5000.,200.);
#26=IFCDIRECTION((0.,0.,1.));
#27=IFCRELDEFINESBYPROPERTIES('0000000000000000000027',$,$,$,(#10,#10),#14);
#28=IFCMATERIAL('Clay',$,$);
#29=IFCRELASSOCIATESMATERIAL('0000000000000000000029',$,$,$,(#11),#28);
#30=IFCPRESENTATIONLAYERASSIGNMENT('A-WALL',$,(#22,#23),$);
#31=IFCRELAGGREGATES('0000000000000000000031',$,$,$,#1,(#7));
#32=IFCPERSON('p',$,$,('A','B'),$,$,(),$);
#33=IFCRELASSOCIATESDOCUMENT('0000000000000000000033',$,$,$,(#99),#98);
#34=IFCDOORTYPE('0000000000000000000034',$,'Door',$,$,(#35),$,$,$,.DOOR.,.NOTDEFINED.,$,$);
#35=IFCDOORPANELPROPERTIES('0000000000000000000035',$,'Panel',$,$,.SWINGING.,$,.LEFT.,$);
ENDSEC;
END-ISO-10303-21;
`;
const bytes = new TextEncoder().encode(IFC);

describe('an .ifcdata', () => {
  let packed;
  let file;
  before(async () => {
    packed = await ifcdata.write(bytes);
    file = await ifcdata.open(packed);
  });

  it('has the attributes and the inverse attributes', () => {
    const wall = file.byGuid('0000000000000000000010');
    assert.ok(wall instanceof ifcdata.Entity);
    assert.equal(wall, file.byId(10));
    assert.equal(wall.isA(), 'IfcWall');
    assert.equal(wall.isA('ifcproduct') && !wall.isA('IfcSlab'), true);
    assert.equal(wall.Name, "It's a wall é é 🏠 \\");
    assert.equal(wall.Description, 'a\nb');
    assert.equal(wall.ObjectType, null);
    assert.equal(wall.PredefinedType, 'SOLIDWALL');
    assert.deepEqual(wall.ContainedInStructure.map(one => one.id()), [13]);
    assert.equal(wall.file(), file);
    assert.deepEqual(file.byId(6).Coordinates, [0, -2.5, 1000]);
    assert.equal(file.byId(3).Dimensions, null);
    assert.deepEqual(file.byId(32).PrefixTitles ?? file.byId(32).MiddleNames, ['A', 'B']);
    assert.deepEqual([wall[2], wall.get(2), wall.get('Name'), wall.get('IsTypedBy')], [wall.Name, wall.Name, wall.Name, wall.IsTypedBy]);
    assert.deepEqual(file.byId(28).getInfo(), { id: 28, type: 'IfcMaterial', Name: 'Clay', Description: null, Category: null });
    assert.equal(wall.Nothing, undefined);
    assert.throws(() => wall.get('Nothing'), /IFC4\.IfcWall has no attribute 'Nothing'/);
    assert.throws(() => wall.get(9), /no attribute 9/);
    assert.throws(() => file.byId(999), /#999/);
    assert.throws(() => file.byGuid('x'), /'x'/);
  });

  it('answers ifcopenshell.util', () => {
    const wall = file.byId(10);
    assert.deepEqual(getPsets(wall), { Pset_WallCommon: { id: 14, Combustible: 'UNKNOWN', IsExternal: true, ThermalTransmittance: 0.24, Status: ['NEW', 'EXISTING'] } });
    assert.deepEqual(getPsets(file.byId(34)), { Panel: { id: 35, PanelOperation: 'SWINGING', PanelPosition: 'LEFT' } });
    assert.equal(getType(wall), file.byId(11));
    assert.equal([...getTypes(file.byId(11))][0], wall);
    assert.equal(getContainer(wall), file.byId(7));
    assert.deepEqual(getMaterials(wall).map(one => one.id()), [28]);
    assert.deepEqual(getLayers(file, wall).map(one => one.id()), [30, 30]);
    assert.equal(calculateUnitScale(file), 0.001);
  });

  it('lists by class, with those below it', () => {
    assert.deepEqual(file.byType('IfcRelDefines').map(one => one.id()), [27, 12]);
    assert.deepEqual(file.byTypeExclSubtypes('IfcRelDefines'), []);
    assert.deepEqual(file.byType('IfcSlab'), []);
    assert.equal(file.countOf('IfcRelationship'), file.byType('IfcRelationship').length);
    assert.deepEqual(file.page('IfcRelationship', 1, 3), file.byType('IfcRelationship').slice(1, 3));
    assert.deepEqual(file.page('IfcSlab', 0, 100), []);
    assert.throws(() => file.byType('IfcNothing'), /IFC4 has no class 'IfcNothing'/);
    assert.equal(file.schema(), 'IFC4');
    assert.equal(file.maxId, 35);
    const { name, author, organization } = file.stepHeader.file_name;
    assert.deepEqual({ name, author, organization }, { name: 'house.ifc', author: [], organization: ['Café'] });
  });

  it('goes through what an entity refers to', () => {
    assert.deepEqual(file.byId(30).AssignedItems.map(one => one.id()), [22, 23]);
    assert.deepEqual(file.traverse(file.byId(10), -1).map(one => one.id()), [10, 20, 5, 6, 21, 22, 4, 23, 24, 26]);
    assert.deepEqual(file.traverse(file.byId(10), 1).map(one => one.id()), [10, 20, 21]);
    assert.deepEqual(file.traverse(file.byId(10), 0).map(one => one.id()), [10]);
    assert.deepEqual(file.traverseBreadthFirst(file.byId(10), -1).map(one => one.id()), [10, 20, 21, 5, 22, 6, 4, 23, 24, 26]);
    assert.equal(String(file.byId(22)), "#22=IfcShapeRepresentation(#4,'Body','SweptSolid',(#23))");
    assert.equal(String(file.byId(17)), "#17=IfcPropertyEnumeratedValue('Status',$,(IfcLabel('NEW'),IfcLabel('EXISTING')),$)");
  });

  it('changes, and keeps the changes behind the file', async () => {
    const file = await ifcdata.open(packed);
    const wall = file.byId(10);
    wall.Name = 'Façade';
    wall[4] = 'It';
    const layer = file.byId(30);
    const slab = file.create('IfcSlab', { GlobalId: '0000000000000000000036', Name: 'Floor', ObjectPlacement: wall.ObjectPlacement });
    assert.deepEqual([slab.id(), slab.Name, slab.ObjectPlacement, slab.PredefinedType, file.maxId], [36, 'Floor', file.byId(20), null, 36]);
    file.byId(13).RelatedElements = [...file.byId(13).RelatedElements, slab];
    assert.deepEqual(slab.ContainedInStructure, [file.byId(13)]);
    file.byId(15).NominalValue = file.create('IfcLabel', ['New']);
    assert.equal(file.byId(15).NominalValue.isA(), 'IfcLabel');
    file.remove(file.byId(22));
    assert.deepEqual(layer.AssignedItems, [file.byId(23)]);
    assert.deepEqual(file.byId(21).Representations, []); // it is not optional
    assert.throws(() => file.byId(22), /#22/);
    file.stepHeader.file_name.name = 'changed.ifc';

    file.beginTransaction();
    wall.Name = 'Not this';
    const no = file.create('IfcWall');
    file.remove(slab);
    file.discardTransaction();
    assert.deepEqual([wall.Name, file.byType('IfcWall'), slab.Name], ['Façade', [wall], 'Floor']);
    assert.throws(() => no.Name);

    assert.throws(() => { wall.Name = 5; }, /IFC4\.IfcWall\.Name cannot be 5/);
    assert.throws(() => { wall.PredefinedType = 'WALL'; }, /IFC4\.IfcWall\.PredefinedType cannot be "WALL"/);
    assert.throws(() => { wall.Nothing = 1; }, /not extensible/);
    assert.throws(() => { wall.IsTypedBy = []; }, /inverse/);
    assert.throws(() => { file.byId(6).Coordinates = [NaN]; }, /NaN/);
    assert.throws(() => file.create('IfcNothing'), /IFC4 has no class 'IfcNothing'/);
    assert.throws(() => file.create('IfcWall', { Nothing: 1 }), /Nothing/);
    assert.throws(() => file.create('IfcWall', {}, 10), /10/);

    const end = file.save();
    assert.ok(end.length < packed.length);
    const again = await ifcdata.open(new Uint8Array([...packed, ...end]));
    const ifc = await ifcdata.open(await ifcdata.write(file.toIfc()));
    for (const one of [again, ifc, file]) {
      assert.deepEqual([one.byId(10).Name, one.byId(10).ObjectType, one.byGuid('0000000000000000000036').Name], ['Façade', 'It', 'Floor']);
      assert.equal(one.stepHeader.file_name.name, 'changed.ifc');
      assert.deepEqual(one.ids, file.ids);
      for (const id of file.ids) assert.equal(String(one.byId(id)), String(file.byId(id)));
      one.destroy();
    }
  });

  it('says what each save did, and opens each version', async () => {
    const file = await ifcdata.open(packed);
    const texts = one => one.ids.map(id => String(one.byId(id)));
    const [wall, storey] = [file.byId(10), file.byId(13)];
    const before = texts(file);
    const when = new Date(Date.UTC(2020, 1, 29, 12, 30));
    let bytes = packed;
    const save = said => { bytes = new Uint8Array([...bytes, ...file.save(said)]); };
    const name = wall.Name;
    wall.Name = 'Not this';
    wall.Name = name;
    assert.equal(file.save().length, 0);

    file.beginTransaction('Take "the wall" away', [wall]);
    file.remove(wall);
    assert.throws(() => file.save(), /transaction/);
    file.endTransaction();
    assert.deepEqual(storey.RelatedElements, []);
    save({ who: 'Zoé', when });
    const gone = texts(file);
    assert.equal(file.restore(10), wall);
    assert.throws(() => file.restore(10), /#10/);
    assert.throws(() => file.restore(4000), /#4000/);
    assert.deepEqual(texts(file), before);
    file.beginTransaction();
    const slab = file.create('IfcSlab');
    storey.RelatedElements = [...storey.RelatedElements, slab];
    file.endTransaction('Add a slab', [slab]);
    // this one does not get into the file, and is in the next one
    file.save();
    file.unsave();
    assert.throws(() => file.unsave(), /no save/);
    save();

    const [first, second, ...more] = file.versions;
    assert.deepEqual(more, []);
    assert.deepEqual([first.who, first.when, first.actions], ['Zoé', when, [{ what: 'Take "the wall" away', about: [10], edits: 1 }]]);
    assert.ok(second.who === 'Zoé' && second.when > when && /^[0-9a-f]{64}$/.test(second.name) && second.size === bytes.length);
    assert.deepEqual(second.actions, [{ what: '', about: [], edits: 1 }, { what: 'Add a slab', about: [slab.id()], edits: 2 }]);
    for (const [size, expected, count] of [[packed.length, before, 0], [first.size, gone, 1], [second.size, texts(file), 2]]) {
      const version = await ifcdata.open(bytes.subarray(0, size));
      assert.deepEqual(texts(version), expected);
      assert.deepEqual(version.versions, [first, second].slice(0, count));
      if (count === 1) assert.equal(version.restore(10).ContainedInStructure[0].id(), 13);
      version.destroy();
    }
    file.destroy();
  });

  describe('with two people', () => {
    let shared, ann, bob;
    const join = (...parts) => new Uint8Array(Buffer.concat(parts));
    /** Syncs until all is there, and gives what the first sync did. */
    const sync = async (file, options) => {
      const done = await file.sync(shared, options);
      assert.deepEqual(done.conflicts, []);
      shared = join(shared, done.append);
      const copy = await ifcdata.open(join(shared, done.own));
      assert.equal(copy.toString(), file.toString());
      assert.deepEqual(copy.drafts, file.drafts);
      copy.destroy();
      return done;
    };
    before(async () => {
      shared = packed;
      [ann, bob] = [await ifcdata.open(packed), await ifcdata.open(packed)];
    });
    after(() => { for (const file of [ann, bob]) file.destroy(); });

    it('brings what both did together, and an entity stays the same one', async () => {
      const [hers, his] = [ann.byId(10), bob.byId(10)];
      hers.Name = 'of Ann';
      const first = ann.create('IfcSlab', { GlobalId: '1'.repeat(22) });
      ann.byId(13).RelatedElements = [...ann.byId(13).RelatedElements, first];
      assert.deepEqual([(await sync(ann, { who: 'Ann' })).sent, first.id()], [1, 36]);
      his.Description = 'of Bob';
      const second = bob.create('IfcSlab', { GlobalId: '2'.repeat(22) });
      bob.byId(13).RelatedElements = [...bob.byId(13).RelatedElements, second];
      assert.equal(second.id(), 36);
      const { received, sent, moved, changed } = await sync(bob, { who: 'Bob' });
      assert.deepEqual([received, sent, [...moved], changed], [1, 1, [[36, 37]], [10, 13, 36]]);
      assert.deepEqual([second.id(), second.GlobalId, his.Name, his.Description], [37, '2'.repeat(22), 'of Ann', 'of Bob']);
      assert.equal(bob.byId(37), second);
      assert.deepEqual(bob.byId(13).RelatedElements, [his, bob.byId(36), second]);
      await sync(ann);
      assert.equal(ann.toString(), bob.toString());
      assert.deepEqual(ann.versions.map(one => one.who), ['Ann', 'Bob']);
    });

    it('asks about what both changed, and only about that', async () => {
      const [hers, his] = [ann.byId(10), bob.byId(10)];
      ann.beginTransaction('Call it one');
      hers.Name = 'one';
      ann.endTransaction();
      ann.byId(7).Name = 'First';
      await sync(ann, { when: new Date(1.8e12) });
      bob.beginTransaction('Call it two');
      his.Name = 'two';
      bob.endTransaction();
      his.Description = 'more';
      const before = bob.toString();
      const { conflicts, append } = await bob.sync(shared);
      assert.deepEqual(conflicts, [{ id: 10, why: 'same', attribute: 'Name', mine: 'Call it two', theirs: 'Call it one', who: 'Ann', when: new Date(1.8e12) }]);
      assert.deepEqual([append.length, bob.toString()], [0, before]);
      await sync(bob, { keep: { 10: 'theirs' } });
      assert.deepEqual([his.Name, his.Description, bob.byId(7).Name], ['one', 'more', 'First']);
      // what is gone comes back with what it was in
      ann.remove(ann.byId(36));
      await sync(ann, { rest: 'mine' });
      bob.byId(36).Name = 'still here';
      assert.deepEqual((await bob.sync(shared)).conflicts.map(one => [one.id, one.why, one.attribute]), [[36, 'gone', null]]);
      await sync(bob, { rest: 'mine' });
      await sync(ann);
      assert.deepEqual([ann.byId(36).Name, ann.byId(36).ContainedInStructure[0]?.id()], ['still here', 13]);
      assert.equal(ann.toString(), bob.toString());
    });

    it('asks about two properties with one name, and about one new thing in two storeys', async () => {
      const rating = file => file.byId(14).HasProperties.filter(one => one.Name === 'FireRating').map(one => one.NominalValue.wrappedValue);
      const second = ann.create('IfcBuildingStorey', { GlobalId: '5'.repeat(22), Name: 'Second' });
      ann.create('IfcRelAggregates', { GlobalId: '6'.repeat(22), RelatingObject: ann.byId(1), RelatedObjects: [second] });
      await sync(ann);
      await sync(bob);
      for (const [file, value, storey] of [[ann, 'REI 60', 7], [bob, 'REI 90', second.id()]]) {
        file.byId(14).HasProperties = [...file.byId(14).HasProperties, file.create('IfcPropertySingleValue', { Name: 'FireRating', NominalValue: file.create('IfcLabel', [value]) })];
        const slab = file.create('IfcSlab', { GlobalId: '7'.repeat(22) });
        file.create('IfcRelContainedInSpatialStructure', { GlobalId: (file === ann ? '8' : '9').repeat(22), RelatedElements: [slab], RelatingStructure: file.byId(storey) });
      }
      await sync(ann);
      const { conflicts } = await bob.sync(shared);
      assert.deepEqual(conflicts.map(one => [one.why, one.attribute]).sort(), [['same', 'HasProperties'], ['same', 'IfcRelContainedInSpatialStructure']]);
      const [set, slab] = ['HasProperties', 'IfcRelContainedInSpatialStructure'].map(name => conflicts.find(one => one.attribute === name).id);
      assert.equal(set, 14);
      await sync(bob, { keep: { [set]: 'mine', [slab]: 'theirs' } });
      await sync(ann);
      for (const file of [ann, bob]) {
        const some = file.byType('IfcSlab').filter(one => one.GlobalId === '7'.repeat(22));
        assert.deepEqual([rating(file), some.map(one => one.ContainedInStructure.map(by => by.RelatingStructure.id()))], [['REI 90'], [[7]]]);
      }
      // who only takes the property away is asked too if somebody gave it another value
      ann.byId(14).HasProperties.find(one => one.Name === 'FireRating').NominalValue = ann.create('IfcLabel', ['REI 120']);
      await sync(ann);
      bob.remove(bob.byId(14).HasProperties.find(one => one.Name === 'FireRating'));
      assert.deepEqual((await bob.sync(shared)).conflicts.map(one => [one.id, one.why, one.attribute]), [[14, 'same', 'HasProperties']]);
      await sync(bob, { rest: 'theirs' });
      await sync(ann);
      assert.deepEqual([rating(ann), rating(bob)], [['REI 120'], ['REI 120']]);
      assert.equal(ann.toString(), bob.toString());
    });

    it('does nothing with what somebody else was faster with, and sends it again', async () => {
      ann.byId(10).Tag = 'A';
      bob.byId(7).Description = 'B';
      const [one, other] = [await ann.sync(shared), await bob.sync(shared)];
      shared = join(shared, one.append, other.append);
      const seen = await ifcdata.open(shared);
      assert.deepEqual([seen.byId(10).Tag, seen.byId(7).Description], ['A', null]);
      seen.destroy();
      assert.equal((await sync(bob)).sent, 1);
      await sync(ann);
      assert.deepEqual([ann.byId(7).Description, bob.byId(10).Tag], ['B', 'A']);
      assert.equal((await sync(ann)).append.length, 0);
    });

    it('keeps a draft of its own until it is shared, and somebody else can take it', async () => {
      const before = ann.toString();
      ann.byId(10).Name = 'maybe';
      const name = ann.putAside('Try', { text: '#usda 1.0', who: 'Ann' });
      assert.equal(ann.toString(), before);
      const [draft] = ann.drafts;
      assert.deepEqual([draft.name, draft.title, draft.text, draft.who, draft.shared, draft.version], [name, 'Try', '#usda 1.0', 'Ann', false, ann.versions.at(-1).name]);
      assert.deepEqual(ann.edits(draft)[0].edits, [{ does: 'set', id: 10, type: 'IfcWall', attribute: 'Name', had: 'one', value: 'maybe' }]);
      const there = ann.at(draft);
      assert.equal(there.byId(10).Name, 'maybe');
      there.destroy();
      const { append, own } = await sync(ann);
      assert.ok(append.length === 0 && own.length > 0);
      await sync(bob);
      assert.deepEqual(bob.drafts, []);
      assert.notEqual(ann.changeDraft('Try', { shared: true }), name);
      await sync(ann);
      bob.byId(10).Name = 'else';
      await sync(bob);
      assert.deepEqual(bob.take('Try').conflicts.map(one => [one.id, one.attribute, one.mine]), [[10, 'Name', '']]);
      assert.equal(bob.byId(10).Name, 'else');
      assert.deepEqual(bob.take('Try', { rest: 'mine' }).conflicts, []);
      await sync(bob);
      await sync(ann);
      assert.deepEqual([ann.byId(10).Name, ann.drafts, bob.drafts], ['maybe', [], []]);
    });

    it('asks about a draft what others saved, also if its sync was too late', async () => {
      // what it is made on is not in the shared file yet, so it moves in each of the two syncs
      bob.byId(7).Description = 'before the draft';
      bob.save({ who: 'Bob' });
      bob.byId(10).Name = 'in the draft';
      bob.putAside('Late');
      ann.byId(10).Name = 'of Ann';
      await sync(ann, { who: 'Ann' });
      const late = await bob.sync(shared);
      ann.byId(10).Tag = 'faster';
      await sync(ann);
      shared = join(shared, late.append);
      await sync(bob);
      assert.deepEqual([bob.byId(10).Name, bob.byId(10).Tag, bob.byId(7).Description], ['of Ann', 'faster', 'before the draft']);
      assert.deepEqual(bob.take('Late').conflicts.map(one => [one.id, one.attribute, one.who]), [[10, 'Name', 'Ann']]);
      assert.deepEqual(bob.take('Late', { rest: 'theirs' }).conflicts, []);
      assert.equal(bob.byId(10).Name, 'of Ann');
      await sync(bob);
      await sync(ann);
      assert.equal(ann.toString(), bob.toString());
    });

    it('goes back to a version with a name, and nothing is lost', async () => {
      const text = ann.toString();
      ann.nameVersion('Tender');
      ann.byId(10).Name = 'after';
      ann.remove(ann.byId(37));
      await sync(ann);
      const tender = ann.at('Tender');
      assert.equal(tender.toString(), text);
      tender.destroy();
      ann.goBackTo('Tender');
      assert.equal(ann.toString(), text);
      await sync(ann);
      await sync(bob);
      assert.equal(bob.toString(), text);
      assert.deepEqual(bob.versions.map(one => one.titles).filter(one => one.length), [['Tender']]);
      const start = bob.at('');
      assert.equal(start.toString(), IFC);
      start.destroy();
    });

    it('keeps what a thing needs that stays, and no relation that has only one side', async () => {
      const cut = (file, wall, digit) => file.create('IfcRelVoidsElement', {
        GlobalId: digit.repeat(22), RelatingBuildingElement: wall, RelatedOpeningElement: file.create('IfcOpeningElement', { GlobalId: digit.repeat(21) + '0' }),
      });
      const removeWall = (file, id) => {
        file.beginTransaction('Remove a wall');
        for (const voids of file.byId(id).HasOpenings) { file.remove(voids.RelatedOpeningElement); file.remove(voids); }
        file.remove(file.byId(id));
        file.endTransaction();
      };
      const sides = (file) => file.byType('IfcRelVoidsElement').map(one => [one.RelatingBuildingElement?.id(), one.RelatedOpeningElement?.GlobalId]);
      cut(ann, ann.byId(10), '3');
      await sync(ann);
      await sync(bob);

      ann.byId(10).Description = 'stays';
      await sync(ann);
      removeWall(bob, 10);
      const { conflicts } = await bob.sync(shared);
      assert.deepEqual(conflicts.map(one => [one.id, one.why]), [[10, 'changed']]);
      const { changed } = await sync(bob, { keep: { 10: 'theirs' } });
      assert.ok(changed.includes(10));
      assert.equal(bob.byId(10).Description, 'stays');
      assert.deepEqual(sides(bob), [[10, '3'.repeat(21) + '0']]);

      // a hole in a wall that goes away: also each version has only whole relations
      await sync(ann);
      cut(ann, ann.byId(10), '5');
      await sync(ann);
      removeWall(bob, 10);
      bob.save();
      bob.byId(7).Description = 'later';
      await sync(bob, { rest: 'mine' });
      await sync(ann);
      assert.throws(() => bob.byId(10));
      assert.deepEqual(sides(bob), []);
      for (const version of bob.versions) {
        const then = bob.at(version);
        for (const both of sides(then)) assert.ok(both[0] && both[1], `${version.name}: ${both}`);
        then.destroy();
      }
      assert.equal(ann.toString(), bob.toString());
    });

    it('has in a draft only what is different in the end, or only a text', async () => {
      const project = ann.byId(7), before = project.Name;
      for (const name of ['a', 'b', 'c']) {
        ann.beginTransaction(`Call it ${name}`);
        project.Name = name;
        ann.endTransaction();
      }
      project.Description = 'for a moment';
      project.Description = 'later';
      ann.putAside('Names');
      const edits = (title) => ann.edits(ann.drafts.find(one => one.title === title)).flatMap(one => one.edits);
      assert.deepEqual(edits('Names').map(one => [one.id, one.attribute, one.had, one.value]), [[7, 'Name', before, 'c']]);
      ann.putAside('Notes', { text: '#usda 1.0' });
      assert.deepEqual([ann.drafts.at(-1).title, ann.drafts.at(-1).text, edits('Notes')], ['Notes', '#usda 1.0', []]);
      assert.equal(project.Name, before);
      for (const title of ['Names', 'Notes']) ann.drop(title);
      assert.deepEqual(ann.drafts, []);
    });

    it('knows in a draft what others did under it, and what a sync let go there', async () => {
      const storey = (file, digit, ...walls) => file.create('IfcRelContainedInSpatialStructure', {
        GlobalId: digit.repeat(22), RelatedElements: walls, RelatingStructure: file.create('IfcBuildingStorey', { GlobalId: digit.repeat(21) + '0' }),
      });
      const [low, high] = ['6', '7'].map(digit => ann.create('IfcWall', { GlobalId: digit.repeat(20) + '00' }));
      const [first, second] = [storey(ann, '6', low), storey(ann, '7', high)].map(one => one.id());
      await sync(ann);
      await sync(bob);
      const of = (file, wall) => file.byId(wall.id()).ContainedInStructure.map(one => one.id());

      // the wall has no storey when it is put into another one, but the storey stays
      const gone = bob.byId(first).RelatingStructure;
      bob.remove(bob.byId(first));
      bob.remove(gone);
      bob.save();
      bob.byId(second).RelatedElements = [...bob.byId(second).RelatedElements, bob.byId(low.id())];
      bob.putAside('Move');
      ann.byId(first).RelatingStructure.Name = 'stays';
      await sync(ann);
      await sync(bob, { rest: 'theirs' });
      assert.deepEqual(of(bob, low), [first]);
      assert.deepEqual(bob.take('Move').conflicts, []);
      assert.deepEqual([of(bob, low), of(bob, high)], [[second], [second]]);
      await sync(bob);
      await sync(ann);

      // the draft is made before the hole is known, and it is taken after
      bob.byId(7).Description = 'before the wall goes';
      bob.save();
      bob.byId(second).RelatedElements = [bob.byId(low.id())];
      bob.remove(bob.byId(high.id()));
      bob.putAside('Without');
      ann.create('IfcRelVoidsElement', {
        GlobalId: '8'.repeat(22), RelatingBuildingElement: high, RelatedOpeningElement: ann.create('IfcOpeningElement', { GlobalId: '8'.repeat(21) + '0' }),
      });
      await sync(ann);
      await sync(bob);
      assert.deepEqual(bob.take('Without').conflicts.map(one => [one.id, one.why]), [[high.id(), 'changed']]);
      assert.deepEqual(bob.take('Without', { rest: 'mine' }).conflicts, []);
      assert.deepEqual([bob.byType('IfcRelVoidsElement').length, bob.byId(second).RelatedElements.map(one => one.id())], [0, [low.id()]]);
      await sync(bob);
      await sync(ann);
      assert.equal(ann.toString(), bob.toString());
    });

    it('keeps all that a draft puts into a list, or brings back with it, when a sync moves it', async () => {
      const inside = (file) => file.byId(13).RelatedElements.map(one => one.GlobalId);
      const walls = inside(ann);
      ann.byId(7).Description = 'of Ann';
      ann.save();
      ann.byId(13).RelatedElements = [...ann.byId(13).RelatedElements, ...['B', 'C'].map(digit => ann.create('IfcSlab', { GlobalId: digit.repeat(22) }))];
      ann.putAside('Two more');
      const his = bob.create('IfcSlab', { GlobalId: 'D'.repeat(22) });
      bob.byId(13).RelatedElements = [...bob.byId(13).RelatedElements, his];
      await sync(bob);
      await sync(ann);
      ann.take('Two more');
      assert.deepEqual(inside(ann), [...walls, 'D'.repeat(22), 'B'.repeat(22), 'C'.repeat(22)]);
      await sync(ann);

      // Ann takes the storey's list away and has a draft that brings it back, while Bob puts something into it
      const all = inside(ann);
      ann.remove(ann.byId(13));
      ann.save();
      ann.goBackTo(ann.versions.at(-2));
      ann.putAside('Back again');
      await sync(bob);
      const more = bob.create('IfcSlab', { GlobalId: 'E'.repeat(22) });
      bob.byId(13).RelatedElements = [...bob.byId(13).RelatedElements, more];
      await sync(bob);
      await sync(ann);
      ann.take('Back again');
      assert.deepEqual(inside(ann).toSorted(), [...all, more.GlobalId].toSorted());
      await sync(ann);
      await sync(bob);
      assert.equal(ann.toString(), bob.toString());
    });

    it('lets go in a draft what is made of something that a sync let go', async () => {
      // Bob's wall gets another place, and his draft uses that. Then the place that Ann gave it is the one that stays
      const place = (file, x) => file.create('IfcLocalPlacement', {
        RelativePlacement: file.create('IfcAxis2Placement3D', { Location: file.create('IfcCartesianPoint', [[x, 0, 0]]) }),
      });
      const wall = (file) => file.byType('IfcWall').find(one => one.Name === 'with a hole');
      ann.create('IfcWall', { GlobalId: 'F'.repeat(22), Name: 'with a hole' });
      await sync(ann);
      await sync(bob);
      wall(ann).ObjectPlacement = place(ann, 1);
      await sync(ann);
      wall(bob).ObjectPlacement = place(bob, 2);
      bob.save();
      const hole = bob.create('IfcOpeningElement', { GlobalId: 'F'.repeat(21) + '1', ObjectPlacement: place(bob, 3) });
      hole.ObjectPlacement.PlacementRelTo = wall(bob).ObjectPlacement;
      bob.create('IfcRelVoidsElement', { GlobalId: 'F'.repeat(21) + '0', RelatingBuildingElement: wall(bob), RelatedOpeningElement: hole });
      bob.byId(7).Description = 'of the draft';
      bob.putAside('A hole');
      await sync(bob, { rest: 'theirs' });
      const count = () => ['IfcOpeningElement', 'IfcRelVoidsElement', 'IfcCartesianPoint'].map(type => bob.countOf(type));
      const before = count();
      assert.deepEqual(bob.edits(bob.drafts.at(-1)).flatMap(action => action.edits).map(edit => [edit.does, edit.id, edit.value]), [['set', 7, 'of the draft']]);
      assert.deepEqual(bob.take('A hole').conflicts, []);
      assert.deepEqual([bob.byId(7).Description, ...count()], ['of the draft', ...before]);
      await sync(bob);
      await sync(ann);
      assert.equal(ann.toString(), bob.toString());
    });

    it('keeps things without a GlobalId apart', async () => {
      ann.create('IfcWall', { Name: 'of Ann' });
      await sync(ann);
      bob.create('IfcWall', { Name: 'of Bob' });
      bob.create('IfcWall', { GlobalId: '', Name: 'and one more' });
      await sync(bob);
      ann.create('IfcWall', { GlobalId: '', Name: 'the last' });
      await sync(ann);
      assert.deepEqual(ann.byType('IfcWall').map(one => one.Name).filter(name => /^(of|and|the) /.test(name)).toSorted(), ['and one more', 'of Ann', 'of Bob', 'the last']);
    });

    it('brings a thing back to where it was, also if the storey went away and came back since', async () => {
      const inside = (file) => file.byId(13).RelatedElements.map(one => one.GlobalId);
      const all = inside(ann);
      ann.remove(ann.byId(13).RelatedElements[0]);
      ann.save();
      ann.goBackTo(ann.versions.at(-2));
      ann.putAside('With it');
      ann.byId(7).Name = 'needed';
      bob.beginTransaction('Delete the storey');
      bob.remove(bob.byId(13));
      bob.remove(bob.byId(7));
      bob.endTransaction();
      await sync(bob);
      await sync(ann, { rest: 'mine' });
      assert.deepEqual(inside(ann), all.slice(1));
      assert.deepEqual(ann.take('With it').conflicts, []);
      assert.deepEqual(inside(ann).toSorted(), all.toSorted());
      await sync(ann);
      await sync(bob);
      assert.equal(ann.toString(), bob.toString());
    });

    it('has a thing once if both took the same draft, or brought the same thing', async () => {
      const point = (file, x) => file.create('IfcCartesianPoint', [[x, 0, 0]]);
      const add = (file, digit) => {
        const wall = file.create('IfcWall', { GlobalId: digit.repeat(22), Name: 'new' });
        wall.ObjectPlacement = file.create('IfcLocalPlacement', { RelativePlacement: file.create('IfcAxis2Placement3D', { Location: point(file, 1) }) });
        return wall;
      };
      const count = (file) => ['IfcWall', 'IfcLocalPlacement', 'IfcAxis2Placement3D', 'IfcCartesianPoint'].map(type => file.countOf(type));
      const find = (file, digit) => file.byType('IfcWall').filter(one => one.GlobalId === digit.repeat(22));
      add(ann, '9');
      ann.putAside('Shared', { shared: true });
      await sync(ann);
      await sync(bob);
      const before = count(ann);

      ann.take('Shared');
      const after = count(ann);
      assert.deepEqual(after, before.map(one => one + 1));
      ann.take('Shared');
      assert.deepEqual(count(ann), after);
      find(ann, '9')[0].Description = 'of Ann';
      await sync(ann, { who: 'Ann' });
      bob.take('Shared');
      find(bob, '9')[0].Name = 'of Bob';
      const mine = find(bob, '9')[0];
      await sync(bob, { who: 'Bob' });
      await sync(ann);
      for (const file of [ann, bob]) {
        assert.deepEqual(count(file), after);
        assert.deepEqual(find(file, '9').map(one => [one.Name, one.Description]), [['of Bob', 'of Ann']]);
      }
      assert.equal(find(bob, '9')[0], mine);

      // both gave it another place since: that is something to ask
      const [hers, his] = [add(ann, 'A'), add(bob, 'A')];
      hers.ObjectPlacement.RelativePlacement.Location.Coordinates = [5, 0, 0];
      his.ObjectPlacement.RelativePlacement.Location.Coordinates = [7, 0, 0];
      await sync(ann, { who: 'Ann' });
      assert.deepEqual((await bob.sync(shared)).conflicts.map(one => [one.id, one.why, one.attribute, one.who]), [[his.id(), 'same', 'ObjectPlacement', 'Ann']]);
      await sync(bob, { rest: 'mine' });
      await sync(ann);
      assert.deepEqual(find(ann, 'A').map(one => one.ObjectPlacement.RelativePlacement.Location.Coordinates), [[7, 0, 0]]);
      assert.equal(ann.toString(), bob.toString());
    });

    it('is no copy of another model', async () => {
      const other = await ifcdata.open(await ifcdata.write(new TextEncoder().encode(IFC.replace("'Clay'", "'Sand'"))));
      await assert.rejects(other.sync(shared), /not a copy of the same file/);
      other.destroy();
    });
  });

  it('gives the .ifc back byte by byte, and a change is only where it was made', async () => {
    // no program writes it like this: a comment, spaces, numbers in other forms, another order, what is wrong, and no end
    const lines = [
      "ISO-10303-21;\r\nHEADER; /* by hand */ FILE_SCHEMA (('IFC4'));\r\nENDSEC;\r\nDATA;\r\n",
      "#7 = IFCCARTESIANPOINT( ( 0.0001 , +1.50, 1.E-04, 2.0e3 ) );\r\n#3=IFCWALL('of two with an id the last one counts');\r\n",
      "#3=IFCWALL('0000000000000000000003',#99,'\\X\\E9 \\X2\\00E9\\X0\\',$ /* the wall */ ,$,#007,$,$,$);\r\n",
      '#5=IFCNOTHING(1,,2);\r\n',
      "#4=IFCWALL('0000000000000000000004',$,5,.T.,$,$,$,$,.NO.,'more');\r\n",
      "#6=IFCWALL('not at its e",
    ];
    const file = await ifcdata.open(await ifcdata.write(new TextEncoder().encode(lines.join(''))));
    assert.equal(file.toString(), lines.join(''));
    file.byId(3).Description = 'It';
    file.remove(file.byId(4));
    lines[2] = lines[2].replace('$ /*', "'It' /*");
    lines[4] = '';
    assert.equal(file.toString(), lines.join(''));
    file.destroy();
  });

  it('copies an entity of another file with what it refers to', async () => {
    const other = await ifcdata.open(await ifcdata.write(new TextEncoder().encode(IFC.replace(/DATA;[^]*(?=ENDSEC;)/, 'DATA;'))));
    const wall = other.add(file.byId(10));
    assert.equal(wall.Name, file.byId(10).Name);
    assert.equal(wall.Representation.Representations[0].Items[0].Depth, 3000);
    assert.equal(other.count, 10);
    assert.equal(other.add(file.byId(23)), wall.Representation.Representations[0].Items[0]);
    assert.throws(() => { wall.ObjectPlacement = file.byId(20); }, /another file/);
    other.destroy();
  });

  it('reads only what it is asked for', async () => {
    const some = 20000;
    const large = new TextEncoder().encode(IFC.replace('ENDSEC;\nEND-ISO', Array.from({ length: some }, (_, i) => `#${100 + i}=IFCWALL('wall ${i}',$,'Wall ${i}',$,$,$,$,$,$);`).join('\n') + '\nENDSEC;\nEND-ISO'));
    const parts = [];
    let read = 0;
    const from = bytes => ({ size: bytes.length, read(at, into) { read += into.length; into.set(bytes.subarray(at, at + into.length)); } });
    const size = await ifcdata.write(from(large), part => parts.push(part.slice()));
    const packed = Buffer.concat(parts);
    assert.equal(size, packed.length);
    read = 0;
    const file = await ifcdata.open(from(packed));
    assert.equal(file.byType('IfcWall').length, some + 1);
    assert.ok(read < 1000, `${read} bytes to open it`);
    assert.equal(file.byGuid('wall 12345').Name, 'Wall 12345');
    assert.ok(read < size / 3, `${read} of ${size} bytes`);
    file.destroy();
  });

  it('gives the error of what it reads from, and goes on', async () => {
    let broken = false;
    const file = await ifcdata.open({ size: packed.length, read(at, into) {
      if (broken) throw new Error('the disk is gone');
      into.set(packed.subarray(at, at + into.length));
    } });
    broken = true;
    assert.throws(() => file.byId(10), /the disk is gone/);
    broken = false;
    assert.equal(file.byId(10).Name, "It's a wall é é 🏠 \\");
    file.destroy();
  });

  it('answers no more when it is closed', async () => {
    const closed = await ifcdata.open(packed);
    const wall = closed.byId(10);
    closed.destroy();
    closed.destroy();
    const next = await ifcdata.open(packed);
    for (const ask of [() => wall.Name, () => wall.IsTypedBy, () => closed.byId(10), () => closed.byGuid('0000000000000000000010'), () => closed.ids]) assert.throws(ask, /This file is closed/);
    assert.equal(next.byId(10).Name, file.byId(10).Name);
    next.destroy();
  });

  it('refuses what it cannot read', async () => {
    await assert.rejects(ifcdata.open(bytes), /This is not an \.ifcdata/);
    await assert.rejects(ifcdata.open(packed.subarray(0, packed.length - 9)), /This \.ifcdata is damaged/);
    await assert.rejects(ifcdata.open(packed.with(7, 1)), /another version/);
    await assert.rejects(ifcdata.write(new Uint8Array(10)), /no FILE_SCHEMA/);
    await assert.rejects(ifcdata.write(new TextEncoder().encode(IFC.replace("(('IFC4'))", "(('IFC4X1'))"))), /IFC4X1/);
    await assert.rejects(ifcdata.open(new Blob([packed])), /Do this in a worker/);
    const damaged = await ifcdata.open(packed.with(100, packed[100] ^ 1));
    assert.throws(() => damaged.byId(10).Name, /This \.ifcdata is damaged/);
    damaged.destroy();
  });

  it('finds the schema after a header of any length', async () => {
    const long = await ifcdata.open(await ifcdata.write(new TextEncoder().encode(IFC.replace("FILE_SCHEMA", `/* ${'x'.repeat(200000)} */FILE_SCHEMA`))));
    assert.equal(long.schema(), 'IFC4');
  });

  it('writes a file that ends anywhere', async () => {
    for (let end = IFC.indexOf('#2='); end < bytes.length; end += 41) {
      const some = await ifcdata.open(await ifcdata.write(bytes.subarray(0, end)));
      assert.equal(some.byType('IfcProject').length, 1);
    }
  });
});

describe('an .ifcdata beside IfcOpenShell', () => {
  it('has the same as the .ifc', async () => {
    const runtime = await init();
    await runtime.loadPlugin('schema', 'ifc4');
    const plain = new TextEncoder().encode(IFC.replace('\\X2\\D83CDFE0\\X0\\', '')); // IfcOpenShell does not read a character of two parts
    const truth = File.open(plain);
    const file = await ifcdata.open(await ifcdata.write(plain));
    const said = value => (value instanceof EntityInstance || value instanceof ifcdata.Entity ? value.id() || [value.isA(), said(value.wrappedValue)] : Array.isArray(value) ? value.map(said) : value);
    for (const id of file.ids) {
      const [mine, its] = [file.byId(id), truth.byId(id)];
      assert.equal(mine.isA(true), its.isA(true));
      assert.deepEqual(mine.entries().map(([name, value]) => [name, said(value)]), its.entries().map(([name, value]) => [name, said(value)]));
      assert.deepEqual(mine.inverseAttributes(), its.inverseAttributes());
      for (const name of its.inverseAttributes()) assert.deepEqual(mine.inverse(name).map(one => one.id()).sort(), its.inverse(name).map(one => one.id()).sort());
      if (id !== 4) assert.equal(String(mine), its.toString(false)); // a small number is written in another way
    }
    truth.destroy();
  });

  it('works with its functions that change a file, and with its geometry', async () => {
    const runtime = await init();
    for (const [kind, name] of [['schema', 'ifc4'], ['mapping', 'ifc4'], ['kernel', 'opencascade']]) await runtime.loadPlugin(kind, name);
    const file = await ifcdata.open(await ifcdata.write(bytes));
    const wall = file.byId(10);
    assert.equal(isRepresentationOfContext(file.byId(22), file.byId(4)), false);
    ifcdata.joinIfcOpenShell({ EntityInstance, File, schemaByName });
    ifcdata.joinIfcOpenShell({ EntityInstance, File, schemaByName });
    assert.equal(isRepresentationOfContext(file.byId(22), file.byId(4)), true);
    assert.equal(wall instanceof EntityInstance && !(file instanceof EntityInstance) && file instanceof File, true);

    editPset(file, addPset(file, wall, 'Pset_It'), { properties: { Is: true, Size: 2.5 } });
    const { id, ...properties } = getPsets(wall).Pset_It;
    assert.deepEqual(properties, { Is: true, Size: 2.5 });
    assert.deepEqual([...getPlacement({ placement: wall.ObjectPlacement })].map(row => row[3]), [0, -2.5, 1000, 1]);

    const shapesOf = (from, include) => {
      const shapes = [];
      const iterator = new geom.Iterator(new geom.Settings(), from, { include });
      if (iterator.initialize()) do {
        const shape = iterator.get();
        shapes.push([shape.id(), shape.guid(), [...shape.transformationBuffer()], [...shape.asTriangulationElement().geometry().vertsBuffer()]]);
      } while (iterator.next());
      return shapes;
    };
    const all = shapesOf(File.fromString(file.toString()), ['IfcWall']);
    assert.equal(all.length, 1);
    assert.deepEqual(shapesOf(File.fromString(file.part([wall])), [10]), all);
  });

  it('gives a part with many elements of one relation at once', async () => {
    const guid = i => `0000000000000000${i.toString(36).padStart(6, '0')}`;
    const walls = Array.from({ length: 20000 }, (_, i) => i + 10);
    const file = await ifcdata.open(await ifcdata.write(new TextEncoder().encode(`ISO-10303-21;
HEADER;
FILE_DESCRIPTION((''),'2;1');
FILE_NAME('','',(''),(''),'','','');
FILE_SCHEMA(('IFC4'));
ENDSEC;
DATA;
#1=IFCPROJECT('${guid(1)}',$,$,$,$,$,$,$,$);
#2=IFCBUILDINGSTOREY('${guid(2)}',$,$,$,$,$,$,$,$,$);
#3=IFCRELCONTAINEDINSPATIALSTRUCTURE('${guid(3)}',$,$,$,(${walls.map(id => `#${id}`)}),#2);
${walls.map(id => `#${id}=IFCWALL('${guid(id)}',$,$,$,$,$,$,$,$);`).join('\n')}
ENDSEC;
END-ISO-10303-21;
`)));
    const start = performance.now();
    const part = file.part(walls.map(id => file.byId(id)));
    assert.ok(performance.now() - start < 3000); // it read the relation again for each of its elements: more than 10 s
    assert.equal(part.match(/=IFCWALL\(/g).length, walls.length);
    file.destroy();
  });
});

describe('an address', () => {
  // As a browser and GitHub Pages do it: a file comes compressed, and its size too, but not when the request has a range. The
  // whole file comes for a part when the server gives no parts, or when the browser still has parts of an older file.
  const { fetch } = globalThis;
  const all = readFileSync(new URL('../../../viewer/models/S005.ifcdata', import.meta.url));
  let whole, asked;
  const answer = range => {
    if (whole(++asked)) return { status: 200, body: all };
    const [, from, to] = /^bytes=(\d+)-(\d+)$/.exec(range);
    return { status: 206, body: all.subarray(Number(from), Number(to) + 1) };
  };
  before(() => {
    globalThis.fetch = async (_, { headers }) => new Response(null, { headers: { 'content-length': (headers?.Range ? all : gzipSync(all)).length } });
    // Only a worker has these two
    globalThis.FileReaderSync = class {};
    globalThis.XMLHttpRequest = class {
      open() {}
      setRequestHeader(_, range) { this.range = range; }
      send() {
        const { status, body } = answer(this.range);
        Object.assign(this, { status, response: new Uint8Array(body).buffer });
      }
    };
  });
  after(() => {
    globalThis.fetch = fetch;
    delete globalThis.FileReaderSync;
    delete globalThis.XMLHttpRequest;
  });

  const textOf = async input => {
    const file = await ifcdata.open(input);
    const text = file.toString();
    file.destroy();
    return text;
  };
  it('comes in parts', async () => {
    [whole, asked] = [() => false, 0];
    assert.equal(await textOf('https://example.com/S005.ifcdata'), await textOf(all));
    assert.ok(asked > 1);
  });
  it('comes once when the server sends the whole file for a part', async () => {
    for (const at of [1, 2]) {
      [whole, asked] = [() => asked === at, 0];
      assert.equal(await textOf('https://example.com/S005.ifcdata'), await textOf(all));
      assert.equal(asked, at);
    }
  });
});

it('the models of the example in viewer/ open with this version', async () => {
  const models = new URL('../../../viewer/models/', import.meta.url);
  for (const { source, ifcdata } of JSON.parse(readFileSync(new URL('company.ifcfed', models), 'utf8')).models) {
    for (const { path, size } of [source, ifcdata]) assert.equal(readFileSync(new URL(path, models)).length, size, path);
  }
  for (const name of readdirSync(models).filter(name => name.endsWith('.ifcdata'))) {
    const file = await ifcdata.open(readFileSync(new URL(name, models)));
    assert.ok(file.byType('IfcTask').length > 20, name);
    file.destroy();
  }
});

it('the build is one module, its types and the wasm', () => {
  const dist = new URL('../dist/', import.meta.url);
  assert.deepEqual(readdirSync(dist).sort(), ['ifcdata.wasm', 'index.d.ts', 'index.js']);
  for (const name of ['index.js', 'index.d.ts']) assert.doesNotMatch(readFileSync(new URL(name, dist), 'utf8'), /\bimport\s*[{*"'(]|\bfrom\s*["']/);
});
