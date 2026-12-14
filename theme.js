/* Tema do blog: segue o sistema por padrão; o botão guarda a escolha da pessoa.
   Carregado no <head> (sem defer) para aplicar o tema antes da primeira pintura. */
(function () {
  var KEY = "proova_theme";
  var root = document.documentElement;
  var mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;

  function saved() {
    try { var v = localStorage.getItem(KEY); return v === "dark" || v === "light" ? v : null; }
    catch (e) { return null; }
  }
  function current() { return saved() || (mq && mq.matches ? "dark" : "light"); }

  function apply(theme) {
    if (theme === "dark") root.setAttribute("data-theme", "dark");
    else root.removeAttribute("data-theme");
    var btn = document.getElementById("theme-toggle");
    if (btn) {
      btn.setAttribute("aria-label", theme === "dark" ? "Mudar para o modo claro" : "Mudar para o modo escuro");
    }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "dark" ? "#000000" : "#fff0e0");
  }

  apply(current());

  document.addEventListener("DOMContentLoaded", function () {
    apply(current());
    var btn = document.getElementById("theme-toggle");
    if (btn) {
      btn.addEventListener("click", function () {
        var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
        try { localStorage.setItem(KEY, next); } catch (e) {}
        apply(next);
      });
    }
  });

  /* Sem escolha salva, acompanha mudanças do sistema */
  if (mq && mq.addEventListener) {
    mq.addEventListener("change", function () { if (!saved()) apply(current()); });
  }
})();
