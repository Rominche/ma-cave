// Test de bout en bout : lance server.js en stdio avec l'export d'exemple et appelle chaque outil.
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const dir = path.dirname(fileURLToPath(import.meta.url));
let failed = 0;
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) failed++; };

async function connect(file) {
  const client = new Client({ name: 'test', version: '1.0.0' });
  await client.connect(new StdioClientTransport({
    command: process.execPath, args: [path.join(dir, 'server.js')],
    env: { ...process.env, MA_CAVE_FICHIER: file }, stderr: 'ignore',
  }));
  const call = async (name, args = {}) => {
    const r = await client.callTool({ name, arguments: args });
    return { err: !!r.isError, text: r.content[0].text, json: r.isError ? null : JSON.parse(r.content[0].text) };
  };
  return { client, call };
}

const { client, call } = await connect(path.join(dir, 'exemple-ma-cave.json'));
const tools = (await client.listTools()).tools;
ok(tools.length === 6 && tools.every((t) => t.annotations?.readOnlyHint), '6 outils, tous en lecture seule');
ok(/contexte_accords/.test(client.getInstructions() || ''), 'instructions du serveur transmises');

let r = await call('resume_cave');
ok(r.json.bouteillesEnCave === 10 && r.json.vinsEnCave === 3 && r.json.vinsDejaBus === 1, 'résumé : 10 bouteilles, 3 vins en cave, 1 bu');
ok(r.json.bouteillesParCouleur.rouge === 6 && r.json.bouteillesParMention.bio === 4, 'résumé : répartition par couleur et mention');

r = await call('chercher_vins', { couleur: 'rouge' });
ok(r.json.total === 1 && r.json.vins[0].id === 'w3', 'chercher : rouges en cave seulement');
r = await call('chercher_vins', { couleur: 'rouge', enStock: false });
ok(r.json.total === 2, 'chercher : avec les vins bus');
r = await call('chercher_vins', { texte: 'saint emilion' });
ok(r.json.total === 1 && r.json.vins[0].nom === 'Grand vin', 'chercher : texte sans accents');
r = await call('chercher_vins', { mention: 'nature' });
ok(r.json.total === 1 && r.json.vins[0].id === 'w4', 'chercher : mention nature');
r = await call('chercher_vins', { texte: 'huitres' });
ok(r.json.total === 1, 'chercher : dans l’avis');
r = await call('chercher_vins', { millesimeMax: 2018 });
ok(r.json.total === 1 && r.json.vins[0].millesime === 2016, 'chercher : millésime maximum');

r = await call('detail_vin', { id: 'w1' });
ok(r.json.vigneron?.id === 'p1' && r.json.retours.length === 1 && !('photoId' in r.json), 'détail vin : vigneron lié, retours, sans photo');
r = await call('detail_vin', { id: 'nope' });
ok(r.err && /chercher_vins/.test(r.text), 'détail vin : erreur utile pour un id inconnu');

r = await call('lister_vignerons');
const roches = r.json.find((p) => p.id === 'p1');
ok(r.json.length === 3 && roches.vinsGoutes === 2 && roches.bouteillesEnCave === 3, 'vignerons : vins goûtés et bouteilles en cave');
ok(r.json.find((p) => p.id === 'p3').vinsGoutes === 1, 'vignerons : lien explicite producteurId');
r = await call('detail_vigneron', { id: 'p1' });
ok(r.json.site === 'https://www.domaine-des-roches.fr' && r.json.vinsGoutes.length === 2, 'détail vigneron : site et vins goûtés');

r = await call('contexte_accords');
ok(r.json.vinsEnCave.length === 3 && !r.json.vinsEnCave.some((w) => w.id === 'w2'), 'accords : seulement les vins en cave');
ok(r.json.retours[0].plat === 'Huîtres' && r.json.retours[1].mot === 'trop tannique', 'accords : retours triés, avec commentaire');
await client.close();

const missing = await connect(path.join(dir, 'absent.json'));
r = await missing.call('resume_cave');
ok(r.err && /Exporte ta cave/.test(r.text), 'fichier absent : message qui explique quoi faire');
await missing.client.close();

console.log(failed ? `\n${failed} test(s) en échec` : '\nTous les tests MCP passent');
process.exit(failed ? 1 : 0);
