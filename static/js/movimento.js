/* Movimento do site: entrada das telas, KPIs que contam até o valor, skeleton de carregamento,
   busca rápida de máquina (Ctrl+K) e pausa das animações com a aba oculta.
   Com prefers-reduced-motion nada se move: os valores aparecem prontos e as telas entram sem transição. */
(function () {
  // ---------------------------------------------------------------- aba oculta: pausa animações CSS
  const marcarAba = () => document.documentElement.classList.toggle("aba-oculta", document.hidden);
  document.addEventListener("visibilitychange", marcarAba);

  // ---------------------------------------------------------------- skeleton
  MB.esqueleto = () => `<div class="esqueleto" aria-busy="true" aria-label="Carregando">
    <div class="grade g-4">${'<div class="cartao esq-cartao"><i class="osso esq-linha curta"></i><i class="osso esq-valor"></i><i class="osso esq-linha"></i></div>'.repeat(4)}</div>
    <div class="cartao esq-cartao"><i class="osso esq-linha curta"></i><i class="osso esq-bloco"></i></div>
    <div class="grade g-2">${'<div class="cartao esq-cartao"><i class="osso esq-linha curta"></i><i class="osso esq-bloco baixo"></i></div>'.repeat(2)}</div>
  </div>`;

  // ---------------------------------------------------------------- KPIs que contam até o valor
  const NUMERO = /-?\d{1,3}(?:\.\d{3})+(?:,\d+)?|-?\d+(?:,\d+)?/;
  function contar(raiz) {
    if (MB.movimentoReduzido()) return;
    raiz.querySelectorAll(".kpi .valor, .painel-valor, [data-contar]").forEach(el => {
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let no;
      while ((no = w.nextNode()) && !NUMERO.test(no.nodeValue));
      if (!no) return;
      const txt = no.nodeValue, m = txt.match(NUMERO);
      const casas = (m[0].split(",")[1] || "").length;
      const alvo = parseFloat(m[0].replace(/\./g, "").replace(",", "."));
      if (!isFinite(alvo) || alvo === 0) return;
      const antes = txt.slice(0, m.index), depois = txt.slice(m.index + m[0].length);
      const milhar = m[0].includes(".") || Math.abs(alvo) >= 10000;
      const fmt = v => v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas, useGrouping: milhar });
      const t0 = performance.now() + (+el.dataset.atraso || 0), dur = 900;   // data-atraso: espera a entrada
      function passo(agora) {
        if (!no.isConnected) return;
        const k = Math.min(1, Math.max(0, (agora - t0) / dur)), e = 1 - Math.pow(1 - k, 3);
        no.nodeValue = antes + fmt(alvo * e) + depois;
        if (k < 1) requestAnimationFrame(passo); else no.nodeValue = txt;
      }
      no.nodeValue = antes + fmt(0) + depois;
      requestAnimationFrame(passo);
    });
  }

  // ---------------------------------------------------------------- entrada da tela
  function entrar(el) {
    MB.acessibilizar(el);
    if (MB.movimentoReduzido()) return;
    [...el.children].forEach((c, i) => c.style.setProperty("--i", Math.min(i, 8)));
    el.classList.remove("entrando");
    void el.offsetWidth;   // reinicia a animação
    el.classList.add("entrando");
    contar(el);
  }
  // saída curta antes de trocar o conteúdo (não atrasa com movimento reduzido)
  function sair(el) {
    if (MB.movimentoReduzido() || !el.children.length || el.querySelector(".esqueleto")) return Promise.resolve();
    el.classList.remove("entrando");
    el.classList.add("saindo");
    return new Promise(r => setTimeout(() => { el.classList.remove("saindo"); r(); }, 120));
  }

  // ---------------------------------------------------------------- busca rápida (Ctrl+K)
  const TELAS = [
    ["Início", "#/inicio"], ["Visão Geral", "#/visao"], ["Máquinas", "#/maquinas"], ["Peças", "#/pecas"],
    ["Plano de Manutenção", "#/plano"], ["Replay", "#/replay", "dia a dia simulação replay passado"], ["Histórico", "#/historico"],
    ["Configurações", "#/config"],
  ];
  const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  let itens = [], ativo = 0, ultimoFoco = null;

  async function abrirBusca() {
    const dlg = document.getElementById("busca");
    if (!dlg || dlg.open || document.getElementById("app").classList.contains("sem-menu")) return;
    ultimoFoco = document.activeElement;
    const campo = document.getElementById("busca-campo");
    campo.value = "";
    dlg.showModal();
    campo.focus();
    await filtrar("");
  }
  function fecharBusca() {
    const dlg = document.getElementById("busca");
    if (dlg && dlg.open) dlg.close();
  }
  async function filtrar(q) {
    let ms = [];
    try { ms = (await MB.resumo()).maquinas; } catch (e) { /* sem resultados: só as telas */ }
    const n = norm(q).trim();
    const digitos = n.replace(/\D/g, "");
    let maqs = ms.filter(m => !n || norm(`${m.id} ${m.linha} ${MB.nomeModelo(m.modelo)} ${m.modelo}`).includes(n) ||
      (digitos && digitos.length === n.length && m.id.replace(/\D/g, "").replace(/^0+/, "").startsWith(digitos.replace(/^0+/, ""))));
    maqs = n ? maqs.sort((a, b) => a.id.localeCompare(b.id)) : [...maqs].sort((a, b) => MB.pMax(b) - MB.pMax(a)).slice(0, 6);
    const telas = TELAS.filter(([t, , extra]) => !n || norm(`${t} ${extra || ""}`).includes(n));
    itens = [
      ...maqs.slice(0, 30).map(m => ({ href: `#/maquina/${m.id}`, html: `<span class="busca-id">${m.id}</span>
        <span class="busca-desc">linha ${MB.esc(m.linha)} · ${MB.nomeModelo(m.modelo)} · ${MB.rotuloPeca(MB.pecaMax(m))} ${MB.pct(MB.pMax(m))}</span>${MB.seloNivel(MB.pMax(m))}` })),
      ...telas.map(([t, href]) => ({ href, html: `<span class="busca-id">${t}</span><span class="busca-desc">tela</span>` })),
    ];
    ativo = 0;
    const lista = document.getElementById("busca-lista");
    document.getElementById("busca-titulo-lista").textContent = n ? `${maqs.length} máquina${maqs.length === 1 ? "" : "s"}` : "Maior risco hoje";
    lista.innerHTML = itens.map((it, i) => `<li role="option" id="busca-op-${i}" data-i="${i}" aria-selected="${i === 0}">${it.html}</li>`).join("")
      || `<li class="vazio" role="presentation">Nenhuma máquina ou tela com “${MB.esc(q)}”.</li>`;
    marcar();
  }
  function marcar() {
    const campo = document.getElementById("busca-campo");
    document.querySelectorAll("#busca-lista li[role=option]").forEach(li => {
      const sel = +li.dataset.i === ativo;
      li.setAttribute("aria-selected", String(sel));
      if (sel) li.scrollIntoView({ block: "nearest" });
    });
    if (itens.length) campo.setAttribute("aria-activedescendant", `busca-op-${ativo}`); else campo.removeAttribute("aria-activedescendant");
  }
  function ir(i) {
    const it = itens[i];
    if (!it) return;
    fecharBusca();
    location.hash = it.href;
  }
  function montarBusca() {
    const dlg = document.getElementById("busca"), campo = document.getElementById("busca-campo"), lista = document.getElementById("busca-lista");
    campo.addEventListener("input", () => filtrar(campo.value));
    campo.addEventListener("keydown", ev => {
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
        ev.preventDefault();
        if (!itens.length) return;
        ativo = (ativo + (ev.key === "ArrowDown" ? 1 : -1) + itens.length) % itens.length;
        marcar();
      } else if (ev.key === "Enter") { ev.preventDefault(); ir(ativo); }
    });
    lista.addEventListener("click", ev => { const li = ev.target.closest("li[data-i]"); if (li) ir(+li.dataset.i); });
    lista.addEventListener("mousemove", ev => { const li = ev.target.closest("li[data-i]"); if (li && +li.dataset.i !== ativo) { ativo = +li.dataset.i; marcar(); } });
    dlg.addEventListener("click", ev => { if (ev.target === dlg) fecharBusca(); });   // clique fora do painel
    dlg.addEventListener("close", () => { if (ultimoFoco && ultimoFoco.isConnected && !location.hash.startsWith("#/maquina/")) ultimoFoco.focus(); });
    document.getElementById("abrir-busca").addEventListener("click", abrirBusca);
    document.addEventListener("keydown", ev => {
      if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && ev.key.toLowerCase() === "k") { ev.preventDefault(); abrirBusca(); }
    });
  }
  document.addEventListener("DOMContentLoaded", () => { marcarAba(); montarBusca(); });

  Object.assign(MB, { contar, entrar, sairTela: sair, abrirBusca, fecharBusca });
})();
