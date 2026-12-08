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
await page.fill('[name=avis]', 'Superbe avec un poulet rôti');
await page.fill('[name=quantite]', '6');
await page.click('#stars [data-s="5"]');
await page.screenshot({ path: path.join(shots, 'fiche.png'), fullPage: true });
await page.click('#save');
await page.waitForSelector('#sheet', { state: 'hidden' });
const saved = await page.evaluate(() => [...window.__mock.docs.values()].find((w) => w.nom === 'Les Cailloux'));
ok(saved && saved.quantite === 6 && saved.note === 5 && saved.avis.includes('poulet') && saved.photoId, 'bouteille enregistrée avec avis, note, quantité et photo');
ok(saved && Array.isArray(saved.cepages) && saved.cepages[0] === 'Gamay', 'cépages enregistrés en liste');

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
await page.evaluate(() => { window.__mock.askReply = () => ({ resultats: [{ id: 'b', raison: 'Blanc vif et bio.' }, { id: 'inconnu', raison: 'x' }], commentaire: 'Un seul vrai candidat.' }); });
await page.fill('#askQ', 'un blanc frais et bio');
await page.click('#askGo');
await page.waitForSelector('#ia .wine');
ok((await page.$$('#ia .wine')).length === 1, 'résultat du sommelier affiché (id inconnu ignoré)');
ok(/Blanc vif/.test(await page.textContent('#ia')), 'raison affichée');
const prompt = await page.evaluate(() => window.__mock.calls.at(-1).input);
ok(prompt.includes('un blanc frais et bio') && !prompt.includes('"id":"d"'), 'prompt : demande incluse, vins épuisés exclus');
await page.screenshot({ path: path.join(shots, 'sommelier.png'), fullPage: true });

console.log('Échappement');
await page.evaluate(() => window.__mock.seed([{ id: 'x', nom: '<img src=x onerror=window.__xss=1>', couleur: 'rouge', quantite: 1, creeLe: '2027' }]));
await page.waitForFunction(() => [...document.querySelectorAll('#list h3')].some((h) => h.textContent.includes('<img')));
ok(!(await page.evaluate(() => window.__xss)), 'les données sont affichées comme du texte');

console.log('Largeur');
ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'aucun débordement horizontal à 390px');

ok(errors.length === 0, 'aucune erreur JS' + (errors.length ? ' : ' + errors.join(' | ') : ''));
await browser.close();
console.log(failed ? `\n${failed} test(s) en échec` : '\nTous les tests passent');
process.exit(failed ? 1 : 0);
