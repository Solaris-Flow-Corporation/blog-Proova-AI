// Templates de artigo disponíveis no editor do painel. O campo `template` do documento em
// `posts/{slug}` escolhe um destes. Para criar um novo, adicione aqui (e ao seletor do painel).
export const TEMPLATES = {
  guia: {
    label: "Guia Completo",
    toc: true,
    cta: {
      title: "Pronto para elevar a reputação da sua clínica no Google Maps?",
      text: "Conheça o <strong>Proova AI</strong> e veja como estruturar a coleta de avaliações e respostas com inteligência artificial de forma simples, consistente e alinhada à rotina da sua clínica.",
      button: "Conhecer o Proova AI",
    },
  },
  estudo: {
    label: "Estudo & Autoridade Local",
    toc: true,
    cta: {
      title: "Construa reputação local sem depender da memória da equipe",
      text: "O <strong>Proova AI</strong> ajuda clínicas a manterem um fluxo constante de avaliações reais no Google e a responderem comentários com inteligência artificial, transformando a rotina de pós-atendimento em autoridade local.",
      button: "Conhecer o Proova AI",
    },
  },
  gestao: {
    label: "Gestão & Experiência do Paciente",
    toc: true,
    cta: {
      title: "Transforme pacientes satisfeitos em prova social contínua no Google",
      text: "Com o <strong>Proova AI</strong>, sua clínica estrutura a coleta de avaliações reais de forma simples e apoia a equipe na resposta aos comentários com inteligência artificial, ganhando consistência sem sobrecarregar a recepção.",
      button: "Conhecer o Proova AI",
    },
  },
  hospitalidade: {
    label: "Hotéis & Restaurantes",
    toc: true,
    cta: {
      title: "Organize as avaliações do seu restaurante ou hotel no Google",
      text: "Com o <strong>Proova AI</strong>, você estrutura a coleta de avaliações reais por link e QR Code e organiza as respostas com inteligência artificial, mantendo um fluxo constante de avaliações sem sobrecarregar a equipe.",
      button: "Conhecer o Proova AI",
    },
  },
  rapido: {
    label: "Dica Rápida",
    toc: false,
    cta: {
      title: "Leve o Proova AI para a rotina da sua clínica",
      text: "Veja como simplificar a coleta de avaliações e organizar respostas com IA para fortalecer a presença da sua clínica no Google todos os dias.",
      button: "Explorar o Proova AI",
    },
  },
};

export const DEFAULT_TEMPLATE = "guia";
export const templateFor = (id) => TEMPLATES[id] || TEMPLATES[DEFAULT_TEMPLATE];
