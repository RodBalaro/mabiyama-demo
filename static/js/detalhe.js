/* Tela 3: Detalhe da máquina. */
MB.telaMaquina = async function (el, id, secao) {
  const r = await MB.resumo();
  const { PECAS, LETRA, pct } = MB;
  const m = r.maquinas.find(x => x.id === id);
  if (!m) { el.innerHTML = `<div class="aviso erro">Máquina ${MB.esc(id)} não encontrada. <a href="#/maquinas">Voltar</a></div>`; return; }
  const d = await MB.maquina(id);
  MB.cabecalho(`Máquina ${m.id}`, `<a href="#/maquinas">← Máquinas</a> · ${MB.nomeModelo(m.modelo)} · linha ${m.linha} · planta ${MB.esc(m.planta)} · ${MB.num(m.idade)} anos · capacidade ${MB.num(m.capacidade)} peças/h`);

  const SEVERIDADE = { baixa: "baixa", media: "média", alta: "alta", critica: "crítica" };
  const verif = m.falha_real && PECAS.some(p => m.falha_real[p]);
  // recomendação: a regra do Plano (economia esperada = probabilidade × corretiva − preventiva > 0, dentro das vagas)
  const P = MB.planoHoje(r);
  const minhas = PECAS.map(p => ({ p, v: m.p[p] || 0, sit: P.situacao(m, p), saldo: MB.economiaTroca(p, m.p[p] || 0) }));
  const rec = minhas.filter(x => x.sit === "recomendada").sort((a, b) => b.saldo - a.saldo);
  const fila = minhas.filter(x => x.sit === "fila").sort((a, b) => b.saldo - a.saldo);
  const pc = (rec[0] || fila[0] || { p: MB.pecaMax(m) }).p, vp = m.p[pc] || 0, cp = MB.custosPeca(pc);
  const eco = MB.economiaTroca(pc, vp);
  const trocar = rec.length > 0, naFila = !trocar && fila.length > 0;
  const outras = [...rec, ...fila].filter(x => x.p !== pc);
  const corRec = !trocar && !naFila ? "var(--ok)" : MB.nivel(vp) === "alto" ? "var(--critico)" : "var(--atencao)";
  const fundoRec = !trocar && !naFila ? "var(--ok-fundo)" : MB.nivel(vp) === "alto" ? "var(--critico-fundo)" : "var(--atencao-fundo)";
  const recomendacao = `
  <div class="cartao recomendacao" style="--cor:${corRec};--fundo-icone:${fundoRec}">
    <div class="icone">${trocar || naFila
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 6 9 17l-5-5"/></svg>'}</div>
    <div style="flex:1;min-width:0">
      <h2>${trocar ? `Recomendação: trocar ${MB.rotuloPeca(pc)} hoje.` : naFila ? `${MB.rotuloPeca(pc)}: a troca compensa, mas está na fila.` : "Recomendação: nenhuma troca hoje."}</h2>
      <div style="color:var(--texto-2)">${trocar
        ? `Probabilidade de falha ${pct(vp)}, acima do limiar da peça (${pct(MB.limiarTroca(pc), 0)}). ${P.aproveita(m, pc) ? `A máquina está nas visitas de agora (${MB.rodadas(r).agora}): aproveitar essa visita, sem ocupar vaga extra.` : m.grade_hoje ? `A máquina só está na próxima rodada da grade (${MB.rodadas(r).proxima}): a troca hoje é uma intervenção extra.` : "A máquina não tem visita programada: é uma intervenção extra."}`
        : naFila ? `Probabilidade de falha ${pct(vp)}, acima do limiar da peça (${pct(MB.limiarTroca(pc), 0)}), mas as ${P.vagas} vagas de hoje já estão com trocas de economia maior. Economia que se perde: ${MB.reais(eco)}.`
        : `Maior risco: ${MB.rotuloPeca(pc)}, ${pct(vp)}, abaixo do limiar da peça (${pct(MB.limiarTroca(pc), 0)}): trocar hoje custaria mais do que a corretiva esperada.`}
        ${outras.length ? `<br>Também com economia positiva: ${outras.map(x => `${MB.rotuloPeca(x.p)} (${pct(x.v)}${x.sit === "fila" ? ", na fila" : ""})`).join(", ")}.` : ""}</div>
      <div class="custos">
        <span>Troca preventiva<b class="num">${MB.reais(cp.preventiva)}</b></span>
        <span>Corretiva esperada<b class="num">${MB.reais(vp * cp.corretiva)}</b></span>
        <span>Economia esperada<b class="num ${eco >= 0 ? "valor-positivo" : "valor-negativo"}">${MB.reais(eco)}</b></span>
        <span class="nota" style="align-self:flex-end">${MB.seloPremissa()} corretiva esperada = probabilidade × ${MB.reais(cp.corretiva)}</span>
      </div>
    </div>
  </div>`;
  // "Por que esta máquina?": os motivos que mais pesaram no risco da peça em destaque (decisao.js, MB.htmlPorque)
  const porque = `<div class="cartao porque-cartao">${MB.htmlPorque(m, pc)}</div>`;
  el.innerHTML = recomendacao + porque + `
  ${verif ? `<div class="aviso alerta"><b>Verificação:</b> esta máquina teve falha registrada na janela de hoje
     (${PECAS.filter(p => m.falha_real[p]).map(p => MB.rotuloPeca(p)).join(", ")}). A falha aconteceu depois das 05:00 e não foi usada pelo modelo:
     aparece só para conferir a previsão.</div>` : ""}
  ${MB.secaoBomba(m)}
  <div class="grade g-4">${PECAS.map(p => {
    const v = m.p[p];
    return `<div class="cartao cartao-peca abre-peca" style="--cor:${MB.corPeca(p)}" data-p="${p}" role="button" tabindex="0"
      aria-label="${MB.esc(MB.rotuloPeca(p))}: ${MB.pct(v)}. Tirar a peça da bomba 3D" title="Clique para tirar a peça da bomba 3D">
      <div class="cartao-cab" style="margin:0"><h2>${MB.marcaPeca(p)}</h2>${MB.seloNivel(v)}</div>
      ${MB.medidor(v, MB.corPeca(p))}
      <div class="linha-info"><span>Dias desde a última troca</span><b class="num">${MB.num(m.dias_manut[p], 0)}</b></div>
      <div class="linha-info"><span>Na próxima rodada da grade (${MB.rodadas(r).proxima})</span><b>${m.grade_hoje ? "Sim" : "Não"}</b></div>
      <div class="linha-info"><span>Conjunto</span><b>${MB.esc(MB.conjuntoPeca(p))}</b></div>
      ${m.falha_real && m.falha_real[p] ? '<span class="etiqueta falha" style="align-self:flex-start">falhou na janela (verificação)</span>' : ""}
    </div>`;
  }).join("")}</div>
  <p class="nota" style="margin-top:-8px">Medidor em escala linear de 0 a 100%; os traços marcam os limiares Médio (${pct(MB.lim().medio, 0)}) e Alto (${pct(MB.lim().alto, 0)}). "Dias desde a última troca" conta preventivas e corretivas até as 05:00.</p>

  <div class="cartao">
    <div class="cartao-cab"><div><h2>Risco nos últimos 30 dias</h2>
      <p>Probabilidade prevista às 05:00 de cada dia, uma linha por peça. Os picos caem nas vésperas das visitas da grade de 15 dias.</p></div>
      <div class="legenda">${PECAS.map(p => `<span><i class="linha" style="background:${MB.corPeca(p)}"></i>${MB.rotuloPeca(p)}</span>`).join("")}
        <span><i class="ponto" style="background:var(--cartao);border:2px solid var(--texto)"></i>Falha real</span></div></div>
    <div class="grafico"><canvas id="g-risco"></canvas></div>
  </div>

  <div class="cartao secao-ancora" id="sec-sensores">
    <div class="cartao-cab"><div><h2>Sensores nas últimas 72h</h2>
      <p>Leituras horárias até ${MB.data(r.corte, true)}. A faixa cinza é o normal da máquina (1º a 3º quartil dos 30 dias que terminam 72h antes); o tracejado é a mediana. Não há mapa documentado de qual sensor monitora qual peça.</p></div>
      <div class="legenda"><span><i class="tracejado" style="border-color:var(--atencao)"></i>Erro</span>
        <span><i class="tracejado" style="border-color:var(--critico)"></i>Falha</span>
        <span><i class="tracejado" style="border-color:var(--texto-2)"></i>Manutenção</span></div></div>
    <div class="grade g-2" id="sensores"></div>
    <div id="eventos72" class="nota" style="margin-top:8px"></div>
  </div>

  <div class="cartao">
    <div class="cartao-cab"><div><h2>Linha do tempo</h2><p>Falhas, manutenções e erros desde ${MB.data(d.inicio_linha_do_tempo)} (mais recentes primeiro)</p></div>
      <div class="alternancia" id="filtro-tempo">
        <button class="ativo" data-t="">Todos</button><button data-t="falha">Falhas</button><button data-t="manutencao">Manutenções</button><button data-t="erro">Erros</button></div></div>
    <ul class="tempo" id="tempo"></ul>
  </div>`;

  // ---------------- risco 30 dias
  const h = d.risco_30d;
  const linhas = PECAS.map(p => ({
    label: `${MB.rotuloPeca(p)}`, data: h.p[p].map(v => v == null ? null : v * 100), borderColor: MB.corPeca(p),
    backgroundColor: MB.corPeca(p), borderWidth: 2, pointRadius: 0, pointHoverRadius: 4, tension: 0, spanGaps: true,
  }));
  const falhas = PECAS.map(p => ({
    type: "scatter", label: `Falha real · peça ${LETRA(p)}`,
    data: h.reais[p].map(i => ({ x: MB.dataCurta(h.dias[i]), y: (h.p[p][i] || 0) * 100 })),
    pointStyle: "circle", pointRadius: 7, pointHoverRadius: 8, borderWidth: 3, borderColor: MB.css("--texto"),
    backgroundColor: MB.corPeca(p),
  }));
  const maxP = Math.max(...PECAS.flatMap(p => h.p[p].map(v => (v || 0) * 100)));
  MB.grafico(document.getElementById("g-risco"), {
    type: "line",
    data: { labels: h.dias.map(MB.dataCurta), datasets: [...linhas, ...falhas] },
    options: {
      interaction: { mode: "index", intersect: false },
      scales: {
        x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 12 } },
        y: { beginAtZero: true, suggestedMax: Math.max(MB.lim().alto * 100 + 5, maxP * 1.1), ticks: { callback: v => v + "%" }, title: { display: true, text: "probabilidade de falha" } },
      },
      plugins: {
        tooltip: {
          filter: it => it.dataset.type !== "scatter",
          callbacks: {
            title: its => { const i = its[0].dataIndex; return `${MB.data(h.dias[i])}${h.grade[i] ? " · véspera de visita (grade)" : ""}`; },
            label: c => ` ${c.dataset.label}: ${pct(c.raw / 100, 2)}${h.reais[PECAS[c.datasetIndex]].includes(c.dataIndex) ? "  ← falhou" : ""}`,
          },
        },
      },
    },
    plugins: [MB.linhaLimiar(MB.lim().alto * 100, "Alto"), MB.linhaLimiar(MB.lim().medio * 100, "Médio")],
  });

  // ---------------- sensores 72h
  const s = d.sensores_72h;
  const ev = [
    ...s.erros.map(e => ({ x: e.h, cor: MB.css("--atencao"), texto: e.codigo })),
    ...s.falhas.map(e => ({ x: e.h, cor: MB.css("--critico"), texto: "falha " + LETRA(e.peca) })),
    ...s.manut.map(e => ({ x: e.h, cor: MB.css("--texto-2"), texto: "troca " + LETRA(e.peca) })),
  ];
  const sensores = ["sensor_a", "sensor_b", "sensor_c", "sensor_d"];
  const ultimo = sn => { const v = (s.valores[sn] || []).filter(x => x != null); return v.length ? v[v.length - 1] : null; };
  document.getElementById("sensores").innerHTML = sensores.map(sn => `<div>
    <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap">
      <b style="font-size:13px">${MB.nomeSensor(sn)}</b>
      <span class="nota num">última leitura: ${MB.num(ultimo(sn), 1)}</span></div>
    <div class="grafico baixo"><canvas id="s-${sn}"></canvas></div></div>`).join("") +
    `<div><div style="display:flex;justify-content:space-between;gap:8px"><b style="font-size:13px">${MB.nomeSensor("vibracao_mm_s")}</b>
      <span class="nota num">última leitura: ${MB.num(ultimo("vibracao_mm_s"), 2)}</span></div>
      <div class="grafico baixo"><canvas id="s-vibracao_mm_s"></canvas></div></div>`;
  [...sensores, "vibracao_mm_s"].forEach(sn => {
    const vals = s.valores[sn] || [];
    const fx = s.faixa_normal[sn] || [];
    const cor = MB.css("--texto-2");   // cor neutra: não há mapa documentado de sensor por peça
    const faixa = fx.length ? [
      { data: s.h.map(x => ({ x, y: fx[2] })), borderWidth: 0, pointRadius: 0, pointHoverRadius: 0, fill: "+1", backgroundColor: MB.css("--grade") },
      { data: s.h.map(x => ({ x, y: fx[0] })), borderWidth: 0, pointRadius: 0, pointHoverRadius: 0, fill: false },
      { data: s.h.map(x => ({ x, y: fx[1] })), borderWidth: 1, borderDash: [4, 3], borderColor: MB.css("--texto-3"), pointRadius: 0, pointHoverRadius: 0 },
    ] : [];
    MB.grafico(document.getElementById(`s-${sn}`), {
      type: "line",
      data: { datasets: [{ data: s.h.map((x, i) => ({ x, y: vals[i] })), borderColor: cor, backgroundColor: cor, borderWidth: 2, pointRadius: 0, pointHoverRadius: 4, spanGaps: true }, ...faixa] },
      options: {
        interaction: { mode: "nearest", axis: "x", intersect: false },
        scales: {
          x: { type: "linear", min: -71, max: 0, ticks: { stepSize: 12, callback: v => v === 0 ? "05:00" : `${v}h` }, grid: { display: false } },
          y: { grace: "8%" },
        },
        plugins: {
          tooltip: {
            filter: it => it.datasetIndex === 0,
            callbacks: {
              title: its => horaRelativa(r.corte, its[0].parsed.x),
              label: c => ` ${MB.nomeSensor(sn)}: ${MB.num(c.parsed.y, 2)}${fx.length ? ` (normal ${MB.num(fx[0], 1)} a ${MB.num(fx[2], 1)})` : ""}`,
            },
          },
        },
      },
      plugins: [marcadores(ev)],
    });
  });
  const evTxt = [...s.erros.map(e => `erro ${e.codigo} (${SEVERIDADE[e.sev] || e.sev}) em ${horaRelativa(r.corte, e.h)}`),
                 ...s.falhas.map(e => `falha da peça ${LETRA(e.peca)} em ${horaRelativa(r.corte, e.h)}`),
                 ...s.manut.map(e => `troca da peça ${LETRA(e.peca)} em ${horaRelativa(r.corte, e.h)}`)];
  document.getElementById("eventos72").textContent = evTxt.length ? "Eventos nas 72h: " + evTxt.join(" · ") : "Nenhum erro, falha ou manutenção nas últimas 72h.";

  // ---------------- linha do tempo
  const COR_T = { falha: "var(--critico)", manutencao: "var(--texto-2)", erro: "var(--atencao)" };
  function tempo(filtro) {
    const lst = d.linha_do_tempo.filter(e => !filtro || e.tipo === filtro);
    document.getElementById("tempo").innerHTML = lst.map(e => {
      let txt;
      if (e.tipo === "falha") txt = `<b>Falha</b> · ${MB.marcaPeca(e.peca)} ${e.apos_corte ? '<span class="etiqueta falha">depois das 05:00 de hoje (verificação)</span>' : ""}`;
      else if (e.tipo === "manutencao") txt = `<b>${e.corretiva ? "Troca corretiva" : "Manutenção preventiva"}</b> · ${MB.marcaPeca(e.peca)} <span class="nota">· técnico ${MB.esc(e.tecnico)} · ${MB.reais(e.custo)}</span>`;
      else txt = `<b>Erro ${MB.esc(e.codigo)}</b> <span class="nota">· severidade ${MB.esc(SEVERIDADE[e.sev] || e.sev)}</span>`;
      return `<li style="--cor:${COR_T[e.tipo]}"><span class="quando">${MB.data(e.t, true)}</span>${txt}</li>`;
    }).join("") || `<li class="vazio">Nenhum evento.</li>`;
  }
  document.querySelectorAll("#filtro-tempo button").forEach(b => b.addEventListener("click", () => {
    document.querySelectorAll("#filtro-tempo button").forEach(x => x.classList.toggle("ativo", x === b));
    tempo(b.dataset.t);
  }));
  tempo("");

  // ---------------- bomba 3D (carrega o Three.js só agora, sem travar o resto da tela)
  // os cartões das peças embaixo: passar o mouse destaca a peça na bomba; clicar (ou Enter/Espaço) tira a peça da bomba
  const bomba = MB.montarBomba(m, r, d);
  el.querySelectorAll(".abre-peca").forEach(c => {
    const p = c.dataset.p;
    const abrir = () => bomba.then(b => {
      if (!b) return;
      b.abrirPeca(p);
      document.getElementById("visor-bomba").scrollIntoView({ block: "center", behavior: MB.movimentoReduzido() ? "auto" : "smooth" });
    });
    c.addEventListener("click", abrir);
    c.addEventListener("keydown", ev => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); abrir(); } });
    c.addEventListener("mouseenter", () => bomba.then(b => b && b.apontar(p)));
    c.addEventListener("mouseleave", () => bomba.then(b => b && b.apontar(null)));
  });

  // ---------------- âncora vinda de outra tela (ex.: bloco "Sinal do sensor" do Início)
  if (secao === "sensores") requestAnimationFrame(() =>
    document.getElementById("sec-sensores").scrollIntoView({ block: "start", behavior: MB.movimentoReduzido() ? "auto" : "smooth" }));
};

function horaRelativa(corte, h) {   // "AAAA-MM-DD 05:00" + h horas → "dd/mm HH:MM"
  const t = new Date(corte.replace(" ", "T") + ":00");
  t.setMinutes(t.getMinutes() + Math.round(h * 60));
  const z = n => String(n).padStart(2, "0");
  return `${z(t.getDate())}/${z(t.getMonth() + 1)} ${z(t.getHours())}:${z(t.getMinutes())}`;
}

function marcadores(eventos) {   // linhas verticais tracejadas nos horários dos eventos
  return {
    id: "marcadores",
    afterDatasetsDraw(chart) {
      const { ctx, chartArea: a, scales: { x } } = chart;
      ctx.save();
      eventos.forEach(e => {
        if (e.x < x.min || e.x > x.max) return;
        const px = x.getPixelForValue(e.x);
        ctx.strokeStyle = e.cor; ctx.lineWidth = 2; ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.moveTo(px, a.top); ctx.lineTo(px, a.bottom); ctx.stroke();
        ctx.setLineDash([]); ctx.fillStyle = MB.css("--texto-2"); ctx.font = `600 12px ${MB.css("--fonte-texto")}`;
        ctx.textAlign = px > a.right - 40 ? "right" : "left";
        ctx.fillText(e.texto, px + (ctx.textAlign === "right" ? -4 : 4), a.top + 11);
      });
      ctx.restore();
    },
  };
}

MB.linhaLimiar = function (y, texto, rotulo) {   // linha horizontal tracejada de um limiar
  return {
    id: "limiar" + texto,
    afterDatasetsDraw(chart) {
      const { ctx, chartArea: a, scales: { y: ey } } = chart;
      if (y > ey.max) return;
      const py = ey.getPixelForValue(y);
      ctx.save();
      ctx.strokeStyle = MB.css("--texto-3"); ctx.lineWidth = 1; ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.moveTo(a.left, py); ctx.lineTo(a.right, py); ctx.stroke();
      ctx.setLineDash([]); ctx.fillStyle = MB.css("--texto-3"); ctx.font = `12px ${MB.css("--fonte-texto")}`; ctx.textAlign = "right";
      ctx.fillText(rotulo || `${texto} (${y.toLocaleString("pt-BR")}%)`, a.right - 4, py - 4);
      ctx.restore();
    },
  };
};
