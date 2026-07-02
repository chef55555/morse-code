// localStorage adapter: debounced writes, flush on hide, safe on failure.
const pending = new Map();
let timer = null;

function persist(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode or quota: play on with in-memory state only.
  }
}

export const storage = {
  get(key, fallback = null) {
    if (pending.has(key)) return pending.get(key);
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    pending.set(key, value);
    clearTimeout(timer);
    timer = setTimeout(() => storage.flush(), 400);
  },
  remove(key) {
    pending.delete(key);
    try {
      localStorage.removeItem(key);
    } catch {}
  },
  flush() {
    for (const [key, value] of pending) persist(key, value);
    pending.clear();
    clearTimeout(timer);
    timer = null;
  },
};

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') storage.flush();
});
