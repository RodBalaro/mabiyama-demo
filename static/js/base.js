/* Base comum: estado, dados, limiares, formatação, cores e componentes pequenos. */
window.MB = (function () {
  const PECAS = ["peca_A", "peca_B", "peca_C", "peca_D"];
  const LETRA = p => p.replace("peca_", "");
  // níveis de risco das cores; a decisão de troca é pela economia esperada (decisao.js), com as premissas do cliente
  const PADRAO = { limiares: { medio: 0.05, alto: 0.20 } };
  const estado = { resumo: null, pecas: null, historico: null, maquinas: {}, config: null, premissas: null, nomes: null, graficos: [] };

  // ---------------------------------------------------------------- dados
  async function json(url, opcoes) {
    const r = await fetch(url, opcoes);
    if (!r.ok) {
      let msg = r.status === 404 ? "Arquivo de resultados não encontrado (404)." : `O servidor respondeu com erro (${r.status}).`;
      try { const j = await r.json(); msg = j.erro || msg; } catch (e) { /* sem corpo */ }
      throw new Error(msg);
    }
    return r.json();
  }
  // resumo.json (pipeline.gerar_jsons). Duas rodadas da grade de 15 dias com nomes parecidos:
  //   resumo.grade_hoje = a rodada que ABRE a janela da previsão (06:00 de D): { rodada, visitas, maquinas }. Ocupa as
  //     vagas do dia (MB.planoHoje) e aparece no cartão "Vagas do dia".
  //   m.grade_hoje (cada máquina em resumo.maquinas) = a rodada que FECHA a janela (06:00 de D+1): a "próxima
  //     rodada". É nela que o modelo prevê a falha. m.grade_amanha = a rodada seguinte (06:00 de D+2).
  //   resumo.rodadas_grade = { abre_janela, fecha_janela, seguinte }: as três datas, para as telas não calcularem.
  //   Nas telas, as rodadas têm o nome do horário (MB.rodadas): "visitas de agora", "próxima rodada", "rodada seguinte".
  async function resumo() { return estado.resumo || (estado.resumo = await json("/api/dados/resumo")); }
  async function pecas() { return estado.pecas || (estado.pecas = await json("/api/dados/pecas")); }
  async function historico() { return estado.historico || (estado.historico = await json("/api/dados/historico")); }
  async function maquina(id) { return estado.maquinas[id] || (estado.maquinas[id] = await json(`/api/dados/maquinas/${id}`)); }
  // depois de uma rodada do modelo: tudo que veio de /api/dados é relido. Inclui a simulação que a Início e a transição
  // do login guardam em estado.simulacao (sem isso, depois de rodar outro dia a Início continuava com as séries e o
  // "Quanto confiar" do dia anterior até recarregar a página)
  function limparCache() { estado.resumo = estado.pecas = estado.historico = estado.simulacao = null; estado.maquinas = {}; }

  async function carregarConfig() {
    let c = {};
    try { c = await json("/api/config"); } catch (e) { /* sem config salva */ }
    const l = c.limiares || {};
    estado.config = { limiares: { medio: l.medio ?? PADRAO.limiares.medio, alto: l.alto ?? PADRAO.limiares.alto } };
    [estado.premissas, estado.nomes] = await Promise.all([
      json("/api/premissas"),      // custos e capacidade do cliente (interface/config/premissas.json)
      json("/api/nomes-pecas"),    // nomes das peças (interface/config/pecas.json)
    ]);
    return estado.config;
  }
  async function salvarConfig(c) {
    estado.config = c;
    await json("/api/config", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(c) });
  }
  const lim = () => estado.config.limiares;

  // ---------------------------------------------------------------- risco
  function nivel(p) {
    if (p == null) return "baixo";
    return p >= lim().alto ? "alto" : p >= lim().medio ? "medio" : "baixo";
  }
  const NOME_NIVEL = { baixo: "Baixo", medio: "Médio", alto: "Alto" };
  const seloNivel = p => `<span class="nivel ${nivel(p)}">${NOME_NIVEL[nivel(p)]}</span>`;
  const pMax = m => Math.max(...PECAS.map(p => m.p[p] || 0));
  const pQualquer = m => 1 - PECAS.reduce((a, p) => a * (1 - (m.p[p] || 0)), 1);   // P(alguma peça falhar)
  const pecaMax = m => PECAS.reduce((a, p) => ((m.p[p] || 0) > (m.p[a] || 0) ? p : a), PECAS[0]);

  // ---------------------------------------------------------------- formatação
  function pct(p, casas) {
    if (p == null || isNaN(p)) return "–";
    const v = p * 100;
    if (casas == null) casas = v >= 10 ? 0 : v >= 1 ? 1 : v >= 0.1 ? 2 : 2;
    if (v === 0) return "0%";
    if (v > 0 && v < 0.01) return "<0,01%";
    return v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas }) + "%";
  }
  const num = (v, casas = 0) => v == null || isNaN(v) ? "–" :
    Number(v).toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
  const reais = v => v == null || isNaN(v) ? "–" : "R$ " + num(v, 0);
  function data(s, comHora) {
    if (!s) return "–";
    const [d, h] = s.split(" ");
    const [a, m, dia] = d.split("-");
    return `${dia}/${m}/${a}` + (comHora && h ? ` ${h}` : "");
  }
  const dataCurta = s => { const [, m, d] = s.split(" ")[0].split("-"); return `${d}/${m}`; };
  // As três rodadas da grade de 15 dias, nomeadas pelo horário ("29/09 06:00") e sempre do dia escolhido
  // (resumo.rodadas_grade; sem ela, contadas a partir de resumo.hoje). As telas usam estes nomes, nunca "hoje"/"amanhã":
  //   agora    = 06:00 de D   (resumo.grade_hoje): "visitas de agora", ocupam técnicos-vaga (cartão "Vagas do dia")
  //   proxima  = 06:00 de D+1 (m.grade_hoje): "próxima rodada", a que o modelo avalia
  //   seguinte = 06:00 de D+2 (m.grade_amanha): "rodada seguinte", risco só na previsão das 05:00 de D+1
  function rodadas(r = estado.resumo) {
    const R = (r && r.rodadas_grade) || {};
    const somar = (iso, n) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
    const dia = (s, n) => (s ? s.slice(0, 10) : r && r.hoje ? somar(r.hoje, n) : null);
    const dias = { agora: dia(R.abre_janela, 0), proxima: dia(R.fecha_janela, 1), seguinte: dia(R.seguinte, 2) };
    const h = iso => (iso ? `${dataCurta(iso)} 06:00` : "06:00");
    return { agora: h(dias.agora), proxima: h(dias.proxima), seguinte: h(dias.seguinte), dias };
  }
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const nomeModelo = s => String(s || "").replace("modelo_", "Modelo ").replace(/\b([a-d])$/i, x => x.toUpperCase())
    .replace("desconhecido", "Desconhecido");

  // ---------------------------------------------------------------- cores (lidas dos tokens CSS)
  const css = nome => getComputedStyle(document.documentElement).getPropertyValue(nome).trim();
  const corPeca = p => css(`--peca-${LETRA(p)}`);
  const SEQ = () => [0, 1, 2, 3, 4, 5, 6, 7].map(i => css(`--seq-${i}`));
  function corSeq(p) {   // escala em log: 0,1% → 60%
    const s = SEQ();
    if (p == null || p < 0.001) return s[0];
    const t = Math.min(1, Math.max(0, (Math.log10(p) + 3) / (Math.log10(0.6) + 3)));
    return s[1 + Math.min(6, Math.floor(t * 7))];
  }
  function luminancia(hex) {   // luminância relativa (WCAG)
    const h = hex.replace("#", "");
    const [r, g, b] = [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16) / 255)
      .map(c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  function textoSobre(hex) {   // texto escuro ou branco, o que der mais contraste sobre a célula
    const L = luminancia(hex), escuro = css("--marinho");
    return (L + 0.05) / (luminancia(escuro) + 0.05) >= 1.05 / (L + 0.05) ? escuro : "#ffffff";
  }
  // nomes das peças (interface/config/pecas.json): "Rolamentos (A)"; o conjunto vai no title
  const nomePeca = p => (estado.nomes && estado.nomes[p] ? estado.nomes[p].nome : `Peça ${LETRA(p)}`);
  const conjuntoPeca = p => (estado.nomes && estado.nomes[p] ? estado.nomes[p].conjunto : "");
  const rotuloPeca = p => `${nomePeca(p)} (${LETRA(p)})`;
  const marcaPeca = p => `<span class="marca-peca" title="Peça ${LETRA(p)} · ${esc(conjuntoPeca(p))}"><i style="background:${corPeca(p)}"></i>${esc(rotuloPeca(p))}</span>`;
  // uma linha quando o dia da previsão não tem falhas registradas para conferir ("" quando tem, ou quando a base
  // não tem tabela de falhas: esse caso tem o aviso próprio "previsão sem histórico de falhas")
  function semConferencia(r) {
    if (!r || !r.tem_rotulos || r.tem_rotulo_hoje) return "";
    return `Este dia não tem falhas registradas para conferir: as falhas conhecidas vão até ${data(r.fim_falhas, true)}.`;
  }

  // nome do sensor nas telas. A base só diz a grandeza da vibração; sensor_a..sensor_d viram números, nunca letras:
  // as peças se chamam A, B, C e D e um sensor com letra seria lido como "sensor da peça" (mesmo mapa de explicar.NOME_SENSOR)
  const NOME_SENSOR = { sensor_a: "Sensor 1", sensor_b: "Sensor 2", sensor_c: "Sensor 3", sensor_d: "Sensor 4",
                        sensor_b_aux: "Sensor 2 auxiliar", vibracao_mm_s: "Vibração (mm/s)" };
  const nomeSensor = sn => NOME_SENSOR[sn] || sn;

  // sensor mais fora da faixa normal da máquina na última leitura (IQR dos 30 dias que terminam 72h antes)
  function sensorEmDestaque(s, sensores = ["sensor_a", "sensor_b", "sensor_c", "sensor_d"]) {
    let melhor = sensores[0], maior = -1;
    sensores.forEach(sn => {
      const v = (s.valores[sn] || []).filter(x => x != null), fx = s.faixa_normal[sn] || [];
      if (!v.length || fx.length < 3) return;
      const desvio = Math.abs(v[v.length - 1] - fx[1]) / Math.max(fx[2] - fx[0], 1e-9);
      if (desvio > maior) { maior = desvio; melhor = sn; }
    });
    return melhor;
  }

  // ---------------------------------------------------------------- Chart.js
  function temaGraficos() {
    if (!window.Chart) return;
    Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
    Chart.defaults.font.size = 12;
    Chart.defaults.color = css("--texto-2");
    Chart.defaults.borderColor = css("--grade");
    Chart.defaults.plugins.legend.display = false;
    Chart.defaults.plugins.tooltip.backgroundColor = css("--cartao");
    Chart.defaults.plugins.tooltip.titleColor = css("--texto");
    Chart.defaults.plugins.tooltip.bodyColor = css("--texto");
    Chart.defaults.plugins.tooltip.borderColor = css("--borda");
    Chart.defaults.plugins.tooltip.borderWidth = 1;
    Chart.defaults.plugins.tooltip.padding = 10;
    Chart.defaults.plugins.tooltip.boxPadding = 4;
    Chart.defaults.plugins.tooltip.usePointStyle = true;
    // muda só as chaves, sem trocar o objeto: o Chart.js usa Object.keys(defaults.animation) para montar a config
    // de cada propriedade animada. Com um objeto novo ({ duration, easing }) a chave "type" some, a animação de cor
    // (hover nas barras) fica sem interpolador, lança "this._fn is not a function" dentro do requestAnimationFrame e
    // trava o animador global: todo gráfico criado depois fica em branco até recarregar a página
    Object.assign(Chart.defaults.animation, { duration: movimentoReduzido() ? 0 : 800, easing: "easeOutQuart" });
    Chart.defaults.maintainAspectRatio = false;
  }
  const movimentoReduzido = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  // descrição do gráfico para leitores de tela: título do cartão + séries + categorias
  function descreverGrafico(canvas, config) {
    const cartao = canvas.closest(".cartao");
    const h = canvas.closest("div:has(> h3), .cartao")?.querySelector("h3, h2");
    const titulo = h ? h.textContent.trim() : (cartao && cartao.querySelector("h2") ? cartao.querySelector("h2").textContent.trim() : "Gráfico");
    const d = config.data || {};
    const series = (d.datasets || []).map(x => x.label).filter(Boolean);
    const rotulos = (d.labels || []).map(l => Array.isArray(l) ? l.join(" ") : String(l));
    let txt = titulo;
    if (series.length) txt += `. Séries: ${series.join(", ")}`;
    if (rotulos.length) txt += rotulos.length <= 8 ? `. Categorias: ${rotulos.join(", ")}` : `. ${rotulos.length} pontos, de ${rotulos[0]} a ${rotulos[rotulos.length - 1]}`;
    return txt + ".";
  }

  function grafico(canvas, config) {
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", descreverGrafico(canvas, config));
    const g = new Chart(canvas, config);
    estado.graficos.push(g);
    // gráfico abaixo da dobra: refaz a animação de entrada quando ele aparece na tela
    if (!movimentoReduzido() && "IntersectionObserver" in window) {
      const r = canvas.getBoundingClientRect();
      if (r.top > window.innerHeight) {
        const io = new IntersectionObserver(es => {
          if (!es.some(e => e.isIntersecting)) return;
          io.disconnect();
          if (estado.graficos.includes(g)) { g.reset(); g.update(); }
        }, { threshold: 0.25 });
        io.observe(canvas);
        observadores.push(io);
      }
    }
    return g;
  }
  const observadores = [];
  function destruirGraficos() {
    observadores.splice(0).forEach(io => io.disconnect());
    estado.graficos.forEach(g => g.destroy()); estado.graficos = [];
  }

  // ---------------------------------------------------------------- componentes
  function medidor(p, cor) {   // semicírculo; o arco cresce com a probabilidade (escala linear 0–100%)
    const ang = Math.PI * Math.min(1, Math.max(0, p || 0));
    const r = 60, cx = 80, cy = 78;
    const x = cx - r * Math.cos(ang), y = cy - r * Math.sin(ang);
    const grande = 0;
    const arco = p > 0.001 ? `<path d="M ${cx - r} ${cy} A ${r} ${r} 0 ${grande} 1 ${x.toFixed(2)} ${y.toFixed(2)}" stroke="${cor}" stroke-width="12" fill="none" stroke-linecap="round"/>` : "";
    const marcas = ["medio", "alto"].map(k => {
      const a = Math.PI * lim()[k];
      const x1 = cx - (r - 10) * Math.cos(a), y1 = cy - (r - 10) * Math.sin(a);
      const x2 = cx - (r + 10) * Math.cos(a), y2 = cy - (r + 10) * Math.sin(a);
      return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="var(--texto-3)" stroke-width="1.5"/>`;
    }).join("");
    return `<div class="medidor"><svg viewBox="0 0 160 92" role="img" aria-label="Risco ${pct(p)}">
      <path d="M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}" stroke="var(--grade)" stroke-width="12" fill="none" stroke-linecap="round"/>
      ${arco}${marcas}</svg><div class="val num">${pct(p)}</div></div>`;
  }
  function minibarras(m) {
    return `<div class="minibarras" title="${PECAS.map(p => `${LETRA(p)}: ${pct(m.p[p])}`).join(" · ")}">` +
      PECAS.map(p => {
        const v = m.p[p] || 0;
        const h = v <= 0 ? 2 : Math.max(2, Math.min(26, 26 * (Math.log10(Math.max(v, 1e-4)) + 4) / 4));
        return `<span style="--cor:${corPeca(p)};height:${h.toFixed(1)}px"></span>`;
      }).join("") + "</div>";
  }
  function dica(ev, html) {
    const d = document.getElementById("dica");
    if (!html) { d.style.display = "none"; return; }
    d.innerHTML = html;
    d.style.display = "block";
    const x = Math.min(ev.clientX + 14, window.innerWidth - d.offsetWidth - 8);
    const y = Math.min(ev.clientY + 14, window.innerHeight - d.offsetHeight - 8);
    d.style.left = x + "px"; d.style.top = y + "px";
  }

  function baixarCSV(nome, linhas) {   // linhas: array de arrays (a primeira é o cabeçalho)
    const txt = linhas.map(l => l.map(v => {
      const s = v == null ? "" : String(v);
      return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    }).join(";")).join("\r\n");
    const blob = new Blob(["﻿" + txt], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = nome;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  const csvNum = (v, casas = 4) => v == null ? "" : Number(v).toFixed(casas).replace(".", ",");

  // tabela ordenável simples
  function ordenar(lista, chave, asc) {
    return [...lista].sort((a, b) => {
      const x = chave(a), y = chave(b);
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      return (x < y ? -1 : x > y ? 1 : 0) * (asc ? 1 : -1);
    });
  }

  // navegação por teclado nos elementos clicáveis que não são links/botões
  const CLICAVEIS = "tr.clicavel, td.celula, th.ordenavel";
  function acessibilizar(raiz) {
    raiz.querySelectorAll(CLICAVEIS).forEach(e => { if (!e.hasAttribute("tabindex")) e.tabIndex = 0; });
    raiz.querySelectorAll("th.ordenavel").forEach(th => {
      const seta = th.querySelector(".seta");
      const s = th.classList.contains("ativo") && seta ? (seta.textContent === "▲" ? "ascending" : "descending") : "none";
      th.setAttribute("aria-sort", s);
    });
    raiz.querySelectorAll("td.celula").forEach(td => {
      if (!td.hasAttribute("aria-label") && td.dataset.m)
        td.setAttribute("aria-label", `${td.dataset.m}, ${rotuloPeca(td.dataset.p)}: ${td.textContent.trim() || "menos de 0,1%"}`);
    });
    raiz.querySelectorAll("svg:not([role]):not([aria-hidden])").forEach(svg => svg.setAttribute("aria-hidden", "true"));
    // alternâncias: o botão ativo é anunciado como pressionado
    raiz.querySelectorAll(".alternancia button").forEach(b => {
      const v = String(b.classList.contains("ativo"));
      if (b.getAttribute("aria-pressed") !== v) b.setAttribute("aria-pressed", v);
    });
    // campos sem rótulo visível: nome acessível a partir do placeholder
    raiz.querySelectorAll("input:not([type=hidden]):not([type=checkbox]):not([aria-label]), select:not([aria-label])").forEach(c => {
      if (c.closest("label") || (c.id && raiz.querySelector(`label[for="${c.id}"]`))) return;
      const nome = c.placeholder || c.dataset.rotulo;
      if (nome) c.setAttribute("aria-label", nome);
    });
  }
  function ativarComTeclado(ev) {
    if (ev.key !== "Enter" && ev.key !== " ") return;
    const alvo = ev.target.closest && ev.target.closest(CLICAVEIS);
    if (!alvo || alvo !== ev.target) return;   // links e botões dentro da linha seguem o padrão do navegador
    ev.preventDefault();
    const chave = alvo.matches("th.ordenavel") ? alvo.dataset.k : null;
    const tabela = alvo.closest("table");
    alvo.click();
    if (chave && tabela && tabela.isConnected) {   // a tabela é redesenhada: devolve o foco à mesma coluna
      acessibilizar(tabela);   // antes do MutationObserver, para o cabeçalho novo já ter tabindex
      const novo = tabela.querySelector(`th.ordenavel[data-k="${chave}"]`);
      if (novo) novo.focus();
    }
  }

  // ciclo de vida da tela: o que precisa ser solto ao trocar de tela (cenas 3D, ouvintes, temporizadores)
  const limpezas = [];
  let geracao = 0;
  const aoSair = fn => { limpezas.push(fn); };
  function sair() {
    geracao++;
    while (limpezas.length) { try { limpezas.pop()(); } catch (e) { console.error(e); } }
  }
  const geracaoTela = () => geracao;

  function cabecalho(titulo, sub) {
    document.getElementById("titulo").textContent = titulo;
    document.title = `${titulo} · MaBiYama`;   /* cada tela com o próprio título na aba e no leitor de tela */
    document.getElementById("subtitulo").innerHTML = sub || "";
  }

  return {
    PECAS, LETRA, estado, json, resumo, pecas, historico, maquina, limparCache, carregarConfig, salvarConfig, lim,
    nivel, NOME_NIVEL, seloNivel, pMax, pQualquer, pecaMax, pct, num, reais, data, dataCurta, rodadas, esc, nomeModelo,
    css, corPeca, corSeq, SEQ, textoSobre, marcaPeca, nomePeca, conjuntoPeca, rotuloPeca, nomeSensor, sensorEmDestaque, semConferencia, temaGraficos, grafico, destruirGraficos, medidor, minibarras,
    dica, baixarCSV, csvNum, ordenar, cabecalho, PADRAO, acessibilizar, ativarComTeclado, movimentoReduzido,
    aoSair, sair, geracaoTela,
  };
})();
