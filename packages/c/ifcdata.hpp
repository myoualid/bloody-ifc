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
    std::vector<uint32_t> words(64);
    const auto count = static_cast<size_t>(check(ifcdata_ask(session, file, question, a, b, c, bytes(text), text.size(), words.data(), words.size())));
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

  Value(std::shared_ptr<detail::Store> store, std::shared_ptr<const std::vector<uint32_t>> words, size_t at = 0) : store_(std::move(store)), words_(std::move(words)), at_(at) {}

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
    for (uint32_t i = 0; i < word() >> 4; i++, at = detail::after(*words_, at)) all.emplace_back(store_, words_, at);
    return all;
  }
  /// The type of a value that has one, such as IfcLabel, and that value without it.
  const Class &type() const {
    if (kind() != Kind::Typed) wrong("a value with a type");
    return store_->class_of(word() >> 4);
  }
  Value value() const {
    type();
    return {store_, words_, at_ + 1};
  }

private:
  uint32_t word() const { return (*words_)[at_]; }
  [[noreturn]] void wrong(const char *what) const { throw std::runtime_error(std::string("The value is not ") + what); }

  std::shared_ptr<detail::Store> store_;
  std::shared_ptr<const std::vector<uint32_t>> words_;
  size_t at_;
  friend class Entity;
};

/// An entity of a file. The file stays open as long as there is one.
class Entity {
public:
  Entity(std::shared_ptr<detail::Store> store, uint32_t row, uint32_t line) : store_(std::move(store)), row_(row), line_(line) {}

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
  void set(uint32_t attribute, std::string_view json) const { store_->ask(IFCDATA_SET, row_, attribute, 0, json); }
  void set(std::string_view attribute, std::string_view json) const { set(place(class_of().attributes, attribute), json); }

  /// #1=IfcWall('It's',$), or #1=IFCWALL('It''s',$) as it is in an .ifc.
  std::string to_string(bool valid_spf = false) const { return std::string(answer(IFCDATA_TEXT, valid_spf ? IFCDATA_STEP : IFCDATA_LINE).text()); }
  std::string to_json() const { return std::string(answer(IFCDATA_TEXT, IFCDATA_JSON).text()); }

  bool operator==(const Entity &other) const { return store_ == other.store_ && row_ == other.row_; }
  bool operator!=(const Entity &other) const { return !(*this == other); }

  /// The entities of a list.
  static std::vector<Entity> entities(const Value &list) {
    std::vector<Entity> all;
    all.reserve(list.word() >> 4);
    for (size_t at = list.at_ + 1; all.size() < list.word() >> 4; at += 2) all.emplace_back(list.store_, (*list.words_)[at] >> 4, (*list.words_)[at + 1]);
    return all;
  }

private:
  Value answer(uint32_t question, uint32_t b = 0, uint32_t c = 0) const { return {store_, std::make_shared<const std::vector<uint32_t>>(store_->ask(question, row_, b, c))}; }
  uint32_t place(const std::vector<std::string> &names, std::string_view name) const {
    for (size_t i = 0; i < names.size(); i++) if (names[i] == name) return static_cast<uint32_t>(i);
    throw std::runtime_error(is_a() + " has no attribute '" + std::string(name) + "'");
  }

  std::shared_ptr<detail::Store> store_;
  uint32_t row_;
  uint32_t line_;
  friend class File;
};

inline Entity Value::entity() const {
  if (kind() != Kind::Entity) wrong("an entity");
  return {store_, word() >> 4, (*words_)[at_ + 1]};
}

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
  /// Takes an entity away. An attribute that has it is null then, and a list has it no more.
  void remove(const Entity &one) const { answer(IFCDATA_REMOVE, one.row_); }
  /// Copies an entity of a file that shares the memory of this one, with all that it refers to, if that is not here yet.
  Entity add(const Entity &one) const {
    if (one.store_->owner != store_->owner) throw std::runtime_error("Open the other file beside this one: File(path, file)");
    return answer(IFCDATA_ADD, one.store_->file, one.row_).entity();
  }
  /// The changes after begin() can be taken back with discard(), or stay with keep().
  void begin() const { answer(IFCDATA_TRANSACTION, 0); }
  void keep() const { answer(IFCDATA_TRANSACTION, 1); }
  void discard() const { answer(IFCDATA_TRANSACTION, 2); }
  /// Writes the changes behind the file, and gives how many bytes that are, or 0 if there is nothing new.
  uint64_t save() const {
    const auto size = ifcdata_save(store_->session, store_->file);
    return size == 0 ? 0 : static_cast<uint64_t>(store_->check(size));
  }

  /// An .ifc with these entities and all that IfcOpenShell needs to make their shapes. The ids are the same.
  std::string part(const std::vector<Entity> &entities) const {
    std::string ids;
    for (const auto &one : entities) ids += (ids.empty() ? "[" : ",") + std::to_string(one.id());
    return std::string(answer(IFCDATA_PART, 0, 0, ids.empty() ? "[]" : ids + "]").text());
  }

  /// Writes the .ifc of this file with its changes, and gives its size.
  uint64_t unpack(const std::filesystem::path &path) const {
    const auto name = path.u8string();
    return static_cast<uint64_t>(store_->check(ifcdata_unpack(store_->session, store_->file, detail::bytes(name), name.size())));
  }

private:
  File(const std::filesystem::path &path, std::shared_ptr<detail::Session> session) : store_(std::make_shared<detail::Store>(std::move(session))) {
    const auto name = path.u8string();
    store_->file = static_cast<uint32_t>(store_->check(ifcdata_open(store_->session, detail::bytes(name), name.size())));
  }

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
