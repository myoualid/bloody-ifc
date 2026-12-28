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

/// A copy of the file has two more saves, and gives the version before them.
static void history(const std::string &path) {
  const auto check = [](bool good) { if (!good) throw std::runtime_error("history"); };
  const std::string copy = path + ".copy";
  std::filesystem::copy_file(path, copy, std::filesystem::copy_options::overwrite_existing);
  std::vector<ifcdata::Version> all;
  const auto when = std::chrono::system_clock::time_point(std::chrono::hours(490000));
  uint32_t project;
  uint64_t projects;
  {
    const ifcdata::File file(copy);
    check(file.versions().size() == 1 && file.versions()[0].who.empty() && file.versions()[0].when.time_since_epoch().count() == 0);
    projects = file.count("IfcProject");
    const auto one = file.by_type("IfcProject")[0];
    const auto was = one.to_string();
    project = one.id();
    const auto wall = file.create("{\"type\": \"IfcWall\", \"Name\": \"It\"}");
    file.begin("Take \"it\" away\n", {one});
    file.remove(one);
    file.keep();
    file.save("Zo\xc3\xa9", when);
    check(file.restore(project) == one && one.to_string() == was);
    file.remove(wall);
    file.save();
    all = file.versions();
    check(all.size() == 3 && all[1].who == "Zo\xc3\xa9" && all[1].when == when && all[1].name.size() == 64 && all[1].actions.size() == 2 && all[1].actions[0].what.empty());
    check(all[1].actions[1].what == "Take \"it\" away\n" && all[1].actions[1].about == std::vector<uint32_t>{project} && all[1].actions[1].edits == 1);
    check(all[2].who == all[1].who && all[2].when > when && all[2].size == std::filesystem::file_size(copy));
  }
  std::filesystem::resize_file(copy, all[1].size);
  const ifcdata::File file(copy);
  check(file.count("IfcProject") == projects - 1 && file.versions().size() == 2 && file.restore(project).id() == project);
}

/// Two people have a copy of a file, and work on it together.
static void people(const std::string &path) {
  const auto check = [](bool good, const char *what) { if (!good) throw std::runtime_error(std::string("people: ") + what); };
  const std::string shared = path + ".shared", copies[] = {path + ".ann", path + ".bob"};
  std::filesystem::remove(shared);
  for (const auto &copy : copies) std::filesystem::copy_file(path, copy, std::filesystem::copy_options::overwrite_existing);
  {
    const ifcdata::File ann(copies[0]), bob(copies[1]);
    const auto hers = ann.by_type("IfcProject")[0], his = bob.by_type("IfcProject")[0];
    const auto says = [](const Entity &one, std::string_view text) { return one.get("Description").text() == text; };
    hers.set("Description", "\"of Ann\"");
    const auto first = ann.create("{\"type\": \"IfcWall\", \"Name\": \"first\"}");
    auto done = ann.sync(shared, {}, "Ann");
    // with the save that both copies have
    check(done.conflicts.empty() && done.received == 0 && done.sent == 2, "the first");
    const auto second = bob.create("{\"type\": \"IfcWall\", \"Name\": \"second\"}"), gone = bob.create("{\"type\": \"IfcWall\"}");
    const auto list = bob.by_type("IfcWall");
    const auto id = second.id();
    bob.save("Bob");
    bob.remove(gone);
    done = bob.sync(shared);
    check(id == first.id() && done.conflicts.empty() && done.received == 1 && done.sent == 2, "the second");
    check(done.moved.at(id) == id + 1 && second.id() == id + 1 && second.get("Name").text() == "second" && says(his, "of Ann") && done.changed.size() == 2, "what moved");
    bool same = false;
    for (const auto &one : list) same = same || one == second;
    check(same && bob.by_id(id + 1) == second && bob.by_id(id) != second, "an entity from before");
    ann.sync(shared);
    // both change the same
    hers.set("Description", "\"one\"");
    his.set("Description", "\"two\"");
    ann.sync(shared);
    done = bob.sync(shared);
    check(done.conflicts.size() == 1 && done.conflicts[0].id == his.id() && done.conflicts[0].why == "same" && done.conflicts[0].attribute == "Description" && done.conflicts[0].who == "Ann" && says(his, "two"), "a question");
    done = bob.sync(shared, {{{his.id(), ifcdata::Keep::Theirs}}, ifcdata::Keep::Mine});
    // the save goes there too, although nothing is left of it
    check(done.conflicts.empty() && done.sent == 1 && says(his, "one"), "an answer");
    // a draft
    hers.set("Description", "\"maybe\"");
    const auto name = ann.put_aside("Try", "layer");
    check(says(hers, "one") && ann.drafts().size() == 1 && ann.drafts()[0].name == name && ann.drafts()[0].text == "layer" && !ann.drafts()[0].shared, "a draft");
    check(says(ann.at("Try").by_id(hers.id()), "maybe") && ann.edits(name).find("\"value\":\"maybe\"") != std::string::npos, "what is in it");
    ann.sync(shared);
    bob.sync(shared);
    check(bob.drafts().empty(), "it is of nobody else");
    ann.change_draft("Try", {}, {}, true);
    ann.sync(shared);
    bob.sync(shared);
    his.set("Description", "\"else\"");
    bob.save();
    check(bob.take("Try").conflicts.size() == 1 && says(his, "else") && bob.take("Try", {{}, ifcdata::Keep::Mine}).conflicts.empty() && says(his, "maybe"), "it is taken");
    bob.sync(shared);
    ann.sync(shared);
    check(ann.drafts().empty() && bob.drafts().empty() && says(hers, "maybe"), "it is gone");
    // a version with a name
    ann.name_version("Tender");
    hers.set("Description", "null");
    ann.save();
    ann.go_back_to("Tender");
    ann.sync(shared);
    bob.sync(shared);
    const auto versions = bob.versions();
    check(says(his, "maybe") && versions[versions.size() - 3].titles == std::vector<std::string>{"Tender"}, "a name");
    // and two programs have the shared file itself
    const ifcdata::File one(shared), other(shared, one);
    one.by_id(hers.id()).set("Description", "\"in it\"");
    one.save();
    other.create("{\"type\": \"IfcWall\"}");
    check(other.sync().received == 1 && one.sync().received == 1 && one.count() == other.count(), "the file itself");
    ann.sync(shared);
    bob.sync(shared);
    check(says(hers, "in it") && ann.count() == one.count() && bob.count() == one.count(), "all of it");
  }
  std::ifstream its(shared, std::ios::binary), copy(copies[0], std::ios::binary);
  check(std::string(std::istreambuf_iterator<char>(its), {}) == std::string(std::istreambuf_iterator<char>(copy), {}), "the bytes");
}

/// Three people have a copy of a file, and each has a layer in it.
static void layers(const std::string &path) {
  const auto check = [](bool good, const char *what) { if (!good) throw std::runtime_error(std::string("layers: ") + what); };
  const std::string shared = path + ".layers.shared", copies[] = {path + ".layers.ann", path + ".layers.ben", path + ".layers.cleo"};
  std::filesystem::remove(shared);
  for (const auto &copy : copies) std::filesystem::copy_file(path, copy, std::filesystem::copy_options::overwrite_existing);
  const auto text = [&](const ifcdata::File &file) {
    file.unpack(path + ".layers.ifc");
    std::ifstream its(path + ".layers.ifc", std::ios::binary);
    return std::string(std::istreambuf_iterator<char>(its), {});
  };
  const auto fails = [](const auto &wrong) {
    try { wrong(); } catch (const std::runtime_error &) { return true; }
    return false;
  };
  const ifcdata::File ann(copies[0]), ben(copies[1]), cleo(copies[2]);
  const auto together = [&] {
    for (int i = 0; i < 2; i++) for (const auto *file : {&ann, &ben, &cleo}) check(file->sync(shared).conflicts.empty(), "nobody is asked");
    check(text(ann) == text(ben) && text(ann) == text(cleo), "all have the same");
  };
  const auto hers = ann.by_type("IfcProject")[0], his = ben.by_type("IfcProject")[0];
  const auto id = hers.id();
  const auto first = text(ann);
  check(ann.layers().empty() && !ann.layer() && ann.covered().empty() && ann.versions().back().layer.empty(), "none");

  const auto one = ann.add_layer("Architecture", "Ann", {}, {}, "any \"text\"", "Ann");
  ann.set_layer("Architecture");
  check(one.size() == 32 && ann.layer()->name == one && ann.layer()->owner == "Ann" && ann.layer()->on && ann.layer()->text == "any \"text\"", "the first");
  const auto wall = ann.create("{\"type\": \"IfcWall\", \"Name\": \"in a layer\"}");
  const auto walls = ann.count("IfcWall");
  together();
  const auto two = ben.add_layer("Structure", "Ben");
  ben.set_layer(two);
  together();
  const auto three = cleo.add_layer("Fire", "Cleo", {}, "Structure", {}, "Cleo");
  together();
  const auto stack = [](const ifcdata::File &file) {
    std::string all;
    for (const auto &layer : file.layers()) all += (layer.on ? "+" : "-") + layer.title;
    return all;
  };
  check(stack(ann) == "+Architecture+Structure+Fire" && ann.layers()[2].name == three && !cleo.layer(), "the stack");

  // both say something about the same, and she did not see what he said
  const std::string who = "Zo\xc3\xa9 \"Z\"\\\n";
  his.set("Description", "\"of Ben\"");
  ben.sync(shared, {}, "Ben");
  hers.set("Description", "\"of\\n\\\"Ann\\\"\"");
  const auto done = ann.sync(shared, {}, who);
  check(done.conflicts.empty() && done.covered == std::vector<uint32_t>{id} && hers.get("Description").text() == "of Ben", "the stronger one");
  together();
  const auto covered = cleo.covered();
  check(covered.size() == 1 && covered[0].layer == one && covered[0].by == two && covered[0].id == id && covered[0].type == "IfcProject" && covered[0].attribute == "Description" && covered[0].member == 0, "what is covered");
  check(covered[0].why == "covered" && covered[0].newer && covered[0].value == "\"of\\n\\\"Ann\\\"\"" && covered[0].shown == "\"of Ben\"" && covered[0].who == who && covered[0].when.time_since_epoch().count() > 0, "who said it");
  const auto versions = ann.versions();
  const auto &said = versions[versions.size() - 2];
  check(said.layer == one && !said.settles && versions.back().settles && ann.at(said.name).by_id(id).get("Description").text() == "of\n\"Ann\"", "what she said");

  // off and on, the order, and some of them
  const auto all = text(ann);
  ann.change_layer("Architecture", {}, {}, false);
  check(stack(ann) == "-Architecture+Structure+Fire" && ann.count("IfcWall") == walls - 1 && !ann.layer()->on, "off");
  ann.save();
  ann.change_layer("Architecture", {}, {}, true);
  check(text(ann) == all && wall.get("Name").text() == "in a layer", "on again");
  ann.change_layer("Architecture", {}, {}, {}, "Fire");
  check(stack(ann) == "+Structure+Fire+Architecture" && hers.get("Description").text() == "of\n\"Ann\"" && ann.covered()[0].layer == two, "above");
  ann.change_layer("Architecture", {}, {}, {}, "");
  check(text(ann) == all && ann.covered()[0].layer == one, "directly above the base");
  check(text(ann.look({"Architecture", "Structure", "Fire"})) == all && text(ann.look({})) == first && ann.look({"Architecture"}).covered().empty(), "some of them");
  const auto says = ben.says("Structure");
  check(says.size() == 1 && says[0].id == id && says[0].attribute == "Description" && says[0].member == 0 && says[0].who == "Ben" && says[0].version.size() == 64, "what one says");

  // what is there is right
  cleo.set_layer(three);
  cleo.confirm(id, "LongName");
  cleo.save("Cleo");
  const auto right = cleo.says("Fire");
  check(right.size() == 1 && right[0].id == id && right[0].attribute == "LongName" && right[0].who == "Cleo", "it is confirmed");

  // a draft stays of who made it
  together();
  his.set("Name", "\"in a draft\"");
  ben.put_aside("Try", {}, true, "Ben");
  check(ben.drafts()[0].layer == two && ben.drafts()[0].drafts.empty(), "a draft");
  together();
  check(ann.take("Try").conflicts.empty() && ann.layer()->name == two && hers.get("Name").text() == "in a draft", "it is taken");
  ann.save("Ann");
  const auto after = ann.versions();
  const auto &last = after.back().settles ? after[after.size() - 2] : after.back();
  check(last.who == "Ann" && last.layer == two && last.drafts.size() == 1 && last.drafts[0].title == "Try" && last.drafts[0].who == "Ben" && last.drafts[0].actions == std::vector<uint32_t>{0}, "who made it");

  // a version has the stack of then
  ann.name_version("Tender");
  const auto then = text(ann);
  ann.forget("Structure", id, "Description");
  check(hers.get("Description").text() == "of\n\"Ann\"" && ann.covered().empty(), "it is forgotten");
  ann.drop_layer("Fire", "Ann");
  ann.save();
  check(stack(ann) == "+Architecture+Structure" && stack(ann.at("Tender")) == "+Architecture+Structure+Fire" && text(ann.at("Tender")) == then && ann.at("Tender").covered().size() == 1, "the stack of then");
  for (const char *wrong : {"Fire", "Nothing"}) check(fails([&] { ann.says(wrong); }) && fails([&] { ann.set_layer(wrong); }) && fails([&] { ann.look({wrong}); }) && fails([&] { ann.change_layer(wrong, "It"); }), "there is none");
  ann.go_back_to("Tender", true, "Ann");
  check(hers.get("Description").text() == "of Ben" && stack(ann) == "+Architecture+Structure", "only this layer goes back");
  ann.go_back_to("Tender");
  check(text(ann) == then && stack(ann) == "+Architecture+Structure+Fire" && ann.covered().size() == 1, "all goes back");
  hers.set("LongName", "\"new\"");
  check(fails([&] { ann.set_layer(""); }), "it is not saved");
  ann.save();
  ann.set_layer("");
  check(!ann.layer(), "the base");
  together();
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
    // nobody says when it was, so the bytes are the same in each language
    if (file.save({}, {}) == 0 || file.save() != 0) throw std::runtime_error("save");
    const auto walls = file.count("IfcWall");
    file.begin();
    file.create("{\"type\": \"IfcWall\"}");
    if (file.count("IfcWall") != walls + 1) throw std::runtime_error("create");
    file.discard();
    if (file.count("IfcWall") != walls) throw std::runtime_error("discard");
  }
  ifcdata::File(paths[2]).unpack(paths[3]);
  history(paths[2]);
  people(paths[2]);
  layers(paths[2]);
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
