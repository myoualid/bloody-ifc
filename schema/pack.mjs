// This file was generated with the assistance of an AI coding tool.

// Writes src/store/tables.blood from the tables of the schemas in this folder: what the store has to know of them, and
// no more. `Schema.read` in src/store/schema.blood reads it.
//
// All numbers are varints. First come the names that the schemas have, once and in the order of their capitals: how many,
// and each as its length and its bytes. Then the schemas: how many, and each as its name, how many bytes follow, and its
// lines. A line is how far above it the line is that it is under, or 0 if there is none, its name, 1 if its first
// attribute is the key of its entities, and three lists. These are its own attributes, each the number of a name, its
// inverse attributes, each the number of a name, the line that refers and which attribute of it does, and the positions
// of what it derives.

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';

const folder = new URL( './', import.meta.url );
const schemas = readdirSync( folder ).filter( ( file ) => file.endsWith( '.tsv' ) ).sort().map( ( file ) => ( {
	name: file.replace( '.tsv', '' ).toUpperCase(),
	lines: readFileSync( new URL( file, folder ), 'utf8' ).trimEnd().split( '\n' ).map( ( line ) => {

		const [ , up, , isRoot, json ] = line.split( '\t' );
		const [ name, attributes, inverses, , derived ] = JSON.parse( json );
		return { name, up: Number( up ), isRoot: isRoot === '1', attributes, inverses, derived };

	} ),
} ) );
const names = [ ...new Set( schemas.flatMap( ( { name, lines } ) => [ name, ...lines.flatMap( ( line ) => [ line.name, ...line.attributes, ...line.inverses.map( ( [ inverse ] ) => inverse ) ] ) ] ) ) ]
	.map( ( name ) => [ name.toUpperCase(), name ] ).sort( ( [ a, b ], [ c, d ] ) => a < c ? - 1 : a > c ? 1 : b < d ? - 1 : 1 ).map( ( [ , name ] ) => name );
const numbers = new Map( names.map( ( name, i ) => [ name, i ] ) );

const varint = ( value ) => value < 128 ? [ value ] : [ value & 127 | 128, ...varint( value >>> 7 ) ];
const list = ( items, bytesOf ) => [ ...varint( items.length ), ...items.flatMap( bytesOf ) ];
const text = ( name ) => list( [ ...Buffer.from( name ) ], ( byte ) => byte );
const number = ( name ) => varint( numbers.get( name ) );
const table = Buffer.from( [
	...list( names, text ),
	...list( schemas, ( { name, lines } ) => {

		const body = lines.flatMap( ( line, i ) => [
			...varint( line.up && i + 1 - line.up ), ...number( line.name ),
			line.isRoot && ! lines[ line.up - 1 ]?.isRoot ? 1 : 0, // the lines below it have it from there
			...list( line.attributes, number ),
			...list( line.inverses, ( [ inverse, from, attribute ] ) => [ ...number( inverse ), ...varint( from ), attribute ] ),
			...list( line.derived, varint ),
		] );
		return [ ...text( name ), ...varint( body.length ), ...body ];

	} ),
] );
const packed = deflateRawSync( table, { level: 9, memLevel: 9 } );
const escaped = Array.from( packed, ( byte ) => byte >= 32 && byte < 127 && byte !== 34 && byte !== 92 ? String.fromCharCode( byte ) : `\\x${ byte.toString( 16 ).padStart( 2, '0' ) }` ).join( '' );
writeFileSync( new URL( '../src/store/tables.blood', folder ), `// This file was generated with the assistance of an AI coding tool.
namespace ifcdata

/// The schemas, compressed. ../../schema/pack.mjs writes this file, and says there what is in it.
pub const TABLES: [u8; ${ packed.length }] = b"${ escaped }"
/// How many bytes they have when they are not.
pub const TABLES_SIZE: u64 = ${ table.length }
` );
console.log( `${ schemas.map( ( { name } ) => name ).join( ', ' ) }: ${ table.length } bytes, ${ packed.length } compressed` );
