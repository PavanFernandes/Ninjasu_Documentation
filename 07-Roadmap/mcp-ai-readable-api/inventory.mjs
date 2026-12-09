// Inventory of backend endpoints: class path + method path + HTTP verb, classified by audience.
import fs from 'node:fs';
import path from 'node:path';

const root = process.argv[2];
const out = process.argv[3];

function walk(d, acc = []) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p, acc);
    else if (e.name.endsWith('.java')) acc.push(p);
  }
  return acc;
}

const mapRe = /@(Get|Post|Put|Patch|Delete|Request)Mapping\s*(\(([^)]*)\))?/g;
function pathsOf(args) {
  if (!args) return [''];
  const m = [...args.matchAll(/"([^"]*)"/g)].map((x) => x[1]);
  // method = RequestMethod.X inside @RequestMapping contains no quotes; only keep path-like strings
  const ps = m.filter((s) => s.startsWith('/') || s === '');
  return ps.length ? ps : [''];
}

const rows = [];
for (const f of walk(root)) {
  const src = fs.readFileSync(f, 'utf8');
  if (!/@(RestController|Controller)\b/.test(src)) continue;
  const clsIdx = src.search(/\bclass\s+\w+/);
  const head = src.slice(0, clsIdx);
  let base = [''];
  const cm = [...head.matchAll(/@RequestMapping\s*(\(([^)]*)\))?/g)];
  if (cm.length) base = pathsOf(cm[cm.length - 1][2]);
  const body = src.slice(clsIdx);
  const hasOp = /@Operation\b/.test(src);
  for (const m of body.matchAll(mapRe)) {
    const kind = m[1];
    if (kind === 'Request') {
      const verb = (m[3] || '').match(/RequestMethod\.(\w+)/);
      if (!verb) continue;
      for (const b of base) for (const p of pathsOf(m[3])) rows.push({ file: path.basename(f), verb: verb[1], p: b + p, hasOp });
    } else {
      for (const b of base) for (const p of pathsOf(m[3])) rows.push({ file: path.basename(f), verb: kind.toUpperCase(), p: b + p, hasOp });
    }
  }
}

function audience(r) {
  const p = r.p;
  if (p.startsWith('/api/webhooks')) return 'webhook';
  if (p.startsWith('/auth') || p.startsWith('/api/admin-auth') || p.startsWith('/users/signup') || p.startsWith('/api/rider-auth')) return 'auth';
  if (p.startsWith('/api/admin') || p.startsWith('/api/ops')) return 'admin/ops';
  if (p.startsWith('/api/rider')) return 'rider';
  if (p.startsWith('/api/guest')) return 'guest-qr';
  const publicGet =
    r.verb === 'GET' &&
    (/^\/api\/(home|search|cuisines|schedule\/context|address-search)/.test(p) || /^\/api\/shops\/\{[^}]+\}(\/menu)?$/.test(p));
  if (publicGet) return 'public-read';
  if (/^\/api\/(shops|addon|addons|menu-items|menu-categories|upload|purchases|pos)/.test(p) || /\/shops\/\{/.test(p)) return 'shop-staff';
  return 'customer';
}

const byAud = {};
for (const r of rows) {
  r.aud = audience(r);
  byAud[r.aud] ??= { total: 0, GET: 0, write: 0 };
  byAud[r.aud].total++;
  if (r.verb === 'GET') byAud[r.aud].GET++;
  else byAud[r.aud].write++;
}
const lines = [];
lines.push(`total endpoints: ${rows.length}; controllers with @Operation: ${new Set(rows.filter((r) => r.hasOp).map((r) => r.file)).size}`);
lines.push('audience | total | GET | write');
for (const [a, v] of Object.entries(byAud).sort((x, y) => y[1].total - x[1].total)) lines.push(`${a} | ${v.total} | ${v.GET} | ${v.write}`);
lines.push('');
for (const a of ['public-read', 'customer', 'shop-staff']) {
  lines.push(`## GET ${a}`);
  const g = rows.filter((r) => r.aud === a && r.verb === 'GET').sort((x, y) => x.p.localeCompare(y.p));
  for (const r of g) lines.push(`${r.p}  (${r.file})`);
  lines.push('');
}
fs.writeFileSync(out, lines.join('\n'));
console.log(lines.slice(0, 14).join('\n'));
