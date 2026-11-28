/* Versão online (GitHub Pages): carregado depois de todos os scripts do app (antes do DOMContentLoaded).
   Ajusta o app sem mudar os arquivos dele:
   - login de verdade: o "Entrar" só segue (com a transição do app) se o Worker mabiyama-api aceita usuário e senha;
   - sem login, o app não pede dados (config, premissas, prévia da planta 3D);
   - Configurações: envio de bases, rodar/retreinar o modelo, dia da previsão e salvar custos ficam desabilitados,
     com o aviso da demonstração. Os limiares de risco continuam editáveis, só nesta aba do navegador. */
(function () {
  const D = window.MBDemo;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  // ---------------------------------------------------------------- sem login, nada de dados
  const carregarConfig = MB.carregarConfig;
  MB.carregarConfig = async function () {
    if (D.aberto()) return carregarConfig.apply(this, arguments);
    MB.estado.config = { limiares: { ...MB.PADRAO.limiares } };
    return MB.estado.config;
  };
  const prepararFabrica = MB.prepararFabrica;
  if (prepararFabrica) MB.prepararFabrica = function () { if (D.aberto()) return prepararFabrica.apply(this, arguments); };

  // ---------------------------------------------------------------- login
  const telaLogin = MB.telaLogin;
  MB.telaLogin = async function (el) {
    await telaLogin.apply(this, arguments);
    const raiz = el.querySelector(".login"), form = el.querySelector("#form-login");
    if (!raiz || !form) return;
    const aviso = form.querySelector(".login-aviso");
    if (aviso) aviso.textContent = "Versão online de demonstração: entre com o e-mail e a senha recebidos.";
    form.querySelector('input[name="email"]').setAttribute("autocapitalize", "none");
    const erro = document.createElement("p");
    erro.className = "nota login-erro";
    erro.setAttribute("role", "alert");
    erro.style.cssText = "color:var(--alto, #c0392b);font-weight:600;margin:0;min-height:1.2em";
    form.querySelector('button[type="submit"]').before(erro);
    let liberado = false, ocupado = false;
    // na captura, no ancestral: roda antes do "submit" do app (que dispara a transição para a Início)
    raiz.addEventListener("submit", async e => {
      if (liberado) { liberado = false; return; }
      e.preventDefault();
      e.stopPropagation();
      if (ocupado) return;
      ocupado = true;
      const botao = form.querySelector('button[type="submit"]');
      botao.disabled = true;
      erro.textContent = "";
      const res = await D.entrar(form.elements.email.value, form.elements.senha.value);
      if (!res.ok) {
        erro.textContent = res.erro || "Usuário ou senha inválidos";
        botao.disabled = false; ocupado = false;
        form.elements.senha.select();
        return;
      }
      await carregarConfig();
      await MB.recarregarTudo();
      botao.disabled = false; ocupado = false;
      liberado = true;
      form.requestSubmit();
    }, true);
  };

  // ---------------------------------------------------------------- Configurações
  const telaConfig = MB.telaConfig;
  MB.telaConfig = async function (el) {
    await telaConfig.apply(this, arguments);
    el.insertAdjacentHTML("afterbegin", `<div class="aviso info" role="status" style="margin-bottom:16px">${esc(D.AVISO)}</div>`);
    const desligar = sel => el.querySelectorAll(sel).forEach(x => { x.disabled = true; x.title = D.AVISO; });
    desligar("#arquivos, #limpar-envio, #fonte, #dia, #dia-padrao, #rodar, #retreinar, #salvar-premissas, #restaurar-premissas, #cartao-premissas input[data-k]");
    const zona = el.querySelector("#zona");
    if (zona) {
      zona.setAttribute("aria-disabled", "true");
      zona.title = D.AVISO;
      zona.style.cssText += ";opacity:.55;cursor:not-allowed";
      ["dragover", "drop"].forEach(t => zona.addEventListener(t, e => { e.preventDefault(); e.stopImmediatePropagation(); }, true));
      zona.insertAdjacentHTML("beforeend", `<br><span class="nota"><b>Desabilitado na versão online.</b></span>`);
    }
    const ajuda = el.querySelector("#dia-ajuda");
    if (ajuda) ajuda.textContent = "Na versão online, a previsão é a das 05:00 de 29/09/2023 (dia fixo). Rodar o modelo só na versão instalada na fábrica.";
    const msgPrem = el.querySelector("#premissas-msg");
    if (msgPrem) msgPrem.innerHTML = `<span class="nota">Custos e capacidade só podem ser alterados na versão instalada na fábrica.</span>`;
  };
})();
