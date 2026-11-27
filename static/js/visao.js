/* Tela 1: Visão Geral. */
MB.telaVisao = async function (el) {
  const r = await MB.resumo();
  const { PECAS, LETRA, pct } = MB;
  const L = MB.lim();
  const ms = r.maquinas;
  MB.cabecalho("Visão Geral",
    `Risco de falha de cada peça entre ${MB.data(r.horizonte[0], true)} e ${MB.data(r.horizonte[1], true)}, com dados até ${MB.data(r.corte, true)}`);

  const emAlto = ms.filter(m => MB.pMax(m) >= L.alto);
  const P = MB.planoHoje(r);   // regra: economia esperada > 0, dentro das vagas do dia
  const esperadas30 = PECAS.reduce((a, p) => a + (r.reais_vs_previstas_30d[p].esperadas || 0), 0);
  const gradeHoje = ms.filter(m => m.grade_hoje), gradeAmanha = ms.filter(m => m.grade_amanha);
  const Rg = MB.rodadas(r);   // nomes das rodadas pelo horário: agora (06:00 de D), próxima (D+1), seguinte (D+2)

  // pares máquina × peça ordenados por risco
  const pares = ms.flatMap(m => PECAS.map(p => ({ m, p, v: m.p[p] || 0 }))).sort((a, b) => b.v - a.v);
  const top10 = pares.slice(0, 10);
  const top15 = [...ms].sort((a, b) => MB.pMax(b) - MB.pMax(a)).slice(0, 15);

  el.innerHTML = `
  ${MB.semConferencia(r) ? `<p class="nota" role="status" style="margin:0">${MB.esc(MB.semConferencia(r))}</p>` : ""}
  <div class="grade g-4">
    <div class="cartao kpi destaque"><span class="rotulo">Trocas recomendadas</span>
      <span class="valor num">${P.trocas}</span>
      <span class="detalhe">economia esperada ${MB.reais(P.economia)} · ${MB.reais(P.custo)} em trocas${P.fila.length ? ` · ${P.fila.length} na fila` : ""}</span>
      <a href="#/plano">Ver plano de manutenção</a></div>
    <div class="cartao kpi"><span class="rotulo">Em risco alto hoje</span>
      <span class="valor num">${emAlto.length}</span>
      <span class="detalhe">alguma peça com risco ≥ ${pct(L.alto, 0)}${emAlto.length ? ": " + emAlto.map(m => m.id).join(", ") : ""}</span></div>
    <div class="cartao kpi"><span class="rotulo">Máquinas monitoradas</span>
      <span class="valor num">${ms.length}</span>
      <span class="detalhe">${gradeHoje.length} na próxima rodada da grade (${Rg.proxima})</span></div>
    <div class="cartao kpi"><span class="rotulo">Falhas nos últimos 30 dias</span>
      <span class="valor num">${r.falhas_30d ?? "–"}</span>
      <span class="detalhe">${r.falhas_30d == null ? (r.sem_falhas || !r.fim_rotulos ? "sem tabela de falhas nas bases enviadas · " : `falhas registradas só até ${MB.data(r.fim_rotulos)} · `) : ""}de ${MB.data(r.dias_30d[0])} a ${MB.data(r.dias_30d[r.dias_30d.length - 1])}, os 30 dias já encerrados às 05:00 de hoje · ${MB.num(esperadas30, 1)} previstas</span></div>
  </div>

  ${MB.secaoPlanta(r)}

  <div class="grade g-7-5">
    <div class="cartao">
      <div class="cartao-cab"><div><h2>Mapa de calor: máquina × peça</h2>
        <p>As 15 máquinas de maior risco hoje. Clique numa célula para abrir a máquina.</p></div></div>
      <div id="calor"></div>
    </div>
    <div class="cartao">
      <div class="cartao-cab"><div><h2>Top 10 riscos do dia</h2><p>Pares máquina-peça com maior probabilidade de falha</p></div>
        <a class="botao" href="#/plano">Ver plano</a></div>
      <ul class="lista">${top10.map((t, i) => { const sit = P.situacao(t.m, t.p); return `
        <li${sit === "nao" ? ' class="abaixo"' : ""}><div class="esq"><span class="rank">${i + 1}</span>
          <div><a href="#/maquina/${t.m.id}"><b>${t.m.id}</b></a> · ${MB.marcaPeca(t.p)}
          <div class="nota">${MB.nomeModelo(t.m.modelo)} · ${t.m.linha}${t.m.grade_hoje ? ` · <span class="etiqueta">próxima rodada ${Rg.proxima}</span>` : ""}
          ${t.m.falha_real && t.m.falha_real[t.p] ? ' · <span class="etiqueta falha" title="Falha registrada depois das 05:00 (não usada pelo modelo)">falhou (verificação)</span>' : ""}</div></div></div>
          <div class="acoes">${sit === "recomendada" ? '<span class="etiqueta">trocar hoje</span>' : sit === "fila" ? '<span class="etiqueta cinza">na fila</span>' : ""}<span class="par-risco"><b class="num">${pct(t.v)}</b>${MB.seloNivel(t.v)}</span></div></li>`; }).join("")}
      </ul>
    </div>
  </div>

  <div class="grade g-2">
    <div class="cartao">
      <div class="cartao-cab"><div><h2>Falhas reais × previstas por peça</h2>
        <p>De ${MB.data(r.dias_30d[0])} a ${MB.data(r.dias_30d[r.dias_30d.length - 1])} (30 dias já encerrados às 05:00 de hoje; a falha conta no dia do alvo, das 06:00 de D às 06:00 de D+1). Previstas = soma das probabilidades de cada dia.</p></div></div>
      <div class="legenda" style="margin-bottom:8px"><span><i style="background:var(--texto-2)"></i>Cor cheia: falhas reais</span>
        <span><i style="background:var(--texto-2);opacity:.35"></i>Cor esmaecida: previstas</span></div>
      <div class="grafico"><canvas id="g-reais"></canvas></div>
      <div id="captura" class="nota" style="margin-top:8px"></div>
    </div>
    <div class="cartao">
      <div class="cartao-cab"><div><h2>Distribuição de risco da frota</h2>
        <p>Máquinas pelo maior risco entre as 4 peças, hoje</p></div></div>
      <div class="grafico"><canvas id="g-dist"></canvas></div>
      <p class="nota">Quase toda a frota fica perto de zero: o risco se concentra nas máquinas com visita programada (grade de 15 dias).</p>
    </div>
  </div>

  <div class="grade g-3">
    <div class="cartao">
      <div class="cartao-cab"><div><h2>Risco médio por linha</h2><p>Média, por máquina, da chance de alguma peça falhar</p></div></div>
      <div class="grafico baixo"><canvas id="g-linha"></canvas></div>
    </div>
    <div class="cartao">
      <div class="cartao-cab"><div><h2>Risco médio por modelo</h2><p>Mesma medida, por modelo de máquina</p></div></div>
      <div class="grafico baixo"><canvas id="g-modelo"></canvas></div>
    </div>
    <div class="cartao">
      <div class="cartao-cab"><div><h2>Dias de grade (visitas de 15 dias)</h2>
        <p>Máquinas com visita preventiva programada, inferida das preventivas até as 05:00</p></div></div>
      <div id="grades"></div>
    </div>
  </div>`;

  // ---------------- mapa de calor
  const calor = document.getElementById("calor");
  calor.innerHTML = `<div class="calor-envoltorio"><table class="calor"><thead><tr><th></th>${PECAS.map(p => `<th>${MB.marcaPeca(p)}</th>`).join("")}<th style="text-align:right">Máx.</th></tr></thead>
    <tbody>${top15.map(m => `<tr><td class="maq"><a href="#/maquina/${m.id}">${m.id}</a> <span class="nota">${m.linha}</span>${m.grade_hoje ? ` <span class="etiqueta" title="Na próxima rodada da grade: ${Rg.proxima}">grade</span>` : ""}</td>
      ${PECAS.map(p => {
        const v = m.p[p]; const c = MB.corSeq(v);
        return `<td class="celula num" data-m="${m.id}" data-p="${p}" style="background:${c};color:${MB.textoSobre(c)}">${v >= 0.001 ? pct(v) : ""}</td>`;
      }).join("")}<td class="num" style="text-align:right;font-weight:600;padding-left:8px">${pct(MB.pMax(m))}</td></tr>`).join("")}</tbody></table></div>
    <div class="legenda-seq"><span>&lt;0,1%</span><span class="rampa">${MB.SEQ().slice(1).map(c => `<i style="background:${c}"></i>`).join("")}</span><span>60%+ (escala log)</span></div>`;
  calor.querySelectorAll("td.celula").forEach(td => {
    const m = ms.find(x => x.id === td.dataset.m), p = td.dataset.p;
    const texto = () => `<b>${m.id} · ${MB.rotuloPeca(p)}</b><br>Risco: <b>${pct(m.p[p], 2)}</b> (${MB.NOME_NIVEL[MB.nivel(m.p[p])]})<br>
      Dias desde a última troca: ${MB.num(m.dias_manut[p], 0)}<br>${m.grade_hoje ? `Na próxima rodada da grade: ${Rg.proxima}` : "Fora da próxima rodada da grade"}`;
    td.addEventListener("mousemove", ev => MB.dica(ev, texto()));
    td.addEventListener("mouseleave", () => MB.dica(null, null));
    td.addEventListener("focus", () => { const c = td.getBoundingClientRect(); MB.dica({ clientX: c.left, clientY: c.bottom }, texto()); });
    td.addEventListener("blur", () => MB.dica(null, null));
    td.addEventListener("click", () => { location.hash = `#/maquina/${m.id}`; });
  });

  // ---------------- reais × previstas
  const rv = r.reais_vs_previstas_30d;
  const corClara = p => MB.corPeca(p) + "59";
  MB.grafico(document.getElementById("g-reais"), {
    type: "bar",
    data: {
      labels: PECAS.map(p => `${MB.rotuloPeca(p)}`),
      datasets: [
        { label: "Falhas reais", data: PECAS.map(p => rv[p].reais), backgroundColor: PECAS.map(MB.corPeca), borderRadius: 4, borderSkipped: "bottom", maxBarThickness: 34 },
        { label: "Previstas (soma das probabilidades)", data: PECAS.map(p => rv[p].esperadas), backgroundColor: PECAS.map(corClara), borderRadius: 4, borderSkipped: "bottom", maxBarThickness: 34 },
      ],
    },
    options: {
      datasets: { bar: { categoryPercentage: .7, barPercentage: .9 } },
      scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { precision: 0 }, title: { display: true, text: "falhas" } } },
      plugins: { tooltip: { callbacks: { label: c => ` ${c.dataset.label}: ${MB.num(c.raw, c.datasetIndex ? 1 : 0)}` } } },
    },
  });
  // alertas acima do limiar de troca que viraram falha (verificação retrospectiva)
  const al = r.alertas_30d;
  const capt = PECAS.map((p, i) => {
    const reais = al.filter(a => a[2] === i && a[4] === 1).length;
    const lim = MB.limiarTroca(p);
    const alertas = al.filter(a => a[2] === i && a[3] > lim);
    const acertos = alertas.filter(a => a[4] === 1).length;
    return `${MB.rotuloPeca(p)}: ${acertos} de ${reais} falhas tinham probabilidade acima do limiar (${pct(lim, 0)}; ${alertas.length} alertas)`;
  });
  // sem falhas registradas nesses 30 dias (falhas_30d = null): não há o que conferir; "0 de 0" enganaria
  document.getElementById("captura").innerHTML = r.falhas_30d == null
    ? "Sem falhas registradas nesses 30 dias nas bases enviadas: só as previstas aparecem e não há acerto a conferir."
    : "Com o limiar de troca de cada peça (preventiva ÷ corretiva), sem limite de capacidade: " + capt.join(" · ");

  // ---------------- distribuição
  const faixas = [
    { nome: ["< 1%", "Baixo"], f: v => v < 0.01, cor: MB.css("--ok") },
    { nome: [`1% – ${pct(L.medio, 0)}`, "Baixo"], f: v => v >= 0.01 && v < L.medio, cor: MB.css("--ok") },
    { nome: [`${pct(L.medio, 0)} – ${pct(L.alto, 0)}`, "Médio"], f: v => v >= L.medio && v < L.alto, cor: MB.css("--atencao") },
    { nome: [`≥ ${pct(L.alto, 0)}`, "Alto"], f: v => v >= L.alto, cor: MB.css("--critico") },
  ];
  const cont = faixas.map(fx => ms.filter(m => fx.f(MB.pMax(m))).length);
  MB.grafico(document.getElementById("g-dist"), {
    type: "bar",
    data: { labels: faixas.map(f => f.nome), datasets: [{ data: cont, backgroundColor: faixas.map(f => f.cor), borderRadius: 4, borderSkipped: "bottom", maxBarThickness: 56 }] },
    options: {
      layout: { padding: { top: 18 } },
      scales: { x: { grid: { display: false } },
                y: { beginAtZero: true, ticks: { precision: 0 }, title: { display: true, text: "máquinas" } } },
      plugins: { tooltip: { callbacks: { label: c => ` ${c.raw} máquina${c.raw === 1 ? "" : "s"}` } } },
    },
    plugins: [rotuloTopo()],
  });

  // ---------------- por linha e por modelo
  function porGrupo(canvas, chave, nome) {
    const grupos = {};
    ms.forEach(m => { (grupos[chave(m)] = grupos[chave(m)] || []).push(MB.pQualquer(m)); });
    const itens = Object.entries(grupos).map(([k, v]) => ({ k, media: v.reduce((a, b) => a + b, 0) / v.length, n: v.length }))
      .sort((a, b) => b.media - a.media);
    MB.grafico(document.getElementById(canvas), {
      type: "bar",
      data: { labels: itens.map(i => nome(i.k)), datasets: [{ data: itens.map(i => i.media * 100), backgroundColor: MB.css("--seq-4"), borderRadius: 4, borderSkipped: "start", maxBarThickness: 18 }] },
      options: {
        indexAxis: "y",
        scales: { x: { beginAtZero: true, ticks: { callback: v => v.toLocaleString("pt-BR") + "%" } }, y: { grid: { display: false } } },
        plugins: { tooltip: { callbacks: { label: c => ` ${c.raw.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}% · ${itens[c.dataIndex].n} máquinas` } } },
      },
    });
  }
  porGrupo("g-linha", m => m.linha, k => k);
  porGrupo("g-modelo", m => m.modelo, MB.nomeModelo);

  // ---------------- as três rodadas da grade, pelo horário (MB.rodadas)
  // Visitas de agora (06:00 de D): as mesmas máquinas que o cartão "Vagas do dia" desconta (P.visitadas, de
  // resumo.grade_hoje), para os números baterem sempre. Próxima rodada (06:00 de D+1, m.grade_hoje): as que o modelo
  // avalia. Rodada seguinte (06:00 de D+2, m.grade_amanha): ainda sem risco.
  const listaGrade = (lst, vazio, comRisco) => lst.length ? `<ul class="lista">${lst.sort((a, b) => comRisco ? MB.pMax(b) - MB.pMax(a) : a.id.localeCompare(b.id)).map(m => `
      <li><div class="esq"><a href="#/maquina/${m.id}"><b>${m.id}</b></a><span class="nota">${m.linha} · ${MB.nomeModelo(m.modelo)}</span></div>
      ${comRisco ? `<span class="nota">maior risco: ${MB.LETRA(MB.pecaMax(m))} ${pct(MB.pMax(m))}</span>` : ""}</li>`).join("")}</ul>` : `<div class="vazio">${vazio}</div>`;
  const porId = new Map(ms.map(m => [m.id, m]));
  const gradeAgora = P.visitadas.map(id => porId.get(id) || { id, linha: "–", modelo: "" });
  document.getElementById("grades").innerHTML = `
    <h3 class="subtitulo" id="grade-agora">Visitas de agora: ${Rg.agora} <span class="nota">· ocupam ${P.visitas} técnico${P.visitas === 1 ? "" : "s"}</span></h3>
    ${listaGrade(gradeAgora, "Nenhuma visita nesta rodada", false)}
    <h3 class="subtitulo" style="margin-top:14px">Próxima rodada: ${Rg.proxima} <span class="nota">· avaliadas pelo modelo</span></h3>
    ${listaGrade(gradeHoje, "Nenhuma máquina", true)}
    <h3 class="subtitulo" style="margin-top:14px">Rodada seguinte: ${Rg.seguinte}</h3>
    ${listaGrade(gradeAmanha, "Nenhuma máquina", false)}
    <p class="nota" style="margin-top:6px">O risco desta rodada só é calculado na previsão das 05:00 de ${MB.dataCurta(Rg.dias.proxima)}.</p>`;

  // ---------------- planta 3D: a mesma cena da Início (bombas reais), na vista da planta inteira
  montarPlantaVisao(r);
};

const TOKEN_NIVEL_VISAO = { baixo: "--ok", medio: "--atencao", alto: "--critico" };
// altura e brilho do pino: escala log de 0,1% a 60% (a mesma do mapa de calor)
const escalaRisco = p => Math.min(1, Math.max(0, (Math.log10(Math.max(p || 0, 1e-3)) + 3) / (Math.log10(0.6) + 3)));

MB.secaoPlanta = function (r) {
  const ms = r.maquinas, cont = { baixo: 0, medio: 0, alto: 0 };
  ms.forEach(m => cont[MB.nivel(MB.pMax(m))]++);
  const altos = ms.filter(m => MB.nivel(MB.pMax(m)) === "alto").sort((a, b) => MB.pMax(b) - MB.pMax(a));
  const plantas = [...new Set(ms.map(m => m.planta).filter(Boolean))];
  return `
  <div class="cartao cartao-planta">
    <div class="cartao-cab"><div><h2>Planta ${MB.esc(plantas.join(", ") || "")} em 3D</h2>
      <p>As ${ms.length} bombas nas ${new Set(ms.map(m => m.linha)).size} linhas de produção, coloridas pelo maior risco do dia; a altura e o brilho do pino são esse risco (escala log). Passe o mouse (ou toque) para ver a máquina e clique para abri-la. Arraste para mover, botão direito para girar.</p></div>
      <div class="legenda">
        <span><i style="background:var(--ok)"></i>Baixo · ${cont.baixo}</span>
        <span><i style="background:var(--atencao)"></i>Médio · ${cont.medio}</span>
        <span><i style="background:var(--critico)"></i>Alto · ${cont.alto} (pulsa)</span></div></div>
    <div class="visor visor-planta" id="visor-planta"><div class="esqueleto-3d" aria-hidden="true"><span>Montando a planta em 3D…</span></div></div>
    <div class="planta-atalhos">${altos.length ? `<span class="nota">Risco alto hoje:</span> ${altos.map(m =>
      `<a class="pilula" href="#/maquina/${m.id}"><b>${m.id}</b> ${m.linha} · ${MB.rotuloPeca(MB.pecaMax(m))} ${MB.pct(MB.pMax(m))}</a>`).join("")}`
      : `<span class="nota">Nenhuma máquina em risco alto hoje.</span>`}</div>
  </div>`;
};

async function montarPlantaVisao(r) {
  const visor = document.getElementById("visor-planta");
  if (!visor) return;
  const abrir = m => { location.hash = `#/maquina/${m.id}`; };
  const em2d = () => { visor.querySelector(".esqueleto-3d")?.remove(); MB.planta2d(visor, MB.layoutFabrica(r.maquinas), abrir); };
  if (!MB.temWebGL()) { em2d(); return; }
  // cor do piso e peça acesa pelo maior risco; pílula só nas de risco alto
  const porId = {};
  r.maquinas.forEach(m => {
    const v = MB.pMax(m), nv = MB.nivel(v), p = MB.pecaMax(m), tk = TOKEN_NIVEL_VISAO[nv];
    porId[m.id] = { cor: tk, fraco: nv === "baixo" };
    if (nv !== "baixo") porId[m.id].brilho = { peca: p, cor: tk, pulsa: nv === "alto" };
    if (nv === "alto") porId[m.id].pilula = { classe: "alto", html: `<i class="ponto alto"></i><b>${m.id}</b><span>${MB.nomePeca(p)} ${MB.pct(v)}</span>`,
      rotulo: `${m.id}: ${MB.rotuloPeca(p)} ${MB.pct(v)}, risco alto. Abrir a máquina.` };
  });
  let cena = null, indo = false;
  try {
    cena = await MB.montarFabrica(visor, r, {
      vista: "planta", inclinacaoGeral: 46,
      rotulo: `Planta em 3D com ${r.maquinas.length} bombas. Em risco alto: ` +
        (r.maquinas.filter(m => MB.nivel(MB.pMax(m)) === "alto").map(m => `${m.id} (${MB.pct(MB.pMax(m))})`).join(", ") || "nenhuma") + ".",
      aoFalhar: em2d,
      dica: MB.dicaMaquina,
      marcadores: m => { const v = MB.pMax(m), nv = MB.nivel(v); return { k: escalaRisco(v), cor: TOKEN_NIVEL_VISAO[nv], pulsa: nv === "alto" }; },
      // clique: a câmera vai até a bomba e abre a máquina
      aoSelecionar: m => {
        if (!m || indo) return;
        indo = true;
        cena.selecionar(m.id, true);
        // se a pessoa trocar de tela durante o voo da câmera, o temporizador é solto (antes ele abria a máquina
        // depois, por cima da tela nova)
        const espera = setTimeout(() => abrir(m), MB.movimentoReduzido() ? 0 : 800);
        MB.aoSair(() => clearTimeout(espera));
      },
    });
    if (cena) cena.camada({ porId });
  } catch (e) {
    console.warn("Planta 3D indisponível, usando o desenho 2D:", e.message);
    em2d();
  }
}

function rotuloTopo() {   // número em cima de cada barra (só neste gráfico de contagem)
  return {
    id: "rotuloTopo",
    afterDatasetsDraw(chart) {
      const { ctx } = chart;
      ctx.save();
      ctx.fillStyle = MB.css("--texto");
      ctx.font = `600 12px ${getComputedStyle(document.body).fontFamily}`;
      ctx.textAlign = "center";
      chart.getDatasetMeta(0).data.forEach((bar, i) => {
        const v = chart.data.datasets[0].data[i];
        ctx.fillText(v, bar.x, bar.y - 6);
      });
      ctx.restore();
    },
  };
}
