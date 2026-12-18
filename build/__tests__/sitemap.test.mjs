import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const DEFAULT_SITE = "https://blog.useproovaai.com.br";
const LEGACY = ["estrelas-google-maps-clinicas", "autoridade-local-estudo-clinicas", "pos-atendimento-recepcao-clinicas"];

/** Roda o gerador (sem rede, com fixture) e devolve a pasta de saída. */
function build(fixture, env = {}) {
  const out = mkdtempSync(path.join(tmpdir(), "blog-sitemap-"));
  execFileSync("node", [path.join(ROOT, "build/build.mjs"), "--fixture", path.join(ROOT, "build/fixtures", fixture), "--out", out], {
    env: { ...process.env, ...env }, stdio: "pipe",
  });
  return out;
}
const read = (dir, f) => readFileSync(path.join(dir, f), "utf8");
function urls(dir) {
  const xml = read(dir, "sitemap.xml");
  const entries = [...xml.matchAll(/<url>\s*<loc>(.*?)<\/loc>\s*<lastmod>(.*?)<\/lastmod>\s*<\/url>/gs)].map((m) => ({ loc: m[1], lastmod: m[2] }));
  return { xml, entries };
}

test("estrutura: protocolo de sitemaps, só loc e lastmod, sem priority/changefreq (o Google os ignora)", () => {
  const { xml, entries } = urls(build("posts.fixture.json"));
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  assert.equal((xml.match(/<url>/g) || []).length, entries.length, "toda <url> tem exatamente loc + lastmod");
  assert.doesNotMatch(xml, /changefreq|priority/);
  for (const e of entries) assert.match(e.lastmod, /^\d{4}-\d{2}-\d{2}$/, `lastmod em formato W3C: ${e.lastmod}`);
  assert.ok(entries.length < 50_000);
});

test("URLs: absolutos, https, no domínio do blog e sem repetição", () => {
  const { entries } = urls(build("posts.fixture.json"));
  const locs = entries.map((e) => e.loc);
  assert.equal(new Set(locs).size, locs.length);
  for (const l of locs) assert.ok(l.startsWith(`${DEFAULT_SITE}/`), l);
  assert.equal(locs[0], `${DEFAULT_SITE}/`, "a home vem primeiro");
});

test("conteúdo: home + 3 artigos originais + SÓ os publicados do banco (rascunho, slug inválido e conflito ficam de fora)", () => {
  const dir = build("posts.fixture.json");
  const { entries } = urls(dir);
  const slugs = entries.map((e) => e.loc.replace(DEFAULT_SITE, "")).filter((p) => p !== "/").map((p) => p.replace(/^\/artigos\//, "").replace(/\.html$/, ""));
  for (const l of LEGACY) assert.ok(slugs.includes(l), `falta o original ${l}`);
  for (const bad of ["rascunho-nao-publicar", "sem-conteudo", "evil", ".."]) assert.ok(!slugs.some((s) => s.includes(bad)), `não pode listar ${bad}`);
  const generated = readdirSync(path.join(dir, "artigos")).filter((f) => f.endsWith(".html")).map((f) => f.replace(".html", ""));
  assert.deepEqual([...slugs].sort(), [...generated].sort(), "o sitemap lista exatamente as páginas que existem");
  assert.ok(slugs.length > LEGACY.length, "o fixture tem artigos publicados do banco");
});

test("sem artigos no banco: home + 3 originais", () => {
  const { entries } = urls(build("vazio.fixture.json"));
  assert.equal(entries.length, 4);
});

test("cada URL do sitemap tem página e o <link rel=canonical> dela é exatamente esse URL (inclui os artigos escritos à mão)", () => {
  const dir = build("posts.fixture.json");
  for (const { loc } of urls(dir).entries) {
    const rel = loc === `${DEFAULT_SITE}/` ? "index.html" : loc.replace(`${DEFAULT_SITE}/`, "");
    assert.ok(existsSync(path.join(dir, rel)), `página inexistente para ${loc}`);
    const canon = read(dir, rel).match(/<link rel="canonical" href="([^"]+)">/g) || [];
    assert.equal(canon.length, 1, `${rel}: exatamente um canonical`);
    assert.equal(canon[0].match(/href="([^"]+)"/)[1], loc, `${rel}: canonical = URL do sitemap`);
  }
});

test("lastmod: a home leva a data mais recente do site; artigos do banco usam a data de atualização", () => {
  const { entries } = urls(build("posts.fixture.json"));
  const newest = entries.slice(1).map((e) => e.lastmod).sort().pop();
  assert.equal(entries[0].lastmod, newest);
  const hos = entries.find((e) => e.loc.endsWith("/artigos/teste-hospitalidade.html"));
  assert.equal(hos.lastmod, "2026-12-14");
});

test("robots.txt aponta para o sitemap, com quebra de linha no fim", () => {
  const robots = read(build("vazio.fixture.json"), "robots.txt");
  assert.match(robots, /^Sitemap: https:\/\/blog\.useproovaai\.com\.br\/sitemap\.xml$/m);
  assert.equal((robots.match(/^sitemap:/gim) || []).length, 1);
  assert.ok(robots.endsWith("\n"));
  assert.match(robots, /^User-agent: \*$/m);
});

test("SITE_URL diferente: sitemap, canonical e robots acompanham, com escape de entidade (&)", () => {
  const site = "https://exemplo.com.br/blog";
  const dir = build("vazio.fixture.json", { SITE_URL: site });
  const { entries } = urls(dir);
  assert.ok(entries.every((e) => e.loc.startsWith(`${site}/`)));
  assert.match(read(dir, "robots.txt"), new RegExp(`^Sitemap: ${site}/sitemap\\.xml$`, "m"));
  assert.match(read(dir, "artigos/estrelas-google-maps-clinicas.html"), new RegExp(`rel="canonical" href="${site}/artigos/estrelas-google-maps-clinicas\\.html"`));
  const weird = build("vazio.fixture.json", { SITE_URL: "https://x.com/a?b=1&c=2" });
  const raw = read(weird, "sitemap.xml");
  assert.ok(raw.includes("b=1&amp;c=2"));
  assert.ok(!/&(?!amp;|lt;|gt;|quot;|apos;)/.test(raw), "nenhum & solto no XML");
});
