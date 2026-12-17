// Peças de layout compartilhadas pelas páginas geradas (mesmo HTML do cabeçalho/rodapé do blog).
export const SITE_URL = (process.env.SITE_URL || "https://blog.useproovaai.com.br").replace(/\/$/, "");
export const MAIN_SITE = "https://useproovaai.com.br";

export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function headBlock(p) {
  return `  <meta name="theme-color" content="#fff0e0">
  <link rel="icon" href="${p}assets/favicon.ico" sizes="any">
  <link rel="icon" type="image/png" sizes="32x32" href="${p}assets/favicon-32x32.png">
  <link rel="icon" type="image/png" sizes="16x16" href="${p}assets/favicon-16x16.png">
  <link rel="apple-touch-icon" href="${p}assets/apple-touch-icon.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Fraunces:opsz,wght@9..144,500..800&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="${p}style.css">
  <script src="${p}theme.js"></script>`;
}

const logos = (p) => `        <img class="logo-img logo-claro" src="${p}assets/logo-claro.png" alt="Proova AI Blog" width="900" height="438">
        <img class="logo-img logo-escuro" src="${p}assets/logo-escuro.png" alt="Proova AI Blog" width="900" height="438">`;

export function headerBlock(p) {
  return `  <header class="site-header">
    <div class="container header-inner">
      <a href="${p}index.html" class="logo" aria-label="Proova AI Blog — página inicial">
${logos(p)}
      </a>
      <div class="header-actions">
        <button type="button" id="theme-toggle" class="theme-toggle" aria-label="Alternar tema">
          <svg class="i-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>
          <svg class="i-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>
        </button>
        <a href="${MAIN_SITE}" class="btn-cta"><span class="hide-sm">Conhecer o</span>Proova AI</a>
      </div>
    </div>
  </header>`;
}

export function footerBlock(p) {
  return `  <footer class="site-footer">
    <div class="container footer-inner">
      <a href="${p}index.html" class="logo" aria-label="Proova AI Blog — página inicial">
${logos(p)}
      </a>
      <p>© ${new Date().getFullYear()} Proova AI — Todos os direitos reservados.</p>
      <a href="${MAIN_SITE}">useproovaai.com.br</a>
    </div>
  </footer>`;
}

export const scriptBlock = (p) => `  <script type="module" src="${p}assets/blog-db.js"></script>`;
