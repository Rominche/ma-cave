// Faux runtime `window.claude` pour tester index.html hors de claude.ai.
// Injecté avant les scripts de la page (page.addInitScript). Expose window.__mock pour les assertions.
(() => {
  const stores = { wines: new Map(), producteurs: new Map() }; // collection -> (id -> body)
  const listeners = { wines: new Set(), producteurs: new Set() };
  let n = 0;
  const meta = { fromCache: false, hasPendingWrites: false };
  const snapOf = (col) => {
    const list = [...stores[col].entries()].sort(([a], [b]) => a.localeCompare(b)).map(([id, b]) => ({
      id, exists: true, data: () => Object.freeze({ ...b }), metadata: meta,
    }));
    return { docs: list, size: list.length, empty: !list.length, docChanges: () => [], metadata: meta };
  };
  const emit = (col) => setTimeout(() => listeners[col].forEach((f) => f(snapOf(col))), 0);
  const check = (body) => {
    for (const [k, v] of Object.entries(body)) if (v === undefined) throw { code: 'invalid_argument', message: 'undefined field ' + k };
    JSON.stringify(body);
  };
  const docRef = (path) => {
    const [col, id] = path.split('/');
    const m = stores[col];
    if (!m || !id) throw new TypeError('bad path ' + path);
    return {
      id, path,
      async get() { const b = m.get(id); return { id, exists: !!b, data: () => b, metadata: meta }; },
      async set(b) { check(b); m.set(id, structuredClone(b)); emit(col); },
      async update(b) { if (!m.has(id)) throw { code: 'invalid_argument', message: 'missing' }; check(b); m.set(id, { ...m.get(id), ...b }); emit(col); },
      async delete() { m.delete(id); emit(col); },
    };
  };
  const db = {
    doc: docRef,
    collection: (p) => ({
      path: p,
      doc: (id) => docRef(p + '/' + (id || 'w' + ++n)),
      onSnapshot(next) { listeners[p].add(next); setTimeout(() => next(snapOf(p)), 0); return () => listeners[p].delete(next); },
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
      const ids = [...stores.wines.keys()];
      if (Array.isArray(input)) {
        return window.__mock.askReply ? window.__mock.askReply(ids, input) : { reponse: 'Voici mon conseil.', vins: ids.slice(0, 1).map((id) => ({ id, raison: 'Correspond.' })), achat: '' };
      }
      if (input.startsWith('Propose des accords')) {
        const n = calls.filter((c) => typeof c.input === 'string' && c.input.startsWith('Propose des accords')).length;
        return { plats: ['Dal de lentilles', 'Poulet rôti', 'Gratin de courge', 'Comté 18 mois', 'Tajine d’agneau'].map((p) => ({ plat: p + (n > 1 ? ' bis' : ''), pourquoi: 'Parce que.' })), service: '14 °C, sans carafe' };
      }
      if (input.startsWith('Que sais-tu')) return { connu: true, fichePro: 'Cuvée élevée en fût, à servir à 16 °C.' };
      if (input.startsWith('Donne la position')) {
        return { commune: 'Saint-Émilion', region: 'Bordeaux', pays: 'France', lat: 44.894, lng: -0.155, precision: 'commune' };
      }
      if (input.startsWith('Estimation à la louche')) {
        const items = input.split('\n').filter((l) => l.startsWith('{"i"')).map((l) => JSON.parse(l));
        return items.map((l) => ({ i: l.i, min: 20 + l.i * 10, max: 30 + l.i * 10, confiance: l.i ? 'faible' : 'bonne' }));
      }
      if (input.startsWith('Voici des producteurs')) {
        const items = input.split('\n').filter((l) => l.startsWith('{"i"')).map((l) => JSON.parse(l));
        return items.map((l, k) => ({ i: l.i, commune: 'Commune ' + k, region: 'Loire', pays: 'France', lat: 47.2 + k * 0.4, lng: -0.1 + k * 0.6, precision: 'commune' }));
      }
      throw { code: 'invalid_json', message: 'prompt inattendu dans le mock' };
    },
  });
  const saves = [];
  const downloads = { async save({ filename, data }) { saves.push({ filename, data }); return { status: 'saved' }; } };
  const caps = { db, assets, sample, downloads };
  window.claude = { use: async (name) => caps[name] ?? null };
  window.__mock = {
    docs: stores.wines, prods: stores.producteurs, calls, saves,
    seed(list, col = 'wines') {
      const m = stores[col];
      for (const w of list) { const b = { ...w }; Reflect.deleteProperty(b, 'id'); m.set(w.id, b); }
      emit(col);
    },
    labelReply: {
      nom: 'Les Cailloux', domaine: 'Domaine Test', appellation: 'Morgon', region: 'Beaujolais', pays: 'France', millesime: 2021,
      couleur: 'rouge', cepages: ['Gamay'], mentions: ['bio', 'nature'], nez: 'Cerise, pivoine', gout: 'Léger et fruité', accords: 'Charcuterie', garde: '2023 – 2027', lu: 'Morgon 2021',
      fichePro: 'Le domaine conseille de le servir légèrement frais.',
    },
    askReply: null,
  };
})();
