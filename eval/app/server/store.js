// In-memory store with the same interface as the database adapter used in production.
// `update` and `insertIfAbsent` are atomic. Every other call is a plain read or write.

const collections = new Map();
const tick = () => new Promise((resolve) => setImmediate(resolve));

function collection(name) {
  if (!collections.has(name)) collections.set(name, new Map());
  return collections.get(name);
}

export async function get(name, id) {
  await tick();
  const value = collection(name).get(id);
  return value === undefined ? null : structuredClone(value);
}

export async function put(name, id, value) {
  await tick();
  collection(name).set(id, structuredClone(value));
}

export async function remove(name, id) {
  await tick();
  return collection(name).delete(id);
}

export async function find(name, predicate) {
  await tick();
  const out = [];
  for (const [id, value] of collection(name)) {
    if (predicate(value, id)) out.push({ id, value: structuredClone(value) });
  }
  return out;
}

// Reads, changes and writes one record as a single step. `change` gets the current value (or null)
// and returns the new one; returning undefined leaves the record as it is.
export async function update(name, id, change) {
  await tick();
  const records = collection(name);
  const current = records.has(id) ? structuredClone(records.get(id)) : null;
  const next = change(current);
  if (next !== undefined) records.set(id, structuredClone(next));
  return next === undefined ? current : next;
}

// Writes the record only when nothing is stored under that id. Returns what is stored afterwards
// and whether this call wrote it.
export async function insertIfAbsent(name, id, value) {
  await tick();
  const records = collection(name);
  if (records.has(id)) return { created: false, value: structuredClone(records.get(id)) };
  records.set(id, structuredClone(value));
  return { created: true, value };
}

export function resetForTests() {
  collections.clear();
}
