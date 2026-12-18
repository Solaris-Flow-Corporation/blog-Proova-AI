#!/usr/bin/env node
/**
 * Gerador do blog: monta o site pronto em `public/` (é a pasta que a Vercel publica).
 *  - copia os arquivos estáticos (style.css, theme.js, assets/, robots.txt e os artigos originais);
 *  - lê os artigos PUBLICADOS no Firestore (coleção `posts`) e gera uma página HTML para cada um
 *    (bom para SEO), além de index.html, sitemap.xml e llms.txt.
 *
 * Uso:
 *   node build/build.mjs                         # lê do Firestore (REST, regras públicas de leitura) -> public/
 *   node build/build.mjs --fixture arq.json      # lê de um arquivo (teste offline)
 *   node build/build.mjs --out pasta             # escreve em outra pasta (teste)
 *
 * Segurança: se a leitura do Firestore falhar, o build FALHA e nada é gerado. Na Vercel isso mantém o
 * último deploy no ar (um erro de rede nunca publica um site sem os artigos do banco).
 */
import { readFile, writeFile, mkdir, rm, cp } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { marked } from "marked";
import sanitizeHtml from "sanitize-html";
import { firebaseConfig } from "../assets/firebase-config.js";
import { templateFor } from "./templates.mjs";
import { SITE_URL, esc, headBlock, headerBlock, footerBlock, scriptBlock } from "./layout.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const arg = (name) => { const i = process.argv.indexOf(name); return i > -1 ? process.argv[i + 1] : null; };
const OUT = arg("--out") ? path.resolve(arg("--out")) : path.join(ROOT, "public");
const FIXTURE = arg("--fixture");

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_SLUG = 90;

const warn = (m) => console.warn(`⚠️  ${m}`);

/* ------------------------------ Firestore (REST) ------------------------------ */
function fsValue(v) {
  if (!v || typeof v !== "object") return null;
  if ("stringValue" in v) return v.stringValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return v.doubleValue;
  if ("booleanValue" in v) return v.booleanValue;
  if ("timestampValue" in v) return v.timestampValue;
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(fsValue);
  if ("mapValue" in v) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, fsValue(x)]));
  return null;
}

async function fetchRawPosts() {
  if (FIXTURE) return JSON.parse(await readFile(path.resolve(FIXTURE), "utf8"));
  const { projectId, apiKey } = firebaseConfig;
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents:runQuery?key=${apiKey}`;
  const body = {
    structuredQuery: {
      from: [{ collectionId: "posts" }],
      where: { fieldFilter: { field: { fieldPath: "status" }, op: "EQUAL", value: { stringValue: "published" } } },
      limit: 500,
    },
  };
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`Firestore respondeu ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const json = await res.json();
  if (!Array.isArray(json)) throw new Error("Resposta inesperada do Firestore");
  if (json[0]?.error) throw new Error(`Firestore: ${JSON.stringify(json[0].error).slice(0, 300)}`);
  return json;
}

/* ------------------------- Palavras-chave do artigo ------------------------- */
export const KW = { mainMax: 80, secondaryMax: 60, count: 8 };

const foldKeyword = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Limpa as palavras-chave vindas do banco: tipos, espaços, tamanho, duplicadas (sem diferenciar acentos nem maiúsculas). */
export function cleanKeywords(f) {
  const clean = (v, max) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max).trim() : "");
  const focus = clean(f.focusKeyword, KW.mainMax);
  const seen = new Set(focus ? [foldKeyword(focus)] : []);
  const secondary = [];
  for (const raw of Array.isArray(f.secondaryKeywords) ? f.secondaryKeywords : []) {
    const k = clean(raw, KW.secondaryMax);
    if (!k || seen.has(foldKeyword(k))) continue;
    seen.add(foldKeyword(k));
    secondary.push(k);
    if (secondary.length >= KW.count) break;
  }
  return { focus, secondary };
}

function normalize(entry, legacySlugs) {
  const d = entry?.document;
  if (!d) return null; // resposta vazia do runQuery
  const slug = d.name.split("/").pop();
  const f = Object.fromEntries(Object.entries(d.fields || {}).map(([k, v]) => [k, fsValue(v)]));
  const bad = (why) => { warn(`post "${slug}" ignorado: ${why}`); return null; };
  if (slug.length > MAX_SLUG || !SLUG_RE.test(slug)) return bad("slug inválido (use a-z, 0-9 e hífen)");
  if (legacySlugs.has(slug)) return bad("conflita com um artigo existente do repositório");
  if (f.status !== "published") return bad("não está publicado");
  if (typeof f.title !== "string" || !f.title.trim()) return bad("sem título");
  if (typeof f.contentMarkdown !== "string" || !f.contentMarkdown.trim()) return bad("sem conteúdo");
  const published = f.publishedAt || d.createTime;
  return {
    slug,
    title: f.title.trim(),
    description: String(f.description || "").trim(),
    category: String(f.category || "").trim(),
    keywords: cleanKeywords(f),
    template: f.template,
    markdown: f.contentMarkdown,
    publishedAt: published,
    updatedAt: f.updatedAt || d.updateTime || published,
    readingTime: Number.isFinite(f.readingTime) && f.readingTime > 0 ? Math.round(f.readingTime) : null,
  };
}

/* ------------------------------ Markdown -> HTML ------------------------------ */
const slugify = (s) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/<[^>]+>/g, "").replace(/&[a-z#0-9]+;/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "secao";
const stripTags = (h) => h.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();

const SANITIZE = {
  allowedTags: ["h2", "h3", "h4", "p", "br", "hr", "strong", "em", "b", "i", "u", "s", "code", "pre", "blockquote",
    "ul", "ol", "li", "a", "img", "table", "thead", "tbody", "tr", "th", "td"],
  allowedAttributes: { a: ["href", "title", "rel", "target"], img: ["src", "alt", "title", "width", "height", "loading"], th: ["align"], td: ["align"] },
  allowedSchemes: ["https", "http", "mailto"],
  allowedSchemesByTag: { img: ["https"] },
  exclusiveFilter: (frame) => frame.tag === "img" && !frame.attribs.src, // descarta imagem cuja URL foi barrada
  transformTags: {
    h1: "h2", // o <h1> da página é o título do artigo
    a: (tag, attribs) => ({
      tagName: "a",
      attribs: /^https?:/i.test(attribs.href || "") ? { ...attribs, rel: "noopener" } : attribs,
    }),
    img: (tag, attribs) => ({ tagName: "img", attribs: { ...attribs, loading: "lazy" } }),
  },
};

function renderMarkdown(md) {
  const raw = marked.parse(md, { gfm: true, breaks: false, async: false });
  let html = sanitizeHtml(raw, SANITIZE);
  const used = new Set();
  const toc = [];
  html = html.replace(/<(h[23])>([\s\S]*?)<\/\1>/g, (_, tag, inner) => {
    let id = slugify(inner), n = 2;
    while (used.has(id)) id = `${slugify(inner)}-${n++}`;
    used.add(id);
    if (tag === "h2") toc.push({ id, text: stripTags(inner) });
    return `<${tag} id="${id}">${inner}</${tag}>`;
  });
  html = html.replace(/<blockquote>/g, '<div class="highlight-quote">').replace(/<\/blockquote>/g, "</div>");
  const words = stripTags(html).split(/\s+/).filter(Boolean).length;
  return { html, toc, minutes: Math.max(1, Math.ceil(words / 200)) };
}

/* --------------------------------- Páginas ---------------------------------- */
const fmtDate = (iso) => new Date(iso).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Sao_Paulo" });
const isoDay = (iso) => new Date(iso).toISOString().slice(0, 10);

function renderArticle(post) {
  const t = templateFor(post.template);
  const { html, toc, minutes } = post._r;
  const mins = post.readingTime || minutes;
  const label = post.category || t.label;
  const url = `${SITE_URL}/artigos/${post.slug}.html`;
  const desc = post.description || stripTags(html).slice(0, 155);
  const tocHtml = t.toc && toc.length >= 3
    ? `      <nav class="toc">
        <h3>Neste artigo:</h3>
        <ul>
${toc.map((x, i) => `          <li><a href="#${x.id}">${i + 1}. ${esc(x.text)}</a></li>`).join("\n")}
        </ul>
      </nav>

` : "";
  const { focus, secondary } = post.keywords;
  const allKeywords = [focus, ...secondary].filter(Boolean);
  const keywordMeta = allKeywords.length
    ? `  <meta name="keywords" content="${esc(allKeywords.join(", "))}">\n${allKeywords.map((k) => `  <meta property="article:tag" content="${esc(k)}">`).join("\n")}\n`
    : "";
  const topicsHtml = allKeywords.length
    ? `\n      <ul class="topics" aria-label="Assuntos deste artigo">\n${allKeywords.map((k, i) => `        <li${i === 0 && focus ? ' class="topic-main"' : ""}>${esc(k)}</li>`).join("\n")}\n      </ul>\n`
    : "";
  const ld = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: post.title,
    description: desc,
    datePublished: post.publishedAt,
    dateModified: post.updatedAt,
    inLanguage: "pt-BR",
    ...(allKeywords.length ? { keywords: allKeywords.join(", ") } : {}),
    mainEntityOfPage: url,
    author: { "@type": "Organization", name: "Proova AI" },
    publisher: { "@type": "Organization", name: "Proova AI", url: "https://useproovaai.com.br" },
  };
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${esc(post.title)} | Blog Proova AI</title>
  <meta name="description" content="${esc(desc)}">
  <link rel="canonical" href="${url}">
  <meta property="og:type" content="article">
  <meta property="og:title" content="${esc(post.title)}">
  <meta property="og:description" content="${esc(desc)}">
  <meta property="og:url" content="${url}">
  <meta property="og:locale" content="pt_BR">
  <meta property="article:published_time" content="${esc(post.publishedAt)}">
${keywordMeta}  <script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>
${headBlock("../")}
</head>
<body>

${headerBlock("../")}

  <main class="container narrow">
    <a href="../index.html" class="back-link">← Todos os artigos</a>
    <article>
      <div class="post-meta">${esc(label)} • ${mins} min de leitura • Publicado em ${esc(fmtDate(post.publishedAt))}</div>
      <h1>${esc(post.title)}</h1>

${tocHtml}${html}
${topicsHtml}    </article>
  </main>

${footerBlock("../")}

${scriptBlock("../")}

</body>
</html>
`;
}

function card(item, featured) {
  return `      <article class="post-card${featured ? " featured" : ""}">
        <div class="post-meta"><span class="badge">${esc(item.badge)}</span><span class="read-time">${item.readTime} min de leitura</span></div>
        <h2><a href="${esc(item.href)}">${esc(item.title)}</a></h2>
        <p>${esc(item.description)}</p>
        <span class="read-more">Ler artigo completo <span>→</span></span>
      </article>`;
}

function renderIndex(items) {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Blog Proova AI — reputação digital e SEO local para clínicas</title>
  <meta name="description" content="Estratégias práticas de Google Meu Negócio, gestão de avaliações e captação de pacientes para clínicas médicas e odontológicas.">
  <link rel="canonical" href="${SITE_URL}/">
${headBlock("")}
</head>
<body>

${headerBlock("")}

  <main class="container">
    <section class="hero">
      <span class="eyebrow">Blog Proova AI</span>
      <h1>Autoridade e pacientes todos os dias <span class="accent">pelo Google</span></h1>
      <p>Guias práticos sobre reputação online, Google Maps e posicionamento local para clínicas e consultórios.</p>
    </section>

    <section class="posts">
${items.map((it, i) => card(it, i === 0)).join("\n\n")}
    </section>
  </main>

${footerBlock("")}

${scriptBlock("")}

</body>
</html>
`;
}

/** Escape de entidade exigido pelo protocolo de sitemaps (valores de tag XML). */
export const xmlEscape = (v) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/**
 * Sitemap XML. Só `loc` e `lastmod`: o Google ignora `priority` e `changefreq` e só usa `lastmod`
 * quando é consistentemente correto (data da última atualização significativa do artigo).
 */
function renderSitemap(entries) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.map((e) => `  <url>
    <loc>${xmlEscape(e.loc)}</loc>
    <lastmod>${e.lastmod}</lastmod>
  </url>`).join("\n")}
</urlset>
`;
}

/** Garante <link rel="canonical"> igual ao URL do sitemap (o Google prefere listar no sitemap a versão canônica). */
function withCanonical(html, url) {
  const tag = `<link rel="canonical" href="${esc(url)}">`;
  const re = /<link[^>]+rel=["']canonical["'][^>]*>/i;
  return re.test(html) ? html.replace(re, tag) : html.replace("</head>", `  ${tag}\n</head>`);
}

/* ----------------------------------- Main ------------------------------------ */
async function main() {
  const legacy = JSON.parse(await readFile(path.join(ROOT, "conteudo/legados.json"), "utf8")).artigos;
  const legacySlugs = new Set(legacy.map((a) => a.href.split("/").pop().replace(/\.html$/, "")));

  // 1) Lê o banco. Qualquer erro aqui aborta antes de mexer em arquivos.
  let raw;
  try { raw = await fetchRawPosts(); }
  catch (e) { console.error(`❌ Não foi possível ler os artigos: ${e.message}\n   Nenhum arquivo foi alterado.`); process.exit(1); }

  const posts = raw.map((e) => normalize(e, legacySlugs)).filter(Boolean)
    .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));

  // 2) Monta a pasta de saída do zero: nunca sobram páginas de artigos despublicados.
  if (OUT === ROOT || ROOT.startsWith(OUT + path.sep)) throw new Error(`Pasta de saída inválida: ${OUT}`);
  await rm(OUT, { recursive: true, force: true });
  await mkdir(path.join(OUT, "artigos"), { recursive: true });
  for (const item of ["style.css", "theme.js", "robots.txt", "assets"]) {
    await cp(path.join(ROOT, item), path.join(OUT, item), { recursive: true });
  }
  await cp(path.join(ROOT, "artigos"), path.join(OUT, "artigos"), { recursive: true, filter: (src) => !src.endsWith(".json") });
  for (const a of legacy) {
    const file = path.join(OUT, a.href);
    await writeFile(file, withCanonical(await readFile(file, "utf8"), `${SITE_URL}/${a.href}`), "utf8");
  }
  // robots.txt sempre aponta para o sitemap do SITE_URL em uso.
  const robotsFile = path.join(OUT, "robots.txt");
  const robots = await readFile(robotsFile, "utf8");
  const sitemapLine = `Sitemap: ${SITE_URL}/sitemap.xml`;
  const robotsOut = /^sitemap:.*$/im.test(robots) ? robots.replace(/^sitemap:.*$/im, sitemapLine) : `${robots.trimEnd()}\n\n${sitemapLine}`;
  await writeFile(robotsFile, `${robotsOut.trimEnd()}\n`, "utf8");

  // 3) Gera a página de cada artigo publicado.
  const outDir = path.join(OUT, "artigos");
  const generated = [];
  for (const post of posts) {
    post._r = renderMarkdown(post.markdown);
    await writeFile(path.join(outDir, `${post.slug}.html`), renderArticle(post), "utf8");
    generated.push(post);
  }

  // 4) Index, sitemap e llms.txt
  const dyn = generated.map((p) => ({
    href: `artigos/${p.slug}.html`, badge: p.category || templateFor(p.template).label, readTime: p.readingTime || p._r.minutes,
    title: p.title, description: p.description || stripTags(p._r.html).slice(0, 155),
  }));
  const items = [...dyn, ...legacy];
  await writeFile(path.join(OUT, "index.html"), renderIndex(items), "utf8");

  const pages = [
    ...generated.map((p) => ({ loc: `${SITE_URL}/artigos/${p.slug}.html`, lastmod: isoDay(p.updatedAt) })),
    ...legacy.map((a) => ({ loc: `${SITE_URL}/${a.href}`, lastmod: a.lastmod })),
  ];
  const newest = pages.map((e) => e.lastmod).sort().pop(); // a home muda quando qualquer artigo muda
  const sm = [{ loc: `${SITE_URL}/`, lastmod: newest }, ...pages];
  await writeFile(path.join(OUT, "sitemap.xml"), renderSitemap(sm), "utf8");

  const llmsBase = await readFile(path.join(ROOT, "conteudo/llms.base.txt"), "utf8");
  const llmsList = [
    ...dyn.map((d) => `- [${d.title}](${SITE_URL}/${d.href}): ${d.description}`),
    ...legacy.map((a) => `- [${a.llmTitle}](${SITE_URL}/${a.href}): ${a.llmDescription}`),
  ].join("\n\n");
  await writeFile(path.join(OUT, "llms.txt"), llmsBase.replace("{{ARTIGOS}}", llmsList), "utf8");

  console.log(`✅ ${generated.length} artigo(s) do banco + ${legacy.length} existente(s). Saída: ${path.relative(process.cwd(), OUT) || "."}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
