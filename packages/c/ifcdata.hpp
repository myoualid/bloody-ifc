// This file was generated with the assistance of an AI coding tool.
// SPDX-License-Identifier: LGPL-3.0-or-later

// An IFC file as a store on a disk, for C++17. It is all in this header, on the functions of ifcdata.h.
//
//   ifcdata::pack("house.ifc", "house.ifcdata");
//   ifcdata::File file("house.ifcdata");
//   for (const auto &wall : file.by_type("IfcWall")) std::cout << wall.id() << " " << wall.get("Name").text() << "\n";
//   file.by_id(12).set("Name", "\"It\"");
//   file.save();
//
// A new value is JSON: an entity in it is {"id": 12}, and a value with a type {"type": "IfcLabel", "value": "It"}.
//
// What does not work throws a std::runtime_error with the reason. One thread at a time uses a file and what comes from it.

#ifndef IFCDATA_HPP
#define IFCDATA_HPP

#include "ifcdata.h"

#include <chrono>
#include <cstring>
#include <filesystem>
#include <memory>
#include <optional>
#include <stdexcept>
#include <string>
#include <string_view>
#include <unordered_map>
#include <utility>
#include <vector>

namespace ifcdata {

/// A class of the schema, or a type.
struct Class {
  std::string name;
  /// The names of what is above it and its own, in capitals.
  std::vector<std::string> above;
  std::vector<std::string> attributes;
  std::vector<std::string> inverses;
  /// What each attribute can have: "STRING", for example.
  std::vector<std::string> types;
};

class Value;
class Entity;

namespace detail {

/// Of a text. A path has another kind of text from C++20 on.
template <class Text> const uint8_t *bytes(const Text &text) { return reinterpret_cast<const uint8_t *>(text.data()); }

/// The string that starts with its size at this word.
inline std::string_view text_at(const std::vector<uint32_t> &words, size_t at) {
  return {reinterpret_cast<const char *>(words.data() + at + 1), words[at] >> 4};
}

/// After the value that starts here.
inline size_t after(const std::vector<uint32_t> &words, size_t at) {
  for (size_t left = 1; left > 0; left--) {
    const uint32_t kind = words[at] & 15, number = words[at] >> 4;
    at++;
    if (kind == IFCDATA_ROW) at++;
    else if (kind == IFCDATA_STRING || kind == IFCDATA_ENUM || kind == IFCDATA_BINARY) at += (size_t(number) + 3) / 4;
    else if (kind == IFCDATA_REAL || kind == IFCDATA_LARGE) at += 2;
    else if (kind == IFCDATA_LIST) left += number;
    else if (kind == IFCDATA_TYPED) left++;
  }
  return at;
}

struct Session {
  uint64_t handle;

  explicit Session(uint64_t room) : handle(ifcdata_new(room)) {}
  Session(const Session &) = delete;
  Session &operator=(const Session &) = delete;
  ~Session() { ifcdata_free(handle); }
};

/// An open file, and the session that it is in.
struct Store {
  std::shared_ptr<Session> owner;
  uint64_t session;
  uint32_t file = 0;
  std::unordered_map<uint32_t, Class> classes;
  /// The rows that entities got in each sync.
  std::vector<std::unordered_map<uint32_t, uint32_t>> moves;

  explicit Store(std::shared_ptr<Session> in) : owner(std::move(in)), session(owner->handle) {}
  Store(const Store &) = delete;
  Store &operator=(const Store &) = delete;
  ~Store() { if (file) ifcdata_close(session, file); }

  /// Gives what a function gave, or throws the reason.
  int64_t check(int64_t given) const {
    if (given > 0) return given;
    std::vector<uint32_t> why(static_cast<size_t>(-given));
    ifcdata_answer(session, why.data(), why.size());
    throw std::runtime_error(why.empty() ? "ifcdata has a fault" : std::string(text_at(why, 0)));
  }

  std::vector<uint32_t> ask(uint32_t question, uint32_t a = 0, uint32_t b = 0, uint32_t c = 0, std::string_view text = {}) const {
    return answer([&](uint32_t *out, size_t room) { return ifcdata_ask(session, file, question, a, b, c, bytes(text), text.size(), out, room); });
  }

  /// What a function answers that puts words where it is told to.
  template <class Ask> std::vector<uint32_t> answer(Ask some) const {
    std::vector<uint32_t> words(64);
    const auto count = static_cast<size_t>(check(some(words.data(), words.size())));
    const bool all = count <= words.size();
    words.resize(count);
    if (!all) ifcdata_answer(session, words.data(), count);
    return words;
  }

  const Class &class_of(uint32_t number) {
    const auto known = classes.find(number);
    if (known != classes.end()) return known->second;
    const auto words = ask(IFCDATA_CLASS, number);
    Class one;
    one.name = text_at(words, 1);
    size_t at = after(words, 1);
    for (auto *names : {&one.above, &one.attributes, &one.inverses, &one.types}) {
      const uint32_t count = words[at++] >> 4;
      for (uint32_t i = 0; i < count; i++, at = after(words, at)) names->emplace_back(text_at(words, at));
    }
    return classes.emplace(number, std::move(one)).first->second;
  }
};

/// A text as JSON.
inline std::string json(std::string_view text) {
  const std::string_view digits = "0123456789abcdef";
  std::string all = "\"";
  for (const char one : text) {
    const auto byte = static_cast<unsigned char>(one);
    if (byte < 32) (all += "\\u00") += {digits[byte >> 4], digits[byte & 15]};
    else {
      if (one == '"' || one == '\\') all += '\\';
      all += one;
    }
  }
  return all + '"';
}

/// The values of a list in JSON. For an object these are each name, and after it its value.
inline std::vector<std::string_view> parts(std::string_view json) {
  std::vector<std::string_view> all;
  size_t deep = 0, start = 1;
  bool quoted = false;
  for (size_t at = 0; at < json.size(); at++) {
    const char one = json[at];
    if (quoted) {
      if (one == '\\') at++;
      else quoted = one != '"';
    } else if (one == '"') quoted = true;
    else if (one == '[' || one == '{') deep++;
    else if ((one == ',' || one == ':') && deep == 1) {
      all.push_back(json.substr(start, at - start));
      start = at + 1;
    } else if ((one == ']' || one == '}') && --deep == 0 && at > start) all.push_back(json.substr(start, at - start));
  }
  return all;
}

/// The text of a string in JSON, or nothing for null.
inline std::string text_of(std::string_view json) {
  std::string all;
  if (json.empty() || json[0] != '"') return all;
  for (size_t at = 1; at + 1 < json.size(); at++) {
    if (json[at] != '\\') {
      all += json[at];
      continue;
    }
    const char one = json[++at];
    const auto place = std::string_view("bfnrt").find(one);
    if (one == 'u') {
      // the library has only control characters like this
      all += static_cast<char>(std::stoul(std::string(json.substr(at + 1, 4)), nullptr, 16));
      at += 4;
    } else all += place == std::string_view::npos ? one : "\b\f\n\r\t"[place];
  }
  return all;
}

/// What the library says about one thing in JSON.
struct Told {
  std::unordered_map<std::string_view, std::string_view> all;

  explicit Told(std::string_view json) {
    const auto some = parts(json);
    for (size_t i = 0; i + 1 < some.size(); i += 2) all.emplace(some[i].substr(1, some[i].size() - 2), some[i + 1]);
  }
  /// As JSON.
  std::string_view operator[](std::string_view name) const {
    const auto found = all.find(name);
    return found == all.end() ? "null" : found->second;
  }
  std::string text(std::string_view name) const { return text_of((*this)[name]); }
  /// 0 for null.
  double number(std::string_view name) const { return (*this)[name] == "null" ? 0 : std::stod(std::string((*this)[name])); }
};

/// Whether a class is or is below the one with this name, in any case.
inline bool is_a(const Class &one, std::string_view name) {
  for (const auto &above : one.above) {
    bool same = above.size() == name.size();
    for (size_t i = 0; same && i < name.size(); i++) same = above[i] == (name[i] >= 'a' && name[i] <= 'z' ? name[i] - 32 : name[i]);
    if (same) return true;
  }
  return false;
}

} // namespace detail

/// What an attribute has.
class Value {
public:
  enum class Kind {
    Null = IFCDATA_NULL, Derived = IFCDATA_DERIVED, Entity = IFCDATA_ROW, String = IFCDATA_STRING, Enumeration = IFCDATA_ENUM, Binary = IFCDATA_BINARY,
    Real = IFCDATA_REAL, Integer = IFCDATA_INTEGER, LargeInteger = IFCDATA_LARGE, Logical = IFCDATA_LOGICAL, List = IFCDATA_LIST, Typed = IFCDATA_TYPED
  };

  Value(std::shared_ptr<detail::Store> store, std::shared_ptr<const std::vector<uint32_t>> words) : store_(std::move(store)), words_(std::move(words)), at_(0), moved_(store_->moves.size()) {}

  Kind kind() const { return static_cast<Kind>(word() & 15); }
  /// Whether it has no value: $ or * in the .ifc.
  bool is_null() const { return kind() == Kind::Null || kind() == Kind::Derived; }
  /// Of a string or an enumeration, or the digits of a binary value. It is there as long as this value is, or a copy of it.
  std::string_view text() const {
    if (kind() != Kind::String && kind() != Kind::Enumeration && kind() != Kind::Binary) wrong("a text");
    return detail::text_at(*words_, at_);
  }
  /// Of a real or an integer.
  double number() const {
    if (kind() == Kind::Integer) return static_cast<int32_t>(word()) >> 4;
    if (kind() != Kind::Real && kind() != Kind::LargeInteger) wrong("a number");
    const uint64_t bits = (*words_)[at_ + 1] | static_cast<uint64_t>((*words_)[at_ + 2]) << 32;
    double value;
    std::memcpy(&value, &bits, sizeof value);
    return value;
  }
  /// Of a boolean or a logical value. It is empty for unknown.
  std::optional<bool> logical() const {
    if (kind() != Kind::Logical) wrong("a logical value");
    return word() >> 4 == 2 ? std::nullopt : std::optional<bool>(word() >> 4 == 1);
  }
  inline Entity entity() const;
  /// The values of a list.
  std::vector<Value> items() const {
    if (kind() != Kind::List) wrong("a list");
    std::vector<Value> all;
    size_t at = at_ + 1;
    for (uint32_t i = 0; i < word() >> 4; i++, at = detail::after(*words_, at)) all.push_back(part(at));
    return all;
  }
  /// The type of a value that has one, such as IfcLabel, and that value without it.
  const Class &type() const {
    if (kind() != Kind::Typed) wrong("a value with a type");
    return store_->class_of(word() >> 4);
  }
  Value value() const {
    type();
    return part(at_ + 1);
  }

private:
  uint32_t word() const { return (*words_)[at_]; }
  Value part(size_t at) const {
    Value one = *this;
    one.at_ = at;
    return one;
  }
  [[noreturn]] void wrong(const char *what) const { throw std::runtime_error(std::string("The value is not ") + what); }

  std::shared_ptr<detail::Store> store_;
  std::shared_ptr<const std::vector<uint32_t>> words_;
  size_t at_;
  /// How many syncs moved entities when this was asked.
  size_t moved_;
  friend class Entity;
};

/// An entity of a file. The file stays open as long as there is one.
class Entity {
public:
  Entity(std::shared_ptr<detail::Store> store, uint32_t row, uint32_t line, size_t moved) : store_(std::move(store)), row_(row), line_(line), moved_(moved) {}

  /// Its number in the .ifc.
  uint32_t id() const { return static_cast<uint32_t>(answer(IFCDATA_ID).number()); }
  /// The name of its class.
  const std::string &is_a() const { return class_of().name; }
  /// Whether it is of this class or of one below it.
  bool is_a(std::string_view name) const { return detail::is_a(class_of(), name); }
  /// Its class, with the names of its attributes and inverse attributes.
  const Class &class_of() const { return store_->class_of(line_); }

  Value get(uint32_t attribute) const { return answer(IFCDATA_ATTRIBUTE, attribute); }
  Value get(std::string_view attribute) const { return get(place(class_of().attributes, attribute)); }
  /// The values of all its attributes.
  std::vector<Value> values() const { return answer(IFCDATA_ATTRIBUTES).items(); }
  std::vector<Entity> inverse(std::string_view name) const { return entities(answer(IFCDATA_INVERSE, place(class_of().inverses, name))); }
  /// What refers to it, with the position of the attribute that does.
  std::vector<std::pair<Entity, uint32_t>> references() const {
    std::vector<std::pair<Entity, uint32_t>> all;
    const auto items = answer(IFCDATA_REFERENCES).items();
    for (size_t i = 0; i < items.size(); i += 2) all.emplace_back(items[i].entity(), static_cast<uint32_t>(items[i + 1].number()));
    return all;
  }
  /// It and all that it refers to, up to a depth: entities, and values with a type.
  std::vector<Value> traverse(uint32_t depth = 0xffffffffu, bool breadth_first = false) const { return answer(IFCDATA_TRAVERSE, depth, breadth_first).items(); }

  /// Gives an attribute the value in this JSON.
  void set(uint32_t attribute, std::string_view json) const { store_->ask(IFCDATA_SET, row(), attribute, 0, json); }
  void set(std::string_view attribute, std::string_view json) const { set(place(class_of().attributes, attribute), json); }

  /// #1=IfcWall('It's',$), or #1=IFCWALL('It''s',$) as it is in an .ifc.
  std::string to_string(bool valid_spf = false) const { return std::string(answer(IFCDATA_TEXT, valid_spf ? IFCDATA_STEP : IFCDATA_LINE).text()); }
  std::string to_json() const { return std::string(answer(IFCDATA_TEXT, IFCDATA_JSON).text()); }

  bool operator==(const Entity &other) const { return store_ == other.store_ && row(false) == other.row(false); }
  bool operator!=(const Entity &other) const { return !(*this == other); }

  /// The entities of a list.
  static std::vector<Entity> entities(const Value &list) {
    std::vector<Entity> all;
    all.reserve(list.word() >> 4);
    for (size_t at = list.at_ + 1; all.size() < list.word() >> 4; at += 2) all.emplace_back(list.store_, (*list.words_)[at] >> 4, (*list.words_)[at + 1], list.moved_);
    return all;
  }

private:
  Value answer(uint32_t question, uint32_t b = 0, uint32_t c = 0) const { return {store_, std::make_shared<const std::vector<uint32_t>>(store_->ask(question, row(), b, c))}; }
  uint32_t place(const std::vector<std::string> &names, std::string_view name) const {
    for (size_t i = 0; i < names.size(); i++) if (names[i] == name) return static_cast<uint32_t>(i);
    throw std::runtime_error(is_a() + " has no attribute '" + std::string(name) + "'");
  }

  /// Where it is now: a sync can give what is new here another place.
  uint32_t row(bool needed = true) const {
    for (; moved_ < store_->moves.size(); moved_++) {
      const auto to = store_->moves[moved_].find(row_);
      if (to != store_->moves[moved_].end()) row_ = to->second;
    }
    if (needed && row_ == IFCDATA_NO_ROW) throw std::runtime_error("A sync let this entity go");
    return row_;
  }

  std::shared_ptr<detail::Store> store_;
  mutable uint32_t row_;
  uint32_t line_;
  mutable size_t moved_;
  friend class File;
};

inline Entity Value::entity() const {
  if (kind() != Kind::Entity) wrong("an entity");
  return {store_, word() >> 4, (*words_)[at_ + 1], moved_};
}

/// What was done at once: what it is called, the ids of the entities that it is about, and how many edits it has.
struct Action {
  std::string what;
  std::vector<uint32_t> about;
  uint32_t edits;
};

/// A draft that is part of a version or of another draft, and who made it.
struct TakenDraft {
  std::string name;
  std::string title;
  std::string who;
  std::chrono::system_clock::time_point when;
  /// The positions of what it did in the actions there.
  std::vector<uint32_t> actions;
};

/// A save that is in a file. The first `size` bytes of the file are this version of it.
struct Version {
  uint64_t size;
  /// The SHA-256 of the save, in hexadecimal digits. No other save of any file has it.
  std::string name;
  std::string who;
  /// 1970 if nobody said it.
  std::chrono::system_clock::time_point when;
  std::vector<Action> actions;
  /// The names that people gave it with name_version().
  std::vector<std::string> titles;
  /// The name of the layer that it is of, or nothing for the base.
  std::string layer;
  /// Whether it says nothing of its own, and only makes the model what the layers say.
  bool settles = false;
  /// The drafts that were taken into it.
  std::vector<TakenDraft> drafts;
};

/// Changes that are in the file, but not part of the model yet.
struct Draft {
  /// What no other draft has. It gets another one when it changes.
  std::string name;
  std::string title;
  std::string who;
  /// 1970 if nobody said it.
  std::chrono::system_clock::time_point when;
  /// Whether a sync gives it to others.
  bool shared;
  /// The name of the version that it was made on.
  std::string version;
  std::vector<Action> actions;
  /// What a program put there: a layer of USD, for example.
  std::string text;
  /// The name of the layer that it is of, or nothing for the base.
  std::string layer;
  /// The drafts that were taken into it.
  std::vector<TakenDraft> drafts;
};

/// What one person or one program is responsible for, above the base model and the layers that are weaker.
struct Layer {
  /// What no other layer has. It stays the same.
  std::string name;
  std::string title;
  std::string owner;
  /// Whether the model has what it says.
  bool on;
  /// What a program put there.
  std::string text;
};

/// What a layer that is on says, and the model does not have.
struct Covered {
  /// The name of the layer that says it, or nothing for the base.
  std::string layer;
  /// The entity that it is about.
  uint32_t id;
  std::string type;
  /// What of it, or nothing for that it is there. "ContainedInStructure" is the storey that it is in: such an inverse attribute has one value
  /// here.
  std::string attribute;
  /// The id of the entity in the list that the attribute has, or 0 for the attribute as such.
  uint32_t member;
  /// "covered" if a stronger layer says something else, or "gone" if what it is about, or what it needs, is not there.
  std::string why;
  /// The name of the layer that does that, or nothing for the base.
  std::string by;
  /// Whether who did that had not seen it yet.
  bool newer;
  /// What the layer says, and what the model has, in JSON. It is null if that is no simple value. For a member without a GlobalId, such as a
  /// property, these are its attributes that are not the same in both: {"NominalValue":{"type":"IfcLabel","value":"REI 90"}}, or null if it
  /// is not there.
  std::string value;
  std::string shown;
  std::string who;
  std::chrono::system_clock::time_point when;
};

/// Something that a layer says: that an entity is there, what an attribute of it has, or that a list of it has a member.
struct Said {
  uint32_t id;
  std::string type;
  /// As in Covered.
  std::string attribute;
  uint32_t member;
  /// The name of the version that said it.
  std::string version;
  std::string who;
  std::chrono::system_clock::time_point when;
};

/// Something that others changed, and somebody here too.
struct Conflict {
  /// The id of the thing that it is about, in this file.
  uint32_t id;
  /// "gone" if others took it away, "changed" if they changed it and it was taken away here, or "same" if both changed the same.
  std::string why;
  /// What of it, or nothing for the thing as such.
  std::string attribute;
  /// What was done here, and what the others did, who, and when.
  std::string mine;
  std::string theirs;
  std::string who;
  std::chrono::system_clock::time_point when;
};

/// What to do about conflicts: what is here stays, or what the others have.
enum class Keep { Mine, Theirs };

/// By the ids of the things, and for all others.
struct Answers {
  std::unordered_map<uint32_t, Keep> keep;
  std::optional<Keep> rest;
};

/// The ids that new entities had, and those that they have now, because somebody else took them first.
using Moved = std::unordered_map<uint32_t, uint32_t>;

/// What a sync did, or what a draft did that was taken.
struct Synced {
  /// What somebody has to decide first. If there is any, nothing changed: do it again with the answers.
  std::vector<Conflict> conflicts;
  Moved moved;
  /// The ids of what others changed, made or took away, and of what an answer let go here.
  std::vector<uint32_t> changed;
  /// How many saves came, and how many went.
  uint32_t received = 0;
  uint32_t sent = 0;
  /// The ids of what these saves said, and a stronger layer says something else about: File::covered() has it.
  std::vector<uint32_t> covered = {};
};

/// An .ifcdata that is open.
class File {
public:
  /// `room` is how many bytes of blocks stay in memory.
  explicit File(const std::filesystem::path &path, uint64_t room = IFCDATA_ROOM) : File(path, std::make_shared<detail::Session>(room)) {}
  /// Shares the memory of the other file, and add() can copy between the two.
  File(const std::filesystem::path &path, const File &beside) : File(path, beside.store_->owner) {}

  /// The schema with its addendum: IFC4X3_ADD2.
  std::string schema_identifier() const { return std::string(answer(IFCDATA_ABOUT).items()[0].text()); }
  /// How many entities there are.
  uint32_t count() const { return static_cast<uint32_t>(answer(IFCDATA_ABOUT).items()[1].number()); }
  /// How many a class has, with those of the classes below it.
  uint32_t count(std::string_view name) const { return static_cast<uint32_t>(answer(IFCDATA_COUNT, 0, 0, name).number()); }
  /// The classes that have entities.
  std::vector<std::string> types() const {
    std::vector<std::string> all;
    for (const auto &name : answer(IFCDATA_TYPES).items()) all.emplace_back(name.text());
    return all;
  }
  /// The ids of all entities. They ascend.
  std::vector<uint32_t> ids() const {
    std::vector<uint32_t> all;
    for (;;) {
      const auto some = answer(IFCDATA_IDS, all.empty() ? 0 : all.back() + 1).items();
      if (some.empty()) return all;
      for (const auto &id : some) all.push_back(static_cast<uint32_t>(id.number()));
    }
  }
  /// The attributes of FILE_DESCRIPTION, and then those of FILE_NAME.
  std::vector<Value> header() const { return answer(IFCDATA_HEADER).items(); }

  Entity by_id(uint32_t id) const { return answer(IFCDATA_BY_ID, id).entity(); }
  Entity by_guid(std::string_view guid) const { return answer(IFCDATA_BY_GUID, 0, 0, guid).entity(); }
  /// The entities of a class, and of those below it.
  std::vector<Entity> by_type(std::string_view name, bool include_subtypes = true) const { return Entity::entities(answer(IFCDATA_BY_TYPE, !include_subtypes, 0, name)); }
  /// Some of them, from one place until another, in the order in which they are stored: for a list that shows a part.
  std::vector<Entity> page(std::string_view name, uint32_t from, uint32_t to) const { return Entity::entities(answer(IFCDATA_PAGE, from, to, name)); }

  /// Makes the entity in this JSON: {"type": "IfcWall", "Name": "It"}. Its id is the next one if there is no "id".
  Entity create(std::string_view json) const { return answer(IFCDATA_CREATE, 0, 0, json).entity(); }
  /// Takes an entity away. An attribute that has it is null then, and a list has it no more. restore() brings it back.
  void remove(const Entity &one) const { answer(IFCDATA_REMOVE, one.row()); }
  /// Brings the entity with this id back that was taken away, also before the last save. What referred to it does that again.
  Entity restore(uint32_t id) const { return answer(IFCDATA_RESTORE, id).entity(); }
  /// Copies an entity of a file that shares the memory of this one, with all that it refers to, if that is not here yet.
  Entity add(const Entity &one) const {
    if (one.store_->owner != store_->owner) throw std::runtime_error("Open the other file beside this one: File(path, file)");
    return answer(IFCDATA_ADD, one.store_->file, one.row()).entity();
  }
  /// The changes after begin() can be taken back with discard(), or stay with keep(). They are one action of the next save: `what` is
  /// what it is called, "Move the wall", and `about` are the entities that it is about. This can also come with keep().
  void begin(std::string_view what = {}, const std::vector<Entity> &about = {}) const { transact(0, what, about); }
  void keep(std::string_view what = {}, const std::vector<Entity> &about = {}) const { transact(1, what, about); }
  void discard() const { answer(IFCDATA_TRANSACTION, 2); }
  /// Writes what is new since the last save behind the file, and gives how many bytes that are, or 0 if there is nothing new. `who`
  /// says who it is of, and also counts for the next saves.
  uint64_t save(std::string_view who = {}, std::chrono::system_clock::time_point when = std::chrono::system_clock::now()) const {
    sign(who, when);
    const auto size = ifcdata_save(store_->session, store_->file);
    return size == 0 ? 0 : static_cast<uint64_t>(store_->check(size));
  }
  /// The saves that the file has, from the first to the last.
  std::vector<Version> versions() const {
    std::vector<Version> all;
    for (const auto &one : answer(IFCDATA_VERSIONS).items()) {
      const auto its = one.items();
      const bool more = its.size() > 8;
      all.push_back({static_cast<uint64_t>(its[0].number()), std::string(its[1].text()), std::string(its[3].text()), time(its[2]), actions(its[4]), {},
                     more ? text(its[6]) : "", more && *its[7].logical(), more ? taken(its[8]) : std::vector<TakenDraft>()});
      for (const auto &title : its[5].items()) all.back().titles.emplace_back(title.text());
    }
    return all;
  }
  /// Gives the last version a name, or the one with this name: "Tender". What is new is a save of its own first. The next save() has
  /// it.
  void name_version(std::string_view title, std::string_view version = {}, std::string_view who = {}) const {
    sign(who);
    answer(IFCDATA_NAME, 0, 0, "{\"title\":" + detail::json(title) + (version.empty() ? "" : ",\"name\":" + detail::json(version)) + "}");
  }
  /// Opens a version or a draft as a file of its own, to look at, by its name or by the one that somebody gave it. Without a name it is
  /// the file as it was before its first save. It cannot be saved.
  File at(std::string_view version) const { return beside(answer(IFCDATA_OPEN, 0, 0, version)); }
  /// Makes all as it was in a version. That is a change like any other, so what was there in between stays in the history. In a file with
  /// layers these and what each of them says are as in the version too, or with `only_layer` only what the current layer says. There what
  /// is new is a save of its own first, and the next save() has it.
  void go_back_to(std::string_view version, bool only_layer = false, std::string_view who = {}) const {
    sign(who);
    answer(IFCDATA_GO_BACK, only_layer, 0, version);
  }
  /// What a version or a draft did, as JSON: see IFCDATA_EDITS.
  std::string edits(std::string_view version) const { return std::string(answer(IFCDATA_EDITS, 0, 0, version).text()); }

  /// The drafts: changes that are in the file, but not part of the model yet.
  std::vector<Draft> drafts() const {
    std::vector<Draft> all;
    for (const auto &one : answer(IFCDATA_DRAFTS).items()) {
      const auto its = one.items();
      const bool more = its.size() > 9;
      all.push_back({std::string(its[0].text()), std::string(its[1].text()), std::string(its[3].text()), time(its[2]), *its[4].logical(), std::string(its[5].text()), actions(its[6]), std::string(its[7].text()),
                     more ? text(its[8]) : "", more ? taken(its[9]) : std::vector<TakenDraft>()});
    }
    return all;
  }
  /// Puts all that is new since the last save into a draft, and the model is as that save left it. Nobody else gets the draft until it
  /// is shared. It is of the current layer. It gives its name. The next save() has it.
  std::string put_aside(std::string_view title, std::string_view text = {}, bool shared = false, std::string_view who = {}) const {
    sign(who);
    return std::string(answer(IFCDATA_PUT_ASIDE, 0, 0, "{\"title\":" + detail::json(title) + ",\"text\":" + detail::json(text) + ",\"shared\":" + (shared ? "true" : "false") + "}").text());
  }
  /// Gives a draft what has a value: another title or text, or whether it is shared. It gives its new name.
  std::string change_draft(std::string_view name, std::optional<std::string_view> title, std::optional<std::string_view> text = {}, std::optional<bool> shared = {}, std::string_view who = {}) const {
    sign(who);
    std::string said = "{\"name\":" + detail::json(name);
    if (title) said += ",\"title\":" + detail::json(*title);
    if (text) said += ",\"text\":" + detail::json(*text);
    if (shared) said += *shared ? ",\"shared\":true" : ",\"shared\":false";
    return std::string(answer(IFCDATA_PUT_ASIDE, 0, 0, said + "}").text());
  }
  /// Does the changes of a draft, on top of what the model has now. They are new since the last save then, and the save that has them
  /// drops the draft. If somebody changed the same since, it gives the conflicts and does nothing. The layer of the draft is the current
  /// one then.
  Synced take(std::string_view draft, const Answers &answers = {}) const {
    const auto its = answer(IFCDATA_TAKE, 0, 0, "{\"name\":" + detail::json(draft) + said(answers) + "}").items();
    return {conflicts(its[0]), pairs(its[1]), {}, 0, 0, {}};
  }
  /// Takes a draft out of the file.
  void drop(std::string_view draft) const { answer(IFCDATA_DROP, 0, 0, draft); }

  // What says a layer is its name, or its title if no other one has that, and nothing at all is the base.

  /// The layers above the base, from the weakest to the strongest. If two of them say something about the same thing, the stronger one
  /// counts.
  std::vector<Layer> layers() const {
    std::vector<Layer> all;
    for (const auto &one : answer(IFCDATA_LAYERS).items()) {
      const auto its = one.items();
      all.push_back({std::string(its[0].text()), std::string(its[1].text()), std::string(its[2].text()), *its[3].logical(), std::string(its[4].text())});
    }
    return all;
  }
  /// Makes a layer directly above another one, or above all others. It is on, unless you say something else. What is new is a save of its
  /// own first. It gives the name of the layer. The next save() has it.
  std::string add_layer(std::string_view title, std::string_view owner = {}, std::optional<bool> on = {}, std::optional<std::string_view> above = {}, std::string_view text = {}, std::string_view who = {}) const {
    return put_layer({}, title, owner, on, above, text, who);
  }
  /// Gives a layer what has a value: another title or owner, whether it is on, what it is directly above, or another text. The model is
  /// what the layers say then. What is new is a save of its own first. The next save() has it.
  void change_layer(std::string_view layer, std::optional<std::string_view> title, std::optional<std::string_view> owner = {}, std::optional<bool> on = {}, std::optional<std::string_view> above = {}, std::optional<std::string_view> text = {}, std::string_view who = {}) const {
    put_layer(layer, title, owner, on, above, text, who);
  }
  /// Takes a layer out: the model has nothing of it any more. The versions from before still have it.
  void drop_layer(std::string_view layer, std::string_view who = {}) const {
    sign(who);
    answer(IFCDATA_PUT_LAYER, 0, 0, "{\"name\":" + detail::json(layer) + ",\"dropped\":true}");
  }
  /// The current layer, or nothing for the base: what is changed from here on is of it. A file that opens starts with the base. If somebody
  /// switches it off or takes it out, it stays the current one, but it is not on, and new changes cannot be saved. Then switch it on again,
  /// or set another one, and they are of that.
  std::optional<Layer> layer() const {
    const auto name = text(answer(IFCDATA_LAYER));
    if (name.empty()) return {};
    for (auto &one : layers()) if (one.name == name) return one;
    return Layer{name, {}, {}, false, {}};
  }
  /// Makes a layer that is on the current one. Save before that.
  void set_layer(std::string_view layer) const { answer(IFCDATA_LAYER, 1, 0, layer); }
  /// What layers that are on say, and the model does not have, because a stronger one says something else, or because what it needs is not
  /// there. Nothing of it is lost. What is new shows in the model until the next save(), and is in here after it.
  std::vector<Covered> covered() const {
    std::vector<Covered> all;
    const auto json = answer(IFCDATA_COVERED);
    for (const auto one : detail::parts(json.text())) {
      const detail::Told its(one);
      all.push_back({its.text("layer"), static_cast<uint32_t>(its.number("id")), its.text("type"), its.text("attribute"), static_cast<uint32_t>(its.number("member")), its.text("why"), its.text("by"),
                     its["newer"] == "true", std::string(its["value"]), std::string(its["shown"]), its.text("who"), time(its.number("when"))});
    }
    return all;
  }
  /// All that a layer says. What is new is in it after the next save().
  std::vector<Said> says(std::string_view layer) const {
    std::vector<Said> all;
    const auto json = answer(IFCDATA_SAYS, 0, 0, layer);
    for (const auto one : detail::parts(json.text())) {
      const detail::Told its(one);
      all.push_back({static_cast<uint32_t>(its.number("id")), its.text("type"), its.text("attribute"), static_cast<uint32_t>(its.number("member")), its.text("version"), its.text("who"), time(its.number("when"))});
    }
    return all;
  }
  /// Opens the model with only these layers on, as a file of its own, to look at. With none it is the base. It cannot be saved.
  File look(const std::vector<std::string> &layers) const {
    std::string names;
    for (const auto &one : layers) names += (names.empty() ? "" : ",") + detail::json(one);
    return beside(answer(IFCDATA_LOOK, 0, 0, "{\"layers\":[" + names + "]}"));
  }
  /// Takes back what a layer says about an attribute of an entity, or without an attribute all that it says about the entity. What a
  /// weaker layer says counts then. With the id of a member it is only about that one in the list of the attribute: a property of a
  /// property set, for example. If the layer made the entity, it is all or nothing. What is new is a save of its own first. The next
  /// save() has it.
  void forget(std::string_view layer, uint32_t id, std::string_view attribute = {}, uint32_t member = 0, std::string_view who = {}) const {
    sign(who);
    answer(IFCDATA_FORGET, 0, 0, "{\"layer\":" + detail::json(layer) + "," + part_of(id, attribute, member));
  }
  /// The current layer says what the model has there now, so a weaker one does not change it any more: an attribute of an entity, one member
  /// of the list in it, or without an attribute that the entity is there. To set the value that is there already does not say that. It is a
  /// change like any other: save() it.
  void confirm(uint32_t id, std::string_view attribute = {}, uint32_t member = 0) const { answer(IFCDATA_CONFIRM, 0, 0, "{" + part_of(id, attribute, member)); }

  /// Brings this file, a copy, and a shared file together, and saves both. What others saved comes first, then what is new here goes on
  /// top of it. The shared file only gets more: what is in it stays as it is. If there is none, it is made. Without a path it is this
  /// file itself, which several programs have open.
  ///
  /// If others changed the same in the same layer as somebody here, it gives the conflicts and does nothing. Ask, and do it again with the
  /// answers. Between two layers it asks nothing: the stronger one counts.
  Synced sync(const std::filesystem::path &shared = {}, const Answers &answers = {}, std::string_view who = {}, std::chrono::system_clock::time_point when = std::chrono::system_clock::now()) const {
    sign(who, when);
    const auto name = shared.u8string();
    const auto text = "{" + (said(answers).empty() ? "" : said(answers).substr(1)) + "}";
    const Value all(store_, std::make_shared<const std::vector<uint32_t>>(store_->answer([&](uint32_t *out, size_t room) {
      return ifcdata_sync(store_->session, store_->file, detail::bytes(name), name.size(), detail::bytes(text), text.size(), out, room);
    })));
    const auto its = all.items();
    Synced done{conflicts(its[0]), pairs(its[1]), numbers(its[3]), static_cast<uint32_t>(its[4].number()), static_cast<uint32_t>(its[5].number()), its.size() > 8 ? numbers(its[8]) : std::vector<uint32_t>()};
    auto rows = pairs(its[2]);
    if (!rows.empty()) store_->moves.push_back(std::move(rows));
    return done;
  }

  /// An .ifc with these entities and all that IfcOpenShell needs to make their shapes. The ids are the same.
  std::string part(const std::vector<Entity> &entities) const { return std::string(answer(IFCDATA_PART, 0, 0, ids_of(entities)).text()); }

  /// Writes the .ifc of this file with its changes, and gives its size.
  uint64_t unpack(const std::filesystem::path &path) const {
    const auto name = path.u8string();
    return static_cast<uint64_t>(store_->check(ifcdata_unpack(store_->session, store_->file, detail::bytes(name), name.size())));
  }

private:
  /// As JSON.
  static std::string ids_of(const std::vector<Entity> &entities) {
    std::string ids;
    for (const auto &one : entities) ids += (ids.empty() ? "[" : ",") + std::to_string(one.id());
    return ids.empty() ? "[]" : ids + "]";
  }

  /// What of an entity, as the rest of an object in JSON.
  static std::string part_of(uint32_t id, std::string_view attribute, uint32_t member) {
    return "\"id\":" + std::to_string(id) + (attribute.empty() ? "" : ",\"attribute\":" + detail::json(attribute)) + (member == 0 ? "" : ",\"member\":" + std::to_string(member)) + "}";
  }

  static std::chrono::system_clock::time_point time(double when) { return std::chrono::system_clock::time_point(std::chrono::milliseconds(static_cast<int64_t>(when))); }
  static std::chrono::system_clock::time_point time(const Value &when) { return time(when.is_null() ? 0 : when.number()); }
  /// Nothing for null.
  static std::string text(const Value &one) { return one.is_null() ? std::string() : std::string(one.text()); }
  static std::vector<uint32_t> numbers(const Value &list) {
    std::vector<uint32_t> all;
    for (const auto &one : list.items()) all.push_back(static_cast<uint32_t>(one.number()));
    return all;
  }
  static Moved pairs(const Value &list) {
    Moved all;
    const auto some = numbers(list);
    for (size_t i = 0; i < some.size(); i += 2) all.emplace(some[i], some[i + 1]);
    return all;
  }
  static std::vector<Action> actions(const Value &list) {
    std::vector<Action> all;
    for (const auto &one : list.items()) {
      const auto its = one.items();
      all.push_back({std::string(its[0].text()), numbers(its[1]), static_cast<uint32_t>(its[2].number())});
    }
    return all;
  }
  static std::vector<TakenDraft> taken(const Value &list) {
    std::vector<TakenDraft> all;
    for (const auto &one : list.items()) {
      const auto its = one.items();
      all.push_back({std::string(its[0].text()), std::string(its[1].text()), std::string(its[2].text()), time(its[3]), numbers(its[4])});
    }
    return all;
  }
  static std::vector<Conflict> conflicts(const Value &list) {
    std::vector<Conflict> all;
    for (const auto &one : list.items()) {
      const auto its = one.items();
      all.push_back({static_cast<uint32_t>(its[0].number()), text(its[1]), text(its[2]), text(its[3]), text(its[4]), text(its[5]), time(its[6])});
    }
    return all;
  }
  /// As JSON, with a comma before it.
  static std::string said(const Answers &answers) {
    std::string all;
    const auto word = [](Keep one) { return one == Keep::Mine ? "\"mine\"" : "\"theirs\""; };
    for (const auto &[id, keep] : answers.keep) (all += all.empty() ? ",\"keep\":{\"" : ",\"") += std::to_string(id) + "\":" + word(keep);
    if (!all.empty()) all += "}";
    return answers.rest ? all + ",\"rest\":" + word(*answers.rest) : all;
  }

  void sign(std::string_view who, std::chrono::system_clock::time_point when = std::chrono::system_clock::now()) const {
    const auto since = std::chrono::duration_cast<std::chrono::milliseconds>(when.time_since_epoch()).count();
    answer(IFCDATA_SIGN, 0, 0, "{\"when\":" + std::to_string(since) + (who.empty() ? "" : ",\"who\":" + detail::json(who)) + "}");
  }

  /// Makes a layer, or changes the one with this name.
  std::string put_layer(std::optional<std::string_view> name, std::optional<std::string_view> title, std::optional<std::string_view> owner, std::optional<bool> on, std::optional<std::string_view> above, std::optional<std::string_view> text, std::string_view who) const {
    sign(who);
    std::string said;
    const auto say = [&](const char *what, std::string_view json) { (((said += said.empty() ? "{\"" : ",\"") += what) += "\":") += json; };
    if (name) say("name", detail::json(*name));
    if (title) say("title", detail::json(*title));
    if (owner) say("owner", detail::json(*owner));
    if (on) say("on", *on ? "true" : "false");
    if (above) say("above", detail::json(*above));
    if (text) say("text", detail::json(*text));
    return std::string(answer(IFCDATA_PUT_LAYER, 0, 0, said + "}").text());
  }

  /// The file with the number in this answer, which shares the memory of this one.
  File beside(const Value &number) const {
    auto store = std::make_shared<detail::Store>(store_->owner);
    store->file = static_cast<uint32_t>(number.number());
    return File(std::move(store));
  }

  void transact(uint32_t how, std::string_view what, const std::vector<Entity> &about) const {
    answer(IFCDATA_TRANSACTION, how, 0, what.empty() && about.empty() ? "" : "{\"what\":" + detail::json(what) + ",\"about\":" + ids_of(about) + "}");
  }

  File(const std::filesystem::path &path, std::shared_ptr<detail::Session> session) : store_(std::make_shared<detail::Store>(std::move(session))) {
    const auto name = path.u8string();
    store_->file = static_cast<uint32_t>(store_->check(ifcdata_open(store_->session, detail::bytes(name), name.size())));
  }

  explicit File(std::shared_ptr<detail::Store> store) : store_(std::move(store)) {}

  Value answer(uint32_t question, uint32_t a = 0, uint32_t b = 0, std::string_view text = {}) const {
    return {store_, std::make_shared<const std::vector<uint32_t>>(store_->ask(question, a, b, 0, text))};
  }

  std::shared_ptr<detail::Store> store_;
};

/// Writes the .ifcdata of an .ifc, and gives its size.
inline uint64_t pack(const std::filesystem::path &ifc, const std::filesystem::path &path) {
  const detail::Store store(std::make_shared<detail::Session>(0));
  const auto from = ifc.u8string(), to = path.u8string();
  return static_cast<uint64_t>(store.check(ifcdata_pack(store.session, detail::bytes(from), from.size(), detail::bytes(to), to.size())));
}

} // namespace ifcdata

#endif
