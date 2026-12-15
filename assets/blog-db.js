/* Blog Proova AI — recursos ligados ao Firestore (projeto do blog):
   1) contador de leituras por artigo (views/{slug});
   2) formulário de newsletter (leads/{hash-do-email}).
   O SDK é carregado sob demanda: se estiver bloqueado, o resto do site continua funcionando. */

const SDK = "https://www.gstatic.com/firebasejs/10.14.1";

let sdkPromise;
function loadSdk() {
  if (!sdkPromise) {
    sdkPromise = Promise.all([
      import(`${SDK}/firebase-app.js`),
      import(`${SDK}/firebase-firestore.js`),
      import("./firebase-config.js"),
    ]).then(([app, fs, cfg]) => {
      const a = app.initializeApp(cfg.firebaseConfig);
      return { fs, db: fs.getFirestore(a) };
    });
    sdkPromise.catch(() => { sdkPromise = null; });
  }
  return sdkPromise;
}

const slugMatch = location.pathname.match(/\/artigos\/([a-z0-9-]{1,90})\.html$/);
const currentSlug = slugMatch ? slugMatch[1] : null;

/* ---------------------------- 1) Contador de leituras ---------------------------- */
async function trackView(slug) {
  try {
    const { fs, db } = await loadSdk();
    const ref = fs.doc(db, "views", slug);
    const key = "proova_view_" + slug;
    let counted = false;
    try { counted = sessionStorage.getItem(key) === "1"; } catch (e) {}
    if (!counted) {
      try {
        await fs.updateDoc(ref, { count: fs.increment(1), updatedAt: fs.serverTimestamp() });
      } catch (e) {
        if (e && e.code === "not-found") {
          try { await fs.setDoc(ref, { count: 1, updatedAt: fs.serverTimestamp() }); } catch (e2) {}
        }
      }
      try { sessionStorage.setItem(key, "1"); } catch (e) {}
    }
    const snap = await fs.getDoc(ref);
    const n = snap.exists() ? Number(snap.data().count) : 0;
    const meta = document.querySelector("article .post-meta");
    if (meta && n >= 10) meta.append(" • " + n.toLocaleString("pt-BR") + " leituras");
  } catch (e) { /* sem contador: tudo bem */ }
}

/* -------------------------------- 2) Newsletter -------------------------------- */
async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function buildNewsletter() {
  const main = document.querySelector("main");
  if (!main || document.querySelector(".newsletter")) return;
  const section = document.createElement("section");
  section.className = "newsletter";
  section.setAttribute("aria-labelledby", "nl-titulo");
  section.innerHTML = `
    <h2 id="nl-titulo">Receba os próximos guias no seu e-mail</h2>
    <p>Conteúdo prático sobre reputação digital e Google Maps para clínicas. Sem spam.</p>
    <form class="newsletter-form" novalidate>
      <div class="newsletter-row">
        <input type="email" name="email" placeholder="seu@email.com.br" autocomplete="email" aria-label="Seu e-mail" required maxlength="254">
        <button type="submit" class="btn-cta">Quero receber</button>
      </div>
      <input type="text" name="website" class="nl-hp" tabindex="-1" autocomplete="off" aria-hidden="true">
      <label class="nl-consent"><input type="checkbox" name="consent" required> Concordo em receber e-mails do Proova AI e posso cancelar quando quiser.</label>
      <p class="nl-status" role="status" aria-live="polite"></p>
    </form>`;
  main.append(section);

  const form = section.querySelector("form");
  const status = section.querySelector(".nl-status");
  const btn = section.querySelector("button");
  const say = (msg, kind) => { status.textContent = msg; status.dataset.kind = kind || ""; };

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (form.website.value) { say("Pronto! Você vai receber os próximos guias.", "ok"); return; } // robô
    const email = form.email.value.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254) { say("Digite um e-mail válido.", "erro"); return; }
    if (!form.consent.checked) { say("Marque a caixa de concordância para continuar.", "erro"); return; }
    btn.disabled = true; say("Enviando…");
    try {
      const { fs, db } = await loadSdk();
      const data = { email, consent: true, source: currentSlug ? "blog-artigo" : "blog-home", createdAt: fs.serverTimestamp() };
      if (currentSlug) data.postSlug = currentSlug;
      const id = (window.crypto && crypto.subtle) ? await sha256(email) : null;
      if (id) await fs.setDoc(fs.doc(db, "leads", id), data);
      else await fs.addDoc(fs.collection(db, "leads"), data);
      form.reset();
      say("Pronto! Você vai receber os próximos guias no e-mail informado.", "ok");
    } catch (err) {
      // Não revela se o e-mail já estava na lista (a regra do banco nega a segunda gravação).
      say("Não foi possível concluir agora. Se você já se cadastrou, está tudo certo; se não, tente de novo em instantes.", "erro");
    } finally { btn.disabled = false; }
  });
}

/* ----------------------------------- Início ----------------------------------- */
buildNewsletter();
if (currentSlug) trackView(currentSlug);
