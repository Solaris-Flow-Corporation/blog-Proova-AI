# Blog Proova AI

Blog estático (HTML + CSS) alimentado pelo **Firestore** do projeto `studio-8475530700-29045`.
Os artigos são escritos no painel, gravados no banco e transformados em **páginas HTML estáticas**
por `build/build.mjs` (rápido e bom para SEO, funciona em qualquer hospedagem).

## Fluxo de publicação

```
Painel (editor + template) ──grava──▶ Firestore posts/{slug}
        │                                   │
        └─ dispara repository_dispatch ─▶ GitHub Action "Publicar blog"
                                            │ node build/build.mjs  (lê só os publicados)
                                            ▼
                      commit em main: artigos/*.html, index.html, sitemap.xml, llms.txt
                                            ▼
                               a hospedagem publica o commit
```

A Action também roda a cada 6 horas e manualmente (aba Actions → "Publicar blog" → Run workflow).

## Arquivos gerados (não edite à mão)

`index.html`, `sitemap.xml`, `llms.txt`, `artigos/.gerados.json` e as páginas listadas nele.
Os 3 artigos originais continuam escritos à mão; seus metadados ficam em `conteudo/legados.json`
e o texto fixo do `llms.txt` em `conteudo/llms.base.txt`.

## Esquema da coleção `posts` (ID do documento = slug)

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `status` | string | sim | `"published"` publica; qualquer outro valor (ex.: `"draft"`) não sai do banco |
| `title` | string | sim | |
| `contentMarkdown` | string | sim | Markdown (títulos `##`, listas, tabelas, `>` vira destaque). HTML é filtrado |
| `description` | string | não | meta description e texto do card |
| `template` | string | não | `guia` (padrão), `estudo`, `gestao`, `rapido` — ver `build/templates.mjs` |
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

0. **Workflow**: mova `docs/publicar-blog.workflow.yml` para `.github/workflows/publicar-blog.yml`
   (pela interface do GitHub ou com um token com escopo `workflow`). Sem isso as páginas não são geradas sozinhas.
1. **Regras**: `firebase deploy --only firestore:rules` (o `.firebaserc` já aponta só para o projeto do blog).
   Nunca publique estas regras em outro projeto.
2. **Secret/permissões**: nada extra para a Action (usa o `GITHUB_TOKEN`). Em *Settings → Actions → General →
   Workflow permissions*, deixe **Read and write**.
3. **Painel → blog**: o painel precisa de um token do GitHub com permissão de *Contents: write* neste
   repositório para chamar `POST /repos/Solaris-Flow-Corporation/blog-Proova-AI/dispatches`
   com `{"event_type":"blog-publish"}`.

## Desenvolvimento local

```bash
npm install
npm run build:teste        # gera em .teste-saida/ usando build/fixtures/posts.fixture.json (sem rede)
node build/build.mjs       # lê o Firestore de verdade e escreve na raiz
```

Se a leitura do banco falhar, o gerador **não altera nenhum arquivo**.
