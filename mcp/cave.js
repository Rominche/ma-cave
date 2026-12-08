// Logique de lecture de l'export « ma-cave.json » (sans dépendance au protocole MCP).
import fs from 'node:fs';

export const COULEURS = ['rouge', 'blanc', 'rose', 'orange', 'effervescent', 'liquoreux'];
export const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const pkey = (s) => norm(s).replace(/[’'`]/g, ' ')
  .replace(/^(domaine|dom\.|chateau|ch\.|maison|mas|clos|cave|cellier|vignobles?)\s+(de la |de l |du |des |de |d )?/, '')
  .replace(/\s+/g, ' ').trim();

/** Charge l'export et le garde en cache tant que le fichier ne change pas. */
export function createStore(file) {
  let cache = null;
  let mtime = 0;
  return function load() {
    let st;
    try { st = fs.statSync(file); } catch {
      throw new Error(`Fichier introuvable : ${file}. Exporte ta cave depuis l'app (bouton « Exporter ma cave ») et indique son chemin dans MA_CAVE_FICHIER.`);
    }
    if (!cache || st.mtimeMs !== mtime) {
      const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (!raw || !Array.isArray(raw.vins)) throw new Error(`${file} n'est pas un export de Ma cave (champ « vins » manquant).`);
      cache = new Cave(raw);
      mtime = st.mtimeMs;
    }
    return cache;
  };
}

export class Cave {
  constructor(raw) {
    this.exporteLe = raw.exporteLe || null;
    this.vins = raw.vins.filter((w) => w && w.id);
    this.vignerons = (raw.vignerons || []).filter((p) => p && p.id);
  }

  vigneronDe(w) {
    return this.vignerons.find((p) => p.id === w.producteurId)
      || (!w.producteurId && w.domaine ? this.vignerons.find((p) => pkey(p.nom) && pkey(p.nom) === pkey(w.domaine)) : null)
      || null;
  }

  vinsDe(p) {
    return this.vins.filter((w) => w.producteurId === p.id || (!w.producteurId && w.domaine && pkey(w.domaine) === pkey(p.nom)));
  }

  static bouteilles(ws) { return ws.reduce((t, w) => t + (+w.quantite > 0 ? +w.quantite : 0), 0); }

  /** Version courte d'un vin, pour les listes. */
  court(w) {
    return {
      id: w.id, nom: w.nom, domaine: w.domaine, appellation: w.appellation, region: w.region, millesime: w.millesime ?? null,
      couleur: w.couleur, cepages: w.cepages || [], mentions: w.mentions || [], quantite: +w.quantite || 0,
      note: w.note || null, garde: w.garde || null, emplacement: w.emplacement || null,
    };
  }

  /** Version complète d'un vin : tout sauf l'identifiant de photo. */
  complet(w) {
    const { photoId, ...rest } = w;
    const p = this.vigneronDe(w);
    return { ...rest, vigneron: p ? { id: p.id, nom: p.nom, commune: p.commune, region: p.region } : null };
  }

  resume() {
    const stock = this.vins.filter((w) => +w.quantite > 0);
    const par = (key) => {
      const m = {};
      for (const w of stock) { const k = (Array.isArray(w[key]) ? w[key] : [w[key]]).filter(Boolean); for (const v of k) m[v] = (m[v] || 0) + (+w.quantite || 0); }
      return Object.fromEntries(Object.entries(m).sort((a, b) => b[1] - a[1]));
    };
    return {
      exporteLe: this.exporteLe,
      bouteillesEnCave: Cave.bouteilles(stock),
      vinsEnCave: stock.length,
      vinsDejaBus: this.vins.length - stock.length,
      vignerons: this.vignerons.length,
      bouteillesParCouleur: par('couleur'),
      bouteillesParRegion: par('region'),
      bouteillesParMention: par('mentions'),
      retoursAccords: this.vins.reduce((t, w) => t + (w.retours || []).length, 0),
    };
  }

  chercher({ texte, couleur, region, mention, cepage, millesimeMin, millesimeMax, enStock = true, limite = 30 } = {}) {
    const termes = norm(texte).split(/\s+/).filter(Boolean);
    const res = this.vins.filter((w) => {
      if (enStock && !(+w.quantite > 0)) return false;
      if (couleur && norm(w.couleur) !== norm(couleur)) return false;
      if (region && !norm(w.region).includes(norm(region))) return false;
      if (mention && !(w.mentions || []).some((m) => norm(m) === norm(mention))) return false;
      if (cepage && !(w.cepages || []).some((c) => norm(c).includes(norm(cepage)))) return false;
      if (millesimeMin && !(w.millesime >= millesimeMin)) return false;
      if (millesimeMax && !(w.millesime <= millesimeMax)) return false;
      if (termes.length) {
        const hay = norm([w.nom, w.domaine, w.appellation, w.region, w.pays, w.millesime, (w.cepages || []).join(' '), (w.mentions || []).join(' '),
          w.nez, w.gout, w.accords, w.avis, w.fichePro, w.emplacement].join(' '));
        if (!termes.every((t) => hay.includes(t))) return false;
      }
      return true;
    });
    return { total: res.length, vins: res.slice(0, Math.max(1, Math.min(limite, 200))).map((w) => this.court(w)) };
  }

  vin(id) {
    const w = this.vins.find((x) => x.id === id);
    if (!w) throw new Error(`Aucun vin avec l'id « ${id} ». Utilise chercher_vins pour trouver les ids.`);
    return this.complet(w);
  }

  listerVignerons({ texte, region } = {}) {
    const q = norm(texte);
    return this.vignerons
      .filter((p) => (!q || norm([p.nom, p.commune, p.region, p.pays, p.notes].join(' ')).includes(q)) && (!region || norm(p.region).includes(norm(region))))
      .sort((a, b) => String(a.nom).localeCompare(String(b.nom), 'fr'))
      .map((p) => {
        const ws = this.vinsDe(p);
        return { id: p.id, nom: p.nom, type: p.type, commune: p.commune, region: p.region, pays: p.pays, site: p.site || null,
          lat: p.lat ?? null, lng: p.lng ?? null, vinsGoutes: ws.length, bouteillesEnCave: Cave.bouteilles(ws) };
      });
  }

  vigneron(id) {
    const p = this.vignerons.find((x) => x.id === id);
    if (!p) throw new Error(`Aucun vigneron avec l'id « ${id} ». Utilise lister_vignerons pour trouver les ids.`);
    const ws = this.vinsDe(p);
    return { ...p, bouteillesEnCave: Cave.bouteilles(ws), vinsGoutes: ws.map((w) => ({ ...this.court(w), avis: w.avis || null })) };
  }

  contexteAccords() {
    const stock = this.vins.filter((w) => +w.quantite > 0).map((w) => ({
      ...this.court(w), nez: w.nez || null, gout: w.gout || null, accords: w.accords || null,
      fichePro: w.fichePro ? String(w.fichePro).slice(0, 600) : null, avis: w.avis || null,
    }));
    const retours = this.vins.flatMap((w) => (w.retours || []).map((r) => ({ vin: [w.nom, w.millesime].filter(Boolean).join(' '), vinId: w.id, plat: r.plat, reussi: !!r.ok, mot: r.mot || null, date: r.date || null })))
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));
    return {
      consigne: 'Propose des vins de cet inventaire uniquement. Mes retours d’accords passés priment sur les règles générales. Les « fichePro » préfixées « D’après les connaissances de Claude » ne sont pas des sources vérifiées.',
      vinsEnCave: stock,
      retours,
    };
  }
}
