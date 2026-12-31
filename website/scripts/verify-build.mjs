import fs from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const out = new URL('../dist/', import.meta.url);
const read = (file) => fs.readFileSync(new URL(file, out), 'utf8');
const tools = JSON.parse(read('api/rmm_tools.json'));
assert.equal(JSON.parse(read('api/rmm_tools_count.json')).count, tools.length);
const index = JSON.parse(read('data/search.json'));
assert.equal(index.length, tools.length);
assert(!read('data/search.json').includes('certificate_der_base64'));
const pages = [
  'index.html',
  'about/index.html',
  'api/index.html',
  'detections/index.html',
  '404.html',
  ...index.map((t) => `tools/${t.slug}/index.html`),
];
const broken = new Set();
for (const file of pages) {
  const html = read(file);
  assert(
    html.includes('<html lang="en"'),
    `Missing document language: ${file}`,
  );
  const enabled = process.env.PUBLIC_ENABLE_ANALYTICS === 'true';
  assert.equal(
    (html.match(/googletagmanager\.com\/gtag\/js\?id=G-D04FRZLYM5/g) || [])
      .length,
    enabled ? 1 : 0,
    `Analytics mismatch: ${file}`,
  );
  assert(
    !html.includes('G-33C5VXLWPQ'),
    'LOLDrivers analytics must not be carried over',
  );
  for (const [, raw] of html.matchAll(
    /(?:href|src)="(\/[^"?#]*)(?:[?#][^"]*)?"/g,
  )) {
    if (raw.startsWith('//')) continue;
    const relative = decodeURIComponent(raw.slice(1));
    const asset = new URL(relative, out);
    if (!fs.existsSync(asset)) broken.add(`${file}: ${relative}`);
  }
}
assert.equal(
  broken.size,
  0,
  `Broken internal links:\n${[...broken].join('\n')}`,
);
for (const entry of index) {
  const slug = entry.slug;
  const tool = JSON.parse(read(`api/tools/${slug}.json`));
  assert(
    tools.some((t) => JSON.stringify(t) === JSON.stringify(tool)),
    `Export differs from source: ${slug}`,
  );
  assert(read(`rmm_tools/${slug}/index.html`).includes(`/tools/${slug}/`));
  assert(!read(`tools/${slug}/index.html`).includes('certificate_der_base64'));
}
// Retired slugs must remain accessible even though they leave the catalog.
const retiredSlug = 'itsupport247-connectwise--itsupport247connectwise';
const canonicalSlug = 'itsupport247-connectwise';
assert(!index.some((entry) => entry.slug === retiredSlug));
for (const prefix of ['tools', 'rmm_tools']) {
  const html = read(`${prefix}/${retiredSlug}/index.html`);
  assert.match(html, /<meta[^>]*http-equiv="refresh"[^>]*content="0;/i);
  assert(
    html.includes(`url=/tools/${canonicalSlug}/`) ||
      html.includes(`url=https://lolrmm.io/tools/${canonicalSlug}/`),
    `Retired URL must redirect directly to the merged tool: ${prefix}`,
  );
  assert(
    html.includes(
      `rel="canonical" href="https://lolrmm.io/tools/${canonicalSlug}/"`,
    ),
  );
}
assert.deepEqual(
  JSON.parse(read(`api/tools/${retiredSlug}.json`)),
  JSON.parse(read(`api/tools/${canonicalSlug}.json`)),
  'Retired JSON export must serve the merged record',
);
// Level aliases preserve old links without retaining duplicate catalog rows.
assert.equal(index.filter((entry) => entry.slug === 'level').length, 1);
for (const retired of ['levelio', 'levelio--levelio']) {
  assert(!index.some((entry) => entry.slug === retired));
  for (const prefix of ['tools', 'rmm_tools']) {
    const html = read(`${prefix}/${retired}/index.html`);
    assert.match(html, /<meta[^>]*http-equiv="refresh"[^>]*content="0;/i);
    assert(
      html.includes('url=/tools/level/') ||
        html.includes('url=https://lolrmm.io/tools/level/'),
    );
    assert(
      html.includes('rel="canonical" href="https://lolrmm.io/tools/level/"'),
    );
  }
  assert.deepEqual(
    JSON.parse(read(`api/tools/${retired}.json`)),
    JSON.parse(read('api/tools/level.json')),
  );
}
if (process.env.PUBLIC_ENABLE_ANALYTICS === 'true') {
  const snippet = [
    ...read('index.html').matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g),
  ].find(([, body]) => body.includes("gtag('config'"))?.[1];
  assert(snippet, 'Analytics configuration script missing');
  for (const hostname of [
    'lolrmm.io',
    'www.lolrmm.io',
    'localhost',
    '127.0.0.1',
  ]) {
    const context = { location: { hostname } };
    context.window = context;
    vm.runInNewContext(snippet, context);
    assert.equal(
      context.dataLayer?.filter(
        (args) => args[0] === 'config' && args[1] === 'G-D04FRZLYM5',
      ).length || 0,
      hostname.endsWith('lolrmm.io') ? 1 : 0,
    );
  }
}
console.log(
  `Verified ${pages.length} pages, ${tools.length} tool exports and legacy redirects, retired ITSupport247 URLs, internal links, and analytics configuration.`,
);

// Consolidated Quick Assist records retain public routes and JSON export.
assert(!index.some((entry) => entry.slug === 'microsoft-quick-assist'));
for (const path of [
  'tools/microsoft-quick-assist',
  'tools/microsoft_quick_assist',
  'rmm_tools/microsoft-quick-assist',
]) {
  assert(read(`${path}/index.html`).includes('url=/tools/quick-assist/'));
}
assert.deepEqual(
  JSON.parse(read('api/tools/microsoft-quick-assist.json')),
  JSON.parse(read('api/tools/quick-assist.json')),
);

// SimpleHelp legacy routes retain access to the consolidated source.
const simpleHelpRetired = 'simplehelp--updatesimplehelp';
assert.equal(index.filter((entry) => entry.slug === 'simplehelp').length, 1);
assert(!index.some((entry) => entry.slug === simpleHelpRetired));
for (const prefix of ['tools', 'rmm_tools']) {
  const html = read(`${prefix}/${simpleHelpRetired}/index.html`);
  assert.match(html, /<meta[^>]*http-equiv="refresh"[^>]*content="0;/i);
  assert(
    html.includes('url=/tools/simplehelp/') ||
      html.includes('url=https://lolrmm.io/tools/simplehelp/'),
  );
  assert(
    html.includes('rel="canonical" href="https://lolrmm.io/tools/simplehelp/"'),
  );
}
assert.deepEqual(
  JSON.parse(read(`api/tools/${simpleHelpRetired}.json`)),
  JSON.parse(read('api/tools/simplehelp.json')),
);
