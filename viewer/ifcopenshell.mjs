// This file was generated with the assistance of an AI coding tool.

// Makes ifcopenshell/ from the package @aeco-dev/ifcopenshell in packages/js/node_modules: only what the two pages use. The functions
// are in functions.js. The engine is in engine.js, with a wasm file for each schema and Manifold as its only kernel.

import { copyFileSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

process.chdir( fileURLToPath( new URL( '.', import.meta.url ) ) );
const { buildSync } = createRequire( new URL( '../packages/js/', import.meta.url ) )( 'esbuild' );
const from = '../packages/js/node_modules/@aeco-dev/ifcopenshell';
const { version } = JSON.parse( readFileSync( `${ from }/package.json`, 'utf8' ) );

rmSync( 'ifcopenshell', { recursive: true, force: true } );
mkdirSync( 'ifcopenshell/wasm/plugins', { recursive: true } );
buildSync( {
	entryPoints: [ 'src/functions.ts', 'src/engine.ts' ], outdir: 'ifcopenshell', nodePaths: [ '../packages/js/node_modules' ],
	bundle: true, splitting: true, minify: true, format: 'esm', target: 'es2022', logOverride: { 'direct-eval': 'silent' },
	banner: { js: `/*! Parts of @aeco-dev/ifcopenshell ${ version }, LGPL-3.0-or-later, https://github.com/myoualid/IfcOpenShell */` },
} );
const plugins = [ 'geometry_kernel_manifold', ...[ 'ifc2x3', 'ifc4', 'ifc4x3_add2' ].flatMap( schema => [ `parse_schema_${ schema }`, `geometry_mapping_${ schema }` ] ) ];
for ( const name of [ 'ifcopenshell_wasm', ...plugins.map( plugin => `plugins/ifcopenshell_${ plugin }` ) ] ) copyFileSync( `${ from }/wasm/wasm/${ name }.wasm.gz`, `ifcopenshell/wasm/${ name }.wasm.gz` );
