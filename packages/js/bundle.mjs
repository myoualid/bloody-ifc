// This file was generated with the assistance of an AI coding tool.

// Makes dist/ from src/: index.js has all of the code, index.d.ts its types, and ifcdata.wasm is next to them.

import { execFileSync } from 'node:child_process';
import { copyFileSync, readdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';

process.chdir( fileURLToPath( new URL( '.', import.meta.url ) ) );
rmSync( 'dist', { recursive: true, force: true } );
execFileSync( process.execPath, [ 'node_modules/typescript/bin/tsc' ], { stdio: 'inherit' } );
for ( const name of readdirSync( 'dist' ) ) if ( name !== 'index.d.ts' ) rmSync( `dist/${ name }` ); // it needs no other types
buildSync( {
	entryPoints: [ 'src/index.ts' ], outfile: 'dist/index.js', bundle: true, minify: true, format: 'esm', target: 'es2022',
	banner: { js: '/*! @aeco-dev/bloody-ifc, LGPL-3.0-or-later, https://github.com/myoualid/bloody-ifc */' },
} );
copyFileSync( 'src/ifcdata.wasm', 'dist/ifcdata.wasm' );
for ( const name of [ 'COPYING', 'COPYING.LESSER', 'THIRD-PARTY-NOTICES.md' ] ) copyFileSync( `../../${ name }`, name ); // for the tarball
