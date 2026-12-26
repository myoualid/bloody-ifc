// This file was generated with the assistance of an AI coding tool.
import type { Input, Source } from './index.js';

/** A worker has this, and a page does not. */
declare const FileReaderSync: undefined | (new () => { readAsArrayBuffer(blob: Blob): ArrayBuffer });

/** Each read of a file or an address takes long. `ahead` is how many bytes it gets at least, for what reads most of it in order. */
export async function sourceOf(input: Input, ahead = 0): Promise<Source> {
  if (input instanceof ArrayBuffer) input = new Uint8Array(input);
  if (input instanceof Uint8Array) {
    const bytes = input;
    return { size: bytes.length, read(at, into) { into.set(bytes.subarray(at, at + into.length)); } };
  }
  if (!(input instanceof Blob || input instanceof URL || typeof input === 'string')) return input;
  if (typeof FileReaderSync === 'undefined') throw new Error('Only a worker can read a file or an address in parts. Do this in a worker, or give the bytes');
  let size: number;
  let part: (from: number, to: number) => ArrayBuffer;
  if (input instanceof Blob) {
    const blob = input;
    const reader = new FileReaderSync();
    size = blob.size;
    part = (from, to) => reader.readAsArrayBuffer(blob.slice(from, to));
  } else {
    const url = String(input);
    const head = await fetch(url, { method: 'HEAD' });
    if (!head.ok) throw new Error(`${url} did not load: ${head.status}`);
    size = Number(head.headers.get('content-length'));
    part = (from, to) => {
      const request = new XMLHttpRequest();
      request.open('GET', url, false);
      request.responseType = 'arraybuffer';
      request.setRequestHeader('Range', `bytes=${from}-${to - 1}`);
      request.send();
      // 200 is the whole file: this server does not give parts
      if (request.status !== 206) throw new Error(`${url} did not give a part of it: ${request.status}`);
      return request.response as ArrayBuffer;
    };
  }
  const parts: { from: number; to: number; bytes: Uint8Array }[] = [];
  return {
    size,
    read(at, into) {
      const end = at + into.length;
      let some = parts.find(({ from, to }) => from <= at && end <= to);
      if (!some) {
        const to = Math.max(end, Math.min(size, at + ahead));
        some = { from: at, to, bytes: new Uint8Array(part(at, to)) };
        if (parts.push(some) > 4 || !ahead) parts.shift();
      }
      into.set(some.bytes.subarray(at - some.from, end - some.from));
    },
  };
}
