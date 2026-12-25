// This file was generated with the assistance of an AI coding tool.
import type { Input, Source } from './index.js';

/** A worker has this, and a page does not. */
declare const FileReaderSync: undefined | (new () => { readAsArrayBuffer(blob: Blob): ArrayBuffer });

export async function sourceOf(input: Input): Promise<Source> {
  if (input instanceof ArrayBuffer) input = new Uint8Array(input);
  if (input instanceof Uint8Array) {
    const bytes = input;
    return { size: bytes.length, read(at, into) { into.set(bytes.subarray(at, at + into.length)); } };
  }
  if (!(input instanceof Blob || input instanceof URL || typeof input === 'string')) return input;
  if (typeof FileReaderSync === 'undefined') throw new Error('Only a worker can read a file or an address in parts. Do this in a worker, or give the bytes');
  if (input instanceof Blob) {
    const blob = input;
    const reader = new FileReaderSync();
    return { size: blob.size, read(at, into) { into.set(new Uint8Array(reader.readAsArrayBuffer(blob.slice(at, at + into.length)))); } };
  }
  const url = String(input);
  const head = await fetch(url, { method: 'HEAD' });
  if (!head.ok) throw new Error(`${url} did not load: ${head.status}`);
  return {
    size: Number(head.headers.get('content-length')),
    read(at, into) {
      const request = new XMLHttpRequest();
      request.open('GET', url, false);
      request.responseType = 'arraybuffer';
      request.setRequestHeader('Range', `bytes=${at}-${at + into.length - 1}`);
      request.send();
      // 200 is the whole file: this server does not give parts
      if (request.status !== 206) throw new Error(`${url} did not give a part of it: ${request.status}`);
      into.set(new Uint8Array(request.response as ArrayBuffer));
    },
  };
}
