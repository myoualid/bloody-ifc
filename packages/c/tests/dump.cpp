// This file was generated with the assistance of an AI coding tool.

// Shows all that a file has as this library says it, in JSON: dump <file.ifc> <file.ifcdata> <again.ifc> ... It writes the
// other two of the first, and a line for each three. ../../../tests/native.test.mjs compares them with what the file means.
//
// make <empty.ifc> <changes.txt> <file.ifcdata> <file.ifc> changes the empty one: see make() below.

#include "ifcdata.hpp"

// the header is right if this has the same functions
#ifdef IFCDATA_GENERATED
#include IFCDATA_GENERATED
#endif

#include <cstdio>
#include <fstream>
#include <iostream>

using ifcdata::Entity;
using ifcdata::Value;

static std::string json(std::string_view text) {
  std::string out = "\"";
  for (const char c : text) {
    char code[8];
    if (c == '"' || c == '\\') out += '\\';
    if (static_cast<unsigned char>(c) < 32) std::snprintf(code, sizeof code, "\\u%04x", c), out += code;
    else out += c;
  }
  return out + '"';
}

template <class List, class Say> static std::string list(const List &items, Say say) {
  std::string out = "[";
  for (const auto &item : items) out += (out.size() > 1 ? "," : "") + say(item);
  return out + "]";
}

static std::string id(const Entity &one) { return std::to_string(one.id()); }

static std::string say(const Value &value) {
  switch (value.kind()) {
  case Value::Kind::Null: case Value::Kind::Derived: return "null";
  case Value::Kind::Entity: return "{\"id\":" + id(value.entity()) + "}";
  case Value::Kind::String: case Value::Kind::Enumeration: return json(value.text());
  case Value::Kind::Binary: return "{\"digits\":" + json(value.text()) + "}";
  case Value::Kind::Logical: return !value.logical() ? "\"UNKNOWN\"" : *value.logical() ? "true" : "false";
  case Value::Kind::List: return list(value.items(), say);
  case Value::Kind::Typed: return "{\"type\":" + json(value.type().name) + ",\"value\":" + say(value.value()) + "}";
  default: {
    char number[40];
    std::snprintf(number, sizeof number, "%.17g", value.number());
    return number;
  }
  }
}

static void dump(char **paths) {
  ifcdata::pack(paths[0], paths[1]);
  const ifcdata::File file(paths[1]);
  file.unpack(paths[2]);
  std::cout << "{\"schema\":" << json(file.schema_identifier()) << ",\"count\":" << file.count() << ",\"header\":" << list(file.header(), say) << ",\"types\":[";
  bool first = true;
  for (const auto &name : file.types()) {
    std::cout << (first ? "" : ",") << "[" << json(name) << "," << file.count(name) << "," << list(file.by_type(name), id) << "," << list(file.by_type(name, false), id) << "," << list(file.page(name, 1, 3), id) << "]";
    first = false;
  }
  std::cout << "],\"entities\":[";
  first = true;
  for (const auto one : file.ids()) {
    const auto entity = file.by_id(one);
    std::cout << (first ? "" : ",") << "{\"id\":" << id(entity) << ",\"class\":" << json(entity.is_a()) << ",\"values\":" << list(entity.values(), say) << ",\"inverses\":"
              << list(entity.class_of().inverses, [&](const std::string &name) { return list(entity.inverse(name), id); }) << ",\"references\":"
              << list(entity.references(), [](const auto &by) { return "[" + id(by.first) + "," + std::to_string(by.second) + "]"; }) << "}";
    first = false;
    // one by one is the same as all at once
    const auto values = entity.values();
    for (size_t i = 0; i < values.size(); i++) if (say(entity.get(entity.class_of().attributes[i])) != say(values[i])) throw std::runtime_error("get");
    if (entity.is_a("ifcroot") && file.by_guid(entity.get(0u).text()) != entity) throw std::runtime_error("by_guid");
  }
  std::string reasons;
  for (const char *name : {"IfcNothing", "file_name"}) try { file.count(name); } catch (const std::runtime_error &error) { reasons += error.what() + std::string("; "); }
  try { file.by_id(4000000000u); } catch (const std::runtime_error &error) { reasons += error.what() + std::string("; "); }
  try { ifcdata::File nothing("nothing.ifcdata"); } catch (const std::runtime_error &error) { reasons += error.what(); }
  std::cout << "],\"reasons\":" << json(reasons) << "}\n";
}

/// Each line of the changes is `create {"type": …}` or `set #12 Name "It"`. It saves them, opens the file again, and writes its .ifc.
static void make(char **paths) {
  ifcdata::pack(paths[0], paths[2]);
  {
    const ifcdata::File file(paths[2]);
    std::ifstream changes(paths[1]);
    for (std::string line; std::getline(changes, line);) {
      if (line.rfind("create ", 0) == 0) file.create(std::string_view(line).substr(7));
      else {
        const auto name = line.find(' ', 5) + 1, value = line.find(' ', name) + 1;
        file.by_id(static_cast<uint32_t>(std::stoul(line.substr(5)))).set(line.substr(name, value - name - 1), std::string_view(line).substr(value));
      }
    }
    if (file.save() == 0 || file.save() != 0) throw std::runtime_error("save");
    const auto walls = file.count("IfcWall");
    file.begin();
    file.create("{\"type\": \"IfcWall\"}");
    if (file.count("IfcWall") != walls + 1) throw std::runtime_error("create");
    file.discard();
    if (file.count("IfcWall") != walls) throw std::runtime_error("discard");
  }
  ifcdata::File(paths[2]).unpack(paths[3]);
}

int main(int count, char **words) try {
  if (count == 6 && std::string_view(words[1]) == "make") {
    make(words + 2);
    return 0;
  }
  for (int i = 1; i + 2 < count; i += 3) dump(words + i);
} catch (const std::exception &error) {
  std::cerr << error.what() << "\n";
  return 1;
}
