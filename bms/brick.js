// This file was generated with the assistance of an AI coding tool.

/**
 * A Brick graph in the browser: it reads Turtle as rdflib writes it, and answers what a page asks. Names are short: `brick:AHU`,
 * `rdfs:label`, and a node of the building is what comes behind the `#`.
 */

const TOKEN = /\s+|#[^\n]*|<([^>]*)>|"((?:[^"\\]|\\.)*)"(?:\^\^\S+|@[\w-]+)?|@prefix|[;,.[\]](?=\s|$|[;,.[\]])|[^\s;,[\]"<>]+/gy;
const A = 'rdf:type';

export class Graph {
  #out = new Map(); // subject → predicate → objects
  #in = new Map(); // object → predicate → subjects
  size = 0;

  /** Adds what a Turtle file says. */
  read(text) {
    const prefixes = new Map(); // address → short name
    const short = address => {
      for (const [start, name] of prefixes) if (address.startsWith(start)) return name === 'lab' ? address.slice(start.length) : `${name}:${address.slice(start.length)}`;
      return address;
    };
    const tokens = [];
    TOKEN.lastIndex = 0;
    while (TOKEN.lastIndex < text.length) {
      const at = TOKEN.lastIndex;
      const [all, address, string] = TOKEN.exec(text) ?? (() => { throw new Error(`This is no Turtle: ${text.slice(at, at + 40)}`); })();
      if (address !== undefined) tokens.push({ node: address });
      else if (string !== undefined) tokens.push({ node: JSON.parse(`"${string}"`), text: true });
      else if (all.trim() && all[0] !== '#') tokens.push(all);
    }
    let i = 0;
    let blank = 0;
    const term = () => {
      const token = tokens[i++];
      if (token === '[') {
        const node = `_:${this.size}.${++blank}`;
        facts(node, ']');
        return node;
      }
      if (token.node !== undefined) return token.text ? token.node : short(token.node);
      return token === 'a' ? A : token.replace(/^lab:/, '');
    };
    const facts = (subject, end) => {
      while (tokens[i] !== end) {
        const predicate = term();
        do this.#add(subject, predicate, term()); while (tokens[i] === ',' && ++i);
        while (tokens[i] === ';') i++;
      }
      i++;
    };
    while (i < tokens.length) {
      if (tokens[i] === '@prefix') {
        prefixes.set(tokens[i + 2].node, tokens[i + 1].slice(0, -1));
        i += 4;
      } else facts(term(), '.');
    }
  }

  #add(subject, predicate, object) {
    for (const [map, from, to] of [[this.#out, subject, object], [this.#in, object, subject]]) {
      if (!map.has(from)) map.set(from, new Map());
      const some = map.get(from);
      some.set(predicate, [...(some.get(predicate) ?? []), to]);
    }
    this.size++;
  }

  /** What a node says with this predicate. */
  all(subject, predicate) { return this.#out.get(subject)?.get(predicate) ?? []; }
  one(subject, predicate) { return this.all(subject, predicate)[0]; }
  /** The nodes that say this of an object. */
  from(predicate, object) { return this.#in.get(object)?.get(predicate) ?? []; }
  kind(node) { return this.one(node, A); }

  /** Whether a node is of this class or of one below it, as Brick has them: a Chilled_Water_Pump is a Pump. */
  isA(node, name) {
    const seen = new Set();
    const todo = [...this.all(node, A)];
    for (let kind; (kind = todo.pop()); ) {
      if (kind === name) return true;
      if (!seen.has(kind)) todo.push(...this.all(kind, 'rdfs:subClassOf'));
      seen.add(kind);
    }
    return false;
  }

  /** The nodes of a class and of those below it. */
  every(name) {
    const below = this.from('rdfs:subClassOf', name).flatMap(kind => this.every(kind));
    return [...new Set([...this.from(A, name), ...below])];
  }

  /** What a node says, as Turtle that a person can read. */
  show(node, predicates) {
    const lines = predicates.flatMap(predicate => this.all(node, predicate).map(object => [predicate, object]));
    return `${node} a ${this.kind(node)}${lines.map(([predicate, object]) => ` ;\n    ${predicate} ${object}`).join('')} .`;
  }
}
