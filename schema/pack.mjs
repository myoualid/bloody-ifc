// This file was generated with the assistance of an AI coding tool.

// Writes src/store/tables.blood from the tables of the schemas in this folder: what the store has to know of them, and
// no more. `Schema.read` in src/store/schema.blood reads it.
//
// All numbers are varints. First come the names that the schemas have, once and in the order of their capitals: how many,
// and each as its length and its bytes. Then the schemas: how many, and each as its name, how many bytes follow, and its
// lines. A line is how far above it the line is that it is under, or 0 if there is none, its name, 1 if its first
// attribute is the key of its entities, 2 if it is a type, 3 if it is a select, and three lists. These are its own
// attributes, its inverse attributes, each the number of a name, the line that refers and which attribute of it does, with 32 if
// no more than one can, and the positions of what it derives. An attribute is the number of a name, 1 if it is optional, how many bytes its type
// has, and the type. That is one of these:
//
// - 0 to 6: string, real, integer, number, boolean, logical, binary
// - 7 and the type of what the list has
// - 8 and the numbers of the names of the items, for an enumeration
// - 9 for an entity or a select. Its class is not here: IfcOpenShell takes any entity, and files have others too
// - 10 and more: the type on the line with this number and 10

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';

const VALUE = 'wrappedValue';
const SIMPLE = [ 'string', 'real', 'integer', 'number', 'boolean', 'logical', 'binary' ];
const folder = new URL( './', import.meta.url );
const schemas = readdirSync( folder ).filter( ( file ) => file.endsWith( '.tsv' ) ).sort().map( ( file ) => ( {
	name: file.replace( '.tsv', '' ).toUpperCase(),
	lines: readFileSync( new URL( file, folder ), 'utf8' ).trimEnd().split( '\n' ).map( ( line ) => {

		const [ , up, , isRoot, json ] = line.split( '\t' );
		const [ name, attributes, inverses, types, derived ] = JSON.parse( json );
		// a type has one attribute, and one that is under another type has it from there. A select has a type, and no attribute
		return { name, up: Number( up ), isRoot: isRoot === '1', isType: attributes[ 0 ] === VALUE, isSelect: types.length > attributes.length, attributes: attributes.map( ( attribute, i ) => [ attribute, types[ i ] ] ).filter( ( [ , type ] ) => type !== undefined ), inverses, derived };

	} ),
} ) );
const names = [ ...new Set( schemas.flatMap( ( { name, lines } ) => [ name, ...lines.flatMap( ( line ) => [ line.name, ...line.attributes.flatMap( ( [ attribute, type ] ) => [ attribute, ...typeof type.one?.[ 0 ] === 'string' ? type.one : [] ] ), ...line.inverses.map( ( [ inverse ] ) => inverse ) ] ) ] ) ) ]
	.map( ( name ) => [ name.toUpperCase(), name ] ).sort( ( [ a, b ], [ c, d ] ) => a < c ? - 1 : a > c ? 1 : b < d ? - 1 : 1 ).map( ( [ , name ] ) => name );
const numbers = new Map( names.map( ( name, i ) => [ name, i ] ) );

const varint = ( value ) => value < 128 ? [ value ] : [ value & 127 | 128, ...varint( value >>> 7 ) ];
const list = ( items, bytesOf ) => [ ...varint( items.length ), ...items.flatMap( bytesOf ) ];
const text = ( name ) => list( [ ...Buffer.from( name ) ], ( byte ) => byte );
const number = ( name ) => varint( numbers.get( name ) );
const isType = ( line, lines ) => line > 0 && ( lines[ line - 1 ].isType || isType( lines[ line - 1 ].up, lines ) );
const typeOf = ( type, lines ) => typeof type === 'string' ? [ SIMPLE.indexOf( type ) ] : typeof type === 'number' ? ( isType( type, lines ) ? varint( 10 + type ) : [ 9 ] )
	: Array.isArray( type ) ? [ 7, ...typeOf( type[ 2 ], lines ) ] : type.optional ? typeOf( type.optional, lines ) : [ 8, ...type.one.flatMap( number ) ];
const table = Buffer.from( [
	...list( names, text ),
	...list( schemas, ( { name, lines } ) => {

		const body = lines.flatMap( ( line, i ) => [
			...varint( line.up && i + 1 - line.up ), ...number( line.name ),
			line.isRoot && ! lines[ line.up - 1 ]?.isRoot ? 1 : line.isType ? 2 : line.isSelect ? 3 : 0, // the lines below it have it from there
			...list( line.attributes, ( [ attribute, type ] ) => [ ...number( attribute ), type.optional ? 1 : 0, ...list( typeOf( type, lines ), ( byte ) => byte ) ] ),
			...list( line.inverses, ( [ inverse, from, attribute, one = 0 ] ) => [ ...number( inverse ), ...varint( from ), attribute + 32 * one ] ),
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
