// This file was generated with the assistance of an AI coding tool.
// What the .ifcdata does in the paper: pack, ask by GlobalId, change, a part, and the .ifc again. Each read is counted.
import { readFileSync, writeFileSync } from 'node:fs';
import * as ifcdata from '../../packages/js/dist/index.js';
const ifc = readFileSync('house.ifc'), bytes = await ifcdata.write(new Uint8Array(ifc)); writeFileSync('house.ifcdata', bytes);
const reads = [], source = { size: bytes.length, read(at, into) { reads.push([at, into.length]); into.set(bytes.subarray(at, at + into.length)); } };
const file = await ifcdata.open(source); console.log('house.ifc', ifc.length, 'ifcdata', bytes.length, 'to open', JSON.stringify(reads.splice(0)));
const wall = file.byGuid('2kbxgKqEr8Buzj1LXE_Aeu'); console.log(String(wall).slice(0, 90), 'reads', reads.splice(0).length);
const sets = e => Object.fromEntries((e.IsDefinedBy ?? []).flatMap(r => (r.RelatingPropertyDefinition.HasProperties ?? []).map(p => [p.Name, p.NominalValue[0]])));
console.log(wall.Name, sets(wall), 'type', wall.IsTypedBy[0].RelatingType.Name, 'in', wall.ContainedInStructure[0].RelatingStructure.Name);
const rating = {}; for (const w of file.byType('IfcElement')) { const r = sets(w).FireRating; if (r) rating[w.GlobalId] = [r, w.isA(), w.id(), w.Name]; } writeFileSync('rating.json', JSON.stringify(rating)); console.log(rating);
const back = file.toIfc ? file.toIfc() : null; if (back) console.log('back without a change: same bytes', Buffer.compare(Buffer.from(back), ifc) === 0);
const chimney = file.byType('IfcChimney')[0], solid = chimney.Representation.Representations[0].Items[0]; solid.Depth = 3.4;
const part = file.part([chimney]); writeFileSync('part.ifc', part); console.log('part', part.length, 'bytes,', part.toString().split('\n').length, 'lines');
const next = Buffer.from(file.toIfc()); writeFileSync('house-2.ifc', next); const a = ifc.toString().split('\n'), b = next.toString().split('\n');
console.log('lines', a.length, b.length); a.forEach((l, i) => l !== b[i] && console.log('-', l, '\n+', b[i])); console.log('save', file.save().length, 'bytes', chimney.GlobalId, chimney.id());
