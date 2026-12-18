# Blog Proova AI

Blog estático (HTML + CSS) alimentado pelo **Firestore** do projeto `studio-8475530700-29045`.
Os artigos são escritos no painel, gravados no banco e transformados em **páginas HTML estáticas**
por `build/build.mjs` (rápido e bom para SEO, funciona em qualquer hospedagem).

## Fluxo de publicação

```
Painel (editor + template) ──grava──▶ Firestore posts/{slug}
        │
        └─ chama o Deploy Hook da Vercel ─▶ Vercel roda `npm run build`
                                              │ node build/build.mjs: lê só os publicados do Firestore
                                              ▼
                              monta `public/` (páginas, index, sitemap, llms.txt) e publica
```

A Vercel roda o gerador **a cada deploy** (também quando há push no GitHub). O site é sempre estático.
Se o Firestore não responder, o build falha e o último deploy continua no ar.

## O que é gerado (não existe no repositório)

`public/` é gerado e fica no `.gitignore`: `index.html`, `sitemap.xml`, `llms.txt` e as páginas dos artigos
do banco. Os 3 artigos originais continuam escritos à mão em `artigos/`; seus metadados ficam em
`conteudo/legados.json` e o texto fixo do `llms.txt` em `conteudo/llms.base.txt`.

## Esquema da coleção `posts` (ID do documento = slug)

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `status` | string | sim | `"published"` publica; qualquer outro valor (ex.: `"draft"`) não sai do banco |
| `title` | string | sim | |
| `contentMarkdown` | string | sim | Markdown (títulos `##`, listas, tabelas, `>` vira destaque). HTML é filtrado |
| `description` | string | não | meta description e texto do card |
| `template` | string | não | `guia` (padrão), `estudo`, `gestao`, `hospitalidade`, `rapido` — ver `build/templates.mjs` (define o rótulo do selo e se há sumário) |
| `focusKeyword` | string | não | palavra-chave **principal** (até 80 caracteres). Vai em `<meta name="keywords">`, `article:tag`, no JSON-LD e como primeiro "assunto" (destacado) no fim do artigo |
| `secondaryKeywords` | lista de strings | não | palavras-chave **secundárias** (até 8, 60 caracteres cada). Duplicadas (sem diferenciar maiúsculas), vazias e valores que não são texto são descartados |
| `category` | string | não | substitui o rótulo do template no selo |
| `publishedAt` | timestamp | recomendado | define a ordem e a data exibida |
| `updatedAt` | timestamp | recomendado | `lastmod` do sitemap |
| `readingTime` | número | não | minutos; se faltar, é calculado |

**Slug**: só `a-z`, `0-9` e hífen (até 90 caracteres). Slugs inválidos ou iguais aos dos artigos
originais são ignorados com aviso. Para despublicar, mude `status` ou apague o documento: a próxima
geração remove a página.

## Outras coleções

- `leads/{sha256(email)}`: newsletter. O público só cria; só o painel/servidor lê.
  Campos: `email`, `consent` (true), `source` (`blog-home` | `blog-artigo`), `postSlug?`, `createdAt`.
- `views/{slug}`: contador de leituras (`count`, `updatedAt`).

## Configuração (uma vez)

1. **Vercel**: nada a configurar no painel; o `vercel.json` define build (`npm run build`) e saída (`public`).
2. **Regras do Firestore**: `firebase deploy --only firestore:rules` (o `.firebaserc` aponta só para o projeto
   do blog). Sem as regras publicadas o build não consegue ler os artigos. Nunca publique estas regras em outro projeto.
3. **Painel → blog**: na Vercel, *Settings → Git → Deploy Hooks*, crie um hook para a branch `main`. O painel
   publica um artigo gravando no Firestore e depois fazendo `POST` nessa URL (guarde-a em variável de ambiente,
   é um segredo: quem a conhece dispara deploys).

## Desenvolvimento local

```bash
npm install
npm run build:teste        # gera em .teste-saida/ usando build/fixtures/posts.fixture.json (sem rede)
npm run build:local        # gera em public/ só com os artigos originais (sem rede)
npm run build              # lê o Firestore de verdade e gera em public/
python3 -m http.server -d public 8000   # visualizar
```

Se a leitura do banco falhar, o build **falha** (e na Vercel o deploy anterior continua no ar).

## Chamada final (CTA)
As páginas geradas **não têm** caixa de chamada final: a conversão fica no botão do cabeçalho e no formulário da newsletter.
Os 3 artigos originais, escritos à mão em `artigos/`, mantêm a caixa deles (`cta-box`).

## Sitemap e SEO técnico
- O `sitemap.xml` é **gerado a cada build** (não fica no repositório): `https://blog.useproovaai.com.br/sitemap.xml`. Para ver localmente: `npm run build:local` e abra `public/sitemap.xml`.
- Lista a home, os 3 artigos escritos à mão e **só os artigos publicados** do Firestore. Rascunhos, despublicados e slugs inválidos não entram.
- Cada `<url>` tem só `loc` e `lastmod` (data `AAAA-MM-DD` da última atualização do artigo; na home, a mais recente do site). O Google **ignora** `priority` e `changefreq`, então não são gerados.
- Cada URL do sitemap é o **canônico** da própria página: o gerador escreve o `<link rel="canonical">` (inclusive nos artigos escritos à mão) e ajusta a linha `Sitemap:` do `robots.txt` para o mesmo `SITE_URL`.
- Como o sitemap é refeito no deploy, publicar, despublicar ou excluir um artigo no painel já o atualiza.
- `npm test` valida o sitemap (formato, só publicados, canonical = URL, `lastmod`, escape de entidade, `robots.txt`).

**Enviar ao Google (uma vez):** no [Search Console](https://search.google.com/search-console), na propriedade do blog (ou do domínio `useproovaai.com.br`), abra *Sitemaps*, digite `sitemap.xml` e envie. O `robots.txt` já informa o endereço aos buscadores.
