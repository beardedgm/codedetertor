// The browser-side module for talking to the API. It checks what it can before sending, so the
// user gets an answer without a round trip.

const MAX_TITLE = 120;
const MAX_BODY = 5000;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function checkCredentials({ email, password }) {
  if (!EMAIL.test(email || '')) return 'Enter a valid email address';
  if ((password || '').length < 8) return 'Use a password of at least 8 characters';
  return null;
}

export function checkNote({ title, body }) {
  if (!title || !title.trim()) return 'A note needs a title';
  if (title.length > MAX_TITLE) return `Keep the title under ${MAX_TITLE} characters`;
  if ((body || '').length > MAX_BODY) return `Keep the note under ${MAX_BODY} characters`;
  return null;
}

export function createApi(baseUrl, fetchImpl = fetch) {
  let token = null;

  async function call(method, path, body) {
    const headers = { 'content-type': 'application/json' };
    if (token) headers.authorization = `Bearer ${token}`;
    const response = await fetchImpl(`${baseUrl}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const answer = await response.json();
    if (!response.ok) throw new Error(answer.error || 'Request failed');
    return answer;
  }

  return {
    async signUp(email, password) {
      const problem = checkCredentials({ email, password });
      if (problem) throw new Error(problem);
      return call('POST', '/accounts', { email, password });
    },
    async signIn(email, password) {
      if (!email || !password) throw new Error('Enter your email and password');
      const session = await call('POST', '/sessions', { email, password });
      token = session.token;
      return session;
    },
    async saveNote(note) {
      const problem = checkNote(note);
      if (problem) throw new Error(problem);
      const id = note.id || crypto.randomUUID();
      return call('PUT', `/notes/${id}`, { title: note.title, body: note.body, public: note.public === true });
    },
    readNote: (id) => call('GET', `/notes/${id}`),
    listNotes: () => call('GET', '/notes'),
    deleteNote: (id) => call('DELETE', `/notes/${id}`),
    exportNotes: () => call('POST', '/exports'),
    importNotes: (file) => call('POST', '/imports', file),
    requestReset: (email) => call('POST', '/password-resets', { email }),
    resetPassword(email, code, password) {
      const problem = checkCredentials({ email, password });
      if (problem) throw new Error(problem);
      return call('PUT', '/password-resets', { email, token: code, password });
    },
    deleteAccount: () => call('DELETE', '/accounts/me'),
  };
}
