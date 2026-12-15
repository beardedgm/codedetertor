// Display preferences. Nothing here matters for security: a bad value falls back to the default.

const DEFAULT = { theme: 'light', density: 'comfortable' };
const THEMES = new Set(['light', 'dark']);

export function readTheme(cookieValue) {
  try {
    const parsed = JSON.parse(decodeURIComponent(cookieValue || ''));
    return { ...DEFAULT, theme: THEMES.has(parsed.theme) ? parsed.theme : DEFAULT.theme };
  } catch {
    // A missing or mangled cookie is normal for a first visit.
    return { ...DEFAULT };
  }
}
