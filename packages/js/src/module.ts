// This file was generated with the assistance of an AI coding tool.
import type { Source } from './index.js';

/** What the WebAssembly module has. See `src/wasm/wasm.blood`. */
interface Exports {
  memory: WebAssembly.Memory;
  __wasm_call_ctors(): void;
  blood_alloc(size: number, align: number): number;
  blood_free(pointer: number, size: number): void;
  ifcdata_new(room: bigint): bigint;
  ifcdata_open(session: bigint, file: number, size: bigint): number;
  ifcdata_close(session: bigint, file: number): void;
  ifcdata_ask(session: bigint, file: number, question: number, a: number, b: number, c: number, text: number, size: number, out: number, room: number): number;
  ifcdata_answer(session: bigint, out: number, room: number): void;
  ifcdata_save(session: bigint, file: number): bigint;
  ifcdata_unpack(session: bigint, file: number): bigint;
  ifcdata_pack(session: bigint, file: number, size: bigint): bigint;
}

/** How many bytes of blocks all open files may keep in memory. */
const ROOM = 1 << 23;

let compiled: Promise<WebAssembly.Module> | undefined;

/** The module, from the file next to this one. */
function theModule(): Promise<WebAssembly.Module> {
  compiled ??= (async () => {
    const url = new URL('./ifcdata.wasm', import.meta.url);
    if (url.protocol === 'file:') return WebAssembly.compile((globalThis as any).process.getBuiltinModule('node:fs').readFileSync(url)); // Node
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url} did not load: ${response.status}`);
    return WebAssembly.compile(await response.arrayBuffer());
  })();
  compiled.catch(() => { compiled = undefined; }); // the next call tries again
  return compiled;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** The string that starts with its size at this word. */
export function textAt(words: Uint32Array, at: number): string {
  return decoder.decode(new Uint8Array(words.buffer, words.byteOffset + 4 * at + 4, words[at]! >>> 4));
}

/** An instance of the module, with its own memory. It has a session, and this is the disk of that. */
export class Session {
  /** By the number of the file. */
  private readonly sources: (Source | undefined)[] = [];
  /** What went wrong when a source was read. */
  private failure: unknown;
  /** Where answers go, and the texts of questions: how many bytes there is room for, and where. */
  private out = { size: 0, pointer: 0 };
  private text = { size: 0, pointer: 0 };
  private wasm!: Exports;
  private handle!: bigint;

  /** What gets the parts that are written. */
  private to: (part: Uint8Array) => void = () => {};

  static async create(): Promise<Session> {
    const session = new Session();
    const module = await theModule();
    const bytes = (at: number, size: number) => new Uint8Array(session.wasm.memory.buffer, at >>> 0, size >>> 0);
    session.wasm = (await WebAssembly.instantiate(module, { env: {
      ifcdata_host_read(file: number, at: bigint, into: number, size: number): number {
        try {
          session.sources[file]!.read(Number(at), bytes(into, size));
          return 1;
        } catch (error) {
          session.failure = error;
          return 0;
        }
      },
      ifcdata_host_write(at: number, size: number): void {
        try {
          if (!session.failure) session.to(bytes(at, size));
        } catch (error) {
          session.failure = error;
        }
      },
    } })).exports as unknown as Exports;
    session.wasm.__wasm_call_ctors();
    session.handle = session.wasm.ifcdata_new(BigInt(ROOM));
    session.makeRoom(session.out, 4096);
    session.makeRoom(session.text, 64);
    return session;
  }

  /** How many bytes it takes. */
  get memory(): number { return this.wasm.memory.buffer.byteLength; }

  private makeRoom(place: { size: number; pointer: number }, size: number): void {
    if (place.size >= size) return;
    if (place.size) this.wasm.blood_free(place.pointer, place.size);
    place.size = 2 * size;
    place.pointer = this.wasm.blood_alloc(place.size, 16) >>> 0;
  }

  /** A copy of the first words of the last answer. */
  private words(count: number): Uint32Array { return new Uint32Array(this.wasm.memory.buffer, this.out.pointer, count).slice(); }

  /** Throws why something did not work: what the source said, or the answer. */
  private fail(given: number): never {
    const count = -given;
    this.makeRoom(this.out, 4 * count);
    this.wasm.ifcdata_answer(this.handle, this.out.pointer, count);
    const error = this.failure ?? new Error(textAt(this.words(count), 0));
    this.failure = undefined;
    throw error;
  }

  /** Asks one of the questions of `src/store/ask.blood`. */
  ask(file: number, question: number, a = 0, b = 0, c = 0, text?: string | Uint8Array): Uint32Array {
    let size = 0;
    if (text) {
      const bytes = typeof text === 'string' ? encoder.encode(text) : text;
      size = bytes.length;
      this.makeRoom(this.text, size);
      new Uint8Array(this.wasm.memory.buffer, this.text.pointer, size).set(bytes);
    }
    const count = this.wasm.ifcdata_ask(this.handle, file, question, a, b, c, this.text.pointer, size, this.out.pointer, this.out.size / 4);
    if (count < 0) this.fail(count);
    if (4 * count > this.out.size) {
      this.makeRoom(this.out, 4 * count);
      this.wasm.ifcdata_answer(this.handle, this.out.pointer, count);
    }
    return this.words(count);
  }

  open(source: Source): number {
    const free = this.sources.indexOf(undefined);
    const file = free < 0 ? this.sources.length : free;
    this.sources[file] = source;
    const given = this.wasm.ifcdata_open(this.handle, file, BigInt(source.size));
    if (given < 0) {
      this.sources[file] = undefined;
      this.fail(given);
    }
    return file;
  }

  close(file: number): void {
    this.wasm.ifcdata_close(this.handle, file);
    this.sources[file] = undefined;
  }

  /** Opens a version or a draft of an open file as another file. */
  openVersion(file: number, question: number, name: string): number {
    const free = this.sources.indexOf(undefined);
    const number = free < 0 ? this.sources.length : free;
    this.sources[number] = this.sources[file];
    try { this.ask(file, question, number, 0, 0, name); } catch (error) {
      this.sources[number] = undefined;
      throw error;
    }
    return number;
  }

  /** Brings an open file and a shared one together, and gives the answer. If somebody has to be asked first, nothing changes. */
  sync(file: number, question: number, shared: Source, answers: string): Uint32Array {
    const number = this.open(shared);
    let words;
    try { words = this.ask(file, question, number, 0, 0, answers); } catch (error) {
      if (!(error instanceof WebAssembly.RuntimeError)) this.close(number);
      throw error;
    }
    // the first list has what to ask. Without it, the file is the shared one now, with what came behind that
    if (words[1]! >>> 4 === 0) this.sources[file] = shared;
    this.close(number);
    return words;
  }

  /** Gives `to` what this writes, part by part, and gives the size of it. */
  private write(to: (part: Uint8Array) => void, what: () => bigint): number {
    this.to = to;
    const size = Number(what());
    if (size < 0) this.fail(size);
    if (this.failure) {
      const error = this.failure;
      this.failure = undefined;
      throw error;
    }
    return size;
  }

  /** Writes the `.ifcdata` of an `.ifc`. */
  pack(ifc: Source, to: (part: Uint8Array) => void): number {
    this.sources[0] = ifc;
    return this.write(to, () => this.wasm.ifcdata_pack(this.handle, 0, BigInt(ifc.size)));
  }

  /** Writes what goes behind an open file for its changes. */
  save(file: number, to: (part: Uint8Array) => void): number { return this.write(to, () => this.wasm.ifcdata_save(this.handle, file)); }

  /** Writes the `.ifc` of an open file. */
  unpack(file: number, to: (part: Uint8Array) => void): number { return this.write(to, () => this.wasm.ifcdata_unpack(this.handle, file)); }
}
