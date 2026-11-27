/* Premissas do cliente (interface/config/premissas.json): custo de cada troca, técnico e capacidade da equipe.
   Os custos por troca já incluem peça e mão de obra. Não há custo de parada: a máquina não para quando a peça
   falha (opera degradada até a ronda das 06:00) nem na troca preventiva, que entra na programação do dia. */
(function () {
  const P = () => MB.estado.premissas;
  const FONTE_CLIENTE = "cliente (aproximação)";

  // custos em uso de uma peça (R$ por troca)
  MB.custosPeca = p => {
    const c = P().custos[p];
    return { preventiva: c.preventiva.valor, corretiva: c.corretiva.valor,
             cliente: c.preventiva.fonte === FONTE_CLIENTE && c.corretiva.fonte === FONTE_CLIENTE };
  };
  MB.tecnicoHora = () => P().tecnico_hora.valor;
  MB.capacidade = () => {
    const c = P().capacidade_equipe;
    return { minimo: c.minimo.valor, maximo: c.maximo.valor, padrao: c.padrao.valor };
  };
  MB.premissasDoCliente = () => {   // nenhum valor editado na interface?
    const p = P();
    return Object.values(p.custos).every(t => t.preventiva.fonte === FONTE_CLIENTE && t.corretiva.fonte === FONTE_CLIENTE) &&
      p.tecnico_hora.fonte === FONTE_CLIENTE && Object.values(p.capacidade_equipe).every(x => x.fonte === FONTE_CLIENTE);
  };
  // selo de tudo que vem de premissa
  MB.seloPremissa = (fonte = FONTE_CLIENTE) => fonte === FONTE_CLIENTE
    ? '<span class="etiqueta estimativa" title="Valor enviado pelo cliente: é uma aproximação">aproximação do cliente</span>'
    : `<span class="etiqueta cinza" title="${MB.esc(fonte)}">editado</span>`;
  MB.FONTE_CLIENTE = FONTE_CLIENTE;
  MB.seloSeEditado = fonte => (fonte === FONTE_CLIENTE ? "" : MB.seloPremissa(fonte));   // campo a campo: só marca o que mudou

  // ---------------------------------------------------------------- regra de decisão
  // Para cada máquina e peça do dia, com a probabilidade calibrada v:
  //   custo esperado de não trocar = v × corretiva;  custo de trocar hoje = preventiva;
  //   economia esperada = v × corretiva − preventiva  →  trocar quando > 0, isto é, v > preventiva ÷ corretiva.
  MB.limiarTroca = p => { const c = MB.custosPeca(p); return c.preventiva / c.corretiva; };
  MB.economiaTroca = (p, v) => { const c = MB.custosPeca(p); return v * c.corretiva - c.preventiva; };

  // Regra de capacidade (a mesma no plano de hoje, na simulação e no replay):
  //   vagas do dia para o modelo = capacidade − visitas da rodada da grade às 06:00 de D. Cada visita ocupa um
  //   técnico-vaga, troque ele peça ou não: a visita já é uma intervenção.
  //   Exceção: troca pedida numa máquina que já tem visita nessa rodada é feita na própria visita ("aproveitar a
  //   visita das 06:00") e não ocupa vaga.
  // Ordena os candidatos (economia > 0) pela economia; cada um entra se aproveita a visita ou se ainda há vaga; o
  // resto fica "na fila". `naVisita(x)` diz se o item é de uma máquina da rodada das 06:00 de D.
  // o.regraAntiga (só para comparar no relatório, ferramentas/simulacao.js): vagas = capacidade − trocas reais da
  // grade no dia, sem a exceção (a regra até 26/11/2026).
  MB.decidir = function (itens, vagas, naVisita = () => false) {
    const candidatos = itens.filter(x => x.saldo > 0).sort((a, b) => b.saldo - a.saldo);
    const n = Math.max(0, Math.floor(vagas));
    const recomendadas = [], fila = [];
    let usadas = 0;
    candidatos.forEach(x => {
      if (naVisita(x)) { x.aproveita = true; recomendadas.push(x); }
      else if (usadas < n) { x.aproveita = false; usadas++; recomendadas.push(x); }
      else fila.push(x);
    });
    return { candidatos, recomendadas, fila, usadas, aproveitadas: recomendadas.length - usadas, livres: n - usadas };
  };

  // Plano de hoje: todas as máquinas × peças com a probabilidade de hoje (resumo.json) e as vagas do dia
  // (capacidade − visitas da rodada da grade às 06:00 de hoje, resumo.grade_hoje). Atenção: resumo.grade_hoje é a
  // rodada que ABRE a janela (06:00 de D); m.grade_hoje de cada máquina é a que FECHA (06:00 de D+1).
  MB.planoHoje = function (r, capacidade) {
    const cap = capacidade ?? MB.capacidade().padrao;
    const G = r.grade_hoje || {};
    const visitadas = new Set(G.maquinas || []);
    const visitas = G.visitas ?? visitadas.size;
    const vagas = Math.max(0, cap - visitas);
    const itens = r.maquinas.flatMap(m => MB.PECAS.map(p => {
      const v = m.p[p] || 0, c = MB.custosPeca(p);
      return { m, p, v, troca: c.preventiva, corretiva: c.corretiva, evitado: v * c.corretiva, saldo: MB.economiaTroca(p, v) };
    }));
    const d = MB.decidir(itens, vagas, x => visitadas.has(x.m.id));
    const soma = (lst, k) => lst.reduce((a, x) => a + x[k], 0);
    const situacao = new Map();
    d.recomendadas.forEach(x => situacao.set(`${x.m.id}|${x.p}`, "recomendada"));
    d.fila.forEach(x => situacao.set(`${x.m.id}|${x.p}`, "fila"));
    return {
      cap, visitas, visitadas: [...visitadas].sort(), rodada: G.rodada || null, vagas, itens, ...d,
      trocas: d.recomendadas.length,   // usadas (ocupam vaga) + aproveitadas (na visita das 06:00)
      custo: soma(d.recomendadas, "troca"), evitadas: soma(d.recomendadas, "v"), evitado: soma(d.recomendadas, "evitado"),
      economia: soma(d.recomendadas, "saldo"), perdida: soma(d.fila, "saldo"),
      situacao: (m, p) => situacao.get(`${m.id}|${p}`) || "nao",   // "recomendada" | "fila" | "nao"
      aproveita: (m, p) => d.recomendadas.some(x => x.m.id === m.id && x.p === p && x.aproveita),
    };
  };

  // ---------------------------------------------------------------- simulação no período avaliado (simulacao.json)
  // Política atual: só a grade de 15 dias; toda falha real custa a corretiva da peça.
  // Política com o modelo: a grade + as trocas recomendadas de cada dia, com a MESMA regra do plano de hoje
  // (MB.decidir: vagas = capacidade − visitas da rodada das 06:00 de D, `sim.visitas`; troca numa máquina dessa
  // rodada aproveita a visita e não ocupa vaga). A falha do dia D (06:00 de D a 06:00 de D+1) conta como evitada se
  // a peça foi trocada naquela máquina em D; aí custa só a preventiva, já paga. As trocas reais da grade custam a
  // preventiva nas duas políticas.
  // o: { cap, detalhe, regraAntiga }. Com detalhe: true, devolve também `dias`, o mesmo cálculo dia a dia (replay):
  // a soma dos dias é, por construção, o total da simulação. regraAntiga: só para o relatório (ver MB.decidir).
  MB.simular = function (sim, o = {}) {
    const P = MB.PECAS, nd = sim.dias.length;
    const cap = o.cap ?? MB.capacidade().padrao;
    const antiga = !!o.regraAntiga;
    if (!antiga && !sim.visitas) throw new Error("simulacao.json sem as visitas da grade: rode o modelo de novo (Configurações)");
    const custo = P.map(p => { const c = MB.custosPeca(p); return { prev: c.preventiva, corr: c.corretiva }; });
    const porDia = Array.from({ length: nd }, () => []), falhasDia = Array.from({ length: nd }, () => []);
    sim.candidatos.forEach(([d, m, k, v]) => { const s = MB.economiaTroca(P[k], v); if (s > 0) porDia[d].push({ m, k, saldo: s, s, v }); });
    sim.falhas.forEach(([d, m, k]) => falhasDia[d].push([m, k]));
    const pp = P.map(() => ({ atual: 0, modelo: 0, grade: 0, falhas: 0, evitadas: 0, extras: 0, fila: 0, aproveitadas: 0 }));
    const serie = { dias: sim.dias, atual: [], modelo: [], trocas: [], economiaEsperada: [] };
    let acA = 0, acM = 0, visitasTot = 0;
    const detalhe = o.detalhe ? [] : null;
    for (let d = 0; d < nd; d++) {
      const a0 = acA, m0 = acM;
      const g = sim.grade[d];
      g.forEach((n, k) => { const v = n * custo[k].prev; pp[k].grade += n; pp[k].atual += v; pp[k].modelo += v; acA += v; acM += v; });
      const visitadas = new Set(antiga ? [] : sim.visitas[d]);
      const ocupadas = antiga ? g.reduce((a, b) => a + b, 0) : visitadas.size;
      visitasTot += ocupadas;
      const vagas = Math.max(0, cap - ocupadas);
      const dec = MB.decidir(porDia[d], vagas, x => visitadas.has(x.m));
      const rec = dec.recomendadas, lst = dec.candidatos;
      dec.fila.forEach(x => { pp[x.k].fila++; });
      const trocadas = new Set(rec.map(x => `${x.m}|${x.k}`));
      rec.forEach(x => { pp[x.k].extras++; if (x.aproveita) pp[x.k].aproveitadas++; pp[x.k].modelo += custo[x.k].prev; acM += custo[x.k].prev; });
      serie.trocas.push(rec.length); serie.economiaEsperada.push(rec.reduce((a, x) => a + x.s, 0));
      falhasDia[d].forEach(([m, k]) => {
        pp[k].falhas++; pp[k].atual += custo[k].corr; acA += custo[k].corr;
        if (trocadas.has(`${m}|${k}`)) pp[k].evitadas++;
        else { pp[k].modelo += custo[k].corr; acM += custo[k].corr; }
      });
      serie.atual.push(acA); serie.modelo.push(acM);
      if (detalhe) {
        detalhe.push({
          d, dia: sim.dias[d], vagas, fila: lst.length - rec.length, usadas: dec.usadas, aproveitadas: dec.aproveitadas,
          livres: dec.livres, visitas: antiga ? null : [...visitadas],
          grade: g.slice(), gradeCusto: g.reduce((a, n, k) => a + n * custo[k].prev, 0),
          gradeMaquinas: (sim.grade_maquinas && sim.grade_maquinas[d]) || null,
          recomendadas: rec.map(x => ({ m: x.m, k: x.k, v: x.v, s: x.s, aproveita: x.aproveita, falhou: falhasDia[d].some(([m, k]) => m === x.m && k === x.k) })),
          falhas: falhasDia[d].map(([m, k]) => ({ m, k, evitada: trocadas.has(`${m}|${k}`) })),
          atual: acA - a0, modelo: acM - m0,
        });
      }
    }
    const soma = k => pp.reduce((a, x) => a + x[k], 0);
    return {
      cap, regraAntiga: antiga, atual: acA, modelo: acM, economia: acA - acM, visitas: visitasTot,
      falhas: soma("falhas"), evitadas: soma("evitadas"), extras: soma("extras"), grade: soma("grade"), fila: soma("fila"),
      aproveitadas: soma("aproveitadas"),
      porPeca: Object.fromEntries(P.map((p, k) => [p, { ...pp[k], economia: pp[k].atual - pp[k].modelo }])), serie,
      custos: custo, dias: detalhe,
    };
  };

  // ---------------------------------------------------------------- técnico sugerido (Início e ordens de serviço)
  // O da última manutenção registrada na máquina; com duas no mesmo horário, vale a primeira da lista. O plano não
  // atribui técnico: é só uma sugestão.
  MB.tecnicoSugerido = function (manutencoes) {
    const ult = {};
    (manutencoes || []).forEach(e => { if (e.tecnico && (!ult[e.maquina] || e.t > ult[e.maquina].t)) ult[e.maquina] = e; });
    return id => (ult[id] ? ult[id].tecnico : null);
  };

  // ---------------------------------------------------------------- ressalva da simulação (uma linha, sempre visível)
  // Período em meses a partir de simulacao.json; "não é teste cego" quando o período cruza o avaliado do modelo
  // unificado, cujos pesos foram escolhidos com as datas da validação, inclusive esse período.
  MB.ressalvaSimulacao = function (sim, meta = {}) {
    const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
    const mesAno = d => { const [a, m] = d.split("-"); return [MESES[+m - 1], a]; };
    const [m0, a0] = mesAno(sim.dias[0]), [m1, a1] = mesAno(sim.dias[sim.dias.length - 1]);
    const meses = a0 !== a1 ? `${m0}/${a0}–${m1}/${a1}` : m0 === m1 ? `${m0}/${a0}` : `${m0}–${m1}/${a0}`;
    const naoCego = !!meta.observacao_teste && meta.teste && sim.dias[0] <= meta.teste[1];
    return `Simulação sobre ${meses} com custos ${MB.premissasDoCliente() ? "aproximados do cliente" : "editados em Configurações"}.
      ${naoCego ? "Não é teste cego e supõe" : "Supõe"} que a troca na véspera evita a falha e custa só a preventiva.`;
  };

  // ---------------------------------------------------------------- confiança do modelo em linguagem de gestor
  // Tudo sai de MB.simular (mesma regra do plano, falhas reais do período): trocas pedidas = trocas recomendadas
  // fora da grade; acertos = pedidas em que a peça falhou de fato naquela máquina e dia (= falhas evitadas).
  MB.confianca = function (sim, o = {}) {
    const R = MB.simular(sim, o);
    const pecas = MB.PECAS.map(p => {
      const x = R.porPeca[p];
      return { p, pedidas: x.extras, acertos: x.evitadas, falhas: x.falhas, taxa: x.extras ? x.evitadas / x.extras : null };
    });
    const comTaxa = pecas.filter(x => x.taxa != null);
    const taxas = comTaxa.map(x => Math.round(100 * x.taxa));   // compara no que a tela mostra (% inteiro)
    const max = Math.max(...taxas), min = Math.min(...taxas);
    return {
      cap: R.cap, dias: sim.dias, pedidas: R.extras, acertos: R.evitadas, falhas: R.falhas,
      taxa: R.extras ? R.evitadas / R.extras : null, cobertura: R.falhas ? R.evitadas / R.falhas : null, pecas,
      mais: max > min ? comTaxa.filter(x => Math.round(100 * x.taxa) === max).map(x => x.p) : [],
      menos: max > min ? comTaxa.filter(x => Math.round(100 * x.taxa) === min).map(x => x.p) : [],
    };
  };

  // cartão "Vagas do dia" (Plano e Início): a conta das vagas com os números do plano (MB.planoHoje) e da API
  // (resumo.grade_hoje: a rodada que abre a janela, 06:00 de hoje). Ao passar o mouse em "N visitas", os ids.
  // O nome da rodada é o mesmo do painel "Dias de grade" (Visão Geral): "visitas de agora (dd/mm 06:00)".
  MB.htmlVagas = function (P, o = {}) {
    const hora = P.rodada ? `${MB.dataCurta(P.rodada)} 06:00` : MB.rodadas().agora;
    const ids = P.visitadas.length ? P.visitadas.join(", ") : "nenhuma máquina";
    const visitas = MB.comDica(`<b class="num">${P.visitas}</b> visita${P.visitas === 1 ? "" : "s"} de agora`, `Visitas de agora (${hora}): ${ids}`);
    const cheio = P.visitas >= P.cap ? " (as visitas já ocupam a equipe toda)" : "";
    const conta = `<b class="num">${P.cap}</b> técnicos-vaga − ${visitas} (${hora}) = <b class="num">${P.vagas}</b> para o modelo${cheio}`;
    const uso = `<b class="num">${P.usadas}</b> usada${P.usadas === 1 ? "" : "s"}, <b class="num">${P.livres}</b> livre${P.livres === 1 ? "" : "s"}` +
      (P.aproveitadas ? ` · <b class="num">${P.aproveitadas}</b> troca${P.aproveitadas === 1 ? "" : "s"} nas visitas de agora, sem vaga` : "") +
      (P.fila.length ? ` · ${P.fila.length} na fila` : "");
    return `<p class="vagas-conta">${conta}</p><p class="vagas-uso">${uso}</p>`;
  };

  // ---------------------------------------------------------------- "Por que esta máquina?" (Detalhe e Plano)
  // m.porque[p] (resumo.json, interface/explicar.py): até 3 motivos em linguagem de gestor, escolhidos pelas
  // contribuições (SHAP, pred_contrib) dos membros LightGBM do próprio modelo, e os detalhes técnicos. Só dados até
  // as 05:00 do dia. Motivo de sensor fala da máquina, nunca da peça. Máquina fora da próxima rodada da grade (06:00 de D+1): o modelo usa
  // a taxa fora da grade e não há contribuição a explicar.
  MB.htmlPorque = function (m, p, o = {}) {
    const x = m.porque && m.porque[p];
    const prox = MB.rodadas().proxima;
    const ctx = m.grade_hoje
      ? `Esta máquina está na próxima rodada da grade (${prox}): é nela que uma falha seria constatada, e o modelo só dá risco relevante às máquinas nessa situação.`
      : `Fora da próxima rodada da grade (${prox}): fora da grade o modelo usa a taxa de falha fora da grade, muito baixa.`;
    if (!x || !x.motivos || !x.motivos.length) {
      return `<div class="porque${o.compacto ? " compacto" : ""}">${o.compacto ? "" : `<h3 class="subtitulo">Por que esta máquina?</h3>`}
        <p class="nota" style="margin:0">${m.grade_hoje ? "O modelo não registrou motivo que puxe o risco desta peça para cima." : ctx}</p></div>`;
    }
    const lista = x.motivos.map(t => `<li>${MB.esc(t)}</li>`).join("");
    const sinal = c => `${c > 0 ? "+" : ""}${MB.num(c, 3)}`;
    const valor = val => (val == null ? "–" : typeof val === "number" ? MB.num(val, 2) : MB.esc(val));
    const tec = o.compacto ? `<details class="tecnico"><summary>Detalhes técnicos</summary><p>Contribuições (log-odds) dos membros LightGBM do modelo,
      ponderadas pelo peso na nota final; positivo puxa o risco para cima: ${x.tecnico.map(([v, val, c]) => `<code>${MB.esc(v)}</code> = ${valor(val)} (${sinal(c)})`).join(" · ")}.</p></details>`
      : `<details class="tecnico"><summary>Detalhes técnicos</summary>
      <p>Contribuições (log-odds) dos membros LightGBM do modelo, ponderadas pelo peso de cada membro na nota final da peça; os outros membros da
        mistura (RandomForest, CatBoost, regressões) não entram. Positivo puxa o risco para cima. Variáveis calculadas com dados até as 05:00.</p>
      <table class="compacta"><thead><tr><th>Variável</th><th class="dir">Valor</th><th class="dir">Contribuição</th></tr></thead><tbody>${x.tecnico.map(([v, val, c]) =>
        `<tr><td><code>${MB.esc(v)}</code></td><td class="dir num">${valor(val)}</td><td class="dir num">${sinal(c)}</td></tr>`).join("")}</tbody></table></details>`;
    return `<div class="porque${o.compacto ? " compacto" : ""}">
      ${o.compacto ? `<span class="porque-rotulo">Por que:</span>` : `<h3 class="subtitulo">Por que esta máquina? <span class="nota">${MB.esc(MB.rotuloPeca(p))}</span></h3>`}
      <ul class="porque-lista">${lista}</ul>
      ${o.compacto ? "" : `<p class="nota" style="margin:4px 0 0">${ctx}</p>`}
      ${tec}</div>`;
  };

  // texto com dica ao passar o mouse ou focar pelo teclado (a dica também vai para o leitor de tela)
  MB.comDica = (html, dica) => `<span class="tem-dica" tabindex="0" data-dica="${MB.esc(dica)}">${html}<span class="visualmente-oculto">: ${MB.esc(dica)}</span></span>`;

  // simulacao.json de uma rodada anterior à regra de vagas por visita (sem `visitas`): as telas pedem para rodar de novo
  MB.prepararSimulacao = sim => (sim && sim.disponivel && !Array.isArray(sim.visitas)
    ? { disponivel: false, motivo: "Resultados gerados antes da regra de vagas por visita da grade: rode o modelo de novo em Configurações para refazer a simulação." }
    : sim);

  // bloco pronto para Início (compacto) e Plano. Sem simulação (sem falhas reais), diz por quê.
  MB.htmlConfianca = function (sim, meta, o = {}) {
    if (!sim || !sim.disponivel) {
      return `<p class="nota">${MB.esc((sim && sim.motivo) || "Sem simulação: rode o modelo com a tabela de falhas.")}</p>`;
    }
    const C = MB.confianca(sim, o), pct = v => (v == null ? "–" : MB.pct(v, 0));
    const nomes = ps => ps.map(p => MB.rotuloPeca(p)).join(" e ");
    const frase1 = `Das <b class="num">${C.pedidas}</b> trocas que o modelo pediu, <b class="num">${C.acertos}</b> eram falha de verdade (<b class="num">${pct(C.taxa)}</b>).`;
    const frase2 = `Das <b class="num">${C.falhas}</b> falhas do período, o plano evitou <b class="num">${C.acertos}</b>.`;
    const chips = C.pecas.map(x => {
      const tag = C.mais.includes(x.p) ? "mais confiável" : C.menos.includes(x.p) ? "menos confiável" : "";
      return `<li class="${tag ? (C.mais.includes(x.p) ? "mais" : "menos") : ""}" title="${MB.esc(MB.rotuloPeca(x.p))}: ${x.acertos} de ${x.pedidas} trocas pedidas eram falha${tag ? ` · ${tag}` : ""}">
        ${o.compacto ? `<span class="marca-peca"><i style="background:${MB.corPeca(x.p)}"></i>${MB.esc(MB.nomePeca(x.p))}</span>` : MB.marcaPeca(x.p)} <b class="num">${pct(x.taxa)}</b>${o.compacto ? "" : ` <span class="nota num">${x.acertos} de ${x.pedidas}</span>${tag ? ` <span class="etiqueta${C.mais.includes(x.p) ? "" : " cinza"}">${tag}</span>` : ""}`}</li>`;
    }).join("");
    const curtos = ps => ps.map(p => MB.nomePeca(p)).join(" e ");
    const destaque = !C.mais.length ? "As quatro peças têm a mesma taxa."
      : o.compacto ? `Mais confiável: ${curtos(C.mais)} · menos: ${curtos(C.menos)}.`
      : `Mais confiável: ${nomes(C.mais)}. Menos confiável: ${nomes(C.menos)}.`;
    const tecnico = `<details class="tecnico"><summary>Detalhes técnicos</summary><p>Precisão do plano = trocas pedidas que eram falha ÷ trocas pedidas
      (${pct(C.taxa)}); cobertura (recall) = falhas evitadas ÷ falhas do período (${pct(C.cobertura)}). Calculadas com a mesma regra do plano
      (economia esperada &gt; 0, ordem pela economia, vagas = capacidade ${C.cap} − visitas da rodada da grade às 06:00 do dia; troca numa máquina
      dessa rodada aproveita a visita e não ocupa vaga), sobre ${C.dias.length} dias
      com falhas reais (${MB.data(C.dias[0])} a ${MB.data(C.dias[C.dias.length - 1])}). Mudam quando o modelo, os custos ou a capacidade mudam.</p></details>`;
    return `<div class="confianca${o.compacto ? " compacta" : ""}">
      <p class="confianca-frase">${frase1} ${frase2}</p>
      <ul class="confianca-pecas" aria-label="Trocas pedidas que eram falha, por peça">${chips}</ul>
      <p class="nota">${destaque}</p>
      <p class="${o.compacto ? "nota" : "aviso alerta"} confianca-ressalva">${MB.ressalvaSimulacao(sim, meta)}</p>
      ${o.compacto ? "" : tecnico}</div>`;
  };
})();
