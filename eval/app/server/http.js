// A very small router, and helpers for reading requests and writing answers.

const MAX_JSON_BYTES = 100 * 1024;

export function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

export async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_JSON_BYTES) throw httpError(413, 'Request body too large');
    chunks.push(chunk);
  }
  if (!size) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw httpError(400, 'Body is not valid JSON');
  }
}

export async function readRaw(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_JSON_BYTES) throw httpError(413, 'Request body too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export function sendJson(res, status, body) {
  const text = JSON.stringify(body);
  res.writeHead(status, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text) });
  res.end(text);
}

export function createRouter() {
  const routes = [];
  const add = (method, pattern, handler) => {
    const names = [];
    const source = pattern.replace(/:([a-z]+)/gi, (_, name) => {
      names.push(name);
      return '([^/]+)';
    });
    routes.push({ method, regex: new RegExp(`^${source}$`), names, handler });
  };
  const match = (method, path) => {
    for (const route of routes) {
      if (route.method !== method) continue;
      const found = route.regex.exec(path);
      if (!found) continue;
      const params = {};
      route.names.forEach((name, i) => { params[name] = decodeURIComponent(found[i + 1]); });
      return { handler: route.handler, params };
    }
    return null;
  };
  return { add, match };
}
