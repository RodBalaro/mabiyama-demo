/* Tela Início: gêmeo digital da Planta SP-01. A primeira depois do login.
   O mapa 3D ao vivo (js/fabrica3d.js) ocupa a tela inteira e os painéis flutuam por cima, em vidro:
   - topo: marca e planta, busca (Ctrl+K), saudação e data da previsão das 05:00, tema e usuário;
   - o trilho de ícones à esquerda é o menu único do app (index.html), o mesmo de todas as telas;
   - "Visão do dia" à direita: 4 KPIs com sparkline dos últimos 30 dias, medidor do plano do dia, ordem de serviço e
     alertas das 05:00;
   - embaixo: rosca do risco da frota e falhas por mês (mês atual destacado);
   - botões de camada no mapa (Risco, Grade de 15 dias, Técnicos) e o cartão da máquina selecionada.
   Todos os números vêm da API (/api/dados/*, /api/premissas). O que vem de premissa do cliente leva o selo
   "aproximação do cliente". Custos e nomes das peças: só de interface/config/ (via MB.custosPeca e MB.rotuloPeca).
   O agendamento de trocas é guardado só neste navegador (localStorage), por dia de previsão.
   Estilo em css/inicio.css (regras sob .gemeo); regras da tela em design-system/mabiyama/pages/inicio.md. */
(function () {
  const { PECAS, LETRA } = MB;
  const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  const TOKEN_NIVEL = { baixo: "--ok", medio: "--atencao", alto: "--critico" };
  const saudacao = () => { const h = new Date().getHours(); return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite"; };
  MB.saudacao = saudacao;
  const plural = (n, s, p) => `${n} ${n === 1 ? s : p}`;
  const ddmm = iso => MB.data(iso).slice(0, 5);

  const ICONES = {
    inicio: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
    maquinas: '<rect x="2" y="7" width="20" height="13" rx="2"/><path d="M6 7V4h12v3M7 12h4M7 16h10"/>',
    pecas: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
    plano: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    historico: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    config: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
    busca: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    tema: '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/>',
    abrir: '<path d="M7 17 17 7M9 7h8v8"/>',
    alerta: '<path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4M12 17v.5"/>',
    chave: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18v3h3l6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>',
    moeda: '<path d="M12 2v20M17 6.5c-1-1.2-2.8-2-5-2-2.8 0-4.5 1.4-4.5 3.3 0 4.4 9.5 2.4 9.5 7 0 2-2 3.4-5 3.4-2.3 0-4.2-.8-5.3-2.2"/>',
    relogio: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/>',
    queda: '<path d="M3 7l6 6 4-4 8 8"/><path d="M15 17h6v-6"/>',
    sensor: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
    modelo: '<path d="M12 3l1.8 4.6L18 9l-4.2 1.4L12 15l-1.8-4.6L6 9l4.2-1.4z"/>',
    grade: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/>',
    falha: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/>',
    check: '<path d="m5 12 5 5L20 7"/>',
    fechar: '<path d="M6 6l12 12M18 6 6 18"/>',
    camadas: '<path d="m12 3 9 5-9 5-9-5 9-5z"/><path d="m3 13 9 5 9-5"/>',
    planta: '<path d="M3 9V4h5M21 9V4h-5M3 15v5h5M21 15v5h-5"/>',
    perto: '<circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5M11 8v6M8 11h6"/>',
  };
  const ic = (k, cls = "") => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONES[k]}</svg>`;

  // ---------------------------------------------------------------- dados do dia
  // os quatro números do painel Visão do dia (a transição do login, js/briefing.js, mostra os mesmos):
  // máquinas em risco alto, trocas no plano de hoje (de quantas vagas), economia esperada e falhas nos 30 dias
  // encerrados (null quando as bases não têm a tabela de falhas)
  MB.numerosDoDia = function (r, P = MB.planoHoje(r)) {
    const alto = MB.lim().alto;
    return {
      emAlto: r.maquinas.filter(m => MB.pMax(m) >= alto).length, trocas: P.trocas, vagas: P.vagas, usadas: P.usadas, livres: P.livres, visitas: P.visitas,
      economia: P.economia, falhas: r.falhas_30d ?? null,
    };
  };
  // agendamentos (só neste navegador, por dia de previsão)
  const chaveAgenda = r => `mb-agendadas-${r.hoje}`;
  function lerAgenda(r) { try { return new Set(JSON.parse(localStorage.getItem(chaveAgenda(r)) || "[]")); } catch (e) { return new Set(); } }
  function gravarAgenda(r, s) { try { localStorage.setItem(chaveAgenda(r), JSON.stringify([...s])); } catch (e) { /* sem armazenamento */ } }

  // técnico sugerido: o da última manutenção registrada naquela máquina (histórico até as 05:00)
  const tecnicos = hist => MB.tecnicoSugerido(hist.manutencoes);   // mesma regra das ordens de serviço

  // séries dos últimos 30 dias da janela prevista (simulacao.json): a própria simulação do Plano (MB.simular, mesma
  // regra de vagas por visita da grade às 06:00, capacidade padrão), dia a dia
  function series(r, sim, hist) {
    const out = { dias: [], alto: [], trocas: [], economia: [], falhas: [] };
    // falhas por dia: a mesma contagem do KPI e da Visão Geral (resumo.json, dia do alvo do modelo, 30 dias já
    // encerrados às 05:00 de hoje)
    out.falhas = r.falhas_30d_por_dia || [];
    out.diasFalhas = r.dias_30d || [];
    if (!sim || !sim.disponivel) return out;
    const nd = sim.dias.length, ini = Math.max(0, nd - 30), alto = MB.lim().alto;
    const S = MB.simular(sim, { cap: MB.capacidade().padrao }).serie;
    const porDia = Array.from({ length: nd }, () => []);
    sim.candidatos.forEach(([d, m, k, v]) => { if (d >= ini) porDia[d].push({ m, k, v }); });
    for (let d = ini; d < nd; d++) {
      const maxM = {};
      porDia[d].forEach(x => { maxM[x.m] = Math.max(maxM[x.m] || 0, x.v); });
      out.alto.push(Object.values(maxM).filter(v => v >= alto).length);
      out.trocas.push(S.trocas[d]);
      out.economia.push(S.economiaEsperada[d]);
      out.dias.push(sim.dias[d]);
    }
    return out;
  }

  // ---------------------------------------------------------------- mini gráficos (SVG)
  function sparkArea(vals, cls = "") {
    if (!vals.length) return "";
    const W = 120, H = 34, max = Math.max(1, ...vals), n = vals.length;
    const X = i => (i / Math.max(1, n - 1)) * W, Y = v => H - 3 - (H - 8) * v / max;
    const linha = vals.map((v, i) => `${i ? "L" : "M"}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join(" ");
    return `<svg class="spark ${cls}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
      <path class="area" d="${linha} L${W} ${H} L0 ${H} Z"/><path class="traco" d="${linha}"/>
      <circle class="ponta" cx="${X(n - 1).toFixed(1)}" cy="${Y(vals[n - 1]).toFixed(1)}" r="2.6"/></svg>`;
  }
  function sparkPirulitos(vals, cls = "") {
    if (!vals.length) return "";
    const W = 120, H = 34, max = Math.max(1, ...vals), n = vals.length, passo = W / n;
    return `<svg class="spark pirulitos ${cls}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${vals.map((v, i) => {
      const x = (i + 0.5) * passo, y = H - 2 - (H - 8) * v / max;
      return `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${H - 1}" y2="${y.toFixed(1)}" class="${i === n - 1 ? "hoje" : ""}"/>`;
    }).join("")}</svg>`;
  }

  // medidor semicircular aberto (270°) com marcas
  function medidorPlano(feitas, total) {
    const R = 34, cx = 44, cy = 42, a0 = Math.PI * 0.75, varre = Math.PI * 1.5;
    const k = total ? feitas / total : 0;
    const pt = (a, r = R) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    const arco = (de, ate) => { const [x0, y0] = pt(de), [x1, y1] = pt(ate); return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${R} ${R} 0 ${ate - de > Math.PI ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`; };
    const marcas = Array.from({ length: 25 }, (_, i) => { const a = a0 + varre * i / 24, [x0, y0] = pt(a, R + 6), [x1, y1] = pt(a, R + (i % 6 ? 8 : 10));
      return `<line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}"/>`; }).join("");
    return `<svg class="medidor-plano" viewBox="0 0 88 80" role="img" aria-label="Plano do dia: ${feitas} de ${total} trocas agendadas">
      <g class="marcas">${marcas}</g><path class="trilho" d="${arco(a0, a0 + varre)}"/>
      ${k > 0 ? `<path class="arco" d="${arco(a0, a0 + varre * Math.min(k, 0.9999))}"/>` : ""}</svg>`;
  }

  function rosca(cont, total) {
    const R = 46, C = 2 * Math.PI * R;
    let acc = 0;
    const fatias = [["alto", "--critico"], ["medio", "--atencao"], ["baixo", "--ok"]].map(([k, tk]) => {
      const f = total ? cont[k] / total : 0, comp = Math.max(0, C * f - (f > 0 && f < 1 ? 3 : 0));
      const s = f > 0 ? `<circle cx="60" cy="60" r="${R}" style="stroke:var(${tk})" stroke-dasharray="${comp.toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${(-acc).toFixed(2)}"/>` : "";
      acc += C * f; return s;
    }).join("");
    return `<svg class="rosca" viewBox="0 0 120 120" role="img" aria-label="Risco da frota: ${cont.alto} em risco alto, ${cont.medio} médio, ${cont.baixo} baixo, de ${total} máquinas">
      <circle class="trilho" cx="60" cy="60" r="${R}"/><g transform="rotate(-90 60 60)">${fatias}</g>
      <circle class="anel-interno" cx="60" cy="60" r="${R - 13}"/>
      <text x="60" y="58" text-anchor="middle" class="valor">${total}</text><text x="60" y="74" text-anchor="middle" class="rotulo">máquinas</text></svg>`;
  }

  function barrasMes(hist, r) {
    const falhas = (hist.falhas || []).filter(f => !f.apos_corte);
    const mesAtual = r.corte.slice(0, 7);
    const meses = [];
    const d = new Date(mesAtual + "-15T12:00:00");
    for (let i = 11; i >= 0; i--) { const x = new Date(d); x.setMonth(x.getMonth() - i); meses.push(x.toISOString().slice(0, 7)); }
    const cont = meses.map(mm => falhas.filter(f => f.t.startsWith(mm)).length);
    const max = Math.max(1, ...cont), topo = Math.ceil(max / 20) * 20 || 20;
    const total = cont.reduce((a, b) => a + b, 0);
    const marcas = [0, 0.25, 0.5, 0.75, 1].map(k => Math.round(topo * k));
    return { total, html: `<div class="barras-mes" role="img" aria-label="Falhas por mês, de ${MESES[+meses[0].slice(5) - 1]} a ${MESES[+mesAtual.slice(5) - 1]}: ${meses.map((mm, i) => `${MESES[+mm.slice(5) - 1]} ${cont[i]}`).join(", ")}">
      <div class="eixo-y" aria-hidden="true">${marcas.reverse().map(v => `<span>${v}</span>`).join("")}</div>
      <div class="colunas" aria-hidden="true">${meses.map((mm, i) => `<div class="coluna${mm === mesAtual ? " atual" : ""}" title="${MESES[+mm.slice(5) - 1]}/${mm.slice(2, 4)}: ${cont[i]} falhas${mm === mesAtual ? ` (até ${MB.data(r.corte).slice(0, 5)})` : ""}">
        <span class="trilho"><i style="--h:${(100 * cont[i] / topo).toFixed(1)}%;--i:${i}"></i></span><small>${MESES[+mm.slice(5) - 1]}</small></div>`).join("")}</div></div>` };
  }

  // ---------------------------------------------------------------- camadas do mapa
  const CAMADAS = [
    { k: "risco", nome: "Risco" }, { k: "grade", nome: "Grade de 15 dias" }, { k: "tecnicos", nome: "Técnicos" },
  ];
  const pil = (html, rotulo, classe = "") => ({ html, rotulo, classe });

  function camadaRisco(r, P) {
    const porId = {};
    r.maquinas.forEach(m => {
      const v = MB.pMax(m), nv = MB.nivel(v), p = MB.pecaMax(m), sit = P.situacao(m, p);
      const s = { cor: TOKEN_NIVEL[nv], fraco: nv === "baixo" };
      if (nv !== "baixo") s.brilho = { peca: p, cor: TOKEN_NIVEL[nv], pulsa: nv === "alto" };
      if (nv === "alto" || sit === "recomendada")
        s.pilula = pil(`<i class="ponto ${nv}"></i><b>${m.id}</b><span>${sit === "recomendada" ? "Trocar hoje" : `${MB.nomePeca(p)} ${MB.pct(v)}`}</span>`,
          `${m.id}: ${MB.rotuloPeca(p)} ${MB.pct(v)}, risco ${MB.NOME_NIVEL[nv]}${sit === "recomendada" ? ", troca recomendada hoje" : ""}. Abrir cartão.`, nv);
      porId[m.id] = s;
    });
    return { porId, legenda: [["--ok", "Baixo"], ["--atencao", "Médio"], ["--critico", "Alto (pulsa)"]], nota: `Maior risco de cada máquina até 06:00 de ${ddmm(r.horizonte[1])}` };
  }
  // sensor mais fora da faixa normal (IQR dos 30 dias até 72h antes), sem dizer de qual peça ele é: não existe esse mapa.
  // Usado no alerta das 05:00 (máquina de maior risco)
  function desvioSensores(d) {
    const s = d.sensores_72h, sn = MB.sensorEmDestaque(s);
    const v = (s.valores[sn] || []).filter(x => x != null), fx = s.faixa_normal[sn] || [];
    if (!v.length || fx.length < 3) return { sensor: sn, fora: 0 };
    const u = v[v.length - 1], iqr = Math.max(fx[2] - fx[0], 1e-9);
    return { sensor: sn, ultimo: u, faixa: fx, fora: u < fx[0] ? (fx[0] - u) / iqr : u > fx[2] ? (u - fx[2]) / iqr : 0, acima: u > fx[2] };
  }
  // camada "Grade de 15 dias": as duas PRÓXIMAS rodadas, com as datas da API (resumo.rodadas_grade).
  // Laranja = m.grade_hoje, a rodada que fecha a janela (06:00 de D+1); azul = m.grade_amanha (06:00 de D+2).
  // As visitas de agora (06:00 de D, logo depois da previsão, resumo.grade_hoje) ficam no cartão "Vagas do dia".
  function camadaGrade(r) {
    const porId = {}, R = r.rodadas_grade || {};
    const d1 = (R.fecha_janela || r.horizonte[1]).slice(0, 10), d2 = R.seguinte ? R.seguinte.slice(0, 10) : null;
    const d0 = (R.abre_janela || r.horizonte[0]).slice(0, 10);
    r.maquinas.forEach(m => {
      if (m.grade_hoje) porId[m.id] = { cor: "--laranja", pilula: pil(`<i class="ponto grade"></i><b>${m.id}</b><span>visita ${ddmm(d1)} 06:00</span>`, `${m.id}: visita preventiva da próxima rodada da grade, às 06:00 de ${MB.data(d1)}. Abrir cartão.`, "grade") };
      else if (m.grade_amanha) porId[m.id] = { cor: "--agua" };
    });
    const nHoje = r.grade_hoje ? r.grade_hoje.visitas : null;
    return { porId, legenda: [["--laranja", `Próxima rodada: ${ddmm(d1)} 06:00`], ["--agua", d2 ? `Rodada seguinte: ${ddmm(d2)} 06:00` : "Rodada seguinte"]],
      nota: `Visitas preventivas a cada 15 dias, inferidas das preventivas até as 05:00.${nHoje != null ? ` As visitas de agora (${ddmm(d0)} 06:00, ${plural(nHoje, "visita", "visitas")}) estão em Vagas do dia.` : ""}` };
  }
  function camadaTecnicos(r, P, tec) {
    const porId = {};
    P.recomendadas.forEach(x => {
      const t = tec(x.m.id);
      porId[x.m.id] = { cor: "--laranja", brilho: { peca: x.p, cor: TOKEN_NIVEL[MB.nivel(x.v)], pulsa: MB.nivel(x.v) === "alto" },
        pilula: pil(`<i class="ponto tecnico"></i><b>${x.m.id}</b><span>${MB.nomePeca(x.p)} · ${t ? MB.esc(t) : "técnico a definir"}</span>`,
          `${x.m.id}: troca de ${MB.rotuloPeca(x.p)} no plano de hoje, técnico sugerido ${t || "a definir"}. Abrir cartão.`, "tecnico") };
    });
    P.fila.forEach(x => { if (!porId[x.m.id]) porId[x.m.id] = { cor: "--agua", fraco: true }; });
    return { porId, legenda: [["--laranja", "Troca no plano de hoje"], ["--agua", "Na fila (sem vaga)"]],
      nota: "Técnico sugerido: o da última manutenção registrada na máquina (o plano não atribui técnico)." };
  }

  // ---------------------------------------------------------------- HTML
  MB.dicaGemeo = m => {
    const p = MB.pecaMax(m), v = MB.pMax(m);
    return `<b>${MB.esc(m.id)}</b> · linha ${MB.esc(m.linha)}<br>${MB.rotuloPeca(p)}: <b>${MB.pct(v)}</b> (${MB.NOME_NIVEL[MB.nivel(v)]})<br><span class="nota">Clique para abrir o cartão</span>`;
  };

  function htmlTela(r, N) {
    const [dc, hc] = r.corte.split(" "), [dv, hv] = r.horizonte[1].split(" ");
    const plantas = [...new Set(r.maquinas.map(m => m.planta).filter(Boolean))].join(", ") || "SP-01";
    const sel = MB.seloPremissa();
    const fim30 = (r.dias_30d && r.dias_30d.length) ? r.dias_30d[r.dias_30d.length - 1] : dc;   // último dia de falhas encerrado
    // dia da previsão depois das últimas falhas conhecidas (ex.: 01/01/2024 com falhas até 29/09/2023): as séries da
    // simulação param no último dia com falhas, e os meses seguintes do gráfico não têm registro (não é "zero falha")
    const fimSeries = N.S.dias.length ? N.S.dias[N.S.dias.length - 1] : null;
    const semFalhasRecentes = !!(r.tem_rotulos && !r.tem_rotulo_hoje && r.fim_falhas);
    return `<div class="gemeo" id="gemeo">
      <div class="gemeo-mapa visor" id="gemeo-mapa"><div class="esqueleto-3d" aria-hidden="true"><span>Montando a Planta ${MB.esc(plantas)}…</span></div></div>

      <header class="gemeo-topo vidro-faixa">
        <a class="gemeo-marca" href="#/inicio" aria-label="MaBiYama, Planta ${MB.esc(plantas)}: início">
          <span class="gemeo-selo" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="3.2"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/></svg></span>
          <span class="nome">MaBiYama<i>.</i></span><span class="planta">Planta ${MB.esc(plantas)}</span></a>
        <button class="gemeo-busca vidro" type="button" id="gemeo-busca" aria-haspopup="dialog">${ic("busca")}<span>Buscar máquinas, linhas, telas…</span><kbd>Ctrl K</kbd></button>
        <div class="gemeo-ola"><b>${saudacao()}, gestor.</b><span>Previsão das <b>${hc}</b> de ${MB.data(dc)} · válida até ${hv} de ${ddmm(dv)}</span>${r.sem_falhas ? `<span class="aviso-base" title="${MB.esc(r.aviso_base || "")}" style="color:var(--atencao-texto);font-weight:600">Previsão sem histórico de falhas: qualidade reduzida</span>`
          : MB.semConferencia(r) ? `<span class="aviso-base" title="${MB.esc(MB.semConferencia(r))}">Sem falhas registradas para conferir este dia</span>` : ""}</div>
        <div class="gemeo-acoes">
          <button class="gemeo-icone vidro" type="button" id="gemeo-tema" aria-label="Alternar tema claro/escuro" title="Alternar tema">${ic("tema")}</button>
          <a class="gemeo-usuario vidro" href="#/login" title="Sair"><i>GM</i><span><b>Gestor</b><small>Manutenção · ${MB.esc(plantas)}</small></span></a>
        </div>
      </header>


      <button type="button" class="gemeo-vista vidro" id="gemeo-vista" aria-pressed="false">${ic("planta")}<span>Planta inteira</span></button>
      <div class="gemeo-camadas" role="group" aria-label="Camada do mapa">${CAMADAS.map(c =>
        `<button type="button" class="vidro" data-camada="${c.k}" aria-pressed="${c.k === "risco"}">${c.nome}</button>`).join("")}</div>
      <div class="gemeo-legenda vidro" id="gemeo-legenda" aria-live="polite"></div>

      <aside class="gemeo-direita" aria-label="Visão do dia">
        <section class="painel vidro gemeo-dia">
          <div class="painel-cab"><h2>Visão do dia</h2><a class="gemeo-icone pequeno" href="#/visao" aria-label="Abrir a Visão Geral" title="Visão Geral">${ic("abrir")}</a></div>
          <div class="kpis">
            <a class="kpi-g" href="#/maquinas" aria-label="Em risco alto: ${N.dia.emAlto} máquinas hoje. Abrir Máquinas.">
              <span class="r">Em risco alto ${ic("alerta")}</span>
              <span class="v"><b class="num" data-contar data-atraso="350" data-numero-dia="emAlto">${N.dia.emAlto}</b><small>máq.</small><em>hoje</em></span>
              ${sparkArea(N.S.alto, "alto")}</a>
            <a class="kpi-g" href="#/plano" aria-label="Trocas recomendadas hoje: ${N.dia.trocas}, de ${N.dia.vagas} vagas. Abrir o plano.">
              <span class="r">Trocas no plano ${ic("chave")}</span>
              <span class="v"><b class="num" data-contar data-atraso="420" data-numero-dia="trocas">${N.dia.trocas}</b><small>de ${N.dia.vagas} vagas</small><em>hoje</em></span>
              ${sparkPirulitos(N.S.trocas, "trocas")}</a>
            <div class="kpi-g kpi-dois-links">
              <a class="kpi-link-cartao" href="#/plano" aria-label="Economia esperada hoje: ${MB.reais(N.dia.economia)}, aproximação do cliente. Abrir o plano."></a>
              <span class="r">Economia esperada ${ic("moeda")}</span>
              <span class="v"><b class="num" data-contar data-atraso="490" data-numero-dia="economia">${MB.reais(N.dia.economia)}</b></span>
              ${sel}${sparkArea(N.S.economia, "economia")}
              <a class="kpi-link-extra" href="#/replay">ver dia a dia ${ic("abrir")}</a></div>
            <a class="kpi-g" href="#/historico" aria-label="Falhas nos 30 dias encerrados até ${ddmm(fim30)}: ${N.dia.falhas ?? "sem tabela de falhas"}. Abrir o histórico.">
              <span class="r">Falhas · 30 dias ${ic("queda")}</span>
              <span class="v"><b class="num" data-contar data-atraso="560" data-numero-dia="falhas">${N.dia.falhas ?? "–"}</b><small>até ${ddmm(fim30)}</small></span>
              ${sparkPirulitos(N.S.falhas, "falhas")}</a>
          </div>
          <p class="nota legenda-spark">${fimSeries && fimSeries !== r.hoje
            ? `Linhas e barras: 30 dias, dia a dia. Risco alto, trocas e economia vão até ${ddmm(fimSeries)}, o último dia com falhas conhecidas para a simulação.`
            : "Linhas e barras: os últimos 30 dias (dia a dia), hoje em destaque."}</p>
          <div class="kpi-g vagas-bloco" role="group" aria-label="Vagas do dia">
            <span class="r">Vagas do dia ${ic("grade")}</span>
            ${MB.htmlVagas(N.P, { compacto: true })}</div>
          <a class="kpi-g confianca-bloco" href="#/plano" aria-label="Quanto confiar no que o modelo pede. Abrir o plano.">
            <span class="r">Quanto confiar no modelo</span>
            ${MB.htmlConfianca(N.sim, r.modelo || {}, { compacto: true })}</a>
          <div class="plano-dia" id="gemeo-plano"></div>
        </section>
        <section class="painel vidro gemeo-alertas" aria-labelledby="gemeo-alertas-h">
          <div class="painel-cab"><h2 id="gemeo-alertas-h">Alertas recentes</h2><span class="nota">das ${hc}</span></div>
          <ul class="alertas" id="gemeo-alertas-lista"></ul>
        </section>
      </aside>

      <div class="gemeo-baixo">
        <section class="painel vidro gemeo-frota" aria-labelledby="gemeo-frota-h">
          <div class="painel-cab"><h2 id="gemeo-frota-h">Risco da frota</h2></div>
          <p class="sub">Maior risco de cada máquina até ${hv} de ${ddmm(dv)}</p>
          <div class="frota-corpo">${rosca(N.cont, r.maquinas.length)}
            <ul class="frota-lista">${[["alto", "Alto", "--critico"], ["medio", "Médio", "--atencao"], ["baixo", "Baixo", "--ok"]].map(([k, nome, tk]) =>
              `<li><i style="background:var(${tk})"></i><span>${nome}</span><b class="num">${N.cont[k]}</b><small class="num">${MB.pct(N.cont[k] / r.maquinas.length, 0)}</small></li>`).join("")}</ul></div>
        </section>
        <section class="painel vidro gemeo-falhas" aria-labelledby="gemeo-falhas-h">
          <div class="painel-cab"><div><h2 id="gemeo-falhas-h">Falhas por mês</h2>
            <p class="sub">${r.sem_falhas ? "Sem tabela de falhas nas bases enviadas" : `${N.barras.total} falhas nos últimos 12 meses`} · ${semFalhasRecentes
              ? `falhas registradas só até ${MB.data(r.fim_falhas.slice(0, 10))}: depois disso não há registro`
              : `${MESES[+r.corte.slice(5, 7) - 1]} até ${ddmm(r.corte)}`}</p></div>
            <a class="gemeo-icone pequeno" href="#/historico" aria-label="Abrir o histórico" title="Histórico">${ic("abrir")}</a></div>
          ${N.barras.html}
        </section>
      </div>

      <div class="gemeo-cartao vidro" id="gemeo-cartao" role="dialog" aria-modal="false" aria-labelledby="gemeo-cartao-h" hidden></div>
    </div>`;
  }

  // plano do dia (medidor) + ordem de serviço: dependem dos agendamentos
  function htmlPlano(r, N) {
    const rec = N.P.recomendadas, ag = N.agenda, feitas = rec.filter(x => ag.has(`${x.m.id}|${x.p}`)).length;
    const prox = rec.find(x => !ag.has(`${x.m.id}|${x.p}`)) || rec[0];
    const pct = rec.length ? Math.round(100 * feitas / rec.length) : 0;
    const os = prox ? (() => {
      const t = N.tec(prox.m.id);
      return `<div class="os">
        <span class="r">Ordem de serviço · ${ddmm(r.hoje)}</span>
        <b class="os-maq"><button type="button" class="link-maq" data-id="${prox.m.id}">${prox.m.id}</button> · ${MB.esc(MB.nomePeca(prox.p))} (${LETRA(prox.p)}) · Linha ${MB.esc(prox.m.linha.replace(/^L/, ""))}</b>
        <div class="tec" title="Técnico sugerido: o da última manutenção registrada na máquina (o plano não atribui técnico)"><i>${t ? MB.esc(t) : "?"}</i><span>Técnico sugerido<b>${t ? MB.esc(t) : "a definir"}</b></span></div>
        <div class="os-prog"><span>Trocas agendadas ${feitas}/${rec.length}</span><b class="num">${pct}%</b></div>
        <div class="segmentos" role="img" aria-label="${feitas} de ${rec.length} trocas agendadas">${rec.map(x =>
          `<i class="${ag.has(`${x.m.id}|${x.p}`) ? "feito" : ""}" title="${x.m.id} · ${MB.esc(MB.rotuloPeca(x.p))}"></i>`).join("")}</div></div>`;
    })() : `<div class="os vazio-os"><span class="r">Ordem de serviço · ${ddmm(r.hoje)}</span><b>Nenhuma troca recomendada hoje</b><span class="nota">Nenhuma peça tem economia esperada positiva.</span></div>`;
    return `<a class="medidor-bloco" href="#/plano" aria-label="Plano do dia: ${feitas} de ${rec.length} trocas agendadas. Abrir o plano.">
        <span class="r">Plano do dia ${ic("relogio")}</span>
        <div class="medidor-corpo">${medidorPlano(feitas, rec.length)}<span class="pct num">${rec.length ? pct + "%" : "–"}</span>
          <small>${feitas} de ${plural(rec.length, "troca", "trocas")}</small></div></a>${os}`;
  }

  function htmlAlertas(r, N, extra) {
    const [, hc] = r.corte.split(" "), d1 = r.horizonte[1].slice(0, 10);
    const al = [];
    // base sem falhas.csv: primeiro alerta da lista (também aparece no topo da tela)
    if (r.sem_falhas) al.push({ ic: "falha", tit: "Base sem histórico de falhas", txt: "Previsão sem histórico de falhas: qualidade reduzida. Envie falhas.csv em Configurações.", quando: hc, href: "#/config" });
    const altos = N.emAlto.sort((a, b) => MB.pMax(b) - MB.pMax(a));
    al.push({ ic: "modelo", tit: `Modelo das ${hc}`, txt: altos.length ? `${altos.map(m => `${m.id} (${MB.nomePeca(MB.pecaMax(m))})`).join(", ")} em risco alto` : "Nenhuma máquina em risco alto", quando: hc, id: altos[0] && altos[0].id });
    // o alerta abre os sensores da máquina, não o cartão de uma peça: não existe mapa de qual sensor monitora qual peça
    if (extra.sensor) al.push({ ic: "sensor", tit: `Leitura fora da faixa · ${extra.sensor.id}`, txt: `${MB.esc(MB.nomeSensor(extra.sensor.sensor))} da máquina: última leitura ${MB.num(extra.sensor.ultimo, 1)}, ${extra.sensor.acima ? "acima" : "abaixo"} da faixa normal (${MB.num(extra.sensor.faixa[0], 1)}–${MB.num(extra.sensor.faixa[2], 1)}). Não indica qual peça.`, quando: hc, href: `#/maquina/${encodeURIComponent(extra.sensor.id)}/sensores` });
    al.push({ ic: "plano", tit: "Plano do dia", txt: N.P.trocas ? `${plural(N.P.trocas, "troca", "trocas")} antes das 06:00 de ${ddmm(d1)} · ${MB.reais(N.P.economia)} de economia esperada` : "Nenhuma troca recomendada", quando: hc });
    const nGrade = r.maquinas.filter(m => m.grade_hoje).length;
    al.push({ ic: "grade", tit: "Grade de 15 dias", txt: `Próxima rodada: ${plural(nGrade, "visita preventiva", "visitas preventivas")} em ${ddmm(d1)} 06:00`, quando: hc });
    if (extra.falha) al.push({ ic: "falha", tit: `Última falha · ${extra.falha.maquina}`, txt: `${MB.rotuloPeca(extra.falha.peca)} · linha ${MB.esc(extra.falha.linha)}`, quando: MB.data(extra.falha.t, true).slice(0, 5) + " " + extra.falha.t.slice(11, 16), id: extra.falha.maquina });
    return al.map(a => `<li><span class="av ${a.ic}">${ic(a.ic)}</span><div><b>${a.href ? `<a class="link-maq" href="${a.href}">${MB.esc(a.tit)}</a>` : a.id ? `<button type="button" class="link-maq" data-id="${a.id}">${MB.esc(a.tit)}</button>` : MB.esc(a.tit)}</b><span>${a.txt}</span></div><small>${a.quando}</small></li>`).join("");
  }

  // cartão flutuante da máquina selecionada
  function htmlCartao(r, N, m) {
    const p = MB.pecaMax(m), v = m.p[p] || 0, nv = MB.nivel(v), c = MB.custosPeca(p);
    const evitado = v * c.corretiva, eco = MB.economiaTroca(p, v), sit = N.P.situacao(m, p);
    const chave = `${m.id}|${p}`, agendada = N.agenda.has(chave), t = N.tec(m.id);
    const selo = sit === "recomendada" ? `<span class="selo-troca">${ic("alerta")}Troca recomendada</span>` : sit === "fila" ? `<span class="selo-troca fila">Na fila (sem vaga hoje)</span>` : "";
    const pode = sit !== "nao";
    return `<div class="cartao-mini">
        <div class="visor cartao-visor" id="gemeo-mini"><div class="esqueleto-3d" aria-hidden="true"><span>Montando a bomba…</span></div></div>
        ${selo}<span class="dica-girar" aria-hidden="true">Arraste para girar</span>
        <button type="button" class="gemeo-icone pequeno fechar" id="gemeo-fechar" aria-label="Fechar o cartão (Esc)">${ic("fechar")}</button></div>
      <div class="cartao-corpo">
        <h2 id="gemeo-cartao-h">${m.id} · ${MB.esc(MB.nomePeca(p))}</h2>
        <p class="sub">Linha ${MB.esc(m.linha.replace(/^L/, ""))} · Peça ${LETRA(p)} · ${MB.esc(MB.conjuntoPeca(p))}${MB.estado.nomes && MB.estado.nomes[p] && MB.estado.nomes[p].provisorio ? " (nome provisório)" : ""}</p>
        <div class="risco-linha"><b class="num">${MB.pct(v, v < 0.01 ? 2 : null)}</b><span>de risco</span>${MB.seloNivel(v)}<small>até ${MB.data(r.horizonte[1], true).slice(0, 5)} ${r.horizonte[1].slice(11)}</small></div>
        <dl class="custos-cartao">
          <div><dt>Troca preventiva</dt><dd class="num">${MB.reais(c.preventiva)}</dd></div>
          <div><dt>Corretiva evitada <span class="nota">(${MB.pct(v, 0)} × ${MB.reais(c.corretiva)})</span></dt><dd class="num">${MB.reais(evitado)}</dd></div>
          <div class="eco"><dt>Economia esperada</dt><dd class="num ${eco > 0 ? "valor-positivo" : "valor-negativo"}">${eco > 0 ? "" : "−"}${MB.reais(Math.abs(eco))}</dd></div>
        </dl>
        <p class="fonte">${MB.seloPremissa()} custos por troca do cliente · técnico sugerido: <b>${t ? MB.esc(t) : "a definir"}</b></p>
        <div class="cartao-botoes">
          ${pode ? `<button type="button" class="botao-agendar${agendada ? " feito" : ""}" id="gemeo-agendar" aria-pressed="${agendada}">${ic(agendada ? "check" : "relogio")}${agendada ? "Agendada · desfazer" : `Agendar troca${t ? ` · ${MB.esc(t)}` : ""}`}</button>`
            : `<span class="nao-compensa">Troca não compensa hoje (economia ≤ 0)</span>`}
          <a class="botao-abrir" href="#/maquina/${m.id}">Abrir máquina${ic("abrir")}</a>
        </div>
      </div>`;
  }

  // ---------------------------------------------------------------- tela
  MB.telaInicio = async function (el) {
    const r = await MB.resumo();
    const [hist, sim] = await Promise.all([
      MB.historico().catch(() => ({ falhas: [], manutencoes: [] })),
      MB.estado.simulacao ? Promise.resolve(MB.estado.simulacao) : MB.json("/api/dados/simulacao").then(s => (MB.estado.simulacao = MB.prepararSimulacao(s))).catch(() => null),
    ]);
    MB.cabecalho("Início", "");
    const P = MB.planoHoje(r), L = MB.lim();
    const cont = { baixo: 0, medio: 0, alto: 0 };
    r.maquinas.forEach(m => cont[MB.nivel(MB.pMax(m))]++);
    const N = {
      P, cont, emAlto: r.maquinas.filter(m => MB.pMax(m) >= L.alto), S: series(r, sim, hist), sim, dia: MB.numerosDoDia(r, P),
      barras: barrasMes(hist, r), tec: tecnicos(hist), agenda: lerAgenda(r),
    };
    el.innerHTML = htmlTela(r, N);
    const raiz = el.querySelector(".gemeo"), mapa = raiz.querySelector("#gemeo-mapa"), cartao = raiz.querySelector("#gemeo-cartao");
    if (MB.movimentoReduzido()) raiz.classList.add("parado");
    const extra = {};
    const ultimaFalha = (hist.falhas || []).filter(f => !f.apos_corte).sort((a, b) => (a.t < b.t ? 1 : -1))[0];
    if (ultimaFalha) extra.falha = ultimaFalha;
    const pintarPlano = () => { raiz.querySelector("#gemeo-plano").innerHTML = htmlPlano(r, N); };
    const pintarAlertas = () => { raiz.querySelector("#gemeo-alertas-lista").innerHTML = htmlAlertas(r, N, extra); };
    pintarPlano(); pintarAlertas();

    // sensor da máquina de maior risco (alerta)
    const topo = [...r.maquinas].sort((a, b) => MB.pMax(b) - MB.pMax(a))[0];
    MB.maquina(topo.id).then(d => {
      const x = desvioSensores(d);
      if (x.fora > 0 && raiz.isConnected) { extra.sensor = { ...x, id: topo.id }; pintarAlertas(); }
    }).catch(() => {});

    // ---------------- área livre do mapa (fora dos painéis) para centrar a cena e o cartão
    const ehCelular = () => matchMedia("(max-width: 900px)").matches;
    let selId = null;
    // lida a cada quadro pela cena (rótulos e cartão): medida só quando o tamanho muda
    let cacheArea = null;
    const areaLivre = () => cacheArea || (cacheArea = medirArea());
    function medirArea() {
      const w = mapa.clientWidth, h = mapa.clientHeight;
      if (ehCelular()) return { x0: 0, y0: 60, x1: w, y1: h - 56, w, h: h - 116 };
      const dir = raiz.querySelector(".gemeo-direita").getBoundingClientRect(), baixo = raiz.querySelector(".gemeo-baixo").getBoundingClientRect();
      const trilho = document.querySelector(".menu-trilho").getBoundingClientRect(), topoR = raiz.querySelector(".gemeo-topo").getBoundingClientRect();
      const m0 = mapa.getBoundingClientRect();
      const a = { x0: trilho.right - m0.left + 12, y0: topoR.bottom - m0.top + 8, x1: dir.left - m0.left - 12, y1: baixo.top - m0.top - 8 };
      return { ...a, w: a.x1 - a.x0, h: a.y1 - a.y0 };
    }
    const centro = () => {
      const a = areaLivre();
      // cartão aberto: a máquina fica no primeiro terço e o cartão à direita dela
      const k = selId && !ehCelular() ? 0.3 : 0.5;
      return { x: a.x0 + a.w * k, y: a.y0 + a.h * (selId && !ehCelular() ? 0.55 : 0.5) };
    };

    // ---------------- cartão
    let mini = null, cena = null;
    function posicionarCartao() {
      if (cartao.hidden || ehCelular() || !selId) return;
      const a = areaLivre(), m0 = mapa.getBoundingClientRect();
      let pt = cena ? cena.ponto(selId) : null;
      if (!cena) {   // desenho 2D: ao lado do quadrado da máquina
        const el = mapa.querySelector(`.maq-2d[data-id="${selId}"]`);
        if (!el) return;
        const b = el.getBoundingClientRect();
        pt = { x: b.right - m0.left - 50, y: b.top + b.height / 2 - m0.top };
      }
      if (!pt) return;
      const w = cartao.offsetWidth, h = cartao.offsetHeight;
      const x = Math.min(Math.max(pt.x + 70, a.x0), a.x1 - w), y = Math.min(Math.max(pt.y - h * 0.45, a.y0 - 4), a.y1 + 160 - h);
      cartao.style.transform = `translate(${(x + m0.left).toFixed(0)}px, ${(y + m0.top).toFixed(0)}px)`;
    }
    function fecharCartao(voltar = true) {
      if (!selId) return;
      selId = null; cartao.hidden = true; cartao.innerHTML = "";
      if (mini && mini.liberar) mini.liberar(); mini = null;
      if (cena) { cena.limpar(voltar); cena.redesenhar(); }
      raiz.classList.remove("com-cartao");
    }
    async function abrirCartao(m, foco = true) {
      if (!m) { fecharCartao(); return; }
      if (mini && mini.liberar) mini.liberar(); mini = null;
      selId = m.id;
      cartao.innerHTML = htmlCartao(r, N, m);
      cartao.hidden = false;
      raiz.classList.add("com-cartao");
      cartao.querySelector("#gemeo-fechar").addEventListener("click", () => fecharCartao());
      const bt = cartao.querySelector("#gemeo-agendar");
      if (bt) bt.addEventListener("click", () => {
        const p = MB.pecaMax(m), k = `${m.id}|${p}`;
        N.agenda.has(k) ? N.agenda.delete(k) : N.agenda.add(k);
        gravarAgenda(r, N.agenda); pintarPlano();
        abrirCartao(m, false).then(() => cartao.querySelector("#gemeo-agendar")?.focus());
      });
      if (cena) { cena.selecionar(m.id, foco); cena.redesenhar(); }
      posicionarCartao();
      if (foco) cartao.querySelector("#gemeo-fechar").focus({ preventScroll: true });
      // a miniatura cria um segundo contexto WebGL (compila shaders): só depois do voo, para ele não engasgar
      if (foco && !MB.movimentoReduzido()) await new Promise(ok => setTimeout(ok, 900));
      if (selId !== m.id || !cartao.querySelector("#gemeo-mini")) return;
      mini = await MB.montarBombaCompacta(cartao.querySelector("#gemeo-mini"), m, { fps: 30 });
      if (selId !== m.id && mini && mini.liberar) { mini.liberar(); mini = null; }
    }
    const teclas = ev => {
      if (ev.key === "Escape" && selId && !document.getElementById("busca").open) { ev.preventDefault(); const id = selId; fecharCartao(); raiz.querySelector(`.pilula-maq[aria-label^="${id}"]`)?.focus(); }
    };
    document.addEventListener("keydown", teclas);
    MB.aoSair(() => { document.removeEventListener("keydown", teclas); if (mini && mini.liberar) mini.liberar(); });
    raiz.addEventListener("click", ev => {
      const b = ev.target.closest(".link-maq");
      if (b && b.dataset.id) { ev.preventDefault(); abrirCartao(r.maquinas.find(m => m.id === b.dataset.id)); }
    });

    // ---------------- camadas
    let camadaAtual = "risco";
    const legenda = raiz.querySelector("#gemeo-legenda");
    async function specCamada(k) {
      if (k === "grade") return camadaGrade(r);
      if (k === "tecnicos") return camadaTecnicos(r, P, N.tec);
      return camadaRisco(r, P);
    }
    async function trocarCamada(k) {
      camadaAtual = k;
      raiz.querySelectorAll("[data-camada]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.camada === k)));
      const s = await specCamada(k);
      if (camadaAtual !== k || !raiz.isConnected) return;
      legenda.innerHTML = `<div class="itens">${s.legenda.map(([tk, nome]) => `<span><i style="background:var(${tk})"></i>${nome}</span>`).join("")}</div><p>${s.nota}</p>`;
      if (cena) { cena.camada(s); if (selId) cena.selecionar(selId, false); }
      else if (plano2d) pintar2d(s);
    }
    raiz.querySelectorAll("[data-camada]").forEach(b => b.addEventListener("click", () => trocarCamada(b.dataset.camada)));

    // ---------------- vista: de perto (inicial) ou planta inteira
    const btVista = raiz.querySelector("#gemeo-vista");
    // o botão mostra a próxima vista: na planta inteira, "Vista de perto"; em qualquer outra, "Planta inteira"
    const pintarVista = m => {
      const planta = m === "planta";
      btVista.setAttribute("aria-pressed", String(planta));
      btVista.innerHTML = planta ? `${ic("perto")}<span>Vista de perto</span>` : `${ic("planta")}<span>Planta inteira</span>`;
    };
    btVista.addEventListener("click", () => {
      if (!cena) return;
      if (selId) fecharCartao(false);
      cena.vista(cena.modo() !== "planta" ? "planta" : "perto");
    });

    // ---------------- topo
    raiz.querySelector("#gemeo-busca").addEventListener("click", () => MB.abrirBusca());
    raiz.querySelector("#gemeo-tema").addEventListener("click", () => document.getElementById("tema").click());

    // ---------------- cena 3D (ou desenho 2D sem WebGL)
    let plano2d = null;
    const pintar2d = s => {
      mapa.querySelectorAll(".maq-2d").forEach(a => {
        const x = s.porId[a.dataset.id];
        const rect = a.querySelector("rect");
        if (rect) rect.style.fill = x && x.cor ? `var(${x.cor})` : "var(--metal-2)";
        a.classList.toggle("fraco", !x || !!x.fraco);
      });
    };
    const em2d = () => {
      if (cena) return;
      mapa.querySelector(".esqueleto-3d")?.remove();
      plano2d = MB.layoutFabrica(r.maquinas);
      MB.planta2d(mapa, plano2d, m => abrirCartao(m));
      raiz.classList.add("sem-3d");
      trocarCamada(camadaAtual);
    };
    const rotulo = `Planta em 3D com ${r.maquinas.length} bombas em ${new Set(r.maquinas.map(m => m.linha)).size} linhas. Em risco alto: ` +
      (N.emAlto.map(m => `${m.id} (${MB.pct(MB.pMax(m))})`).join(", ") || "nenhuma") + ". Use os botões de camada e as pílulas das máquinas para navegar pelo teclado.";
    if (!MB.temWebGL()) em2d();
    else {
      try {
        const opCena = {
          rotulo, aoFalhar: () => { cena = null; em2d(); },
          foco: topo.id,   // vista inicial de perto na máquina de maior risco
          areaLivre, centro,
          aoSelecionar: m => (m ? abrirCartao(m) : fecharCartao()),
          aposRender: posicionarCartao,
          aoMudarVista: pintarVista,   // a transição do login pode trocar a vista inicial (enquadrar)
        };
        // a planta montada no login (js/fabrica3d.js, MB.prepararFabrica), se houver; senão monta agora
        cena = (await MB.adotarFabrica(mapa, r, opCena)) || (await MB.montarFabrica(mapa, r, opCena));
        if (cena) trocarCamada("risco");
      } catch (e) {
        console.warn("Planta 3D indisponível, usando o desenho 2D:", e.message);
        cena = null; em2d();
      }
    }
    const ro = new ResizeObserver(() => { cacheArea = null; if (cena) cena.redesenhar(); posicionarCartao(); });
    ro.observe(raiz);
    MB.aoSair(() => ro.disconnect());
    // transição do login (js/briefing.js): a tela está montada; com planta 3D, a transição espera o primeiro quadro
    if (MB.briefing) MB.briefing.avisarInicio({ raiz, cena });
  };
})();
