/* This file was generated with the assistance of an AI coding tool. */
/* SPDX-License-Identifier: LGPL-3.0-or-later */

/* An IFC file as a store on a disk: an .ifcdata. This is all that a language needs to read one and to change it.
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
#ifndef __wasm__
int32_t ifcdata_open(uint64_t session, const uint8_t *path, size_t path_size);
#else
/* In WebAssembly the library has no files (`node build.mjs emscripten` makes it). The program says the number, from 1, and the size of
   a file, and has these two functions. The first one gives 0 if it cannot read so many bytes. The other one gets what
   ifcdata_save writes behind the file. */
int32_t ifcdata_open(uint64_t session, uint32_t file, uint64_t size);
int32_t ifcdata_host_read(uint32_t file, uint64_t from, uint8_t *into, size_t size);
void ifcdata_host_write(const uint8_t *bytes, size_t size);
#endif
void ifcdata_close(uint64_t session, uint32_t file);

/* Asks one of the questions below, and gives how many words the answer has. Puts them in `out`, as many as it has room for.
   If that is not all, ifcdata_answer gives the same answer again. A reason is also there, with less than 0 for its words. */
int32_t ifcdata_ask(uint64_t session, uint32_t file, uint32_t question, uint32_t a, uint32_t b, uint32_t c,
                    const uint8_t *text, size_t text_size, uint32_t *out, size_t room);
void ifcdata_answer(uint64_t session, uint32_t *out, size_t room);

/* Writes what is new since the last save behind the file, and gives how many bytes that are, or 0 if there is nothing new. What is
   in the file stays as it is, so a program that stops in between does no harm. Ask IFCDATA_SIGN before it. */
int64_t ifcdata_save(uint64_t session, uint32_t file);

/* Brings an open file, a copy, and the shared file at this path together, and saves both. What others saved comes first, then what
   is new here goes on top of it. The shared file only gets more: what is in it stays as it is. If there is none, it is made. Without
   a path it is the file itself, which several programs have open. A program that stops in between can do it once more.

   If others changed the same as somebody here, nothing changes, and somebody has to be asked. `answers` is JSON, or nothing at first.
   It says what stays by the ids of the things, and for all others: {"keep": {"12": "mine", "15": "theirs"}, "rest": "mine"}.

   It gives how many words the answer has, as ifcdata_ask does. The answer is a list. First come the questions, which are lists
   too: the id of the thing; "gone" if others took it away, "changed" if they changed it and it was taken away here, or "same" if
   both changed the same; the attribute, or null; what was done here; what the others did; who that was; and when. If there are
   any, that is all that counts. Then come: the ids that new entities had and have now; the rows that entities had and have now,
   where IFCDATA_NO_ROW is gone; the ids of what others changed, made or took away, and of what was let go here; how many saves
   came; how many went; two empty texts; and the ids of what these saves said and a stronger layer says something else about, which are
   not there if somebody has to be asked. */
int32_t ifcdata_sync(uint64_t session, uint32_t file, const uint8_t *path, size_t path_size, const uint8_t *answers, size_t answers_size,
                     uint32_t *out, size_t room);

/* Writes the .ifcdata of an .ifc, and gives its size. */
int64_t ifcdata_pack(uint64_t session, const uint8_t *ifc, size_t ifc_size, const uint8_t *path, size_t path_size);

/* Writes the .ifc of an open file with its changes, and gives its size. What was not changed has the same bytes as in the .ifc
   that it was made of. */
int64_t ifcdata_unpack(uint64_t session, uint32_t file, const uint8_t *path, size_t path_size);

/* The questions, and what changes a file. An entity is asked about by its row, which comes from an answer. */
enum {
  IFCDATA_ABOUT = 0,       /* the identifier of the schema, how many entities there are, and the last id */
  IFCDATA_TYPES = 1,       /* the names of the classes that have entities */
  IFCDATA_CLASS = 2,       /* the class or type with the number `a`, or with the name `text` if that is 0: its name, the names of
                              what is above it and its own in capitals, those of its attributes, those of its inverse
                              attributes, and what each attribute can have, as IfcOpenShell names it: "STRING", for example */
  IFCDATA_COUNT = 3,       /* how many entities the class `text` has, with those of the classes below it if `a` is not 1 */
  IFCDATA_BY_TYPE = 4,     /* these entities, class by class, and in a class by their ids */
  IFCDATA_PAGE = 5,        /* the entities of the class `text` and those below it, from place `a` until place `b`, in the order in
                              which they are stored: class by class, and what has a GlobalId as in the .ifc. New ones come last */
  IFCDATA_BY_ID = 6,       /* the entity with the id `a` */
  IFCDATA_BY_GUID = 7,     /* the entity with the GlobalId `text` */
  IFCDATA_IDS = 8,         /* some ids of entities from the id `a` on, which ascend. If there are none, there are no more */
  IFCDATA_ID = 9,          /* the id of the entity `a` */
  IFCDATA_ATTRIBUTE = 10,  /* the value of attribute `b` of the entity `a` */
  IFCDATA_ATTRIBUTES = 11, /* the values of all its attributes */
  IFCDATA_INVERSE = 12,    /* the entities that its inverse attribute `b` has */
  IFCDATA_REFERENCES = 13, /* what refers to it: each entity, and after it the position of the attribute that does */
  IFCDATA_TRAVERSE = 14,   /* the entity `a` with all that it refers to, up to the depth `b`. If `c` is 1, what is near comes first */
  IFCDATA_TEXT = 15,       /* the entity `a` as a text: `b` is IFCDATA_LINE, IFCDATA_STEP or IFCDATA_JSON */
  IFCDATA_HEADER = 16,     /* the attributes of FILE_DESCRIPTION, and then those of FILE_NAME */
  IFCDATA_PART = 17,       /* an .ifc with the entities of the ids in `text`, "[12, 15]", and what IfcOpenShell needs for their shapes */

  /* A value and an entity come in the JSON of IFCDATA_TEXT: an entity in a value is {"id": 12}, and a value with a type
     {"type": "IfcLabel", "value": "It"}. What the schema does not allow is refused. ifcdata_save keeps the changes. */
  IFCDATA_CREATE = 18,     /* makes the entity in `text`, {"type": "IfcWall", "Name": "It"}, and gives it. Its id is the next one if there
                              is no "id". A type gives a value, which is not in the file */
  IFCDATA_SET = 19,        /* gives attribute `b` of the entity `a` the value in `text`. With IFCDATA_NO_ROW as `a`, `b` is the
                              position in IFCDATA_HEADER */
  IFCDATA_REMOVE = 20,     /* takes the entity `a` away. What referred to it has null there, and a list has one less.
                              IFCDATA_RESTORE brings it back */
  IFCDATA_ADD = 21,        /* copies the entity `b` of the open file `a` of this session with all that it refers to, and gives it.
                              Its id is `c`, or the next one for 0 */
  IFCDATA_TRANSACTION = 22, /* starts a transaction with 0 as `a`. With 1 the changes since then stay, and with 2 they do not. It is
                              one action of the next save. `text` can say with 0 and with 1 what it is called, and the ids of the
                              entities that it is about: {"what": "Move the wall", "about": [12]} */
  IFCDATA_SIGN = 23,       /* says in `text` who the next saves are of, and when the next one is, in milliseconds since 1970:
                              {"who": "Ann", "when": 1790000000000} */
  IFCDATA_UNSAVE = 24,     /* takes the last save back, for who could not write what it gave. ifcdata_save does write it */
  IFCDATA_RESTORE = 25,    /* brings the entity with the id `a` back that was taken away, and gives it. What referred to it does that
                              again */
  IFCDATA_VERSIONS = 26,   /* the saves, from the first to the last. Each is how many bytes the file has with it, its name, when it
                              was or null, who it is of, its actions: what each is called, the ids of the entities that it is
                              about, and how many edits it has, and the names that people gave it. The front of the file with so
                              many bytes is that version of it. Then come the name of its layer, or null for the base; whether it
                              says nothing of its own, and only makes the model what the layers say; and the drafts that were taken
                              into it: the name, the title, who it was of, when, and the positions of what it did in the actions */

  /* A draft is changes that are in the file, but not part of the model yet. Only who made it has it, until it is shared. What says
     a version or a draft in `text` is its name, or the title that somebody gave it. Nothing at all is the file as it was first. */
  IFCDATA_DRAFTS = 27,     /* the drafts. Each is its name, title, when it was or null, who it is of, if it is shared, the name of the
                              version that it was made on, its actions as in IFCDATA_VERSIONS, its text, the name of its layer or
                              null, and the drafts that were taken into it, as there */
  IFCDATA_PUT_ASIDE = 28,  /* puts all that is new since the last save into a draft, and the model is as that save left it: {"title":
                              "Move the door"}. It can have a text of any program, and be shared: {"text": "", "shared": true}. With
                              the "name" of a draft that is there, that gets these. Gives the name. The next save has it */
  IFCDATA_TAKE = 29,       /* does what the draft {"name": ""} says on top of the model. The save that has it drops the draft. Gives what
                              to ask first, as ifcdata_sync does, and `text` can have the answers too. Then the old and the new id
                              of each new entity that has another one than in the draft. Its layer is the current one then */
  IFCDATA_DROP = 30,       /* drops the draft `text` */
  IFCDATA_NAME = 31,       /* gives the last version a name, or another one: {"title": "Tender", "name": ""}. What is new is saved first */
  IFCDATA_OPEN = 32,       /* opens the version or the draft `text`, and gives its number. It cannot be saved */
  IFCDATA_GO_BACK = 33,    /* makes all as it was in the version `text`. That is an action too, so nothing is lost. In a file with layers
                              what is new is saved first, and these and what each of them says are as in the version too. With 1 as `a`
                              it is only what the current layer says, and the others stay */
  IFCDATA_EDITS = 34,      /* the edits of the version or the draft `text`, in JSON: for each action {"what": "", "about": [12], "edits":
                              []}, and for each edit {"does": "set", "id": 12, "type": "IfcWall", "attribute": "Name", "had": "It",
                              "value": "That"}. It does "make", "set", "join" and "leave" for a list, "remove" or "restore" */
  /* 35 is a sync for a program that has no files: ifcdata_sync does it here */

  /* Above the base there can be layers, one above the other. A save is of the current layer. If two layers that are on say something
     about the same thing, the stronger one counts, which is the higher one. What says a layer in `text` is its name, or its title
     if no other one has that, and nothing at all is the base. */
  IFCDATA_LAYERS = 36,     /* the layers, from the weakest to the strongest. Each is its name, title, owner, if it is on, and its text */
  IFCDATA_PUT_LAYER = 37,  /* makes a layer: {"title": "Fire", "owner": "Cleo", "on": true, "above": "", "text": ""}. It is directly above
                              the layer in "above", where "" is the base, or without that above all others. With the "name" of a layer
                              that is there, that gets these, and {"name": "", "dropped": true} takes it out. The model is what the
                              layers say then. What is new is saved first. Gives the name. The next save has it */
  IFCDATA_LAYER = 38,      /* the name of the current layer, or null for the base. With 1 as `a`, `text` is the current one from here
                              on. It has to be on, and nothing may be new since the last save. A file that opens starts with the base.
                              If the current one goes off or is taken out, it stays the current one, and what is new cannot be saved
                              until it is on again, or until there is another one, which gets that */
  IFCDATA_COVERED = 39,    /* what layers that are on say and the model does not have, in JSON: for each {"layer": "", "id": 12, "type":
                              "IfcWall", "attribute": "Name", "member": null, "why": "covered", "by": "", "newer": true, "value": "It",
                              "shown": "That", "who": "Ben", "when": 1790000000000}. A "layer" that is null is the base, and that is
                              there only if it is "newer". An "attribute" that is null is that the entity is there, and "member" is
                              the id of the entity in the list that the attribute has. An inverse attribute has one value here:
                              "ContainedInStructure" is the storey that the entity is in. It is "covered" by the layer in "by", or
                              "gone" if what it is about, or what it needs, is not there. It is "newer" if who did that had not seen it
                              yet. "value" is what the layer says, and "shown" what the model has, or null if that is no simple value.
                              For a member without a GlobalId, such as a property, these are its attributes that are not the same in
                              both, or null if it is not there: {"NominalValue": {"type": "IfcLabel", "value": "REI 90"}} */
  IFCDATA_SAYS = 40,       /* all that the layer `text` says, in JSON: for each {"id": 12, "type": "IfcWall", "attribute": "Name", "member":
                              null, "version": "", "who": "Ben", "when": 1790000000000}, with the name of the version that said it */
  IFCDATA_LOOK = 41,       /* opens the model with only the layers {"layers": ["Fire"]} on, and gives its number. It cannot be saved */
  IFCDATA_FORGET = 42,     /* takes back what a layer says about an attribute: {"layer": "Fire", "id": 12, "attribute": "Name"}. Without
                              "attribute" it is all that it says about the entity, and with "member": 15 only that one in the list of
                              the attribute. If the layer made the entity, it is all or nothing. What is new is saved first. The next
                              save has it */
  IFCDATA_CONFIRM = 43,    /* the current layer says what the model has there now, so a weaker one does not change it any more: {"id": 12,
                              "attribute": "Name", "member": 15}, or without "attribute" that the entity is there. To set the value that
                              is there already does not say that. It is a change like any other */

  IFCDATA_ROWS = 44,       /* for who reads all of a file: what is in the rows from `a` until `b`. It is how many rows there are, and then
                              each entity that is there and its id, or with `c` 1 a list of the values of all its attributes. This is
                              much faster than to ask about each entity. Several sessions can read parts of a file at the same time.
                              Rows that follow each other are in several blocks, so to read all of them ask for the parts first */
  IFCDATA_PARTS = 45       /* the parts in which IFCDATA_ROWS gives all of a file with the least work: a list with three numbers for each,
                              a block, the first row and the one after the last. The parts of a block follow each other. Who reads them
                              in this order unpacks each block once, and needs little room */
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
