// Tests de bout en bout : node tests/run.mjs
// Charge index.html dans Chromium avec un faux window.claude, vérifie les parcours clés,
// et enregistre des captures dans tests/shots/ (ignoré par git).
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const dir = path.dirname(fileURLToPath(import.meta.url));
const page_url = 'file://' + path.join(dir, '..', 'index.html');
const shots = path.join(dir, 'shots');
fs.mkdirSync(shots, { recursive: true });

const SEED = [
  { id: 'a', nom: 'Clos des Fées', domaine: 'Domaine X', appellation: 'Côtes du Roussillon', region: 'Roussillon', millesime: 2018, couleur: 'rouge', cepages: ['Syrah', 'Grenache'], mentions: [], quantite: 3, note: 4, creeLe: '2026-01-01' },
  { id: 'b', nom: 'Chenin sec', domaine: 'Domaine Y', appellation: 'Saumur', region: 'Loire', millesime: 2022, couleur: 'blanc', cepages: ['Chenin'], mentions: ['bio'], quantite: 2, creeLe: '2026-02-01' },
  { id: 'c', nom: 'Macération', domaine: 'Z', region: 'Alsace', couleur: 'orange', mentions: ['nature', 'bio'], quantite: 1, creeLe: '2026-03-01' },
  { id: 'd', nom: 'Bue', domaine: 'Z', region: 'Bordeaux', couleur: 'rouge', mentions: [], quantite: 0, creeLe: '2026-03-02' },
];

let failed = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) failed++; };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load resource/.test(m.text())) errors.push(m.text()); });
await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
await page.addInitScript({ path: path.join(dir, 'mock-claude.js') });
await page.goto(page_url);

console.log('Cave vide');
await page.waitForSelector('.empty h2');
ok(/vide/.test(await page.textContent('.empty h2')), 'message de cave vide');

console.log('Inventaire');
await page.evaluate((s) => window.__mock.seed(s), SEED);
await page.waitForSelector('.wine');
ok((await page.$$('#list .wine')).length === 3, '3 vins en cave (le vin épuisé est masqué)');
ok(/6\s*bouteilles/.test(await page.textContent('#count')), 'total de 6 bouteilles');
await page.screenshot({ path: path.join(shots, 'liste.png'), fullPage: true });

console.log('Filtres');
await page.click('.chip[data-k=coul][data-v=orange]');
ok((await page.$$('#list .wine')).length === 1, 'filtre orange');
await page.click('.chip[data-k=coul][data-v=orange]');
await page.click('.chip[data-k=ment][data-v=bio]');
ok((await page.$$('#list .wine')).length === 2, 'filtre bio');
await page.click('.chip[data-k=ment][data-v=bio]');
await page.click('.chip[data-k=stock]');
ok((await page.$$('#list .wine')).length === 4, '« En cave » désactivé montre aussi les vins bus');
await page.click('.chip[data-k=stock]');
await page.fill('#q', 'chenin');
ok((await page.$$('#list .wine')).length === 1, 'recherche texte « chenin »');
await page.fill('#q', 'cotes roussillon');
ok((await page.$$('#list .wine')).length === 1, 'recherche insensible aux accents');
await page.fill('#q', '');
await page.click('.chip[data-k=region][data-v=Loire]');
ok((await page.$$('#list .wine')).length === 1, 'filtre région');
await page.click('.chip[data-k=region][data-v=Loire]');

console.log('Quantités');
await page.click('#list .wine[data-id=a] [data-q="-1"]');
await page.waitForFunction(() => window.__mock.docs.get('a').quantite === 2);
ok(true, 'retirer une bouteille enregistre quantite=2');

console.log('Ajout par photo');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
await page.setInputFiles('#pick', { name: 'etiquette.png', mimeType: 'image/png', buffer: png });
await page.waitForFunction(() => document.querySelector('#form').elements.nom.value === 'Les Cailloux');
ok(true, 'fiche pré-remplie depuis la photo');
ok(await page.inputValue('[name=millesime]') === '2021', 'millésime extrait');
ok(await page.inputValue('#couleurSel') === 'rouge', 'couleur extraite');
ok(await page.getAttribute('#labelChips [data-m=nature]', 'aria-pressed') === 'true', 'mention nature cochée');
ok(/^D’après les connaissances de Claude \(à vérifier\) : Le domaine conseille/.test(await page.inputValue('[name=fichePro]')), 'fiche pro remplie et signalée « à vérifier »');
await page.fill('[name=avis]', 'Superbe avec un poulet rôti');
await page.fill('[name=quantite]', '6');
await page.click('#stars [data-s="5"]');
await page.screenshot({ path: path.join(shots, 'fiche.png'), fullPage: true });
await page.click('#save');
await page.waitForSelector('#sheet', { state: 'hidden' });
const saved = await page.evaluate(() => [...window.__mock.docs.values()].find((w) => w.nom === 'Les Cailloux'));
ok(saved && saved.quantite === 6 && saved.note === 5 && saved.avis.includes('poulet') && saved.photoId, 'bouteille enregistrée avec avis, note, quantité et photo');
ok(saved && Array.isArray(saved.cepages) && saved.cepages[0] === 'Gamay', 'cépages enregistrés en liste');
ok(saved && /servir légèrement frais/.test(saved.fichePro || ''), 'fiche pro enregistrée');
const extractPrompt = await page.evaluate(() => window.__mock.calls.find((c) => c.images).input);
ok(/Ne déduis jamais un profil/.test(extractPrompt) && !/profil typique/.test(extractPrompt), 'lecture d’étiquette : aucune déduction du nez ni de la bouche');

console.log('Étiquette sans note de dégustation');
await page.evaluate(() => { Object.assign(window.__mock.labelReply, { nez: '', gout: '', accords: '', garde: '' }); });
await page.setInputFiles('#pick', { name: 'etiquette2.png', mimeType: 'image/png', buffer: png });
await page.waitForFunction(() => /à toi de les noter/.test(document.querySelector('#status').textContent));
ok(await page.inputValue('[name=nez]') === '' && await page.inputValue('[name=gout]') === '', 'nez et bouche laissés vides, avec un message clair');
await page.click('#close');

console.log('Fiche pro d’un vin existant');
await page.click('#list .wine[data-id=b] .info');
await page.click('#proGo');
await page.waitForFunction(() => /élevée en fût/.test(document.querySelector('[name=fichePro]').value));
ok(true, '« Compléter avec Claude » ajoute la fiche pro');
await page.click('#save');
await page.waitForFunction(() => /élevée en fût/.test(window.__mock.docs.get('b').fichePro || ''));
ok(true, 'fiche pro du vin existant enregistrée');

console.log('Édition et suppression');
await page.click('#list .wine[data-id=c] .info');
await page.fill('[name=emplacement]', 'Casier B');
await page.click('#save');
await page.waitForFunction(() => window.__mock.docs.get('c').emplacement === 'Casier B');
ok(true, 'modification enregistrée');
await page.click('#list .wine[data-id=c] .info');
await page.click('#del'); await page.click('#del');
await page.waitForFunction(() => !window.__mock.docs.has('c'));
ok(true, 'suppression avec confirmation');

console.log('Sommelier');
await page.evaluate(() => { window.__mock.askReply = () => ({ reponse: 'La betterave et les épices appellent un blanc vif.', vins: [{ id: 'b', raison: 'Blanc vif et bio.' }, { id: 'inconnu', raison: 'x' }], achat: '' }); });
await page.fill('#askQ', 'je fais un dal de lentilles à la betterave, que me conseilles-tu ?');
ok(await page.isHidden('#askClear'), 'bouton « Nouvelle question » caché tant qu’il n’y a pas de conversation');
await page.click('#askGo');
await page.waitForSelector('#chat .msg.bot .wine');
ok((await page.$$('#chat .msg.bot .wine')).length === 1, 'vins proposés dans la réponse (id inconnu ignoré)');
ok(/Blanc vif/.test(await page.textContent('#chat')) && /betterave et les épices/.test(await page.textContent('#chat')), 'réponse et raison affichées');
ok(await page.inputValue('#askQ') === '', 'zone de saisie vidée après envoi');
let turns = await page.evaluate(() => window.__mock.calls.at(-1).input);
ok(Array.isArray(turns) && turns.at(-1).content.includes('dal de lentilles') && !turns[0].content.includes('"id":"d"'), 'prompt : question en dernier, vins épuisés exclus');
ok(/les tanins/.test(turns[0].content) && /retours/.test(turns[0].content), 'prompt : principes d’accord et retours inclus');
await page.evaluate(() => { window.__mock.askReply = (ids, input) => ({ reponse: 'Rien en blanc ne convient.', vins: [], achat: 'Un riesling sec d’Alsace.' }); });
await page.fill('#askQ', 'et en blanc ?');
await page.click('#askGo');
await page.waitForSelector('#chat .buy');
turns = await page.evaluate(() => window.__mock.calls.at(-1).input);
ok(turns.length === 4 && turns[2].role === 'assistant' && turns[3].content === 'et en blanc ?', 'question de suivi : l’historique est envoyé');
ok(/riesling/.test(await page.textContent('#chat .buy')), 'suggestion d’achat affichée');
await page.screenshot({ path: path.join(shots, 'sommelier.png'), fullPage: true });
await page.click('#askClear');
ok((await page.$$('#chat .msg')).length === 0, 'nouvelle question : conversation effacée');

console.log('Accords d’un vin');
await page.click('#list .wine[data-id=b] [data-acc]');
await page.waitForSelector('#aBody .plat');
ok((await page.$$('#aBody .plat')).length === 5, '5 plats proposés');
ok(/14 °C/.test(await page.textContent('#aBody')), 'conseil de service affiché');
await page.waitForFunction(() => window.__mock.docs.get('b').accordsIA?.plats?.length === 5);
ok(true, 'accords mémorisés dans la fiche du vin');
await page.click('#aBody .plat:first-child [data-ret="1"]');
await page.waitForFunction(() => window.__mock.docs.get('b').retours?.[0]?.ok === true);
ok(/Réussi/.test(await page.textContent('#aRets')), 'retour « réussi » enregistré et affiché');
await page.screenshot({ path: path.join(shots, 'accords.png'), fullPage: true });
await page.click('#aRegen');
await page.waitForFunction(() => /bis/.test(window.__mock.docs.get('b').accordsIA.plats[0].plat));
const regen = await page.evaluate(() => window.__mock.calls.at(-1).input);
ok(/différents de : Dal de lentilles/.test(regen), '« Autres idées » demande des plats différents');
await page.click('#aclose');
const nCalls = await page.evaluate(() => window.__mock.calls.length);
await page.click('#list .wine[data-id=b] [data-acc]');
await page.waitForSelector('#aBody .plat');
ok(await page.evaluate(() => window.__mock.calls.length) === nCalls, 'réouverture : accords relus sans rappeler Claude');
await page.click('#aclose');
await page.evaluate(() => { window.__mock.askReply = null; });
await page.fill('#askQ', 'test');
await page.click('#askGo');
await page.waitForSelector('#chat .msg.bot');
ok(/avec Dal de lentilles : réussi/.test((await page.evaluate(() => window.__mock.calls.at(-1).input))[0].content), 'mes retours sont transmis au sommelier');
await page.click('#askClear');

console.log('Échappement');
await page.evaluate(() => window.__mock.seed([{ id: 'x', nom: '<img src=x onerror=window.__xss=1>', couleur: 'rouge', quantite: 1, creeLe: '2027' }]));
await page.waitForFunction(() => [...document.querySelectorAll('#list h3')].some((h) => h.textContent.includes('<img')));
ok(!(await page.evaluate(() => window.__xss)), 'les données sont affichées comme du texte');

console.log('Vignerons');
await page.evaluate((s) => window.__mock.seed(s), [
  { id: 'v1', nom: 'Cuvée Silex', domaine: 'Domaine des Roches', region: 'Loire', couleur: 'blanc', quantite: 2, note: 5, avis: 'Tendu et salin', creeLe: '2026-04-01' },
  { id: 'v2', nom: 'Rouge de soif', domaine: 'Domaine des Roches', region: 'Loire', couleur: 'rouge', quantite: 0, note: 3, creeLe: '2026-04-02' },
  { id: 'v3', nom: 'Grand vin', domaine: 'Château Belair', region: 'Bordeaux', couleur: 'rouge', quantite: 1, creeLe: '2026-04-03' },
]);
await page.click('#tVign');
await page.waitForSelector('#vVign:not([hidden])');
ok(await page.isHidden('#vCave'), 'onglet Vignerons affiche la page vignerons');
ok(await page.evaluate(() => location.hash) === '#vignerons', 'adresse #vignerons');
await page.waitForSelector('#fromWines:not([hidden])');
const nCand = await page.evaluate(() => new Set([...window.__mock.docs.values()].map((w) => w.domaine).filter(Boolean)).size);
ok((await page.textContent('#fromWines')).includes(`Créer ${nCand} fiches`), `un bouton propose ${nCand} fiches (un par domaine)`);
await page.click('#fromWines');
await page.waitForFunction((n) => window.__mock.prods.size === n, nCand);
const pr = await page.evaluate(() => [...window.__mock.prods.values()]);
ok(pr.every((p) => typeof p.lat === 'number' && typeof p.lng === 'number'), 'fiches créées avec position');
ok(pr.some((p) => p.type === 'chateau' && p.nom === 'Château Belair'), 'type château détecté');
await page.waitForFunction((n) => document.querySelectorAll('#mPins .pin').length === n, nCand);
ok(true, `${nCand} épingles sur la carte`);
ok(await page.isHidden('#fromWines'), 'plus de fiche à créer ensuite');
await page.screenshot({ path: path.join(shots, 'vignerons.png'), fullPage: true });
const roches = await page.evaluate(() => [...window.__mock.prods.entries()].find(([, p]) => p.nom === 'Domaine des Roches')[0]);
await page.click(`.prow[data-pid="${roches}"]`);
await page.waitForSelector('#pcard:not([hidden])');
const cardTxt = await page.textContent('#pcard');
ok(/Cuvée Silex/.test(cardTxt) && /Tendu et salin/.test(cardTxt) && /Rouge de soif/.test(cardTxt), 'fiche : vins goûtés (en cave et bus) avec avis');
ok(!/Grand vin/.test(cardTxt), 'fiche : seulement les vins de ce vigneron');
ok(/2\s*bouteilles en cave · 2 vins goûtés/.test(await page.textContent('#pcard .pstat')), 'fiche : total de bouteilles en cave (vins bus exclus)');
ok((await page.textContent(`.prow[data-pid="${roches}"] .badge`)).trim() === '2 en cave', 'liste : badge du nombre de bouteilles en cave');
await page.click('[data-editp]');
await page.fill('#pform [name=site]', 'www.domaine-des-roches.fr');
await page.fill('#pform [name=notes]', 'Visite en mai, accueil super');
await page.click('#psave');
await page.waitForFunction((id) => window.__mock.prods.get(id).site === 'https://www.domaine-des-roches.fr', roches);
ok(true, 'site web normalisé en https://');
await page.waitForSelector('#pcard a[href="https://www.domaine-des-roches.fr"]');
ok(true, 'lien vers le site affiché');
await page.screenshot({ path: path.join(shots, 'vigneron-fiche.png'), fullPage: true });

console.log('Nouveau vigneron localisé par Claude');
await page.click('#addProd');
await page.fill('#pform [name=nom]', 'Château Test');
await page.fill('#pform [name=commune]', 'Saint-Émilion');
await page.click('#ploc');
await page.waitForFunction(() => document.querySelector('#pform [name=lat]').value === '44.8940');
ok(true, 'latitude remplie par Claude');
await page.click('#psave');
await page.waitForFunction(() => [...window.__mock.prods.values()].some((p) => p.nom === 'Château Test' && p.lat === 44.894 && p.precision === 'commune'));
ok(true, 'vigneron enregistré avec position');

console.log('Carte');
const vb0 = await page.getAttribute('#msvg', 'viewBox');
await page.click('#zin');
ok(await page.getAttribute('#msvg', 'viewBox') !== vb0, 'zoom +');
const box = await page.locator('#msvg').boundingBox();
const vb1 = await page.getAttribute('#msvg', 'viewBox');
await page.mouse.move(box.x + 100, box.y + 100); await page.mouse.down(); await page.mouse.move(box.x + 160, box.y + 140, { steps: 5 }); await page.mouse.up();
ok(await page.getAttribute('#msvg', 'viewBox') !== vb1, 'déplacement à la souris');
await page.click('#zfit');

console.log('Lien vin → vigneron');
await page.click('#tCave');
await page.waitForSelector('#vCave:not([hidden])');
await page.click('#list .wine[data-id=v1] .info');
await page.waitForSelector('#prodLink [data-goprod]');
await page.click('#prodLink [data-goprod]');
await page.waitForFunction(() => !document.querySelector('#vVign').hidden && /Domaine des Roches/.test(document.querySelector('#pcard h2')?.textContent || ''), null, { timeout: 5000 }).then(() => ok(true, 'depuis un vin, ouvrir la fiche de son vigneron'), () => ok(false, 'depuis un vin, ouvrir la fiche de son vigneron'));

console.log('Estimation de la cave (discrète)');
await page.click('#tCave');
await page.waitForSelector('#valo:not([hidden])');
ok(!(await page.evaluate(() => document.querySelector('#valo').open)), 'estimation repliée par défaut');
ok(await page.evaluate(() => { const r = document.querySelector('#valo').getBoundingClientRect(), l = document.querySelector('#list').getBoundingClientRect(); return r.top >= l.bottom; }), 'estimation placée après la liste');
await page.click('#valo summary');
await page.click('#valoGo');
await page.waitForFunction(() => /estimé/.test(document.querySelector('#valoNote').textContent), null, { timeout: 5000 });
ok(/Environ .*€/.test(await page.textContent('#valoBody')), 'total de la cave affiché en fourchette');
await page.waitForFunction(() => [...window.__mock.docs.values()].filter((b) => b.quantite > 0).every((b) => b.valeur && b.valeur.min > 0));
ok(true, 'valeur enregistrée sur chaque vin en cave');
ok(await page.isHidden('#valoGo') && await page.isVisible('#valoAll'), 'plus rien à estimer : seul « Tout réestimer » reste');
const vid = await page.evaluate(() => [...window.__mock.docs.entries()].find(([, b]) => b.quantite > 0)[0]);
await page.click(`#list .wine[data-id=${vid}] .info`);
await page.waitForSelector('#sheet:not([hidden])');
ok(/Valeur estimée/.test(await page.textContent('#estim')), 'valeur estimée rappelée sur la fiche');
await page.fill('#form [name=prixAchat]', '5,50');
await page.click('#save');
await page.waitForFunction((id) => window.__mock.docs.get(id).prixAchat === 5.5, vid).then(() => ok(true, 'prix d’achat enregistré (virgule acceptée)'), () => ok(false, 'prix d’achat enregistré (virgule acceptée)'));
await page.waitForFunction(() => /Payé/.test(document.querySelector('#valoBody').textContent) && document.querySelector('#valoBody li'), null, { timeout: 5000 }).then(() => ok(true, 'vin qui a pris de la valeur signalé'), () => ok(false, 'vin qui a pris de la valeur signalé'));
await page.screenshot({ path: path.join(shots, 'estimation.png'), fullPage: true });

console.log('Export pour l’agent (contrat avec mcp/)');
await page.click('#tCave');
await page.waitForSelector('#share:not([hidden])');
await page.click('#expGo');
await page.waitForFunction(() => window.__mock.saves.length === 1);
const saveRec = await page.evaluate(() => window.__mock.saves[0]);
ok(saveRec.filename === 'ma-cave.json', 'fichier ma-cave.json proposé');
const exp = JSON.parse(saveRec.data);
ok(exp.format === 'ma-cave' && exp.version === 1 && exp.vins.length > 0 && exp.vignerons.length > 0 && exp.vins.every((w) => w.id), 'export : format v1 avec ids, vins et vignerons');
const expFile = path.join(shots, 'export-ma-cave.json');
fs.writeFileSync(expFile, saveRec.data);
const { createStore } = await import('../mcp/cave.js');
const cave = createStore(expFile)();
const roche = cave.listerVignerons({ texte: 'roches' })[0];
ok(cave.resume().vinsEnCave > 0 && roche && roche.vinsGoutes === 2, 'le serveur MCP lit l’export de l’app');
ok(/Réussi|réussi|true/.test(JSON.stringify(cave.contexteAccords().retours)), 'retours d’accords présents dans l’export');

console.log('Largeur');
ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'aucun débordement horizontal à 390px');

ok(errors.length === 0, 'aucune erreur JS' + (errors.length ? ' : ' + errors.join(' | ') : ''));
await browser.close();
console.log(failed ? `\n${failed} test(s) en échec` : '\nTous les tests passent');
process.exit(failed ? 1 : 0);
