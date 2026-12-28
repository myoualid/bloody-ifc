// This file was generated with the assistance of an AI coding tool.

// Tests and builds what is in src/. Each word is a part, and without one it is all of them:
//
//   node build.mjs test wasm native
//
// - test runs the tests of src/store and src/native.
// - wasm makes packages/js/src/ifcdata.wasm. It needs LLVM_BIN, a folder with clang, wasm-ld and wasm-opt. The folder
//   upstream/bin of an Emscripten SDK has them: that was 4.0.9.
// - native makes the program and the library of this computer in out/, and puts what the package for Python needs in it.
//
// BLOOD is the program of https://github.com/anomalyco/blood, and this was made with version 0.0.23. For test and native it
// needs the clang of the computer.

import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { BLOOD = 'blood', LLVM_BIN } = process.env;
const root = fileURLToPath( new URL( '.', import.meta.url ) );
const windows = process.platform === 'win32';
const run = ( name, args, env ) => execFileSync( name, args, { cwd: join( root, 'src' ), stdio: 'inherit', env: { ...process.env, ...env } } );
const said = ( path ) => console.log( path, statSync( path ).size, 'bytes' );

const parts = {

	test() {

		// what needs a disk runs as a program, and each of those takes a while to start. The time of a test has that of the ones before it
		run( BLOOD, [ 'test', 'store', '--engine', 'vm', '--skip-tag', 'disk' ] );
		run( BLOOD, [ 'test', 'store', '--engine', 'native', '--tag', 'disk', '--timeout', '240' ] );
		run( BLOOD, [ 'test', 'native', '--engine', 'native', '--tag', 'disk', '--timeout', '240' ] );

	},

	wasm() {

		if ( ! LLVM_BIN ) throw new Error( 'Set LLVM_BIN to a folder with clang, wasm-ld and wasm-opt' );
		const program = ( name ) => join( LLVM_BIN, windows ? `${ name }.exe` : name );
		const folder = mkdtempSync( join( tmpdir(), 'ifcdata-' ) );
		const target = join( root, 'packages/js/src/ifcdata.wasm' );
		try {

			run( BLOOD, [ 'build', 'ifcdata_wasm.root', '-o', join( folder, 'ifcdata.wasm' ), '--emit', 'cdylib', '--target', 'wasm32-unknown-unknown', '--opt', 'z' ],
				{ BLOOD_CC: program( 'clang' ), BLOOD_WASM_LD: program( 'wasm-ld' ) } );
			run( program( 'wasm-opt' ), [ '-Oz', '--all-features', join( folder, 'ifcdata.wasm' ), '-o', target ] );

		} finally {

			rmSync( folder, { recursive: true } );

		}
		said( target );

	},

	native() {

		const out = join( root, 'out' );
		mkdirSync( out, { recursive: true } );
		const program = join( out, windows ? 'ifcdata.exe' : 'ifcdata' );
		const name = windows ? 'ifcdata.dll' : process.platform === 'darwin' ? 'libifcdata.dylib' : 'libifcdata.so';
		run( BLOOD, [ 'build', 'ifcdata_native.main', '-o', program ] );
		run( BLOOD, [ 'build', 'ifcdata_native.root', '--emit', 'cdylib', '--emit-header', join( out, 'generated.h' ), '-o', join( out, name ) ] );
		// an app finds the library beside it
		if ( process.platform === 'darwin' ) run( 'install_name_tool', [ '-id', `@rpath/${ name }`, join( out, name ) ] );
		copyFileSync( join( out, name ), join( root, 'packages/python/ifcdata', name ) );
		for ( const text of [ 'COPYING', 'COPYING.LESSER', 'THIRD-PARTY-NOTICES.md' ] ) copyFileSync( join( root, text ), join( root, 'packages/python', text ) );
		said( program );
		said( join( out, name ) );

	},

};

const wanted = process.argv.slice( 2 );
for ( const name of wanted.length ? wanted : Object.keys( parts ) ) parts[ name ]();
