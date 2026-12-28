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

/** A save that is in a file. The first `size` bytes of the file are this version of it: `open()` opens them too. */
export interface Version {
  size: number;
  /** The SHA-256 of the save, in hexadecimal digits. No other save of any file has it. */
  name: string;
  /** Who it is of, or nothing if they did not say it. */
  who: string;
  when: Date | null;
  /** What was done, one after the other. */
  actions: Action[];
  /** The names that people gave it with `nameVersion()`. */
  titles: string[];
  /** The name of the layer that it is of, or null for the base. */
  layer: string | null;
  /** Whether it says nothing of its own, and only makes the model what the layers say. */
  settles: boolean;
  /** The drafts that were taken into it. */
  drafts: TakenDraft[];
}

/** What was done at once: what it is called, the ids of the entities that it is about, and how many edits it has. */
export interface Action { what: string; about: number[]; edits: number }

/** Changes that are in the file, but not part of the model yet. */
export interface Draft {
  /** What no other draft has. It gets another one when it changes. */
  name: string;
  title: string;
  who: string;
  when: Date | null;
  /** Whether a sync gives it to others. */
  shared: boolean;
  /** The name of the version that it was made on. */
  version: string;
  actions: Action[];
  /** What a program put there: a layer of USD, for example. */
  text: string;
  /** The name of the layer that it is of, or null for the base. */
  layer: string | null;
  /** The drafts that were taken into it. */
  drafts: TakenDraft[];
}

/** A draft that is part of a version or of another draft, and who made it. `actions` are the positions of what it did in the `actions` there. */
export interface TakenDraft { name: string; title: string; who: string; when: Date | null; actions: number[] }

/** What one person or one program is responsible for, above the base model and the layers that are weaker. */
export interface Layer {
  /** What no other layer has. It stays the same. */
  name: string;
  title: string;
  owner: string;
  /** Whether the model has what it says. */
  on: boolean;
  /** What a program put there. */
  text: string;
}

/** What a layer that is on says, and the model does not have. */
export interface Covered {
  /** The name of the layer that says it, or null for the base. */
  layer: string | null;
  /** The entity that it is about. */
  id: number;
  type: string;
  /** What of it, or null for that it is there. `ContainedInStructure` is the storey that it is in: such an inverse attribute has one value here. */
  attribute: string | null;
  /** The id of the entity in the list that the attribute has, or null for the attribute as such. */
  member: number | null;
  /** A stronger layer says something else, or what it is about, or what it needs, is not there. */
  why: 'covered' | 'gone';
  /** The name of the layer that does that, or null for the base. */
  by: string | null;
  /** Whether who did that had not seen it yet. */
  newer: boolean;
  /**
   * What the layer says, and what the model has. Null if it is no simple value. An entity is `{ id: 12, type: 'IfcWall' }`. For a member
   * without a GlobalId, such as a property, these are its attributes that are not the same in both:
   * `{ NominalValue: { type: 'IfcLabel', value: 'REI 90' } }`, or null if it is not there.
   */
  value: unknown;
  shown: unknown;
  who: string;
  when: Date | null;
}

/** Something that a layer says: that an entity is there, what an attribute of it has, or that a list of it has a member. As in {@link Covered}. */
export interface Said {
  id: number;
  type: string;
  attribute: string | null;
  member: number | null;
  /** The name of the version that said it. */
  version: string;
  who: string;
  when: Date | null;
}

/** What an edit of a version or a draft did. An entity in a value is `{ id: 12, type: 'IfcWall' }`. */
export interface Edit {
  does: 'make' | 'set' | 'join' | 'leave' | 'remove' | 'restore';
  id: number;
  type: string;
  attribute?: string;
  /** What the attribute had, if it is not very long. */
  had?: unknown;
  /** What it has now, or what came into a list or left it. A new entity has all its attributes here. */
  value?: unknown;
}

/** Something that others changed, and somebody here too. */
export interface Conflict {
  /** The id of the thing that it is about, in this file. */
  id: number;
  /** Others took it away; they changed it, and it was taken away here; or both changed the same. */
  why: 'gone' | 'changed' | 'same';
  /** What of it, or null for the thing as such. */
  attribute: string | null;
  /** What was done here, and what the others did, who, and when. */
  mine: string;
  theirs: string | null;
  who: string | null;
  when: Date | null;
}

/** What to do about conflicts: what is here stays, or what the others have. By the ids of the things, and for all others. */
export interface Answers { keep?: Record<number, 'mine' | 'theirs'>; rest?: 'mine' | 'theirs' }

/** What a sync did. */
export interface Synced {
  /** What somebody has to decide first. If there is any, nothing changed: call `sync()` again with the answers. */
  conflicts: Conflict[];
  /** The ids of what others changed, made or took away, and of what an answer let go here. */
  changed: number[];
  /** New entities of this file whose id somebody else took first: the id that they had, and the one that they have. */
  moved: Map<number, number>;
  /** How many saves came, and how many go. */
  received: number;
  sent: number;
  /** The ids of what these saves said, and a stronger layer says something else about: `DataFile.covered` has it. */
  covered: number[];
  /** What goes behind the shared file. */
  append: Uint8Array<ArrayBuffer>;
  /** What only the copy has: the drafts that are not shared. The copy is the shared file, then `append`, and then this. */
  own: Uint8Array<ArrayBuffer>;
}

// The questions, as `src/store/ask.blood` has them.
const ABOUT = 0, TYPES = 1, CLASS = 2, COUNT = 3, BY_TYPE = 4, PAGE = 5, BY_ID = 6, BY_GUID = 7, IDS = 8, ID = 9, ATTRIBUTE = 10, ATTRIBUTES = 11, INVERSE = 12, REFERENCES = 13, TRAVERSE = 14, TEXT = 15, HEADER = 16, PART = 17, CREATE = 18, SET = 19, REMOVE = 20, ADD = 21, TRANSACTION = 22, SIGN = 23, UNSAVE = 24, RESTORE = 25, VERSIONS = 26, DRAFTS = 27, PUT_ASIDE = 28, TAKE = 29, DROP = 30, NAME = 31, OPEN = 32, GO_BACK = 33, EDITS = 34, SYNC = 35, LAYERS = 36, PUT_LAYER = 37, LAYER = 38, COVERED = 39, SAYS = 40, LOOK = 41, FORGET = 42, CONFIRM = 43;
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
  #row: number;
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

  /** @internal Another place, after a sync. */
  moveTo(row: number): void {
    this.#row = row;
    this.#id = undefined;
  }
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

// What some answers have.
type Did = [string, number[], number];
type Took = [string, string, string, number | null, number[]];
type Asked = [number, Conflict['why'], string | null, string, string | null, string | null, number | null];
const dateOf = (when: number | null) => when === null ? null : new Date(when);
const actionOf = ([what, about, edits]: Did): Action => ({ what, about, edits });
const takenOf = ([name, title, who, when, actions]: Took): TakenDraft => ({ name, title, who, when: dateOf(when), actions });
/** A list in JSON. */
const parsed = (text: Value) => JSON.parse(text as string, (key, value) => key === 'when' ? dateOf(value) : value);
const conflictOf = ([id, why, attribute, mine, theirs, who, when]: Asked): Conflict => ({ id, why, attribute, mine, theirs, who, when: dateOf(when) });
const nameOf = (one: Version | Draft | Layer | string) => typeof one === 'string' ? one : one.name;
const idOf = (one: Entity | number) => typeof one === 'number' ? one : one.id();
const pairs = (all: number[]) => new Map(all.flatMap((one, i) => i % 2 ? [] : [[one, all[i + 1]!] as const]));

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
  ask(question: number, a = 0, b = 0, c = 0, text?: string | Uint8Array): Value { return this.read(this.session.ask(this.open(), question, a, b, c, text)); }

  /** The value of an answer, or the part of it that starts at this word. */
  private read(words: Uint32Array, at = 0): Value {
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

  /** Takes an entity away. An attribute that has it is null then, and a list has it no more. `restore()` brings it back. */
  remove(entity: Entity): void { entity.about(REMOVE); }

  /** Brings the entity with this id back that was taken away, also before the last save. What referred to it does that again. */
  restore(id: number): Entity { return this.ask(RESTORE, id) as Entity; }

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

  /**
   * From here on the changes can be taken back. They are one action of the next save: `what` is what it is called, "Move the wall",
   * and `about` are the entities that it is about.
   */
  beginTransaction(what = '', about: Iterable<Entity> = []): void { this.transact(0, what, about); }
  /** The changes since `beginTransaction()` stay. What it is called and what it is about can also come here. */
  endTransaction(what = '', about: Iterable<Entity> = []): void { this.transact(1, what, about); }
  /** Takes the changes since `beginTransaction()` back. */
  discardTransaction(): void { this.ask(TRANSACTION, 2); }

  private transact(how: number, what: string, about: Iterable<Entity>): void {
    const ids = Array.from(about, one => one.id());
    this.ask(TRANSACTION, how, 0, 0, what || ids.length ? JSON.stringify({ what, about: ids }) : undefined);
  }

  /**
   * What goes behind the file for what is new since the last save: write it at the end of it, or make `new Blob([file, end])`.
   * What is in the file stays as it is. It has nothing if there is nothing new. `who` says who it is of, and also counts for the
   * next saves. `when` is now if it is not there.
   *
   * The next save goes behind this one. So if these bytes could not be written, call `unsave()`, and the next save has them again.
   */
  save({ who, when = new Date() }: { who?: string; when?: Date } = {}): Uint8Array<ArrayBuffer> {
    const number = this.open();
    this.sign(who, when);
    return together(to => this.session.save(number, to));
  }

  /** Takes the last save back, for who could not write it. */
  unsave(): void { this.ask(UNSAVE); }

  /** The saves that the file has, from the first to the last. */
  get versions(): Version[] {
    return (this.ask(VERSIONS) as [number, string, number | null, string, Did[], string[], (string | null)?, boolean?, Took[]?][]).map(([size, name, when, who, actions, titles, layer = null, settles = false, drafts = []]) => ({
      size, name, who, when: dateOf(when), actions: actions.map(actionOf), titles, layer, settles, drafts: drafts.map(takenOf),
    }));
  }

  /** Gives the last version a name, or another one: "Tender". What is new is a save of its own first. The next `save()` has it. */
  nameVersion(title: string, version?: Version, { who }: { who?: string } = {}): void {
    this.sign(who);
    this.ask(NAME, 0, 0, 0, JSON.stringify({ title, name: version?.name }));
  }

  /**
   * Opens a version or a draft as a file of its own, to look at: a {@link Version}, a {@link Draft}, or the name that somebody gave it.
   * An empty name is the file as it was before its first save. It cannot be saved.
   */
  at(version: Version | Draft | string): DataFile { return new DataFile(this.session, this.session.openVersion(this.open(), OPEN, nameOf(version))); }

  /**
   * Makes all as it was in a version. That is a change like any other, so what was there in between stays in the history.
   *
   * In a file with layers these and what each of them says are as in the version too. With `layer` it is only what the current layer says,
   * and the others stay. What is new is a save of its own first, and `who` says who that and this is of. The next `save()` has it.
   */
  goBackTo(version: Version | string, { layer = false, who }: { layer?: boolean; who?: string } = {}): void {
    this.sign(who);
    this.ask(GO_BACK, layer ? 1 : 0, 0, 0, nameOf(version));
  }

  /** What a version or a draft did: its actions, each with its edits. */
  edits(version: Version | Draft | string): { what: string; about: number[]; edits: Edit[] }[] { return JSON.parse(this.ask(EDITS, 0, 0, 0, nameOf(version)) as string); }

  /** The drafts: changes that are in the file, but not part of the model yet. */
  get drafts(): Draft[] {
    return (this.ask(DRAFTS) as [string, string, number | null, string, boolean, string, Did[], string, (string | null)?, Took[]?][]).map(([name, title, when, who, shared, version, actions, text, layer = null, drafts = []]) => ({
      name, title, who, when: dateOf(when), shared, version, actions: actions.map(actionOf), text, layer, drafts: drafts.map(takenOf),
    }));
  }

  /**
   * Puts all that is new since the last save into a draft, and the model is as that save left it. Nobody else gets the draft until
   * it is `shared`. It is of the current layer. It gives its name. The next `save()` has it.
   */
  putAside(title: string, { text, shared, who }: { text?: string; shared?: boolean; who?: string } = {}): string {
    this.sign(who);
    return this.ask(PUT_ASIDE, 0, 0, 0, JSON.stringify({ title, text, shared })) as string;
  }

  /** Gives a draft another title or text, or shares it. It gives its new name. */
  changeDraft(draft: Draft | string, { title, text, shared, who }: { title?: string; text?: string; shared?: boolean; who?: string }): string {
    this.sign(who);
    return this.ask(PUT_ASIDE, 0, 0, 0, JSON.stringify({ name: nameOf(draft), title, text, shared })) as string;
  }

  /**
   * Does the changes of a draft, on top of what the model has now. They are new since the last save then, and the save that has them
   * drops the draft. If somebody changed the same since, it gives the conflicts and does nothing: call it again with the answers.
   * The layer of the draft is the current one then.
   */
  take(draft: Draft | string, answers: Answers = {}): { conflicts: Conflict[]; moved: Map<number, number> } {
    const [asked, moved] = this.ask(TAKE, 0, 0, 0, JSON.stringify({ name: nameOf(draft), ...answers })) as [Asked[], number[]];
    return { conflicts: asked.map(conflictOf), moved: pairs(moved) };
  }

  /** Takes a draft out of the file. */
  drop(draft: Draft | string): void { this.ask(DROP, 0, 0, 0, nameOf(draft)); }

  /** The layers above the base, from the weakest to the strongest. If two of them say something about the same thing, the stronger one counts. */
  get layers(): Layer[] { return (this.ask(LAYERS) as [string, string, string, boolean, string][]).map(([name, title, owner, on, text]) => ({ name, title, owner, on, text })); }

  /**
   * Makes a layer directly `above` another one, or above all others. An empty `above` is directly above the base. It is on, unless you
   * say something else. What is new is a save of its own first. It gives the name of the layer. The next `save()` has it.
   */
  addLayer(title: string, { owner, on, above, text, who }: { owner?: string; on?: boolean; above?: Layer | string; text?: string; who?: string } = {}): string {
    return this.putLayer({ title, owner, on, above, text }, who) as string;
  }

  /**
   * Gives a layer another title, owner or text, switches it on or off, or puts it directly `above` another one. The model is what the
   * layers say then. What is new is a save of its own first. The next `save()` has it.
   */
  changeLayer(layer: Layer | string, { title, owner, on, above, text, who }: { title?: string; owner?: string; on?: boolean; above?: Layer | string; text?: string; who?: string }): void {
    this.putLayer({ name: nameOf(layer), title, owner, on, above, text }, who);
  }

  /** Takes a layer out: the model has nothing of it any more. The versions from before still have it. */
  dropLayer(layer: Layer | string, { who }: { who?: string } = {}): void { this.putLayer({ name: nameOf(layer), dropped: true }, who); }

  private putLayer({ above, ...its }: Partial<Layer> & { above?: Layer | string; dropped?: boolean }, who?: string): Value {
    this.sign(who);
    return this.ask(PUT_LAYER, 0, 0, 0, JSON.stringify({ ...its, above: above && nameOf(above) }));
  }

  /**
   * The current layer, or null for the base: what is changed from here on is of it. Give it a {@link Layer}, or the name or the title of
   * one that is on. If two have that title, it has to be the name. Save before that. A file that opens starts with the base.
   *
   * If somebody switches it off or takes it out, it stays the current one with `on` false, and new changes cannot be saved. Then switch it
   * on again, or make another one the current one, and they are of that.
   */
  get layer(): Layer | null {
    const name = this.ask(LAYER) as string | null;
    return name === null ? null : this.layers.find(one => one.name === name) ?? { name, title: '', owner: '', on: false, text: '' };
  }
  set layer(layer: Layer | string | null) { this.ask(LAYER, 1, 0, 0, layer === null ? '' : nameOf(layer)); }

  /**
   * What layers that are on say, and the model does not have, because a stronger one says something else, or because what it needs is not
   * there. Nothing of it is lost. What is new shows in the model until the next `save()`, and is in here after it.
   */
  get covered(): Covered[] { return parsed(this.ask(COVERED)); }

  /** All that a layer says. What is new is in it after the next `save()`. */
  says(layer: Layer | string): Said[] { return parsed(this.ask(SAYS, 0, 0, 0, nameOf(layer))); }

  /** Opens the model with only these layers on, as a file of its own, to look at. With none it is the base. It cannot be saved. */
  look(layers: Layer | string | readonly (Layer | string)[]): DataFile {
    return new DataFile(this.session, this.session.openVersion(this.open(), LOOK, JSON.stringify({ layers: [layers].flat().map(nameOf) })));
  }

  /**
   * Takes back what a layer says about an attribute of an entity, or without an attribute all that it says about the entity. What a
   * weaker layer says counts then. With a `member` it is only about that one in the list of the attribute: a property of a property set,
   * for example. If the entity is not in the model, give its id. If the layer made the entity, it is all or nothing. What `says()` and
   * `covered` have for these three can come in here as it is. What is new is a save of its own first. The next `save()` has it.
   */
  forget(layer: Layer | string, entity: Entity | number, attribute?: string | null, { member, who }: { member?: Entity | number | null; who?: string } = {}): void {
    this.sign(who);
    this.ask(FORGET, 0, 0, 0, JSON.stringify({ layer: nameOf(layer), id: idOf(entity), attribute, member: member && idOf(member) }));
  }

  /**
   * The current layer says what the model has there now, so a weaker one does not change it any more: an attribute of an entity, a `member` of
   * the list in it, or without an attribute that the entity is there. To set the value that is there already does not say that. It is a
   * change like any other: `save()` it.
   */
  confirm(entity: Entity | number, attribute?: string | null, { member }: { member?: Entity | number | null } = {}): void {
    this.ask(CONFIRM, 0, 0, 0, JSON.stringify({ id: idOf(entity), attribute, member: member && idOf(member) }));
  }

  /**
   * Brings this file, a copy, and a shared file together. What others saved comes first, then what is new here goes on top of it. This
   * file has all of it then, and what `append` has goes behind the shared file: only ever add to that, and write it at once.
   *
   * If others changed the same in the same layer as somebody here, it gives the `conflicts` and does nothing. Ask, and call it again
   * with the answers. Between two layers it asks nothing: the stronger one counts.
   *
   * If somebody else wrote to the shared file in between, what you append does nothing there. The next sync sees that and gives it
   * again, on top of theirs. So sync again after you wrote, until it has nothing to `append`.
   */
  async sync(shared: Input, { who, when = new Date(), keep, rest }: Answers & { who?: string; when?: Date } = {}): Promise<Synced> {
    const source = await sourceOf(shared);
    this.sign(who, when);
    const words = this.session.sync(this.open(), SYNC, source, JSON.stringify({ keep, rest }));
    // where each value of the answer starts
    const starts: number[] = [];
    let at = 1;
    for (let left = words[0]! >>> 4; left; left--) {
      starts.push(at);
      for (let values = 1; values; values--) {
        const cell = words[at++]!, number = cell >>> 4, kind = cell & 15;
        if (kind === 2) at++;
        else if (kind >= 3 && kind <= 5) at += (number + 3) >> 2;
        else if (kind === 6 || kind === 8) at += 2;
        else if (kind === 10) values += number;
        else if (kind === 11) values++;
      }
    }
    const [asked, moved, rows, changed, received, sent] = starts.slice(0, 6).map(at => this.read(words, at)) as [Asked[], number[], number[], number[], number, number];
    // these two are bytes, and no text
    const [append, own] = starts.slice(6, 8).map(at => new Uint8Array(words.buffer, 4 * at + 4, words[at]! >>> 4).slice()) as [Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>];
    const covered = starts.length > 8 ? this.read(words, starts[8]!) as number[] : [];
    if (rows.length || moved.length) this.moveRows(pairs(rows));
    return { conflicts: asked.map(conflictOf), changed, moved: pairs(moved), received, sent, covered, append, own };
  }

  /** Gives the entities that are in use the rows that they have after a sync. Also one that stays in its row can have a new id. */
  private moveRows(rows: Map<number, number>): void {
    const all = [...this.known].flatMap(([row, one]) => one.deref() ? [[rows.get(row) ?? row, one] as const] : []);
    this.known.clear();
    for (const [row, one] of all) {
      one.deref()?.moveTo(row);
      if (row !== NONE) this.known.set(row, one);
    }
  }

  private sign(who?: string, when = new Date()): void { this.ask(SIGN, 0, 0, 0, JSON.stringify({ who, when: when.getTime() })); }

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
