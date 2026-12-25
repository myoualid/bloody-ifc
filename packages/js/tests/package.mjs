// This file was generated with the assistance of an AI coding tool.

// Uses the package as an app does, from its node_modules: copy this to a folder where the packed package is installed, and
// run it there. It finds what is not in the tarball.

import assert from 'node:assert/strict';
import * as ifcdata from '@aeco-dev/bloody-ifc';

for (const schema of ['IFC2X3', 'IFC4', 'IFC4X3_ADD2']) {
  const ifc = new TextEncoder().encode(`ISO-10303-21;
HEADER;FILE_DESCRIPTION((''),'2;1');FILE_NAME('','',(''),(''),'','','');FILE_SCHEMA(('${schema}'));ENDSEC;
DATA;
#1=IFCBUILDINGSTOREY('0000000000000000000001',$,'Ground',$,$,$,$,$,.ELEMENT.,0.);
#2=IFCSLAB('0000000000000000000002',$,'Floor',$,$,$,$,$,.FLOOR.);
#3=IFCRELCONTAINEDINSPATIALSTRUCTURE('0000000000000000000003',$,$,$,(#2),#1);
ENDSEC;
END-ISO-10303-21;`);
  const file = await ifcdata.open(await ifcdata.write(ifc));
  assert.equal(file.schemaIdentifier(), schema);
  assert.equal(file.byGuid('0000000000000000000002').ContainedInStructure[0].RelatingStructure.Name, 'Ground');
  file.destroy();
}
console.log('The package works');
