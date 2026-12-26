// This file was generated with the assistance of an AI coding tool.

// Any text, also one that is not an .ifc, comes to an end: it gives a store that can be read, or an error that says why
// not. And the way back gives the same bytes. The texts are the parts of the grammar of a STEP file, in any order.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as ifcdata from '../dist/index.js';

const START = "ISO-10303-21;HEADER;FILE_SCHEMA(('IFC4'));ENDSEC;DATA;";
const PARTS = [
  START, "FILE_SCHEMA(('IFC4'));", 'ENDSEC;', "FILE_NAME('a','b',('c'),(),'','','');", '/*', '*/', '/* ; */', "'", "''", ';', ',', '(', ')', '=', '#', '#1', '#2', '#3', '#4294967297', '\n',
  'IFCWALL', 'IFCWALL(', "#1=IFCWALL('a',$,'b',$,$,#2,#3,$,.SOLIDWALL.);", '#2=IFCLOCALPLACEMENT(#2,#3);', '#3=IFCCARTESIANPOINT((1.,2.,3.));', '#4=IFCPROPERTYSINGLEVALUE(\'c\',$,IFCLABEL(\'d\'),$);', '#5=IFCNOTHING(1);',
  'IFCLABEL(', '$', '*', '.T.', '.', '-', '1', '1.5E', '99999999999999999999', '1.E999', '"', '"0F"', '\\X2\\', '\\X2\\D83C', '\\X0\\', '\\', '\\S\\', 'é', '\0', '\uFEFF',
];

/** Reads all of what this text gives. */
async function readAll(text) {
  let file;
  const bytes = new TextEncoder().encode(text);
  try {
    file = await ifcdata.open(await ifcdata.write(bytes));
  } catch (error) {
    assert.equal(error.constructor, Error, `${error.stack} for ${JSON.stringify(text.slice(0, 500))}`);
    return false;
  }
  assert.equal(file.stepHeader.file_name.name.length >= 0, true);
  for (const id of file.ids) {
    const entity = file.byId(id);
    assert.equal(entity.id(), id);
    for (const value of entity) assert.notEqual(value, undefined);
    assert.ok(String(entity).startsWith(`#${id}=`));
    file.getInverse(entity);
  }
  assert.ok(Buffer.from(bytes).equals(file.toIfc()), `another .ifc for ${JSON.stringify(text.slice(0, 500))}`);
  file.destroy();
  return true;
}

describe('any text comes to an end', { concurrency: true, timeout: 60000 }, () => {
  for (let set = 0; set < 4; set++) it(`parts in any order, ${set}`, async () => {
    let seed = set + 1; // the same texts each time
    const pick = count => {
      seed = Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0;
      return ((seed ^ (seed >>> 13)) >>> 0) % count;
    };
    let read = 0;
    for (let i = 0; i < 1000; i++) {
      const text = (pick(4) ? START : '') + Array.from({ length: pick(40) }, () => PARTS[pick(PARTS.length)]).join(pick(2) ? '' : ' ');
      if (await readAll(text)) read++;
    }
    assert.ok(read > 200, `only ${read} of 1000 texts had something to read`);
  });

  // what takes a time that grows faster than the text does not end here
  it('each part very often', async () => {
    for (const part of PARTS) for (const start of ['', START, `${START}#1=IFCWALL(`, '/**/']) await readAll(start + part.repeat(20000));
  });
});
