/* This file was generated with the assistance of an AI coding tool. */
/* SPDX-License-Identifier: LGPL-3.0-or-later */

/* The heap of Blood is the heap of Emscripten. This is a part of libifcdata.a (see build.mjs). */

#include <stddef.h>

void *malloc(size_t size);
void free(void *block);
int posix_memalign(void **block, size_t align, size_t size);

void *__blood_wasm_alloc(size_t size, size_t align) {
  void *block;
  if (align <= 8) return malloc(size);
  return posix_memalign(&block, align, size) == 0 ? block : NULL;
}

void __blood_wasm_free(void *block) { free(block); }
