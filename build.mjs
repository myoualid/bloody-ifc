// This file was generated with the assistance of an AI coding tool.

// Tests and builds what is in src/. Each word is a part, and without one it is all of them:
//
//   node build.mjs test wasm native
//
// - test runs the tests of src/store and src/native.
// - wasm makes packages/js/src/ifcdata.wasm. It needs LLVM_BIN, a folder with clang, wasm-ld and wasm-opt. The folder
//   upstream/bin of an Emscripten SDK has them: that was 4.0.9.
// - emscripten makes out/emscripten/libifcdata.a, for a program in C or C++ that is built with Emscripten, and libifcdata-mt.a
//   for one with threads. It needs LLVM_BIN of that Emscripten SDK. Without words it is not made.
// - native makes the program and the library of this computer in out/, and puts what the package for Python needs in it.
//
// BLOOD is the program of https://github.com/anomalyco/blood, and this was made with version 0.0.23. For test and native it
// needs the clang of the computer.

import { execFile, execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const { BLOOD = 'blood', LLVM_BIN } = process.env;
const root = fileURLToPath( new URL( '.', import.meta.url ) );
const windows = process.platform === 'win32';
const run = ( name, args, env ) => execFileSync( name, args, { cwd: join( root, 'src' ), stdio: 'inherit', env: { ...process.env, ...env } } );
const said = ( path ) => console.log( path, statSync( path ).size, 'bytes' );

const program = ( name ) => {

	if ( ! LLVM_BIN ) throw new Error( 'Set LLVM_BIN to a folder with clang, wasm-ld and wasm-opt' );
	return join( LLVM_BIN, windows ? `${ name }.exe` : name );

};

const parts = {

	test() {

		// what needs a disk runs as a program, and each of those takes a while to start. The time of a test has that of the ones before it
		run( BLOOD, [ 'test', 'store', '--engine', 'vm', '--skip-tag', 'disk' ] );
		run( BLOOD, [ 'test', 'store', '--engine', 'native', '--tag', 'disk', '--timeout', '240' ] );
		run( BLOOD, [ 'test', 'native', '--engine', 'native', '--tag', 'disk', '--timeout', '240' ] );

	},

	wasm() {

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

	async emscripten() {

		const out = join( root, 'out/emscripten' );
		const folder = mkdtempSync( join( tmpdir(), 'ifcdata-' ) );
		const at = ( file ) => join( folder, file );
		mkdirSync( out, { recursive: true } );
		try {

			// Blood makes no library for WebAssembly. But the parts of the program that it makes are in its cache, for LLVM, and a library
			// is made of the same parts
			run( BLOOD, [ 'build', 'ifcdata_wasm.root', '-o', at( 'ifcdata.wasm' ), '--emit', 'cdylib', '--target', 'wasm32-unknown-unknown', '--opt', '2' ],
				{ BLOOD_CC: program( 'clang' ), BLOOD_WASM_LD: program( 'wasm-ld' ), BLOOD_CACHE_DIR: at( 'cache' ) } );
			const parts = readdirSync( at( 'cache/objs' ) ).filter( ( file ) => file.endsWith( '.o' ) ).map( ( file ) => at( `cache/objs/${ file }` ) );
			const clang = [ '--target=wasm32-unknown-emscripten', '-fPIC', '-O2', '-Wno-override-module' ];

			// One part has what Blood uses of C, and a heap that takes all memory behind the program. The functions of C get another name, so
			// that those of Emscripten are used. The two that the heap has are in emscripten.c
			const own = parts.filter( ( file ) => readFileSync( file ).includes( '__heap_base' ) );
			if ( own.length !== 1 ) throw new Error( `${ own.length } parts have a heap, and not one` );
			run( program( 'clang' ), [ ...clang, '-S', '-emit-llvm', '-x', 'ir', own[ 0 ], '-o', at( 'own.ll' ) ] );
			const text = readFileSync( at( 'own.ll' ), 'utf8' );
			const heap = [ '__blood_wasm_alloc', '__blood_wasm_free' ];
			const names = [ ...text.matchAll( /^define [^@]*@(\w+)\(/gm ) ].map( ( [ , name ] ) => name ).filter( ( name ) => ! /^__|^blood_/.test( name ) );
			for ( const name of [ 'malloc', 'free', 'realloc' ] ) if ( ! names.includes( name ) ) throw new Error( `Blood has no ${ name } any more` );
			for ( const name of heap ) if ( ! text.includes( `@${ name }(` ) ) throw new Error( `Blood has no ${ name } any more` );
			writeFileSync( at( 'own.ll' ), text
				.replace( new RegExp( `@(${ names.join( '|' ) })\\b`, 'g' ), '@__blood_own_$1' )
				.replace( new RegExp( `^(define [^@]*@)(${ heap.join( '|' ) })\\(`, 'gm' ), '$1__blood_own$2(' )
				.replace( new RegExp( `\\bfastcc ([^@\\n]*@(${ heap.join( '|' ) })\\()`, 'g' ), '$1' )
				// the name of the place of a fault that has none, as how far away it is. A library that is loaded later cannot have such numbers
				.replace( /^(@\.rt_site = .*\{ i32 )trunc \(.*\)(, i32 0 \})/m, '$10$2' )
				+ 'declare ptr @__blood_wasm_alloc(i32, i32)\ndeclare void @__blood_wasm_free(ptr)\n' );
			parts.splice( parts.indexOf( own[ 0 ] ), 1, at( 'own.ll' ) );

			const each = ( all, make ) => {

				const left = [ ...all.entries() ];
				return Promise.all( Array.from( { length: 8 }, async () => {

					for ( let one; ( one = left.pop() ); ) await make( ...one );

				} ) );

			};

			// Each function of Blood says what the processor has, and that is a WebAssembly without threads: LLVM then makes what is atomic
			// plain, and what each thread has of its own shared, also with -pthread. So the functions of the library for threads say it too
			const shared = parts.map( ( file, i ) => at( `${ i }.ll` ) );
			await each( parts, async ( i, file ) => {

				await promisify( execFile )( program( 'clang' ), [ ...clang, '-S', '-emit-llvm', '-Xclang', '-disable-llvm-passes', '-x', 'ir', file, '-o', shared[ i ] ] );
				writeFileSync( shared[ i ], readFileSync( shared[ i ], 'utf8' ).replaceAll( '"target-features"="', '"target-features"="+atomics,' ) );

			} );

			for ( const [ name, from, flags ] of [ [ 'libifcdata.a', parts, [] ], [ 'libifcdata-mt.a', shared, [ '-pthread' ] ] ] ) {

				const objects = [ ...from, join( root, 'packages/c/emscripten.c' ) ].map( ( file, i ) => [ file, at( `${ i }.o` ) ] );
				await each( objects, ( i, [ file, to ] ) => promisify( execFile )( program( 'clang' ),
					[ ...clang, ...flags, '-c', ...( file.endsWith( '.c' ) ? [] : [ '-x', 'ir' ] ), file, '-o', to ] ) );
				// LLVM writes this in a part where it took the atomics away
				if ( flags.length ) for ( const [ file, to ] of objects ) if ( readFileSync( to ).includes( '-\x0ashared-mem' ) ) throw new Error( `${ file } has no atomics` );
				writeFileSync( at( 'objects' ), objects.map( ( [ , to ] ) => `"${ to.replaceAll( '\\', '/' ) }"` ).join( '\n' ) );
				run( program( 'wasm-ld' ), [ '-r', `@${ at( 'objects' ) }`, '-o', at( 'ifcdata.o' ) ] );
				rmSync( join( out, name ), { force: true } );
				run( program( 'llvm-ar' ), [ 'rcs', join( out, name ), at( 'ifcdata.o' ) ] );
				said( join( out, name ) );

			}

		} finally {

			rmSync( folder, { recursive: true } );

		}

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
for ( const name of wanted.length ? wanted : [ 'test', 'wasm', 'native' ] ) await parts[ name ]();
