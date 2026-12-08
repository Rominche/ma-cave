#!/usr/bin/env node
// Serveur MCP « Ma cave » (lecture seule) : partage l'export de l'app avec un agent conversationnel.
// Usage : MA_CAVE_FICHIER=/chemin/ma-cave.json node server.js   (transport stdio)
import path from 'node:path';
import os from 'node:os';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { createStore, COULEURS } from './cave.js';

const file = path.resolve(process.env.MA_CAVE_FICHIER || path.join(os.homedir(), 'ma-cave.json'));
const load = createStore(file);

const server = new McpServer(
  { name: 'ma-cave', version: '1.0.0' },
  {
    instructions:
      'Données de la cave à vin personnelle de l’utilisateur (export de l’app « Ma cave »), en lecture seule. '
      + 'Commence par resume_cave. Pour un accord mets-vins, appelle contexte_accords et ne propose que des vins en cave ; '
      + 'les retours « réussi / raté » de l’utilisateur priment sur les règles générales. '
      + 'Les données datent de l’export (champ exporteLe) : signale-le si la question dépend du stock exact.',
  },
);

const ro = { readOnlyHint: true, openWorldHint: false };
const reply = (fn) => async (args) => {
  try {
    return { content: [{ type: 'text', text: JSON.stringify(fn(load(), args ?? {}), null, 1) }] };
  } catch (e) {
    return { isError: true, content: [{ type: 'text', text: String(e?.message || e) }] };
  }
};

server.registerTool('resume_cave', {
  title: 'Résumé de la cave',
  description: 'Vue d’ensemble : bouteilles en cave, vins différents, répartition par couleur, région et mention (bio, nature…), nombre de vignerons, date de l’export.',
  annotations: ro,
}, reply((c) => c.resume()));

server.registerTool('chercher_vins', {
  title: 'Chercher des vins',
  description: 'Cherche dans la cave par texte libre (nom, domaine, appellation, cépage, arômes, avis…) et par filtres. Par défaut, seulement les vins encore en cave. Renvoie une liste courte avec les ids.',
  inputSchema: {
    texte: z.string().optional().describe('Mots à chercher, insensible aux accents. Tous les mots doivent être présents.'),
    couleur: z.enum(COULEURS).optional(),
    region: z.string().optional().describe('Ex. Loire, Bourgogne, Bordeaux'),
    mention: z.string().optional().describe('bio, nature, biodynamie, sans sulfites ajoutés, vegan'),
    cepage: z.string().optional(),
    millesimeMin: z.number().int().optional(),
    millesimeMax: z.number().int().optional(),
    enStock: z.boolean().optional().describe('false pour inclure les vins déjà bus (défaut : true)'),
    limite: z.number().int().min(1).max(200).optional().describe('Nombre maximum de résultats (défaut 30)'),
  },
  annotations: ro,
}, reply((c, a) => c.chercher(a)));

server.registerTool('detail_vin', {
  title: 'Fiche d’un vin',
  description: 'Fiche complète d’un vin : nez, bouche, garde, fiche pro, avis et note de l’utilisateur, accords proposés, retours d’accords, vigneron.',
  inputSchema: { id: z.string().describe('Id renvoyé par chercher_vins') },
  annotations: ro,
}, reply((c, a) => c.vin(a.id)));

server.registerTool('lister_vignerons', {
  title: 'Lister les vignerons',
  description: 'Vignerons, domaines et cavistes de l’utilisateur, avec commune, site web, coordonnées GPS, nombre de vins goûtés et de bouteilles en cave.',
  inputSchema: { texte: z.string().optional(), region: z.string().optional() },
  annotations: ro,
}, reply((c, a) => c.listerVignerons(a)));

server.registerTool('detail_vigneron', {
  title: 'Fiche d’un vigneron',
  description: 'Fiche complète d’un vigneron ou d’une cave : contact, notes de visite, et tous ses vins goûtés par l’utilisateur avec ses avis.',
  inputSchema: { id: z.string().describe('Id renvoyé par lister_vignerons') },
  annotations: ro,
}, reply((c, a) => c.vigneron(a.id)));

server.registerTool('contexte_accords', {
  title: 'Contexte pour un accord mets-vins',
  description: 'Tout ce qu’il faut pour conseiller un vin avec un plat : les vins en cave avec leur profil (nez, bouche, fiche pro, avis) et l’historique des accords réussis ou ratés de l’utilisateur.',
  annotations: ro,
}, reply((c) => c.contexteAccords()));

await server.connect(new StdioServerTransport());
console.error(`ma-cave MCP prêt — fichier : ${file}`);
