// This file was generated with the assistance of an AI coding tool.

/**
 * An IFC file as a store on a disk: an `.ifcdata`. It has all that the `.ifc` has, and gives what is asked for
 * without a read of the rest, so a model that is larger than the memory opens at once. It can be changed too: the changes
 * are in memory, and `save()` gives what goes behind the file for them.
 *
 * `write()` makes one of an `.ifc`, and `open()` opens one. Both use the WebAssembly module next to this one. What they
 * give has the names of `@aeco-dev/ifcopenshell`, so the functions of its `util` and its `api` work on it, but this does not
 * need that package. https://myoualid.github.io/bloody-ifc/ explains the format.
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
const ABOUT = 0, TYPES = 1, CLASS = 2, COUNT = 3, BY_TYPE = 4, PAGE = 5, BY_ID = 6, BY_GUID = 7, IDS = 8, ID = 9, ATTRIBUTE = 10, ATTRIBUTES = 11, INVERSE = 12, REFERENCES = 13, TRAVERSE = 14, TEXT = 15, HEADER = 16, PART = 17, CREATE = 18, SET = 19, REMOVE = 20, ADD = 21, TRANSACTION = 22;
/** The row of a value with a type, and a depth without an end. */
const NONE = 0xffffffff;

/** Makes the `.ifcdata` of an `.ifc`. */
export async function write(ifc: Input): Promise<Uint8Array<ArrayBuffer>>;
/** Makes the `.ifcdata` of an `.ifc` part by part, and gives its size. A part is only there during the call. */
export async function write(ifc: Input, to: (part: Uint8Array) => void): Promise<number>;
export async function write(ifc: Input, to?: (part: Uint8Array) => void): Promise<Uint8Array<ArrayBuffer> | number> {
  const source = await sourceOf(ifc, 1 << 20);
  // its memory is free after this
  const session = await Session.create();
  return to ? session.pack(source, to) : together(to => session.pack(source, to));
}

/** All parts that something writes, one after the other. */
function together(writes: (to: (part: Uint8Array) => void) => number): Uint8Array<ArrayBuffer> {
  const parts: Uint8Array[] = [];
  const all = new Uint8Array(writes(some => parts.push(some.slice())));
  let at = 0;
  for (const some of parts) {
    all.set(some, at);
    at += some.length;
  }
  return all;
}

/** How many files were opened. */
let opened = 0;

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

/** What {@link joinIfcOpenShell} needs of `@aeco-dev/ifcopenshell`. */
export interface IfcOpenShell {
  EntityInstance: Function;
  File: Function & { fromString(text: string): any };
  schemaByName(name: string): any;
}

/**
 * Lets the functions of `@aeco-dev/ifcopenshell` that ask for its own classes take what this package gives, such as those of
 * its `api`. `instanceof` is true for it, and a geometry function that gets an entity gets it from a small file with only
 * what its shape needs. Call it once, with that package.
 */
export function joinIfcOpenShell({ EntityInstance, File, schemaByName }: IfcOpenShell): void {
  for (const [theirs, ours] of [[EntityInstance, Entity], [File, DataFile]] as const) {
    Object.defineProperty(theirs, Symbol.hasInstance, {
      configurable: true,
      value(this: Function, one: unknown): boolean { return Function.prototype[Symbol.hasInstance].call(this, one) || this === theirs && one instanceof ours; },
    });
  }
  Entity.prototype.declaration = function () { return schemaByName(this.file().schemaIdentifier()).declarationByName(this.isA()); };
  // Where IfcOpenShell has an entity in its memory. No function of it needs more than a few at once.
  const small: any[] = [];
  Object.defineProperty(Entity.prototype, 'ptr', {
    configurable: true,
    get(this: Entity) {
      const file = File.fromString(this.file().part([this]));
      small.push(file);
      if (small.length > 4) small.shift().dispose();
      return file.byId(this.id()).ptr;
    },
  });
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
  /** What each attribute can have. */
  types: string[];
  /** The class of its entities. */
  Entity: typeof Entity;
}

/** By schema: the classes that were asked for, by their number. All files of a schema have the same ones. */
const kinds = new Map<string, Kind[]>();

/**
 * An entity of a {@link DataFile}, or a value with a type. Its attributes and inverse attributes are properties, by the
 * names of the schema: `wall.Name`, and `wall.Name = 'It'` changes one. The attributes are there by position too: `wall[2]`.
 * It keeps nothing of what it has: that is in the file.
 */
export class Entity {
  [attribute: string]: any;

  // Private, so that a console and a test show the class and not the file.
  readonly #data: DataFile;
  readonly #kind: Kind;
  readonly #row: number;
  #value: Value;
  #words: Uint8Array | undefined;
  #id: number | undefined;
  /** Whether it is a value that `create()` made, and not one that an attribute has. */
  #isNew = false;

  /** @internal The row is `NONE` for a value with a type, and then `value` is that value and `words` the answer that it is. */
  constructor(data: DataFile, kind: Kind, row: number, value: Value = null, words?: Uint8Array) {
    this.#data = data;
    this.#kind = kind;
    this.#row = row;
    this.#value = value;
    this.#words = words;
    // a name that the class does not have throws, and does not get lost
    Object.preventExtensions(this);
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

  /** What an attribute can have: `STRING`, `DOUBLE`, `ENTITY INSTANCE`, `AGGREGATE OF INT`, and so on. */
  attributeType(attribute: string | number): string {
    const index = typeof attribute === 'number' ? attribute : this.#kind.attributes.indexOf(attribute);
    this.attributeName(index);
    return this.#kind.types[index]!;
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

  /** Gives an attribute a value, by its name or its position. The schema says what it can be. */
  set(attribute: string | number, value: unknown): void {
    const index = typeof attribute === 'number' ? attribute : this.#kind.attributes.indexOf(attribute);
    if (index < 0) throw new Error(this.#kind.inverses.includes(attribute as string) ? `${attribute} is an inverse attribute: change what refers to this` : `${this.isA(true)} has no attribute '${attribute}'`);
    this.attributeName(index);
    if (!this.#words) {
      this.#data.ask(SET, this.#row, index, 0, this.#data.json(value));
      return;
    }
    // what an attribute gives is a copy, so a change of it would get lost
    if (!this.#isNew) throw new Error('This is what an attribute has. Give the attribute another value');
    const one = this.#data.create(this.isA(), [value]);
    this.#value = one.#value;
    this.#words = one.#words;
  }

  /** @internal Says that `create()` made it. */
  asNew(): this {
    this.#isNew = true;
    return this;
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

  /** What no other entity of any file ever has. */
  identity(): number { return this.#data.serial * 2 ** 32 + this.#row; }

  /** @internal Its place in the file. */
  row(): number { return this.#row; }
}

function entityClassOf({ name, attributes, inverses }: Omit<Kind, 'Entity'>): typeof Entity {
  const One = class extends Entity {};
  const { prototype } = One;
  Object.defineProperty(One, 'name', { value: name });
  Object.defineProperty(prototype, Symbol.toStringTag, { value: name }); // the name that Chrome shows
  // A subcontext has these from the context that it is in, as in IfcOpenShell.
  const fromParent = name === 'IfcGeometricRepresentationSubContext' ? ['CoordinateSpaceDimension', 'Precision', 'WorldCoordinateSystem', 'TrueNorth'] : [];
  for (const [i, attribute] of attributes.entries()) {
    const set = function (this: Entity, value: unknown): void { this.set(i, value); };
    Object.defineProperty(prototype, i, { get(this: Entity) { return this.get(i); }, set });
    if (!(attribute in prototype)) Object.defineProperty(prototype, attribute, {
      get(this: Entity) {
        const value = this.get(i);
        return value === null && fromParent.includes(attribute) ? this.ParentContext?.[attribute] ?? null : value;
      },
      set,
    });
  }
  for (const inverse of inverses) if (!(inverse in prototype)) Object.defineProperty(prototype, inverse, {
    get(this: Entity) { return this.inverse(inverse); },
    set(this: Entity, value: unknown) { this.set(inverse, value); },
  });
  return One;
}

/**
 * The data of an IFC file, from an `.ifcdata`. Its changes are in memory until `save()`. Call `destroy()` when it is not
 * needed any more.
 */
export class DataFile {
  /** Units by their type, and entities to remove: the functions of IfcOpenShell keep them here. */
  units: Record<string, Entity> = {};
  toDelete: Set<Entity> | null = null;
  /** @internal No other file that was open has it. */
  readonly serial = ++opened;
  private readonly identifier: string;
  private readonly kinds: Kind[];
  /** The entities that are in use, by row, so that `===` compares them. */
  private readonly known = new Map<number, WeakRef<Entity>>();
  private readonly gone = new FinalizationRegistry<number>(row => {
    if (!this.known.get(row)?.deref()) this.known.delete(row);
  });

  /** @internal `open()` makes it. Another file can get its number in the session when this one is closed. */
  constructor(private readonly session: Session, private number: number | undefined) {
    this.identifier = (this.ask(ABOUT) as [string])[0];
    if (!kinds.has(this.identifier)) kinds.set(this.identifier, []);
    this.kinds = kinds.get(this.identifier)!;
  }

  /** @internal Asks a question about this file. */
  ask(question: number, a = 0, b = 0, c = 0, text?: string | Uint8Array): Value {
    const words = this.session.ask(this.open(), question, a, b, c, text);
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
    const [name, above, attributes, inverses, types] = this.ask(CLASS, line) as [string, string[], string[], string[], string[]];
    const kind = { name, above: new Set(above), attributes, inverses, types };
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

  /** @internal A value as the core takes it. */
  json(value: unknown): string {
    const file = this;
    return JSON.stringify(value ?? null, function (this: any, key: string): unknown {
      const one = this[key];
      if (typeof one === 'number' && !Number.isFinite(one)) throw new Error(`An attribute cannot be ${one}`);
      if (typeof one === 'bigint') return Number(one);
      if (one instanceof Set) return [...one];
      if (typeof one?.isA !== 'function') return one;
      if (!one.id()) return { type: one.isA(), value: one.wrappedValue };
      if (one.file() !== file) throw new Error(`${one} is in another file: add() it to this one first`);
      return { id: one.id() };
    });
  }

  /** The number of entities. */
  get count(): number { return (this.ask(ABOUT) as [string, number, number])[1]; }
  /** The highest id that an entity has or had. */
  get maxId(): number { return (this.ask(ABOUT) as [string, number, number])[2]; }

  /** The schema with its addendum: `IFC4X3_ADD2`. */
  schemaIdentifier(): string { return this.identifier; }
  /** The schema: `IFC4X3`. */
  schema(): string { return this.identifier.replace(/_ADD\d$/, ''); }

  /** The ids of all entities. */
  get ids(): number[] {
    const all: number[] = [];
    for (let from = 0, some; (some = this.ask(IDS, from) as number[]).length; from = some[some.length - 1]! + 1) for (const id of some) all.push(id);
    return all;
  }

  /** The classes that the file has entities of. */
  types(): string[] { return this.ask(TYPES) as string[]; }

  /** All entities, by id. */
  *[Symbol.iterator](): Generator<Entity> { for (const id of this.ids) yield this.byId(id); }

  /** The header of the `.ifc`. What is changed in it changes the file. */
  get stepHeader(): StepHeader {
    const values = this.ask(HEADER) as Value[];
    const group = (names: string[], first: number) => Object.defineProperties({}, Object.fromEntries(names.map((name, i) => [name, {
      enumerable: true,
      get: () => values[first + i],
      set: (value: unknown) => {
        this.ask(SET, NONE, first + i, 0, this.json(value));
        values[first + i] = value as Value;
      },
    }])));
    return {
      file_name: group(['name', 'time_stamp', 'author', 'organization', 'preprocessor_version', 'originating_system', 'authorization'], 2),
      file_description: group(['description', 'implementation_level'], 0),
    } as StepHeader;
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

  /** How often something refers to an entity. */
  getTotalInverses(entity: Entity): number { return this.getInverse(entity, { allowDuplicate: true }).length; }

  /** Whether all that refers to an entity has one of these ids. */
  isReferencedOnlyIn(entity: Entity, ids: Iterable<number>): boolean {
    const all = new Set(ids);
    return this.getInverse(entity, { allowDuplicate: true }).every(one => all.has(one.id()));
  }

  /** The ids of these that only entities with one of these ids refer to. */
  idsReferencedOnlyWithin(ids: Iterable<number>): number[] {
    const all = new Set(ids);
    return [...all].filter(id => this.isReferencedOnlyIn(this.byId(id), all));
  }

  /**
   * Makes an entity of a class, or a value of a type: `file.create('IfcWall', { Name: 'It' })`, `file.create('IfcLabel', ['It'])`.
   * The attributes have their names or their positions. Its id is the next one, if there is none given. A value is not in the
   * file: an attribute that gets it has a copy of it.
   */
  create(name: string, attributes: Record<string, unknown> | unknown[] = {}, id?: number): Entity {
    return (this.ask(CREATE, 0, 0, 0, this.json({ ...attributes, ...id && { id }, type: name })) as Entity).asNew();
  }

  /** Takes an entity away. An attribute that has it is null then, and a list has it no more. */
  remove(entity: Entity): void { entity.about(REMOVE); }

  /** The functions of IfcOpenShell say with these that they remove many. It is as fast without. */
  batch(): void {}
  unbatch(): void {}

  /** Copies an entity of another open file with all that it refers to, if that is not here yet, and gives the copy. */
  add(entity: Entity, id = 0): Entity {
    const other = entity.file();
    if (!entity.id()) return this.create(entity.isA(), [entity.wrappedValue]);
    if (!(other instanceof DataFile)) throw new Error('This entity is not of an .ifcdata');
    return this.ask(ADD, other.number, entity.row(), id) as Entity;
  }

  /** From here on the changes can be taken back. */
  beginTransaction(): void { this.ask(TRANSACTION, 0); }
  /** The changes since `beginTransaction()` stay. */
  endTransaction(): void { this.ask(TRANSACTION, 1); }
  /** Takes the changes since `beginTransaction()` back. */
  discardTransaction(): void { this.ask(TRANSACTION, 2); }

  /**
   * What goes behind the file for the changes: write it at the end of it, or make `new Blob([file, end])`. The file stays as it
   * is before that. It has nothing if there are no changes since the last time.
   */
  save(): Uint8Array<ArrayBuffer> {
    const number = this.open();
    return together(to => this.session.save(number, to));
  }

  /** The `.ifc` of the file with its changes. What was not changed has the same bytes as in the `.ifc` that it was made of. */
  toIfc(): Uint8Array<ArrayBuffer>;
  /** The same part by part, and gives its size. A part is only there during the call. */
  toIfc(to: (part: Uint8Array) => void): number;
  toIfc(to?: (part: Uint8Array) => void): Uint8Array<ArrayBuffer> | number {
    const number = this.open();
    return to ? this.session.unpack(number, to) : together(to => this.session.unpack(number, to));
  }

  /** The same as a text. */
  toString(): string { return new TextDecoder().decode(this.toIfc()); }

  /**
   * An `.ifc` with these entities and all that IfcOpenShell needs to make their shapes: what they refer to, their openings,
   * styles, materials and types, and what gives them a place. The ids are the same.
   */
  part(entities: Iterable<Entity>): string { return this.ask(PART, 0, 0, 0, JSON.stringify(Array.from(entities, one => one.id()))) as string; }

  private open(): number {
    if (this.number === undefined) throw new Error('This file is closed');
    return this.number;
  }

  /** Closes the file. What was not saved is gone. */
  destroy(): void {
    if (this.number !== undefined) this.session.close(this.number);
    this.number = undefined;
  }
}
