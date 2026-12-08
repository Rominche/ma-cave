// Faux runtime `window.claude` pour tester index.html hors de claude.ai.
// Injecté avant les scripts de la page (page.addInitScript). Expose window.__mock pour les assertions.
(() => {
  const docs = new Map(); // id -> body
  const listeners = new Set();
  let n = 0;
  const snapOf = () => {
    const list = [...docs.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([id, b]) => ({
      id, exists: true, data: () => Object.freeze({ ...b }), metadata: { fromCache: false, hasPendingWrites: false },
    }));
    return { docs: list, size: list.length, empty: !list.length, docChanges: () => [], metadata: { fromCache: false, hasPendingWrites: false } };
  };
  const emit = () => setTimeout(() => listeners.forEach((f) => f(snapOf())), 0);
  const check = (body) => {
    for (const [k, v] of Object.entries(body)) if (v === undefined) throw { code: 'invalid_argument', message: 'undefined field ' + k };
    JSON.stringify(body);
  };
  const docRef = (path) => {
    const [col, id] = path.split('/');
    if (col !== 'wines' || !id) throw new TypeError('bad path ' + path);
    return {
      id, path,
      async get() { const b = docs.get(id); return { id, exists: !!b, data: () => b, metadata: { fromCache: false } }; },
      async set(b) { check(b); docs.set(id, structuredClone(b)); emit(); },
      async update(b) { if (!docs.has(id)) throw { code: 'invalid_argument', message: 'missing' }; check(b); docs.set(id, { ...docs.get(id), ...b }); emit(); },
      async delete() { docs.delete(id); emit(); },
    };
  };
  const db = {
    doc: docRef,
    collection: (p) => ({
      path: p,
      doc: (id) => docRef(p + '/' + (id || 'w' + ++n)),
      onSnapshot(next) { listeners.add(next); setTimeout(() => next(snapOf()), 0); return () => listeners.delete(next); },
    }),
  };
  const assets = { async upload(blob) { return { id: 'asset' + ++n, url: URL.createObjectURL(blob), sizeBytes: blob.size, contentType: blob.type }; } };
  const calls = [];
  const sample = Object.assign(async () => ({ text: 'ok', truncated: false }), {
    limits: async () => ({ maxPromptBytes: 262144, images: { maxCount: 5, maxInputBytes: 2e7, mediaTypes: ['image/jpeg', 'image/png'] } }),
    async json(input, opts = {}) {
      calls.push({ input, images: opts.images ? [].concat(opts.images).length : 0 });
      await new Promise((r) => setTimeout(r, 50));
      if (opts.images) return window.__mock.labelReply;
      const ids = [...docs.keys()];
      return window.__mock.askReply ? window.__mock.askReply(ids) : { resultats: ids.slice(0, 1).map((id) => ({ id, raison: 'Correspond.' })), commentaire: '' };
    },
  });
  const caps = { db, assets, sample };
  window.claude = { use: async (name) => caps[name] ?? null };
  window.__mock = {
    docs, calls,
    seed(list) { for (const w of list) docs.set(w.id, { ...w, id: undefined }); for (const w of docs.values()) delete w.id; emit(); },
    labelReply: {
      nom: 'Les Cailloux', domaine: 'Domaine Test', appellation: 'Morgon', region: 'Beaujolais', pays: 'France', millesime: 2021,
      couleur: 'rouge', cepages: ['Gamay'], mentions: ['bio', 'nature'], nez: 'Cerise, pivoine', gout: 'Léger et fruité', accords: 'Charcuterie', garde: '2023 – 2027', lu: 'Morgon 2021',
    },
    askReply: null,
  };
})();
