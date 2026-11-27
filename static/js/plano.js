/* Tela 5: Plano de Manutenção — trocas do dia pela economia esperada, dentro da capacidade da equipe. */

// custos em uso: premissas do cliente (Configurações > Custos e capacidade). Sem custo de parada: a falha custa a
// troca corretiva, que já inclui o que se perde (produção fora de especificação, frete urgente, hora extra)
MB.custosEfetivos = function () {
  const out = { pecas: {} };
  MB.PECAS.forEach(p => {
    const c = MB.custosPeca(p);
    out.pecas[p] = { troca: c.preventiva, corretiva: c.corretiva, falha: c.corretiva, equilibrio: c.preventiva / c.corretiva, cliente: c.cliente };
  });
  return out;
};

MB.telaPlano = async function (el) {
  const r = await MB.resumo();
  const { PECAS, LETRA, pct } = MB;
  const C = MB.custosEfetivos();
  const capP = MB.capacidade();
  const st = MB.estado.plano = MB.estado.plano || { cap: capP.padrao };
  st.cap = Math.min(capP.maximo, Math.max(capP.minimo, st.cap));
  const durMin = (r.custos && r.custos.duracao_media_min) || null;
  const Rg = MB.rodadas(r);   // rodadas da grade pelo horário (visitas de agora, próxima rodada)
  let sim = null;   // simulacao.json: dias da janela prevista com falhas reais (verificação)
  try { sim = MB.prepararSimulacao(await MB.json("/api/dados/simulacao")); } catch (e) { /* resultados antigos, sem simulação */ }
  MB.cabecalho("Plano de Manutenção", `Trocas para a janela de ${MB.data(r.horizonte[0], true)} a ${MB.data(r.horizonte[1], true)}, pela economia esperada e dentro da capacidade da equipe`);

  el.innerHTML = `
  ${MB.semConferencia(r) ? `<p class="nota" role="status" style="margin:0">${MB.esc(MB.semConferencia(r))}</p>` : ""}
  <div class="cartao">
    <div class="filtros" style="gap:18px;align-items:flex-end">
      <div class="campo"><label for="cap">Capacidade da equipe hoje: <b id="v-cap"></b> intervenções ${MB.seloPremissa(MB.premissasDoCliente() ? MB.FONTE_CLIENTE : "editado")}</label>
        <div class="deslizante"><input type="range" id="cap" min="${capP.minimo}" max="${capP.maximo}" step="1"></div></div>
      <div class="acoes"><button class="botao" id="exportar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>Exportar plano (CSV)</button>
        <button class="botao" id="copiar-resumo" type="button" title="Copia o plano de hoje em texto, pronto para colar numa mensagem para a equipe"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>Copiar resumo do dia</button>
        <a class="botao" id="imprimir-os" href="#/ordens"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M7 9V3h10v6M7 18H5a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M7 14h10v7H7z"/></svg>Imprimir ordens de serviço</a></div>
    </div>
    <p class="nota" id="copiar-msg" role="status" aria-live="polite" style="margin:8px 0 0" hidden></p>
    <p class="nota" style="margin:10px 0 0">Regra: trocar quando <b>probabilidade × troca corretiva &gt; troca preventiva</b>, isto é, quando a probabilidade passa do limiar da peça
      (${PECAS.map(p => `${LETRA(p)} ${pct(MB.limiarTroca(p), 0)}`).join(" · ")}). As recomendações são ordenadas pela economia esperada e preenchem só as vagas do dia:
      capacidade − visitas de agora (rodada da grade de 15 dias das ${Rg.agora}; cada visita ocupa um técnico, troque ele peça ou não). Uma troca numa máquina que já tem visita nessa rodada é feita na própria visita e não ocupa vaga.</p>
  </div>
  <div class="cartao vagas-cartao" aria-labelledby="vagas-h">
    <div class="cartao-cab" style="margin-bottom:6px"><div><h2 id="vagas-h">Vagas do dia</h2>
      <p>Cada visita da grade ocupa um técnico, troque ele peça ou não. Troca numa máquina das visitas de agora (${Rg.agora}) é feita nessa visita.</p></div></div>
    <div id="vagas"></div>
  </div>
  <div class="grade g-4" id="kpis"></div>
  <div class="cartao">
    <div class="cartao-cab"><div><h2>Trocas recomendadas e fila</h2><p id="sub-tabela"></p></div></div>
    <div class="tabela-envoltorio"><table id="tabela" class="plano-trocas"></table></div>
  </div>
  <div class="cartao">
    <div class="cartao-cab"><div><h2>Quanto confiar no que o modelo pede</h2>
      <p>O que teria acontecido com a mesma regra deste plano e a capacidade escolhida acima, nos dias com falhas reais da janela prevista.</p></div></div>
    <div id="confianca"></div>
  </div>
  <div id="simulacao"></div>
  <div class="cartao">
    <div class="cartao-cab"><div><h2>Custos usados</h2><p>Editáveis em <a href="#/config">Configurações</a> › Custos e capacidade.</p></div></div>
    <div class="tabela-envoltorio"><table>
      <thead><tr><th>Peça</th><th class="dir">Troca preventiva</th><th class="dir">Troca corretiva (falha)</th><th class="dir">Limiar de troca</th><th>Fonte</th></tr></thead>
      <tbody>${PECAS.map(p => { const c = C.pecas[p]; return `<tr><td>${MB.marcaPeca(p)}</td>
        <td class="dir num">${MB.reais(c.troca)}</td><td class="dir num">${MB.reais(c.corretiva)}</td>
        <td class="dir num">${pct(c.equilibrio, 0)}</td><td>${MB.seloPremissa(c.cliente ? MB.FONTE_CLIENTE : "editado")}</td></tr>`; }).join("")}</tbody></table></div>
    <p class="nota" style="margin-top:8px">Limiar de troca = preventiva ÷ corretiva. Custos por troca = peça + mão de obra (técnico ${MB.reais(MB.tecnicoHora())}/h), informados pelo cliente.
      Não há custo de parada: a máquina opera degradada até a ronda das 06:00 e a troca preventiva entra na programação do dia. Uma peça que quebra pode levar outra junto: isso já está no custo corretivo.</p>
    <details class="tecnico"><summary>Detalhes técnicos</summary><p>Premissas em <code>interface/config/premissas.json</code>. A coluna <code>custo_troca_reais</code> da base é só a peça e não é usada.</p></details>
  </div>`;

  // x.aproveita: a máquina está nas visitas de agora (06:00 de hoje, resumo.grade_hoje), a troca é feita nela, sem vaga.
  // x.m.grade_hoje: a visita é só na próxima rodada (06:00 de amanhã, a que fecha a janela): hoje é intervenção extra.
  const quando = x => x.aproveita ? `<b>Aproveitar a visita de agora</b> (${Rg.agora}, não ocupa vaga)`
    : x.m.grade_hoje ? `<b>Intervenção extra</b> hoje (a máquina só está na próxima rodada, ${Rg.proxima})` : "<b>Intervenção extra</b> (fora da grade)";
  const quandoCSV = x => x.aproveita ? `aproveitar a visita de agora (${Rg.agora})` : x.m.grade_hoje ? `intervenção extra (só na próxima rodada, ${Rg.proxima})` : "intervenção extra";
  function desenhar() {
    const P = MB.planoHoje(r, st.cap);
    document.getElementById("cap").value = st.cap;
    document.getElementById("v-cap").textContent = st.cap;
    const acertos = P.recomendadas.filter(x => x.m.falha_real && x.m.falha_real[x.p]).length;
    const reaisHoje = r.maquinas.reduce((a, m) => a + (m.falha_real ? PECAS.filter(p => m.falha_real[p]).length : 0), 0);
    const horas = durMin ? P.trocas * durMin / 60 : null;
    document.getElementById("vagas").innerHTML = MB.htmlVagas(P);
    document.getElementById("kpis").innerHTML = `
      <div class="cartao kpi"><span class="rotulo">Trocas recomendadas</span><span class="valor num">${P.trocas}</span>
        <span class="detalhe">${P.candidatos.length} com economia positiva${P.aproveitadas ? ` · ${P.aproveitadas} nas visitas de agora` : ""}${P.fila.length ? ` · <b>${P.fila.length} na fila</b>` : ""}</span></div>
      <div class="cartao kpi"><span class="rotulo">Custo das trocas</span><span class="valor num">${MB.reais(P.custo)}</span>
        <span class="detalhe">preventivas ${horas != null ? `· ≈ ${MB.num(horas, 1)} h de técnico (já no custo)` : ""}</span></div>
      <div class="cartao kpi"><span class="rotulo">Falhas evitadas (esperadas)</span><span class="valor num">${MB.num(P.evitadas, 2)}</span>
        <span class="detalhe">soma das probabilidades das peças trocadas · ${MB.reais(P.evitado)} em corretivas</span></div>
      <div class="cartao kpi"><span class="rotulo">Economia esperada</span><span class="valor num ${P.economia >= 0 ? "valor-positivo" : "valor-negativo"}">${MB.reais(P.economia)}</span>
        <span class="detalhe">${MB.seloPremissa()}${P.fila.length ? ` · fila: ${MB.reais(P.perdida)} que se perdem` : ""}${r.tem_rotulo_hoje ? ` · verificação: ${acertos} de ${reaisHoje} falha${reaisHoje === 1 ? "" : "s"} ${reaisHoje === 1 ? "real" : "reais"} da janela no plano` : ""}</span></div>`;
    const lst = [...P.recomendadas, ...P.fila];
    document.getElementById("sub-tabela").textContent = lst.length
      ? `${P.trocas} recomendada${P.trocas === 1 ? "" : "s"}${P.fila.length ? ` e ${P.fila.length} na fila (sem vaga hoje)` : ""}, da maior para a menor economia esperada`
      : "Nenhuma peça com economia esperada positiva hoje.";
    document.getElementById("tabela").innerHTML = `<thead><tr><th>#</th><th>Situação</th><th>Máquina</th><th>Linha</th><th>Peça</th><th class="dir">Probabilidade</th><th class="dir">Limiar</th><th>Quando</th>
      <th class="dir">Troca preventiva</th><th class="dir">Corretiva esperada</th><th class="dir">Economia esperada</th></tr></thead>
      <tbody>${lst.map((x, i) => { const naFila = P.situacao(x.m, x.p) === "fila"; return `<tr class="clicavel${naFila ? " abaixo" : ""}" onclick="location.hash='#/maquina/${x.m.id}'">
        <td class="num">${i + 1}</td><td>${naFila ? '<span class="etiqueta cinza" title="Economia positiva, mas sem vaga na capacidade de hoje">na fila</span>' : '<span class="etiqueta">trocar hoje</span>'}</td>
        <td><a href="#/maquina/${x.m.id}"><b>${x.m.id}</b></a>${x.m.falha_real && x.m.falha_real[x.p] ? ' <span class="etiqueta falha" title="Falhou depois das 05:00 (verificação)">falhou</span>' : ""}</td>
        <td>${x.m.linha}</td><td>${MB.marcaPeca(x.p)}</td><td class="dir num"><b>${pct(x.v)}</b></td><td class="dir num">${pct(MB.limiarTroca(x.p), 0)}</td>
        <td class="quando">${quando(x)}</td><td class="dir num">${MB.reais(x.troca)}</td><td class="dir num">${MB.reais(x.evitado)}</td>
        <td class="dir num ${naFila ? "" : "valor-positivo"}">${MB.reais(x.saldo)}${naFila ? ' <span class="nota">perdida</span>' : ""}</td></tr>
        <tr class="porque-linha${naFila ? " abaixo" : ""}"><td></td><td colspan="10">${MB.htmlPorque(x.m, x.p, { compacto: true })}</td></tr>`; }).join("")
        || `<tr><td colspan="11" class="vazio">Nenhuma troca compensa hoje: nenhuma probabilidade passa do limiar da peça.</td></tr>`}</tbody>`;
    document.getElementById("confianca").innerHTML = MB.htmlConfianca(sim, r.modelo || {}, { cap: st.cap });
    simulacao();
  }

  // ---------------- simulação no período avaliado
  const meta = r.modelo || {};
  const per = sim && sim.disponivel ? `${MB.data(sim.dias[0])} a ${MB.data(sim.dias[sim.dias.length - 1])}` : "";
  // ressalvas que sustentam a economia simulada: ficam visíveis junto dos números (MB.ressalvaSimulacao, decisao.js)
  const ressalvaSimulacao = () => MB.ressalvaSimulacao(sim, meta);
  const corAtual = MB.css("--texto-3"), corModelo = MB.css("--acento");
  function esqueletoSimulacao() {
    const alvo = document.getElementById("simulacao");
    if (!sim || !sim.disponivel) {
      alvo.innerHTML = `<div class="cartao"><div class="cartao-cab"><div><h2>Simulação no período avaliado</h2>
        <p>${MB.esc((sim && sim.motivo) || "Rode o modelo de novo em Configurações para gerar a simulação.")}</p></div></div></div>`;
      return false;
    }
    alvo.innerHTML = `
    <div class="cartao">
      <div class="cartao-cab"><div><h2>Simulação no período avaliado: ${per}</h2>
        <p>O que teria custado cada política com as falhas reais do período${meta.observacao_teste ? " (o período avaliado do modelo unificado)" : ""}, com a capacidade escolhida acima.</p></div>
        <div class="acoes">${MB.seloPremissa(MB.premissasDoCliente() ? MB.FONTE_CLIENTE : "editado")}
          <a class="botao" href="#/replay">Ver dia a dia (replay)</a></div></div>
      <div class="grade g-4" id="sim-kpis"></div>
      <p class="aviso alerta" id="sim-ressalva" style="margin-top:12px">${ressalvaSimulacao()}</p>
      <div class="grade g-7-5" style="margin-top:16px;align-items:start">
        <div><h3 class="subtitulo">Por peça</h3>
          <div class="tabela-envoltorio"><table class="compacta" id="sim-pecas"></table></div></div>
        <div><h3 class="subtitulo">Custo acumulado no período</h3>
          <p class="nota">Trocas da grade + trocas recomendadas + corretivas das falhas não evitadas.</p>
          <div class="grafico"><canvas id="sim-acumulado"></canvas></div></div>
      </div>
      <details class="tecnico"><summary>Como a simulação conta</summary>
        <p><b>Política atual:</b> só a grade de 15 dias (as trocas preventivas reais de cada dia); toda falha real custa a troca corretiva da peça.
          <b>Política com o modelo:</b> a grade mais as trocas recomendadas de cada dia, pela mesma regra do plano de hoje: economia esperada &gt; 0, ordenadas pela economia,
          até as vagas do dia (capacidade − visitas da rodada da grade às 06:00 daquele dia, o mesmo calendário inferido do plano de hoje; cada visita ocupa um técnico,
          troque ele peça ou não). Uma troca numa máquina dessa rodada aproveita a visita e não ocupa vaga. A falha do dia D (das 06:00 de D às 06:00 de D+1) conta como evitada se a peça foi trocada naquela máquina em D:
          a previsão das 05:00 de D cobre a falha das 06:00 de D+1. Falha evitada custa só a preventiva, que já foi paga; falha não evitada custa a corretiva.
          As trocas da grade custam a preventiva nas duas políticas. O modelo não treinou com essas falhas, mas os pesos da mistura do modelo foram escolhidos olhando este período (ver Peças › Detalhes técnicos).
          A regra de "falha evitada" é uma suposição: se a peça já estava falhando na véspera, a troca pode custar mais que uma preventiva.</p>
        <p>Limitações: a simulação não refaz a previsão depois de uma troca recomendada (a peça nova continuaria com a probabilidade prevista), não conta a falha
          de outra peça que a quebra leva junto (o cliente diz que isso já está no custo corretivo) e usa custos médios aproximados do cliente.</p></details>
    </div>`;
    return true;
  }
  const temSim = esqueletoSimulacao();
  function simulacao() {
    if (!temSim) return;
    const R = MB.simular(sim, { cap: st.cap });
    document.getElementById("sim-kpis").innerHTML = `
      <div class="cartao kpi"><span class="rotulo">Política atual (só a grade)</span><span class="valor num">${MB.reais(R.atual)}</span>
        <span class="detalhe">${R.grade} trocas da grade + ${R.falhas} falhas a custo corretivo</span></div>
      <div class="cartao kpi"><span class="rotulo">Política com o modelo</span><span class="valor num">${MB.reais(R.modelo)}</span>
        <span class="detalhe">+ ${R.extras} trocas recomendadas (capacidade ${R.cap} − visitas da grade)${R.aproveitadas ? ` · ${R.aproveitadas} na visita das 06:00` : ""}${R.fila ? ` · ${R.fila} ficaram na fila` : ""}</span></div>
      <div class="cartao kpi"><span class="rotulo">Economia no período</span><span class="valor num ${R.economia >= 0 ? "valor-positivo" : "valor-negativo"}">${MB.reais(R.economia)}</span>
        <span class="detalhe">${pct(R.economia / R.atual, 1)} do custo da política atual</span></div>
      <div class="cartao kpi"><span class="rotulo">Falhas evitadas</span><span class="valor num">${R.evitadas} <small>de ${R.falhas}</small></span>
        <span class="detalhe">${pct(R.evitadas / R.falhas, 0)} das falhas reais do período</span></div>`;
    document.getElementById("sim-pecas").innerHTML = `<thead><tr><th>Peça</th><th class="dir">Atual</th><th class="dir">Com o modelo</th><th class="dir">Economia</th><th class="dir">Evitadas</th><th class="dir">Trocas extras</th></tr></thead>
      <tbody>${PECAS.map(p => { const x = R.porPeca[p]; return `<tr><td>${MB.marcaPeca(p)}</td><td class="dir num">${MB.reais(x.atual)}</td><td class="dir num">${MB.reais(x.modelo)}</td>
        <td class="dir num ${x.economia >= 0 ? "valor-positivo" : "valor-negativo"}"><b>${MB.reais(x.economia)}</b></td><td class="dir num">${x.evitadas} de ${x.falhas}</td><td class="dir num">${x.extras}</td></tr>`; }).join("")}
        <tr><td><b>Total</b></td><td class="dir num"><b>${MB.reais(R.atual)}</b></td><td class="dir num"><b>${MB.reais(R.modelo)}</b></td>
        <td class="dir num valor-positivo"><b>${MB.reais(R.economia)}</b></td><td class="dir num"><b>${R.evitadas} de ${R.falhas}</b></td><td class="dir num"><b>${R.extras}</b></td></tr></tbody>`;
    const canvas = document.getElementById("sim-acumulado");
    const anterior = window.Chart && Chart.getChart(canvas);
    if (anterior) { anterior.destroy(); MB.estado.graficos = MB.estado.graficos.filter(g => g !== anterior); }
    MB.grafico(canvas, {
      type: "line",
      data: { labels: R.serie.dias.map(MB.dataCurta), datasets: [
        { label: "Política atual (só a grade)", data: R.serie.atual, borderColor: corAtual, backgroundColor: corAtual, borderWidth: 2, pointRadius: 0 },
        { label: "Política com o modelo", data: R.serie.modelo, borderColor: corModelo, backgroundColor: corModelo, borderWidth: 3, pointRadius: 0 },
      ] },
      options: {
        interaction: { mode: "index", intersect: false },
        scales: { x: { grid: { display: false }, ticks: { maxTicksLimit: 7, maxRotation: 0 } },
                  y: { beginAtZero: true, ticks: { callback: v => `R$ ${MB.num(v / 1e6, 1)} mi` } } },
        plugins: { legend: { display: true, position: "bottom", labels: { boxWidth: 22, boxHeight: 2 } },
                   tooltip: { callbacks: { label: c => ` ${c.dataset.label}: ${MB.reais(c.raw)}`,
                                           afterBody: its => `Diferença: ${MB.reais(its[0].chart.data.datasets[0].data[its[0].dataIndex] - its[0].chart.data.datasets[1].data[its[0].dataIndex])}` } } },
      },
    });
  }

  document.getElementById("cap").addEventListener("input", e => { st.cap = Number(e.target.value); desenhar(); });
  // as ordens de serviço usam a capacidade escolhida aqui
  const linkOS = document.getElementById("imprimir-os");
  const atualizarOS = () => { linkOS.href = `#/ordens/${st.cap}`; };
  atualizarOS();
  document.getElementById("cap").addEventListener("input", atualizarOS);
  // resumo do dia em texto, para colar numa mensagem para a equipe. Os mesmos números da tela (MB.planoHoje com a
  // capacidade escolhida); nada é recalculado de outro jeito
  function textoResumo() {
    const P = MB.planoHoje(r, st.cap), s = n => (n === 1 ? "" : "s");
    const linhaTroca = (x, i) => `${i + 1}. ${x.m.id} · linha ${x.m.linha} · ${MB.rotuloPeca(x.p)} · chance de falha ${pct(x.v)} · ${quandoCSV(x)} · economia esperada ${MB.reais(x.saldo)}`;
    const separar = PECAS.map(p => [p, P.recomendadas.filter(x => x.p === p).length]).filter(([, n]) => n)
      .map(([p, n]) => `${n} ${MB.nomePeca(p)}`).join(", ");
    const L = [`MaBiYama · Plano de manutenção de ${MB.data(r.hoje)}`,
      `Previsão das 05:00, vale até ${MB.data(r.horizonte[1], true)}.`, ""];
    if (P.trocas) {
      L.push(`Trocar hoje (${P.trocas} troca${s(P.trocas)}; ${P.usadas} de ${P.vagas} vaga${s(P.vagas)} = capacidade ${P.cap} − ${P.visitas} visita${s(P.visitas)} de agora, ${Rg.agora}):`);
      P.recomendadas.forEach((x, i) => L.push(linhaTroca(x, i)));
      L.push("", `Separar no almoxarifado: ${separar}.`);
    } else L.push("Nenhuma troca recomendada hoje: nenhuma peça passa do limiar dentro das vagas do dia.");
    if (P.fila.length) {
      L.push("", `Na fila, sem vaga hoje (${P.fila.length}):`);
      P.fila.forEach((x, i) => L.push(linhaTroca(x, i)));
    }
    L.push("", `Custo das trocas ${MB.reais(P.custo)} · economia esperada ${MB.reais(P.economia)} (custos ${MB.premissasDoCliente() ? "aproximados do cliente" : "editados em Configurações"}).`);
    return L.join("\n");
  }
  async function copiar(texto) {
    try { await navigator.clipboard.writeText(texto); return true; } catch (e) { /* sem permissão: tenta o modo antigo */ }
    const ta = document.createElement("textarea");
    ta.value = texto; ta.setAttribute("readonly", ""); ta.className = "visualmente-oculto";
    document.body.appendChild(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    ta.remove();
    return ok;
  }
  let apagarMsg = 0;
  document.getElementById("copiar-resumo").addEventListener("click", async () => {
    const msg = document.getElementById("copiar-msg"), texto = textoResumo();
    const ok = await copiar(texto);
    msg.hidden = false;
    msg.innerHTML = ok ? `<span class="mensagem-ok">Resumo copiado.</span> Cole na mensagem para a equipe.`
      : `<span class="mensagem-erro">O navegador não deixou copiar.</span> Selecione o texto abaixo e copie:<br><textarea readonly rows="8" style="width:100%;margin-top:6px;font:inherit">${MB.esc(texto)}</textarea>`;
    clearTimeout(apagarMsg);
    if (ok) apagarMsg = setTimeout(() => { msg.hidden = true; msg.innerHTML = ""; }, 4000);
  });
  MB.aoSair(() => clearTimeout(apagarMsg));
  document.getElementById("exportar").addEventListener("click", () => {
    const P = MB.planoHoje(r, st.cap);
    MB.baixarCSV(`plano_manutencao_${r.hoje}.csv`, [
      ["prioridade", "situacao", "maquina", "linha", "modelo", "peca", "nome_peca", "probabilidade", "limiar_troca", "quando", "dias_desde_troca",
       "troca_preventiva", "corretiva_esperada", "economia_esperada", "capacidade", "vagas", "custos", "data_referencia", "dados_ate"],
      ...[...P.recomendadas, ...P.fila].map((x, i) => [i + 1, P.situacao(x.m, x.p) === "fila" ? "na fila" : "trocar hoje", x.m.id, x.m.linha, x.m.modelo, x.p, MB.nomePeca(x.p),
        MB.csvNum(x.v, 6), MB.csvNum(MB.limiarTroca(x.p), 4), quandoCSV(x),
        MB.csvNum(x.m.dias_manut[x.p], 1), MB.csvNum(x.troca, 2), MB.csvNum(x.evitado, 2), MB.csvNum(x.saldo, 2), P.cap, P.vagas,
        MB.premissasDoCliente() ? "aproximação do cliente" : "editados na interface", r.hoje, r.corte]),
    ]);
  });
  desenhar();
};
