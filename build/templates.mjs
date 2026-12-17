// Templates de artigo disponíveis no editor do painel. O campo `template` do documento em
// `posts/{slug}` escolhe um destes. Para criar um novo, adicione aqui (e ao seletor do painel,
// src/lib/blog-templates.ts do repositório proova-painel).
//  - label: rótulo do selo (usado quando o artigo não tem `category`);
//  - toc: monta o sumário "Neste artigo" quando o texto tem 3 ou mais títulos "##".
export const TEMPLATES = {
  guia: { label: "Guia Completo", toc: true },
  estudo: { label: "Estudo & Autoridade Local", toc: true },
  gestao: { label: "Gestão & Experiência do Paciente", toc: true },
  hospitalidade: { label: "Hotéis & Restaurantes", toc: true },
  rapido: { label: "Dica Rápida", toc: false },
};

export const DEFAULT_TEMPLATE = "guia";
export const templateFor = (id) => TEMPLATES[id] || TEMPLATES[DEFAULT_TEMPLATE];
