/* Tela 6: Histórico — falhas e manutenções reais, com filtros. */
MB.telaHistorico = async function (el) {
  const [r, h] = await Promise.all([MB.resumo(), MB.historico()]);
  const { PECAS, LETRA } = MB;
  const st = MB.estado.filtroHist = MB.estado.filtroHist ||
    { aba: "falhas", busca: "", peca: "", linha: "", modelo: "", tipo: "", de: "", ate: "", limite: 200 };
  const todas = [...h.falhas, ...h.manutencoes];
  const linhas = [...new Set(todas.map(e => e.linha))].filter(Boolean).sort();
  const modelos = [...new Set(todas.map(e => e.modelo))].filter(Boolean).sort();
  const datas = todas.map(e => e.t.slice(0, 10)).sort();
  MB.cabecalho("Histórico", `Falhas e manutenções registradas nas bases, de ${MB.data(datas[0])} a ${MB.data(datas[datas.length - 1])}`);

  el.innerHTML = `
  <div class="cartao">
    <div class="filtros" style="margin-bottom:12px">
      <div class="alternancia" id="aba"><button data-a="falhas">Falhas (${h.falhas.length})</button><button data-a="manutencoes">Manutenções (${h.manutencoes.length})</button></div>
      <input type="search" id="f-busca" aria-label="Buscar máquina" placeholder="Máquina (ex.: M002)" value="${MB.esc(st.busca)}">
      <select id="f-peca" aria-label="Filtrar por peça"><option value="">Todas as peças</option>${PECAS.map(p => `<option value="${p}" ${st.peca === p ? "selected" : ""}>${MB.rotuloPeca(p)}</option>`).join("")}</select>
      <select id="f-linha" aria-label="Filtrar por linha"><option value="">Todas as linhas</option>${linhas.map(l => `<option ${st.linha === l ? "selected" : ""}>${l}</option>`).join("")}</select>
      <select id="f-modelo" aria-label="Filtrar por modelo"><option value="">Todos os modelos</option>${modelos.map(l => `<option value="${l}" ${st.modelo === l ? "selected" : ""}>${MB.nomeModelo(l)}</option>`).join("")}</select>
      <select id="f-tipo" aria-label="Filtrar por tipo de manutenção"><option value="">Preventivas e corretivas</option><option value="preventiva" ${st.tipo === "preventiva" ? "selected" : ""}>Só preventivas</option><option value="corretiva" ${st.tipo === "corretiva" ? "selected" : ""}>Só corretivas</option></select>
      <div class="par-datas"><label class="campo em-linha">de <input type="date" id="f-de" value="${st.de}" min="${datas[0]}" max="${datas[datas.length - 1]}"></label>
      <label class="campo em-linha">até <input type="date" id="f-ate" value="${st.ate}" min="${datas[0]}" max="${datas[datas.length - 1]}"></label></div>
      <button class="botao" id="limpar">Limpar filtros</button>
      <div class="acoes"><button class="botao" id="exportar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>Exportar CSV</button></div>
    </div>
    <div class="grade g-7-5" style="margin-bottom:14px">
      <div><div class="legenda" id="legenda" style="margin-bottom:6px"></div><div class="grafico baixo"><canvas id="g-mes"></canvas></div></div>
      <div id="resumo-hist"></div>
    </div>
    <div class="tabela-envoltorio tabela-rolagem"><table id="tabela"></table></div>
    <div style="text-align:center;margin-top:10px" id="mais"></div>
  </div>`;

  function filtrados() {
    const b = st.busca.trim().toUpperCase();
    return h[st.aba].filter(e => (!b || e.maquina.toUpperCase().includes(b)) && (!st.peca || e.peca === st.peca) &&
      (!st.linha || e.linha === st.linha) && (!st.modelo || e.modelo === st.modelo) &&
      (!st.de || e.t.slice(0, 10) >= st.de) && (!st.ate || e.t.slice(0, 10) <= st.ate) &&
      (st.aba !== "manutencoes" || !st.tipo || (st.tipo === "corretiva") === e.corretiva))
      .sort((a, b) => b.t.localeCompare(a.t));
  }

  let grafico = null;
  function desenhar() {
    document.querySelectorAll("#aba button").forEach(x => x.classList.toggle("ativo", x.dataset.a === st.aba));
    document.getElementById("f-tipo").style.display = st.aba === "manutencoes" ? "" : "none";
    const lst = filtrados();
    // contagem por mês e peça (barras empilhadas, cores fixas por peça)
    const meses = [...new Set(lst.map(e => e.t.slice(0, 7)))].sort();
    const ds = PECAS.map(p => ({
      label: `${MB.rotuloPeca(p)}`, data: meses.map(mm => lst.filter(e => e.peca === p && e.t.startsWith(mm)).length),
      backgroundColor: MB.corPeca(p), borderColor: MB.css("--cartao"), borderWidth: { top: 2 }, borderSkipped: "bottom", stack: "s", maxBarThickness: 26,
    }));
    document.getElementById("legenda").innerHTML = PECAS.map(p => `<span><i style="background:${MB.corPeca(p)}"></i>${MB.rotuloPeca(p)}</span>`).join("") +
      `<span class="nota">${st.aba === "falhas" ? "falhas" : "manutenções"} por mês</span>`;
    if (grafico) { grafico.destroy(); MB.estado.graficos = MB.estado.graficos.filter(g => g !== grafico); }
    grafico = MB.grafico(document.getElementById("g-mes"), {
      type: "bar",
      data: { labels: meses.map(m => { const [a, mm] = m.split("-"); return `${mm}/${a.slice(2)}`; }), datasets: ds },
      options: { interaction: { mode: "index", intersect: false },
        scales: { x: { stacked: true, grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true } }, y: { stacked: true, beginAtZero: true, ticks: { precision: 0 } } } },
    });
    const porPeca = PECAS.map(p => `${MB.marcaPeca(p)} <b class="num">${lst.filter(e => e.peca === p).length}</b>`).join("<br>");
    const custo = st.aba === "manutencoes" ? lst.reduce((a, e) => a + (e.custo || 0), 0) : null;
    const corr = st.aba === "manutencoes" ? lst.filter(e => e.corretiva).length : null;
    const maqs = Object.entries(lst.reduce((a, e) => ({ ...a, [e.maquina]: (a[e.maquina] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1]).slice(0, 5);
    document.getElementById("resumo-hist").innerHTML = `<div class="grade g-2" style="gap:12px">
      <div class="kpi"><span class="rotulo">${st.aba === "falhas" ? "Falhas" : "Manutenções"} no filtro</span><span class="valor num">${MB.num(lst.length)}</span>
        ${custo != null ? `<span class="detalhe">${MB.reais(custo)} em peças · ${corr} corretivas</span>` : `<span class="detalhe">${lst.filter(e => e.apos_corte).length} depois das 05:00 de hoje (verificação)</span>`}</div>
      <div style="font-size:12.5px;line-height:1.9">${porPeca}</div></div>
      <div class="nota" style="margin-top:10px">Máquinas com mais registros: ${maqs.map(([m, n]) => `<a href="#/maquina/${m}">${m}</a> (${n})`).join(" · ") || "–"}</div>`;

    const vis = lst.slice(0, st.limite);
    const cab = st.aba === "falhas"
      ? `<th>Data e hora</th><th>Máquina</th><th>Linha</th><th>Modelo</th><th>Peça</th><th>Observação</th>`
      : `<th>Data e hora</th><th>Máquina</th><th>Linha</th><th>Modelo</th><th>Peça</th><th>Tipo</th><th>Técnico</th><th class="dir">Duração (min)</th><th class="dir">Custo</th>`;
    document.getElementById("tabela").innerHTML = `<thead><tr>${cab}</tr></thead><tbody>${vis.map(e => st.aba === "falhas"
      ? `<tr class="clicavel" data-id="${MB.esc(e.maquina)}"><td class="num">${MB.data(e.t, true)}</td><td><a href="#/maquina/${e.maquina}"><b>${e.maquina}</b></a></td><td>${e.linha}</td><td>${MB.nomeModelo(e.modelo)}</td><td>${MB.marcaPeca(e.peca)}</td>
         <td>${e.apos_corte ? '<span class="etiqueta falha">depois das 05:00 de hoje (verificação)</span>' : ""}</td></tr>`
      : `<tr class="clicavel" data-id="${MB.esc(e.maquina)}"><td class="num">${MB.data(e.t, true)}</td><td><a href="#/maquina/${e.maquina}"><b>${e.maquina}</b></a></td><td>${e.linha}</td><td>${MB.nomeModelo(e.modelo)}</td><td>${MB.marcaPeca(e.peca)}</td>
         <td>${e.corretiva ? '<span class="etiqueta falha">corretiva</span>' : '<span class="etiqueta cinza">preventiva</span>'}</td><td>${MB.esc(e.tecnico)}</td>
         <td class="dir num">${MB.num(e.duracao)}</td><td class="dir num">${MB.reais(e.custo)}</td></tr>`).join("") ||
      `<tr><td colspan="9" class="vazio">Nenhum registro com esses filtros.</td></tr>`}</tbody>`;
    document.getElementById("mais").innerHTML = lst.length > vis.length
      ? `<span class="nota">Mostrando ${MB.num(vis.length)} de ${MB.num(lst.length)} registros</span> <button class="botao" id="ver-mais">Mostrar mais</button>` : `<span class="nota">${MB.num(lst.length)} registros</span>`;
    document.querySelectorAll("#tabela tbody tr.clicavel").forEach(tr => tr.addEventListener("click", ev => {
      if (ev.target.closest("a")) return;
      location.hash = `#/maquina/${tr.dataset.id}`;
    }));
    const vm = document.getElementById("ver-mais");
    if (vm) vm.addEventListener("click", () => { st.limite += 500; desenhar(); });
  }

  const liga = (id, campo, ev = "change") => document.getElementById(id).addEventListener(ev, e => { st[campo] = e.target.value; st.limite = 200; desenhar(); });
  liga("f-busca", "busca", "input"); liga("f-peca", "peca"); liga("f-linha", "linha"); liga("f-modelo", "modelo");
  liga("f-tipo", "tipo"); liga("f-de", "de"); liga("f-ate", "ate");
  document.querySelectorAll("#aba button").forEach(b => b.addEventListener("click", () => { st.aba = b.dataset.a; st.limite = 200; desenhar(); }));
  document.getElementById("limpar").addEventListener("click", () => {
    MB.estado.filtroHist = { aba: st.aba, busca: "", peca: "", linha: "", modelo: "", tipo: "", de: "", ate: "", limite: 200 };
    MB.telaHistorico(el);
  });
  document.getElementById("exportar").addEventListener("click", () => {
    const lst = filtrados();
    MB.baixarCSV(`historico_${st.aba}_${r.hoje}.csv`, st.aba === "falhas"
      ? [["data_hora", "maquina", "linha", "modelo", "peca", "depois_do_corte"], ...lst.map(e => [e.t, e.maquina, e.linha, e.modelo, e.peca, e.apos_corte ? "sim" : "não"])]
      : [["data_hora", "maquina", "linha", "modelo", "peca", "tipo", "tecnico", "duracao_min", "custo_reais"],
         ...lst.map(e => [e.t, e.maquina, e.linha, e.modelo, e.peca, e.corretiva ? "corretiva" : "preventiva", e.tecnico, e.duracao, MB.csvNum(e.custo, 2)])]);
  });
  desenhar();
};
