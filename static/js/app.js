/* Navegação por hash (#/login, #/visao, #/maquinas, #/maquina/M001, ...) e header com a data da previsão. */
(function () {
  const TELAS = {
    login: { titulo: "Entrar", fn: () => MB.telaLogin, semMenu: true },
    inicio: { titulo: "Início", fn: () => MB.telaInicio, semTitulo: true, cheia: true },   // gêmeo digital: tela cheia, chrome próprio
    visao: { titulo: "Visão Geral", fn: () => MB.telaVisao },
    maquinas: { titulo: "Máquinas", fn: () => MB.telaMaquinas },
    maquina: { titulo: "Detalhe da máquina", fn: () => MB.telaMaquina, menu: "maquinas" },
    pecas: { titulo: "Peças", fn: () => MB.telaPecas },
    plano: { titulo: "Plano de Manutenção", fn: () => MB.telaPlano },
    historico: { titulo: "Histórico", fn: () => MB.telaHistorico },
    config: { titulo: "Configurações", fn: () => MB.telaConfig },
    ordens: { titulo: "Ordens de serviço", fn: () => MB.telaOrdens, menu: "plano" },
    replay: { titulo: "Replay de um dia passado", fn: () => MB.telaReplay },   // item próprio no menu (antes só pelo Plano)
  };

  // "Previsão gerada às 05:00 de 29/09/2023 · válida até 06:00 de 30/09/2023", com as datas do resumo.json
  async function header() {
    const prev = document.getElementById("previsao"), selo = document.getElementById("selo-modelo");
    try {
      const r = await MB.resumo();
      const [dc, hc] = r.corte.split(" "), [dv, hv] = r.horizonte[1].split(" ");
      prev.innerHTML = `Previsão das <b>${hc}</b> de ${MB.data(dc)}<span> · válida até ${hv} de ${MB.data(dv).slice(0, 5)}</span>`;
      const plantas = [...new Set(r.maquinas.map(m => m.planta).filter(Boolean))].join(", ");
      if (plantas) { document.getElementById("topo-planta").textContent = `Planta ${plantas}`; document.getElementById("topo-planta-2").textContent = plantas; }
      const m = r.modelo;
      // o modelo unificado é avaliado no período mostrado (não é um teste cego); o ens_v6_diego, no teste do 70/15/15
      const rotulo = m.observacao_teste ? "no período avaliado" : "no teste";
      const periodo = m.teste ? `${MB.data(m.teste[0])} a ${MB.data(m.teste[1])}` : "";
      selo.textContent = `Modelo ${m.versao || "–"}`;
      selo.title = `${m.nome}\nTreinado em ${MB.data((m.treinado_em || "").replace("T", " ").slice(0, 16), true)}` +
        `\nMAP ${rotulo} (${periodo}): ${MB.num(m.map_teste, 4)}` +
        (m.datas_calibracao ? `\nProbabilidade: nota calibrada (Platt) nas datas ${m.datas_calibracao.map(d => MB.data(d)).join(", ")}` : "");
      // o MAP e a data dos resultados (antes no rodapé da barra lateral) ficam no título do selo do modelo
      selo.title += `\nResultados gerados em ${MB.data(r.gerado_em.replace("T", " ").slice(0, 16), true)}`;
    } catch (e) {
      prev.textContent = "Sem previsão: rode o modelo em Configurações";
      selo.textContent = "Modelo –";
    }
  }

  let rodada = 0;
  async function rotear() {
    const [nome, arg, secao] = (location.hash.replace(/^#\/?/, "") || "login").split("/");   // secao: âncora (#/maquina/M002/sensores)
    const tela = TELAS[nome] || TELAS.visao;
    document.getElementById("app").classList.toggle("sem-menu", !!tela.semMenu);
    document.getElementById("app").classList.toggle("sem-titulo", !!tela.semTitulo);
    document.getElementById("app").classList.toggle("tela-cheia", !!tela.cheia);
    document.querySelectorAll("#menu a").forEach(a => {
      const ativo = a.dataset.rota === (tela.menu || nome);
      a.classList.toggle("ativo", ativo);
      if (ativo) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    MB.fecharBusca();
    if (MB.tutorial) { MB.tutorial.fechar(true); MB.tutorial.montarBotao(null); }   // tutorial (js/tutorial.js) não passa de uma tela para outra
    const el = document.getElementById("conteudo");
    const minha = ++rodada;
    if (!(MB.briefing && MB.briefing.ativo())) await MB.sairTela(el);   // saída curta da tela anterior (sob o véu da transição, não)
    if (minha !== rodada) return;   // outra navegação começou durante a saída
    MB.sair();
    MB.destruirGraficos();
    MB.dica(null, null);
    MB.cabecalho(tela.titulo, "");
    el.classList.remove("entrando");
    el.innerHTML = MB.esqueleto();
    window.scrollTo(0, 0);
    try {
      if (!["config", "login"].includes(nome)) await MB.resumo();
      await tela.fn()(el, arg ? decodeURIComponent(arg) : null, secao || null);
      // durante a transição do login (js/briefing.js) a Início entra pela própria coreografia: sem a cascata nem a
      // contagem dos KPIs (os números do dia chegam voando aos cartões)
      if (minha === rodada && !tela.semMenu) { if (MB.briefing && MB.briefing.ativo()) MB.acessibilizar(el); else MB.entrar(el); }
      if (minha === rodada && MB.tutorial) MB.tutorial.montarBotao(TELAS[nome] ? nome : "visao");   // botão "Tutorial" no cabeçalho
    } catch (e) {
      console.error(e);
      el.innerHTML = `<div class="aviso erro"><b>Não foi possível abrir esta tela.</b> ${MB.esc(e.message)}<br>
        Se ainda não há resultados, vá em <a href="#/config">Configurações</a> e clique em <b>Rodar modelo</b>.</div>`;
    }
  }

  MB.recarregarTudo = async function () {
    MB.limparCache();
    await header();
  };

  // tema: claro (padrão do protótipo) ↔ escuro; ?tema=claro|escuro força (útil para prints)
  function aplicarTema(t) {
    if (t === "escuro") document.documentElement.dataset.theme = "dark";
    else delete document.documentElement.dataset.theme;
  }
  const temaUrl = new URLSearchParams(location.search).get("tema");
  let tema = temaUrl || (() => { try { return localStorage.getItem("mb-tema") || "claro"; } catch (e) { return "claro"; } })();
  aplicarTema(tema);
  document.addEventListener("DOMContentLoaded", () => document.getElementById("tema").addEventListener("click", () => {
    tema = tema === "escuro" ? "claro" : "escuro";
    try { localStorage.setItem("mb-tema", tema); } catch (e) { /* sem armazenamento */ }
    aplicarTema(tema);
    MB.temaGraficos();
    rotear();
  }));

  window.addEventListener("hashchange", rotear);
  // teclado: Enter/Espaço em linhas, células e cabeçalhos clicáveis; tabindex/aria em todo conteúdo novo
  document.addEventListener("keydown", MB.ativarComTeclado);
  document.addEventListener("DOMContentLoaded", () => {
    const conteudo = document.getElementById("conteudo");
    new MutationObserver(() => MB.acessibilizar(conteudo))
      .observe(conteudo, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    // atalho "Pular para o conteúdo": o hash é do roteador, então o foco vai por JS
    document.getElementById("pular").addEventListener("click", () => { conteudo.tabIndex = -1; conteudo.focus(); });
  });
  window.addEventListener("DOMContentLoaded", async () => {
    // o Chart.js mede os rótulos dos eixos uma vez: se a Inter ainda não chegou, mede com a fonte reserva (mais
    // estreita) e corta o rótulo ("Desconhecido" no risco por modelo). Espera as fontes em paralelo, até 1,5 s
    const fontes = document.fonts && document.fonts.load
      ? Promise.all(["400 12px Inter", "600 12px Inter", "700 12px Inter"].map(f => document.fonts.load(f))).catch(() => {}) : Promise.resolve();
    MB.temaGraficos();
    await MB.carregarConfig();
    await header();
    await Promise.race([fontes, new Promise(ok => setTimeout(ok, 1500))]);
    rotear();
  });
})();
