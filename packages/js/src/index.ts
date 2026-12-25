// This file was generated with the assistance of an AI coding tool.

/**
 * An IFC file as a store on a disk: an `.ifcdata`. It has all that the `.ifc` has, and gives what is asked for
 * without a read of the rest, so a model that is larger than the memory opens at once.
 *
 * `write()` makes one of an `.ifc`, and `open()` opens one. Both use the WebAssembly module next to this one. What they
 * give has the names of `@aeco-dev/ifcopenshell`, so the functions of its `util` work on it, but this does not need that
 * package. https://myoualid.github.io/bloody-ifc/ explains the format.
 */

import { Session, textAt } from './module.js';
import { sourceOf } from './source.js';

/** Something that has bytes and gives any part of them at once: a file on a disk, for example. */
export interface Source {
  readonly size: number;
  /** Fills `into` with the bytes from `at` on. */
  read(at: number, into: Uint8Array): void;
}

/** Bytes, a file that a person picked, the address of a file on a server that gives parts of it, or a {@link Source}. */
export type Input = Uint8Array | ArrayBuffer | Blob | URL | string | Source;

/** What an attribute can have. An enumeration is its name, and a binary value a character for each bit. */
export type Value = null | string | number | boolean | Entity | Value[];

/** The header of the `.ifc` that a file was made of. */
export interface StepHeader {
  file_name: { name: string; time_stamp: string; author: string[]; organization: string[]; preprocessor_version: string; originating_system: string; authorization: string };
  file_description: { description: string[]; implementation_level: string };
}

// The questions, as `src/store/ask.blood` has them.
const ABOUT = 0, TYPES = 1, CLASS = 2, COUNT = 3, BY_TYPE = 4, PAGE = 5, BY_ID = 6, BY_GUID = 7, IDS = 8, ID = 9, ATTRIBUTE = 10, ATTRIBUTES = 11, INVERSE = 12, REFERENCES = 13, TRAVERSE = 14, TEXT = 15, HEADER = 16;
/** The row of a value with a type, and a depth without an end. */
const NONE = 0xffffffff;

/** Makes the `.ifcdata` of an `.ifc`. */
export async function write(ifc: Input): Promise<Uint8Array<ArrayBuffer>>;
/** Makes the `.ifcdata` of an `.ifc` part by part, and gives its size. A part is only there during the call. */
export async function write(ifc: Input, to: (part: Uint8Array) => void): Promise<number>;
export async function write(ifc: Input, to?: (part: Uint8Array) => void): Promise<Uint8Array<ArrayBuffer> | number> {
  const source = await sourceOf(ifc);
  const parts: Uint8Array[] = [];
  // its memory is free after this
  const session = await Session.create(to ?? (some => parts.push(some.slice())));
  const size = session.pack(source);
  if (to) return size;
  const all = new Uint8Array(size);
  let at = 0;
  for (const some of parts) {
    all.set(some, at);
    at += some.length;
  }
  return all;
}

/** The session that all open files share, with its memory. */
let shared: Promise<Session> | undefined;

function theSession(): Promise<Session> {
  shared ??= Session.create();
  shared.catch(() => { shared = undefined; });
  return shared;
}

/** Opens an `.ifcdata`. It reads where everything is, and nothing more. */
export async function open(ifcdata: Input): Promise<DataFile> {
  const source = await sourceOf(ifcdata);
  const session = await theSession();
  return new DataFile(session, session.open(source));
}

/** How many bytes the open files take in WebAssembly, together. */
export async function memorySize(): Promise<number> { return (await theSession()).memory; }

const halves = new Uint32Array(2);
const whole = new Float64Array(halves.buffer);

/** A class of a schema, or a type. */
interface Kind {
  name: string;
  /** The names of what is above it and its own, in capitals. */
  above: Set<string>;
  attributes: string[];
  inverses: string[];
  /** The class of its entities. */
  Entity: typeof Entity;
}

/** By schema: the classes that were asked for, by their number. All files of a schema have the same ones. */
const kinds = new Map<string, Kind[]>();

/**
 * An entity of a {@link DataFile}, or a value with a type. Its attributes and inverse attributes are properties, by the
 * names of the schema: `wall.Name`. The attributes are there by position too: `wall[2]`. It keeps nothing of what it
 * has: that is on the disk.
 */
export class Entity {
  readonly [attribute: string]: any;

  // Private, so that a console and a test show the class and not the file.
  readonly #data: DataFile;
  readonly #kind: Kind;
  readonly #row: number;
  readonly #value: Value;
  readonly #words: Uint8Array | undefined;
  #id: number | undefined;

  /** @internal The row is `NONE` for a value with a type, and then `value` is that value and `words` the answer that it is. */
  constructor(data: DataFile, kind: Kind, row: number, value: Value = null, words?: Uint8Array) {
    this.#data = data;
    this.#kind = kind;
    this.#row = row;
    this.#value = value;
    this.#words = words;
  }

  file(): DataFile { return this.#data; }

  /** Its number in the `.ifc`, or 0 for a value with a type. */
  id(): number { return this.#id ??= this.#words ? 0 : this.#data.ask(ID, this.#row) as number; }

  /** Whether it is of this class or of one below it. */
  isA(name: string): boolean;
  /** The name of its class. */
  isA(withSchema?: boolean): string;
  isA(name: string | boolean = false): string | boolean {
    if (typeof name === 'string') return this.#kind.above.has(name.toUpperCase());
    return name ? `${this.#data.schemaIdentifier()}.${this.#kind.name}` : this.#kind.name;
  }

  attributes(): string[] { return [...this.#kind.attributes]; }
  inverseAttributes(): string[] { return [...this.#kind.inverses]; }

  attributeName(index: number): string {
    const name = this.#kind.attributes[index];
    if (name === undefined) throw new Error(`${this.isA(true)} has no attribute ${index}`);
    return name;
  }

  /** An attribute, by its name or its position, or an inverse attribute. */
  get(attribute: string | number): Value {
    const index = typeof attribute === 'number' ? attribute : this.#kind.attributes.indexOf(attribute);
    if (index < 0) return this.inverse(attribute as string);
    this.attributeName(index);
    return this.#words ? this.#value : this.#data.ask(ATTRIBUTE, this.#row, index);
  }

  inverse(name: string): Entity[] {
    const index = this.#kind.inverses.indexOf(name);
    if (index < 0) throw new Error(`${this.isA(true)} has no attribute '${name}'`);
    return this.#words ? [] : this.#data.ask(INVERSE, this.#row, index) as Entity[];
  }

  /** The name and the value of each attribute. */
  entries(): [string, Value][] {
    const values = this.#words ? [this.#value] : this.#data.ask(ATTRIBUTES, this.#row) as Value[];
    return this.#kind.attributes.map((name, i) => [name, values[i]!]);
  }

  /** Its id, its class and its attributes. */
  getInfo(): { id: number; type: string; [attribute: string]: Value } { return { id: this.id(), type: this.isA(), ...Object.fromEntries(this.entries()) }; }

  *[Symbol.iterator](): Generator<Value> { for (const [, value] of this.entries()) yield value; }

  /** As the line of the entity in the `.ifc`, with the class as in the schema. */
  toString(): string { return this.about(TEXT) as string; }

  /** @internal Asks a question about it. */
  about(question: number, b = 0, c = 0): Value { return this.#data.ask(question, this.#row, b, c, this.#words); }
}

function entityClassOf({ name, attributes, inverses }: Omit<Kind, 'Entity'>): typeof Entity {
  const One = class extends Entity {};
  const { prototype } = One;
  Object.defineProperty(One, 'name', { value: name });
  Object.defineProperty(prototype, Symbol.toStringTag, { value: name }); // the name that Chrome shows
  // A subcontext has these from the context that it is in, as in IfcOpenShell.
  const fromParent = name === 'IfcGeometricRepresentationSubContext' ? ['CoordinateSpaceDimension', 'Precision', 'WorldCoordinateSystem', 'TrueNorth'] : [];
  for (const [i, attribute] of attributes.entries()) {
    Object.defineProperty(prototype, i, { get(this: Entity) { return this.get(i); } });
    if (!(attribute in prototype)) Object.defineProperty(prototype, attribute, {
      get(this: Entity) {
        const value = this.get(i);
        return value === null && fromParent.includes(attribute) ? this.ParentContext?.[attribute] ?? null : value;
      },
    });
  }
  for (const inverse of inverses) if (!(inverse in prototype)) Object.defineProperty(prototype, inverse, {
    get(this: Entity) { return this.inverse(inverse); },
  });
  return One;
}

/** The data of an IFC file, from an `.ifcdata`. It is read only. Call `destroy()` when it is not needed any more. */
export class DataFile {
  /** The number of entities. */
  readonly count: number;
  /** The highest id. */
  readonly maxId: number;
  private readonly identifier: string;
  private readonly kinds: Kind[];
  /** The entities that are in use, by row, so that `===` compares them. */
  private readonly known = new Map<number, WeakRef<Entity>>();
  private readonly gone = new FinalizationRegistry<number>(row => {
    if (!this.known.get(row)?.deref()) this.known.delete(row);
  });

  /** @internal `open()` makes it. Another file can get its number in the session when this one is closed. */
  constructor(private readonly session: Session, private number: number | undefined) {
    [this.identifier, this.count, this.maxId] = this.ask(ABOUT) as [string, number, number];
    if (!kinds.has(this.identifier)) kinds.set(this.identifier, []);
    this.kinds = kinds.get(this.identifier)!;
  }

  /** @internal Asks a question about this file. */
  ask(question: number, a = 0, b = 0, c = 0, text?: string | Uint8Array): Value {
    if (this.number === undefined) throw new Error('This file is closed');
    const words = this.session.ask(this.number, question, a, b, c, text);
    let at = 0;
    const next = (): Value => {
      const start = at;
      const cell = words[at++]!;
      const number = cell >>> 4;
      switch (cell & 15) {
        case 2: return this.entityOf(number, words[at++]!);
        case 3: case 4: case 5: {
          const text = textAt(words, start);
          at += (number + 3) >> 2;
          if ((cell & 15) !== 5) return text;
          // the first digit is how many bits of the others do not count. As IfcOpenShell gives it: a character for each bit
          return Array.from(text.slice(1), digit => parseInt(digit, 16).toString(2).padStart(4, '0')).join('').slice(Number(text[0]));
        }
        case 6: case 8:
          halves[0] = words[at++]!;
          halves[1] = words[at++]!;
          return whole[0]!;
        case 7: return (cell | 0) >> 4;
        case 9: return number === 2 ? 'UNKNOWN' : number === 1;
        case 10: return Array.from({ length: number }, next);
        case 11: {
          const kind = this.kindOf(number);
          const value = next();
          return new kind.Entity(this, kind, NONE, value, new Uint8Array(words.buffer, 4 * start, 4 * (at - start)));
        }
        default: return null;
      }
    };
    return next();
  }

  private kindOf(line: number): Kind {
    const known = this.kinds[line];
    if (known) return known;
    const [name, above, attributes, inverses] = this.ask(CLASS, line) as [string, string[], string[], string[]];
    const kind = { name, above: new Set(above), attributes, inverses };
    return this.kinds[line] = { ...kind, Entity: entityClassOf(kind) };
  }

  private entityOf(row: number, line: number): Entity {
    const known = this.known.get(row)?.deref();
    if (known) return known;
    const kind = this.kindOf(line);
    const entity = new kind.Entity(this, kind, row);
    this.known.set(row, new WeakRef(entity));
    this.gone.register(entity, row);
    return entity;
  }

  /** The schema with its addendum: `IFC4X3_ADD2`. */
  schemaIdentifier(): string { return this.identifier; }
  /** The schema: `IFC4X3`. */
  schema(): string { return this.identifier.replace(/_ADD\d$/, ''); }

  /** The ids of all entities. */
  get ids(): number[] {
    const all: number[] = [];
    for (let i = 0, some; (some = this.ask(IDS, i) as number[]).length; i++) for (const id of some) all.push(id);
    return all;
  }

  /** The classes that the file has entities of. */
  types(): string[] { return this.ask(TYPES) as string[]; }

  /** All entities, by id. */
  *[Symbol.iterator](): Generator<Entity> { for (const id of this.ids) yield this.byId(id); }

  /** The header of the `.ifc` that the file was made of. */
  get stepHeader(): StepHeader {
    const [description, implementation_level, name, time_stamp, author, organization, preprocessor_version, originating_system, authorization] = this.ask(HEADER) as any[];
    return {
      file_name: { name, time_stamp, author, organization, preprocessor_version, originating_system, authorization },
      file_description: { description, implementation_level },
    };
  }

  byId(id: number): Entity { return this.ask(BY_ID, id) as Entity; }

  byGuid(guid: string): Entity { return this.ask(BY_GUID, 0, 0, 0, guid) as Entity; }

  /** The entities of a class and of those below it. */
  byType(name: string): Entity[] { return this.ask(BY_TYPE, 0, 0, 0, name) as Entity[]; }

  /** The entities of a class, without those below it. */
  byTypeExclSubtypes(name: string): Entity[] { return this.ask(BY_TYPE, 1, 0, 0, name) as Entity[]; }

  /** How many entities a class and those below it have. It reads nothing and makes no entity. */
  countOf(name: string): number { return this.ask(COUNT, 0, 0, 0, name) as number; }

  /** Some entities of a class and of those below it, in the order in which they are stored: for a list that shows a part. */
  page(name: string, from: number, to: number): Entity[] { return this.ask(PAGE, from, to, 0, name) as Entity[]; }

  /** An entity with all that it refers to, up to a depth, or to the end if this is negative. */
  traverse(entity: Entity, maxDepth = -1): Entity[] { return entity.about(TRAVERSE, maxDepth < 0 ? NONE : maxDepth) as Entity[]; }

  /** The same, but first what it refers to, then what these refer to, and so on. */
  traverseBreadthFirst(entity: Entity, maxDepth = -1): Entity[] { return entity.about(TRAVERSE, maxDepth < 0 ? NONE : maxDepth, 1) as Entity[]; }

  /** What refers to an entity. With `allowDuplicate` it is a list, with an entity for each time that it does, and with `withAttributeIndices` also the position of the attribute that does. */
  getInverse(entity: Entity, options: { allowDuplicate: true; withAttributeIndices: true }): [Entity, number][];
  getInverse(entity: Entity, options: { allowDuplicate: true }): Entity[];
  getInverse(entity: Entity): Set<Entity>;
  getInverse(entity: Entity, { allowDuplicate = false, withAttributeIndices = false } = {}): [Entity, number][] | Entity[] | Set<Entity> {
    const all = entity.id() ? entity.about(REFERENCES) as (Entity | number)[] : [];
    const from = all.filter((_, i) => i % 2 === 0) as Entity[];
    if (withAttributeIndices) return from.map((one, i): [Entity, number] => [one, all[2 * i + 1] as number]);
    return allowDuplicate ? from : new Set(from);
  }

  /** Closes the file. */
  destroy(): void {
    if (this.number !== undefined) this.session.close(this.number);
    this.number = undefined;
  }
}
