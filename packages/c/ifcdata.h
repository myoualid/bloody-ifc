/* This file was generated with the assistance of an AI coding tool. */
/* SPDX-License-Identifier: LGPL-3.0-or-later */

/* An IFC file as a store on a disk: an .ifcdata. This is all that a language needs to read one.
   https://myoualid.github.io/bloody-ifc/ explains it. */

#ifndef IFCDATA_H
#define IFCDATA_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/* A session has files that are open, and they share the memory that it has for blocks. One thread at a time uses a session.
   All text is UTF-8, with its size and without a 0 at the end.

   A function that gives less than 0 did not work. Then the answer of the session is the reason, as a string. If it gives 0,
   the library has a fault, and the session is of no use any more. */

/* Makes a session that keeps up to `room` bytes of blocks in memory. IFCDATA_ROOM is enough for most. */
uint64_t ifcdata_new(uint64_t room);
#define IFCDATA_ROOM 8388608u

/* Closes all files of a session, and the session. */
void ifcdata_free(uint64_t session);

/* Opens an .ifcdata and gives its number, from 1. It reads where everything is, and nothing more. */
int32_t ifcdata_open(uint64_t session, const uint8_t *path, size_t path_size);
void ifcdata_close(uint64_t session, uint32_t file);

/* Asks one of the questions below, and gives how many words the answer has. Puts them in `out`, as many as it has room for.
   If that is not all, ifcdata_answer gives the same answer again. A reason is also there, with less than 0 for its words. */
int32_t ifcdata_ask(uint64_t session, uint32_t file, uint32_t question, uint32_t a, uint32_t b, uint32_t c,
                    const uint8_t *text, size_t text_size, uint32_t *out, size_t room);
void ifcdata_answer(uint64_t session, uint32_t *out, size_t room);

/* Writes the .ifcdata of an .ifc, and gives its size. */
int64_t ifcdata_pack(uint64_t session, const uint8_t *ifc, size_t ifc_size, const uint8_t *path, size_t path_size);

/* Writes the .ifc of an open file, and gives its size. */
int64_t ifcdata_unpack(uint64_t session, uint32_t file, const uint8_t *path, size_t path_size);

/* The questions. An entity is asked about by its row, which comes from an answer. */
enum {
  IFCDATA_ABOUT = 0,       /* the identifier of the schema, how many entities there are, and the last id */
  IFCDATA_TYPES = 1,       /* the names of the classes that have entities */
  IFCDATA_CLASS = 2,       /* the class or type with the number `a`, or with the name `text` if that is 0: its name, the names of
                              what is above it and its own in capitals, those of its attributes, and of its inverse attributes */
  IFCDATA_COUNT = 3,       /* how many entities the class `text` has, with those of the classes below it if `a` is not 1 */
  IFCDATA_BY_TYPE = 4,     /* these entities, class by class, and in a class by their ids */
  IFCDATA_PAGE = 5,        /* the entities of the class `text` and those below it, from place `a` until place `b`, in the order in
                              which they are stored: class by class, and what has a GlobalId as in the .ifc */
  IFCDATA_BY_ID = 6,       /* the entity with the id `a` */
  IFCDATA_BY_GUID = 7,     /* the entity with the GlobalId `text` */
  IFCDATA_IDS = 8,         /* part `a` of the ids of all entities, which ascend. After the last part there is one without any */
  IFCDATA_ID = 9,          /* the id of the entity `a` */
  IFCDATA_ATTRIBUTE = 10,  /* the value of attribute `b` of the entity `a` */
  IFCDATA_ATTRIBUTES = 11, /* the values of all its attributes */
  IFCDATA_INVERSE = 12,    /* the entities that its inverse attribute `b` has */
  IFCDATA_REFERENCES = 13, /* what refers to it: each entity, and after it the position of the attribute that does */
  IFCDATA_TRAVERSE = 14,   /* the entity `a` with all that it refers to, up to the depth `b`. If `c` is 1, what is near comes first */
  IFCDATA_TEXT = 15,       /* the entity `a` as a text: `b` is IFCDATA_LINE, IFCDATA_STEP or IFCDATA_JSON */
  IFCDATA_HEADER = 16      /* the attributes of FILE_DESCRIPTION, and then those of FILE_NAME */
};

enum { IFCDATA_LINE = 0, IFCDATA_STEP = 1, IFCDATA_JSON = 2 };

/* Asks for the text or the traversal of a value with a type: this as `a`, and the words of the value as `text`. */
#define IFCDATA_NO_ROW 0xffffffffu

/* An answer is one value. The lowest 4 bits of its first word are its kind, and the other 28 are its number. */
enum {
  IFCDATA_NULL = 0,
  IFCDATA_DERIVED = 1, /* a * in the .ifc */
  IFCDATA_ROW = 2,     /* an entity: its row. The next word is the number of its class */
  IFCDATA_STRING = 3,  /* how many bytes follow, four in each word, the lowest first. It is the same for the next two */
  IFCDATA_ENUM = 4,
  IFCDATA_BINARY = 5,  /* the digits as the .ifc has them */
  IFCDATA_REAL = 6,    /* the two halves of a double follow, the lowest first */
  IFCDATA_INTEGER = 7, /* the number itself, with its sign */
  IFCDATA_LARGE = 8,   /* an integer of more than 28 bits: as a real */
  IFCDATA_LOGICAL = 9, /* 0 false, 1 true, 2 unknown */
  IFCDATA_LIST = 10,   /* how many values follow */
  IFCDATA_TYPED = 11   /* the number of its type. One value follows */
};

#ifdef __cplusplus
}
#endif

#endif
