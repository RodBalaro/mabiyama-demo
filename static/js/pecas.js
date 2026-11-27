/* Tela 4: Peças (pedido do supervisor): uma seção por peça A–D, em abas (padrão WAI-ARIA tabs).
   A aba escolhida vai na URL (#/pecas/B; #pecas/B também abre) e a A abre por padrão.
   Em cima das abas, "Peça em foco": a bomba 3D genérica com a peça da aba saindo da bomba (vista explodida,
   MB.montarBombaPecas em js/bomba3d.js). Clicar na peça no 3D troca a aba; "Montar" devolve a bomba ao normal. */
MB.telaPecas = async function (el, arg) {
  const [r, pc] = await Promise.all([MB.resumo(), MB.pecas()]);
  const { PECAS, LETRA, pct } = MB;
  const L = MB.lim();
  const meta = r.modelo;
  const plano = MB.planoHoje(r);
  const diasTeste = meta.teste ? (new Date(meta.teste[1]) - new Date(meta.teste[0])) / 864e5 + 1 : null;
  // modelo unificado: avaliado no período mostrado (última data da validação do notebook), com calibração à parte
  const noPeriodo = !!meta.observacao_teste;
  const rot = noPeriodo ? "no período" : "no teste";
  MB.cabecalho("Peças", `Risco da frota, máquinas críticas, sensores antes das falhas, histórico de falhas e desempenho do modelo em cada peça`);

  const pedida = String(arg || "").toUpperCase();   // letra da URL: A, B, C ou D
  let ativa = PECAS.find(p => LETRA(p) === pedida) || PECAS[0];

  el.innerHTML = `
  <div class="filtros">
    <span class="nota">${noPeriodo ? "Período avaliado" : "Teste do modelo"}: ${MB.data(meta.teste[0])} a ${MB.data(meta.teste[1])} · modelo ${MB.esc(meta.versao || "–")} · MAP ${MB.num(meta.map_teste, 3)}
      (MAP: acerto médio do modelo nas 4 peças, de 0 a 1)</span></div>
  <details class="tecnico" style="margin-top:-8px"><summary>Detalhes técnicos</summary>
    <p>${noPeriodo ? `${MB.esc(meta.observacao_teste)} A probabilidade é a nota do modelo calibrada por uma regressão logística (Platt) ajustada nas datas ${(meta.datas_calibracao || []).map(d => MB.data(d)).join(", ")}, só com dias até ${MB.data(meta.validacao[1])}; a calibração não muda a ordem, então a AP é a da nota.`
      : "O período de teste foi avaliado uma única vez, como no notebook 02."} AP = <i>average precision</i>; MAP = média das APs das 4 peças.</p></details>
  <section class="cartao pecas-foco" aria-labelledby="pecas-foco-h">
    <div class="cartao-cab"><div><h2 id="pecas-foco-h">Peça em foco</h2>
      <p>A peça escolhida nas abas sai da bomba; o resto fica transparente para mostrar de onde ela saiu. Clique numa peça na bomba para trocar; arraste para girar.</p></div></div>
    <div class="visor-bomba">
      <div class="visor visor-pecas" id="visor-pecas"><div class="esqueleto-3d" aria-hidden="true"><span>Montando a bomba em 3D…</span></div></div>
      <aside class="painel-peca" id="painel-foco" aria-live="polite"></aside>
    </div>
    <p class="nota nota-3d">Ilustração de uma bomba centrífuga genérica. A posição das peças é indicativa.</p>
  </section>
  <div class="pecas-abas">
    <div class="abas" role="tablist" aria-label="Peça">${PECAS.map(p => `<button type="button" role="tab" id="aba-${p}" aria-controls="secao-${p}"
      aria-selected="${p === ativa}" tabindex="${p === ativa ? 0 : -1}" style="--cor-aba:${MB.corPeca(p)}">${MB.marcaPeca(p)}</button>`).join("")}</div>
    ${PECAS.map(p => secao(p)).join("")}
  </div>`;

  // ---------------- abas: clique, setas (com volta), Home/End; ativação automática ao mover o foco
  const abas = [...el.querySelectorAll('[role="tab"]')];
  const feitos = new Set();   // gráficos criados só quando a aba abre: canvas oculto mede 0 × 0
  let bomba = null, aberta = true;
  const painelFoco = el.querySelector("#painel-foco");
  function pintarFoco(p) {
    const prov = MB.estado.nomes[p] && MB.estado.nomes[p].provisorio;
    painelFoco.style.setProperty("--cor", MB.corPeca(p));
    painelFoco.innerHTML = `<div class="painel-cab"><h3>${MB.marcaPeca(p)}</h3>${prov ? '<span class="etiqueta cinza" title="O cliente disse que A e D são do conjunto de acionamento; qual é rolamento e qual é acoplamento é escolha da equipe">nome provisório</span>' : ""}</div>
      <p class="nota">${MB.esc(MB.LOCAL_PECA[p].funcao[0].toUpperCase() + MB.LOCAL_PECA[p].funcao.slice(1))}. Fica ${MB.esc(MB.LOCAL_PECA[p].lugar)}.</p>
      <dl class="painel-lista"><div><dt>Conjunto</dt><dd>${MB.esc(MB.conjuntoPeca(p))}</dd></div></dl>
      ${bomba ? `<button type="button" class="botao" id="pecas-montar" aria-pressed="${!aberta}">${aberta ? "Montar" : "Abrir a peça"}</button>` : ""}`;
    const bt = painelFoco.querySelector("#pecas-montar");
    if (bt) bt.addEventListener("click", () => { aberta = bomba.abrir(!aberta); pintarFoco(ativa); painelFoco.querySelector("#pecas-montar").focus(); });
  }
  function mostrar(p, foco = false) {
    ativa = p;
    if (bomba) { if (!aberta) aberta = bomba.abrir(true); bomba.focar(p); }
    pintarFoco(p);
    abas.forEach(b => {
      const sel = b.id === `aba-${p}`;
      b.setAttribute("aria-selected", String(sel));
      b.tabIndex = sel ? 0 : -1;
      document.getElementById(b.getAttribute("aria-controls")).hidden = !sel;
      if (sel && foco) b.focus();
    });
    if (!feitos.has(p)) { feitos.add(p); graficos(p); }
    const hash = `#/pecas/${LETRA(p)}`;
    if (location.hash !== hash) history.replaceState(null, "", hash);   // sem hashchange: não redesenha a tela
  }
  abas.forEach((b, i) => {
    b.addEventListener("click", () => mostrar(PECAS[i]));
    b.addEventListener("keydown", ev => {
      const j = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: abas.length - 1 }[ev.key];
      if (j === undefined) return;
      ev.preventDefault();
      mostrar(PECAS[(j + abas.length) % abas.length], true);
    });
  });

  function secao(p) {
    const d = pc[p];
    const ps = r.maquinas.map(m => ({ m, v: m.p[p] || 0 })).sort((a, b) => b.v - a.v);
    const esperadas = ps.reduce((a, x) => a + x.v, 0);
    const n = { alto: 0, medio: 0, baixo: 0 };
    ps.forEach(x => n[MB.nivel(x.v)]++);
    const taxaBase = d.falhas_teste != null && diasTeste ? d.falhas_teste / (r.maquinas.length * diasTeste) : null;
    const totalHist = d.falhas_por_mes.n.reduce((a, b) => a + b, 0);
    const modelos = Object.entries(d.falhas_por_modelo).sort((a, b) => b[1] - a[1]);
    const largura = k => (100 * n[k] / ps.length).toFixed(2);
    return `
    <section class="cartao" id="secao-${p}" role="tabpanel" aria-labelledby="aba-${p}" tabindex="0"${p === ativa ? "" : " hidden"} style="border-top:3px solid ${MB.corPeca(p)}">
      <div class="cartao-cab"><div><h2 style="font-size:17px">${MB.marcaPeca(p)}</h2>
        <p>${MB.esc(MB.conjuntoPeca(p))}${MB.estado.nomes[p].provisorio ? ' <span class="etiqueta cinza" title="O cliente disse que A e D são do conjunto de acionamento; qual é rolamento e qual é acoplamento é escolha da equipe">nome provisório</span>' : ""}</p></div></div>
      <div class="grade g-5" style="gap:12px">
        <div class="kpi bloco"><span class="rotulo">Desempenho ${rot} (AP)<span class="explica">quanto o modelo acerta ao apontar as falhas, de 0 a 1</span></span>
          <span class="valor num">${MB.num(d.ap_teste, 3)}</span>
          <span class="detalhe">${d.falhas_teste} falhas ${rot}${taxaBase ? ` · ao acaso, AP ≈ ${pct(taxaBase, 2)} (taxa de falha)` : ""} · ${noPeriodo ? "datas de calibração" : "validação"}: ${MB.num(d.ap_validacao, 3)}</span></div>
        <div class="kpi bloco"><span class="rotulo">Limiar de troca</span>
          <span class="valor num">${pct(MB.limiarTroca(p), 0)}</span>
          <span class="detalhe">preventiva ${MB.reais(MB.custosPeca(p).preventiva)} ÷ corretiva ${MB.reais(MB.custosPeca(p).corretiva)} ${MB.seloPremissa(MB.custosPeca(p).cliente ? MB.FONTE_CLIENTE : "editado")}
            · hoje: ${plano.recomendadas.filter(x => x.p === p).length} troca(s) recomendada(s)${plano.fila.filter(x => x.p === p).length ? `, ${plano.fila.filter(x => x.p === p).length} na fila` : ""}</span></div>
        <div class="kpi bloco"><span class="rotulo">Risco da frota hoje</span>
          <span class="valor num">${MB.num(esperadas, 2)} <small>falhas esperadas</small></span>
          <div style="display:flex;height:8px;border-radius:4px;overflow:hidden;gap:2px;margin-top:4px" title="Máquinas por nível">
            <i style="width:${largura("baixo")}%;background:var(--ok)"></i><i style="width:${largura("medio")}%;background:var(--atencao)"></i><i style="width:${largura("alto")}%;background:var(--critico)"></i></div>
          <span class="detalhe">${n.alto} alto · ${n.medio} médio · ${n.baixo} baixo (soma das probabilidades das ${ps.length} máquinas)</span></div>
        <div class="kpi bloco"><span class="rotulo">Falhas registradas</span>
          <span class="valor num">${totalHist}</span>
          <span class="detalhe">${MB.data(d.falhas_por_mes.meses[0] + "-01").slice(3)} a ${MB.data(d.falhas_por_mes.meses[d.falhas_por_mes.meses.length - 1] + "-01").slice(3)} · ${d.falhas_janela ?? "–"} desde ${MB.data(r.janela_prevista[0])}</span></div>
        <div class="kpi bloco"><span class="rotulo">Falhas por modelo de máquina</span>
          <span class="detalhe" style="font-size:12.5px;color:var(--texto-2)">${modelos.map(([k, v]) => `${MB.nomeModelo(k)}: <b>${v}</b>`).join(" · ")}</span>
          <span class="detalhe">Contagem bruta: depende também de quantas máquinas há de cada modelo.</span></div>
      </div>
      <div class="grade g-3" style="margin-top:16px">
        <div>
          <h3 class="subtitulo">Máquinas mais críticas hoje</h3>
          <div class="tabela-envoltorio"><table class="compacta">
            <thead><tr><th>Máquina</th><th class="dir">Risco</th><th>Nível</th><th title="Na próxima rodada da grade: ${MB.rodadas().proxima}">Grade</th><th class="dir" title="Dias desde a última troca da peça">Dias s/ troca</th></tr></thead>
            <tbody>${ps.slice(0, 8).map(x => `<tr class="clicavel" onclick="location.hash='#/maquina/${x.m.id}'">
              <td><a href="#/maquina/${x.m.id}"><b>${x.m.id}</b></a> <span class="nota">${x.m.linha}</span>${x.m.falha_real && x.m.falha_real[p] ? ' <span class="etiqueta falha" title="Falhou depois das 05:00 (verificação)">falhou</span>' : ""}</td>
              <td class="dir num"><b>${pct(x.v)}</b></td><td>${MB.seloNivel(x.v)}</td>
              <td>${x.m.grade_hoje ? '<span class="etiqueta">sim</span>' : '<span class="nota">não</span>'}</td>
              <td class="dir num">${MB.num(x.m.dias_manut[p], 0)}</td></tr>`).join("")}</tbody></table></div>
        </div>
        <div>
          <h3 class="subtitulo">Os 4 sensores da máquina antes das falhas desta peça <span class="nota">(não indica qual sensor monitora a peça)</span></h3>
          <p class="nota">Desvio de cada sensor em relação ao normal da própria máquina (z), média das ${d.assinatura.falhas_usadas} falhas passadas.
            Não existe mapa documentado de qual sensor monitora qual peça: o gráfico só mostra o que os dados registraram.</p>
          <div class="grafico baixo"><canvas id="ass-${p}"></canvas></div>
        </div>
        <div>
          <h3 class="subtitulo">Histórico de falhas por mês</h3>
          <p class="nota">Falhas registradas até as 05:00 de hoje</p>
          <div class="grafico baixo"><canvas id="hist-${p}"></canvas></div>
        </div>
      </div>
    </section>`;
  }

  mostrar(ativa);

  // bomba 3D, montada sem segurar a entrada da tela (sem WebGL: aviso no lugar da cena)
  const visorPecas = el.querySelector("#visor-pecas");
  const sem3d = () => { if (visorPecas.isConnected) visorPecas.innerHTML = '<div class="esqueleto-3d"><span>Vista 3D indisponível neste navegador.</span></div>'; };
  MB.montarBombaPecas(visorPecas, { inicial: ativa, aoEscolher: p => mostrar(p) })
    .then(c => { if (!c) { sem3d(); return; } bomba = c; bomba.focar(ativa); pintarFoco(ativa); })
    .catch(e => { console.warn("Vista 3D da bomba indisponível:", e.message); sem3d(); });

  function graficos(p) {
    const d = pc[p];
    // os 4 sensores antes das falhas da peça: mesma cor e mesma espessura, só o tracejado muda, para nenhum parecer
    // "o sensor da peça" (não existe mapa de qual sensor monitora qual peça)
    const sens = d.assinatura.sensores;                       // 73 pontos por sensor: -72h..0h antes da falha
    const tracos = { sensor_a: [], sensor_b: [6, 3], sensor_c: [2, 3], sensor_d: [10, 3, 2, 3] };
    const neutra = MB.css("--texto-2");
    const cores = { sensor_a: neutra, sensor_b: neutra, sensor_c: neutra, sensor_d: neutra };
    MB.grafico(document.getElementById(`ass-${p}`), {
      type: "line",
      data: {
        datasets: Object.entries(sens).map(([sn, v]) => ({
          label: MB.nomeSensor(sn), data: v.map((y, i) => ({ x: i - 72, y })), borderColor: cores[sn], backgroundColor: cores[sn],
          borderDash: tracos[sn], borderWidth: 2, pointRadius: 0, spanGaps: true,
        })),
      },
      options: {
        interaction: { mode: "nearest", axis: "x", intersect: false },
        scales: { x: { type: "linear", min: -72, max: 0, ticks: { stepSize: 24, callback: v => v === 0 ? "falha" : `${v}h` }, grid: { display: false } },
                  y: { suggestedMin: -1.5, suggestedMax: 2.5, title: { display: true, text: "z da máquina" } } },
        plugins: { legend: { display: true, position: "bottom", labels: { boxWidth: 22, boxHeight: 2 } },
                   tooltip: { callbacks: { title: its => `${its[0].parsed.x}h`, label: c => ` ${c.dataset.label}: ${MB.num(c.parsed.y, 2)}` } } },
      },
      plugins: [MB.linhaLimiar(0, "normal", "normal da máquina (z = 0)")],
    });
    // histórico mensal
    const meses = d.falhas_por_mes.meses;
    MB.grafico(document.getElementById(`hist-${p}`), {
      type: "bar",
      data: { labels: meses.map(m => { const [a, mm] = m.split("-"); return `${mm}/${a.slice(2)}`; }),
              datasets: [{ data: d.falhas_por_mes.n, backgroundColor: MB.corPeca(p), borderRadius: 3, borderSkipped: "bottom", maxBarThickness: 22 }] },
      options: {
        scales: { x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 8 } }, y: { beginAtZero: true, ticks: { precision: 0 } } },
        plugins: { tooltip: { callbacks: { label: c => ` ${c.raw} falha${c.raw === 1 ? "" : "s"}` } } },
      },
    });
  }
};
