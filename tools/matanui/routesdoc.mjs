#!/usr/bin/env node
// MATA NUI - THE CLIMBING NETWORK'S REGISTRY PAGE. Writes the generated part of design/mata-nui/env-overhaul/ROUTES.md
// (between its `registry:begin` and `registry:end` marks) from assets/world/matanui/routes.json: the count per region
// against its budget, every route (id, region, purpose, form, height, tiers, place, how each fighter got up and whether
// it came back down) and every vault (id, region, kind, size, what it sits beside, how each fighter crossed it from
// each side). Nothing in that part is typed by hand: 10_routes.mjs runs this after it writes routes.json.
//
//   node tools/matanui/routesdoc.mjs            rewrite the page's registry from routes.json
//   node tools/matanui/routesdoc.mjs --check    exit 1 if the page does not say what routes.json says
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
/** Where the network's data and its registry page are. */
export const ROUTES_JSON = `${ROOT}/assets/world/matanui/routes.json`;
export const ROUTES_MD = `${ROOT}/design/mata-nui/env-overhaul/ROUTES.md`;
const BEGIN = '<!-- registry:begin - written by tools/matanui/routesdoc.mjs from routes.json; do not edit by hand -->';
const END = '<!-- registry:end -->';
const ORDER = ['ta', 'ga', 'po', 'le', 'ko', 'onu', 'kini'];
const REGION = { ta: 'Ta-Wahi', ga: 'Ga-Wahi', po: 'Po-Wahi', le: 'Le-Wahi', ko: 'Ko-Wahi', onu: 'Onu-Wahi', kini: 'Kini-Nui' };
const FIGHTER = { toaku: 'Toaku', tahu: 'Super Tahu', dreadnought: 'Dreadnought' };

const byRegion = (a, b) => ORDER.indexOf(a.region) - ORDER.indexOf(b.region) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const words = (id) => String(id || '').replace(/_/g, ' ');

/** One fighter's result on a route, as a table cell. */
function climbCell(f) {
  if (!f) return 'unchecked';
  if (!f.ok) return `**FAIL** (${f.stage})`;
  return `pass: ${f.how}, ${Number(f.time).toFixed(1)} s${f.descend ? ', down' : ', no way down'}`;
}

/** One fighter's result on a vault, as a table cell: what he did from the front, then from the back. */
function vaultCell(f) {
  if (!f) return 'unchecked';
  return f.ok ? `pass: ${f.front} / ${f.back}` : `**FAIL** (${f.stage})`;
}

/**
 * The registry part of ROUTES.md, as Markdown, from routes.json's contents.
 * @param {{seed:number, fighters:Object|string[], budgets:Object, routes:object[], vaults:object[]}} net
 * @returns {string}
 */
export function registryMarkdown(net) {
  const fighters = Array.isArray(net.fighters) ? net.fighters : Object.keys(net.fighters || {});
  const routes = [...(net.routes || [])].sort(byRegion), vaults = [...(net.vaults || [])].sort(byRegion);
  const ok = (e, k) => !!(e.validation && e.validation.fighters && e.validation.fighters[k] && e.validation.fighters[k].ok);
  const L = [];
  L.push(`Generated from \`assets/world/matanui/routes.json\` (placer seed ${net.seed}): **${routes.length} routes, ${vaults.length} vaults**.`);
  L.push('');
  L.push(`Validated per fighter by \`tools/matanui/routecheck.mjs\`: ${fighters.map((k) => `${FIGHTER[k] || k} ${routes.filter((r) => ok(r, k)).length}/${routes.length} routes and ${vaults.filter((v) => ok(v, k)).length}/${vaults.length} vaults`).join('; ')}.`);
  L.push('');
  L.push('### Per region');
  L.push('');
  L.push('| Region | Routes | Budget (min-max) | Two tiers | Outcrops | Tallest | Vaults (target) | Status pass |');
  L.push('|---|---|---|---|---|---|---|---|');
  for (const g of ORDER) {
    const rs = routes.filter((r) => r.region === g), vs = vaults.filter((v) => v.region === g);
    const b = (net.budgets || {})[g] || [], vt = (net.vaultBudgets || {})[g];
    const pass = [...rs, ...vs].filter((e) => e.validation && e.validation.status === 'pass').length;
    L.push(`| ${REGION[g]} | ${rs.length} | ${b[0]}-${b[1]} | ${rs.filter((r) => r.tiers > 1).length} | ${rs.filter((r) => r.form === 'outcrop').length} | ${rs.length ? Math.max(...rs.map((r) => r.h)).toFixed(1) + ' m' : '-'} | ${vs.length}${vt ? ` (${vt})` : ''} | ${pass}/${rs.length + vs.length} |`);
  }
  L.push('');
  L.push('### Routes');
  L.push('');
  L.push('Each cell: how he got up (`face`: climbed the face; `hangJump`: Jump To Hang onto the ledge; one entry per tier), the');
  L.push('time from the foot to standing on top, and whether he came back down (lowered over the edge onto the face).');
  L.push('Teleport: `__game.trav.teleport(\'<id>\')`.');
  L.push('');
  L.push(`| id | Region | Purpose | Form | Height | Tiers | At (x, z) | ${fighters.map((k) => FIGHTER[k] || k).join(' | ')} |`);
  L.push(`|---|---|---|---|---|---|---|${fighters.map(() => '---').join('|')}|`);
  for (const r of routes) {
    const purpose = r.toward ? `${r.purpose} (${words(r.toward)})` : r.purpose;
    const cells = fighters.map((k) => climbCell(r.validation && r.validation.fighters && r.validation.fighters[k]));
    L.push(`| \`${r.id}\` | ${REGION[r.region] || r.region} | ${purpose} | ${r.form || 'scarp'} | ${r.h.toFixed(1)} m | ${r.tiers} | ${r.at[0].toFixed(0)}, ${r.at[2].toFixed(0)} | ${cells.join(' | ')} |`);
  }
  L.push('');
  L.push('### Vaults');
  L.push('');
  L.push('Each cell: what the VAULT button did from the front, then from the back (`vault`: the vault clip; `leap`: the');
  L.push('jump over a low obstacle - which one a fighter gets depends on his height, see `CONFIG.traversal.characters`).');
  L.push('');
  L.push(`| id | Region | Kind | Height x depth x width | Beside | At (x, z) | ${fighters.map((k) => FIGHTER[k] || k).join(' | ')} |`);
  L.push(`|---|---|---|---|---|---|${fighters.map(() => '---').join('|')}|`);
  for (const v of vaults) {
    const cells = fighters.map((k) => vaultCell(v.validation && v.validation.fighters && v.validation.fighters[k]));
    L.push(`| \`${v.id}\` | ${REGION[v.region] || v.region} | ${v.kind} | ${v.h.toFixed(2)} x ${v.d.toFixed(2)} x ${v.w.toFixed(2)} m | ${words(v.approach)} | ${v.x.toFixed(0)}, ${v.z.toFixed(0)} | ${cells.join(' | ')} |`);
  }
  return L.join('\n');
}

/**
 * The page with its registry part replaced by `body` (the marks kept).
 * @param {string} page ROUTES.md's text
 * @param {string} body registryMarkdown()
 * @returns {string}
 */
export function withRegistry(page, body) {
  const a = page.indexOf(BEGIN), b = page.indexOf(END);
  if (a < 0 || b < a) throw new Error(`ROUTES.md has no registry marks (${BEGIN} ... ${END})`);
  return `${page.slice(0, a + BEGIN.length)}\n\n${body}\n\n${page.slice(b)}`;
}

/**
 * Rewrite ROUTES.md's registry from routes.json (10_routes.mjs calls it after writing routes.json).
 * @param {object} [net] routes.json's contents (read from disk when not given)
 * @returns {boolean} whether the page changed
 */
export function writeRegistry(net = JSON.parse(readFileSync(ROUTES_JSON, 'utf8'))) {
  const page = readFileSync(ROUTES_MD, 'utf8');
  const next = withRegistry(page, registryMarkdown(net));
  if (next === page) return false;
  writeFileSync(ROUTES_MD, next);
  return true;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const net = JSON.parse(readFileSync(ROUTES_JSON, 'utf8'));
  if (process.argv.includes('--check')) {
    const page = readFileSync(ROUTES_MD, 'utf8');
    const same = withRegistry(page, registryMarkdown(net)) === page;
    console.log(same ? 'ROUTES.md registry matches routes.json' : 'ROUTES.md registry is stale: run node tools/matanui/routesdoc.mjs');
    process.exit(same ? 0 : 1);
  }
  console.log(writeRegistry(net) ? `rewrote ${ROUTES_MD}` : `${ROUTES_MD} already up to date`);
}
