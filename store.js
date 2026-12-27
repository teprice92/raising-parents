// Two interchangeable stores with the same tiny interface:
//   watch(path, onValue, onError) -> stop()   set(path, value)   update(path, patch)
// Firebase is used when config.js is filled in; otherwise everything stays in this browser.
import { firebaseConfig } from './config.js';

const emulator = location.hostname === 'localhost' && new URLSearchParams(location.search).has('emulator');

export async function openStore() {
  return firebaseConfig.databaseURL || emulator ? openFirebase() : openPractice();
}

async function openFirebase() {
  const fb = await import('./vendor/firebase.js');
  const app = fb.initializeApp(emulator
    ? { apiKey: 'demo', projectId: 'demo-parents', databaseURL: 'https://demo-parents-default-rtdb.firebaseio.com' }
    : firebaseConfig);
  const auth = fb.getAuth(app);
  const db = fb.getDatabase(app);
  if (emulator) {
    fb.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    fb.connectDatabaseEmulator(db, '127.0.0.1', 9000);
  }
  // Reuse the saved anonymous identity if this browser already has one.
  await auth.authStateReady();
  if (!auth.currentUser) await fb.signInAnonymously(auth);
  return {
    shared: true,
    uid: auth.currentUser.uid,
    now: fb.serverTimestamp,
    watch: (path, cb, err = () => {}) => fb.onValue(fb.ref(db, path), s => cb(s.val()), err),
    set: (path, value) => fb.set(fb.ref(db, path), value),
    update: (path, patch) => fb.update(fb.ref(db, path), patch),
  };
}

function openPractice() {
  const KEY = 'raising-parents:practice';
  const watchers = new Set();
  const load = () => JSON.parse(localStorage.getItem(KEY) || '{}');
  const at = (tree, path) => path.split('/').reduce((n, k) => n?.[k], tree) ?? null;
  const put = (tree, path, value) => {
    const keys = path.split('/');
    const last = keys.pop();
    let node = tree;
    for (const k of keys) node = node[k] ??= {};
    if (value === null) delete node[last]; else node[last] = value;
  };
  const notify = () => { const tree = load(); watchers.forEach(w => w.cb(at(tree, w.path))); };
  const write = async patch => {
    const tree = load();
    for (const [path, value] of Object.entries(patch)) {
      const [root, pid] = path.split('/');
      if (root === 'admins' && value !== null && value !== at(tree, `secrets/${pid}`)) throw new Error('PERMISSION_DENIED');
      put(tree, path, value);
    }
    localStorage.setItem(KEY, JSON.stringify(tree));
    notify();
  };
  addEventListener('storage', e => { if (e.key === KEY) notify(); });
  return {
    shared: false,
    uid: 'me',
    now: Date.now,
    watch(path, cb) {
      const w = { path, cb };
      watchers.add(w);
      queueMicrotask(() => watchers.has(w) && cb(at(load(), path)));
      return () => watchers.delete(w);
    },
    set: (path, value) => write({ [path]: value }),
    update: (path, patch) => write(Object.fromEntries(Object.entries(patch).map(([k, v]) => [`${path}/${k}`, v]))),
  };
}
