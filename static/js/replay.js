/* Replay de um dia passado (#/replay ou #/replay/AAAA-MM-DD): o que a grade de 15 dias fez sozinha e o que o plano com o
   modelo teria feito, num dia com falhas reais conhecidas. É a simulação do Plano (MB.simular, mesma regra, mesmos
   custos e a capacidade do Plano) aberta dia a dia: a soma dos dias é o total da simulação. Vagas de cada dia =
   capacidade − visitas da rodada da grade às 06:00 (calendário inferido); troca numa máquina dessa rodada aproveita a
   visita e não ocupa vaga. As falhas reais são só verificação (o modelo não as usou para prever). */
MB.telaReplay = async function (el, arg) {
  const r = await MB.resumo();
  let sim = null;
  try { sim = MB.prepararSimulacao(await MB.json("/api/dados/simulacao")); } catch (e) { /* sem simulação */ }
  MB.cabecalho("Replay de um dia passado", "O que a grade de 15 dias fez e o que o plano com o modelo teria feito, num dia com falhas reais conhecidas");
  if (!sim || !sim.disponivel || !sim.dias.length) {
    el.innerHTML = `<div class="cartao vazio">${MB.esc((sim && sim.motivo) || "Sem simulação: rode o modelo com a tabela de falhas em Configurações.")}</div>`;
    return;
  }
  const { LETRA, pct } = MB;
  const cap = (MB.estado.plano && MB.estado.plano.cap) || MB.capacidade().padrao;
  const R = MB.simular(sim, { cap, detalhe: true });
  const D = R.dias, nomeMaq = i => sim.maquinas[i], peca = k => MB.PECAS[k];
  const pedido = sim.dias.indexOf(String(arg || ""));
  let i = pedido >= 0 ? pedido : D.length - 1;   // sem dia na URL: o mais recente
  const totalEco = D.reduce((a, x) => a + (x.atual - x.modelo), 0);
  const totalEvit = D.reduce((a, x) => a + x.falhas.filter(f => f.evitada).length, 0);
  const totalF = D.reduce((a, x) => a + x.falhas.length, 0);
  // atalhos para os dois extremos do período: o dia em que o plano mais economizou e o dia em que ele mais custou a
  // mais que a grade (trocas pedidas que não eram falha). Saem da mesma conta dia a dia; com empate, o mais recente
  const dif = x => x.atual - x.modelo;
  const jMelhor = D.reduce((a, x, j) => (dif(x) >= dif(D[a]) ? j : a), 0), jPior = D.reduce((a, x, j) => (dif(x) <= dif(D[a]) ? j : a), 0);
  const atalhos = [];
  if (dif(D[jMelhor]) > 0) atalhos.push({ j: jMelhor, nome: "Maior economia", dica: `O dia em que o plano com o modelo mais economizou: ${MB.reais(dif(D[jMelhor]))}` });
  if (dif(D[jPior]) < 0) atalhos.push({ j: jPior, nome: "Plano custou mais", dica: `O dia em que o plano com o modelo mais custou a mais que só a grade: ${MB.reais(-dif(D[jPior]))} (trocas pedidas que não eram falha)` });

  el.innerHTML = `
  <div class="cartao">
    <div class="filtros" style="gap:12px;align-items:flex-end">
      <label class="campo"><span>Dia</span><select id="replay-dia">${D.map((x, j) => {
        const ev = x.falhas.filter(f => f.evitada).length;
        return `<option value="${j}">${MB.data(x.dia)} · ${x.falhas.length} falha${x.falhas.length === 1 ? "" : "s"}${x.recomendadas.length ? ` · ${x.recomendadas.length} troca${x.recomendadas.length === 1 ? "" : "s"} pedida${x.recomendadas.length === 1 ? "" : "s"}` : ""}${ev ? ` · ${ev} evitada${ev === 1 ? "" : "s"}` : ""}</option>`;
      }).join("")}</select></label>
      <div class="linha-botoes" style="margin:0">
        <button class="botao" type="button" id="replay-ant" aria-label="Dia anterior">← Dia anterior</button>
        <button class="botao" type="button" id="replay-prox" aria-label="Próximo dia">Próximo dia →</button>
        ${atalhos.map(a => `<button class="botao" type="button" data-ir="${a.j}" title="${MB.esc(a.dica)}">${MB.esc(a.nome)} · ${MB.data(D[a.j].dia).slice(0, 5)}</button>`).join("")}
      </div>
      <span class="nota">Capacidade ${cap} intervenções por dia (a do <a href="#/plano">Plano</a>) · custos ${MB.premissasDoCliente() ? "aproximados do cliente" : "editados em Configurações"}.</span>
    </div>
  </div>
  <p class="replay-frase" id="replay-frase" aria-live="polite"></p>
  <p class="aviso alerta" style="margin:0">${MB.ressalvaSimulacao(sim, r.modelo || {})} As falhas reais são só para conferir: o modelo previu às 05:00 de cada dia sem elas.</p>
  <div class="grade g-2" id="replay-colunas" style="align-items:start"></div>
  <p class="nota" id="replay-total">Somando os ${D.length} dias (${MB.data(D[0].dia)} a ${MB.data(D[D.length - 1].dia)}): o plano com o modelo custaria
    <b>${MB.reais(Math.abs(totalEco))} ${totalEco >= 0 ? "a menos" : "a mais"}</b> e evitaria <b>${totalEvit} de ${totalF}</b> falhas.
    É o mesmo total da <a href="#/plano">simulação do Plano</a> (${MB.reais(R.economia)}, ${R.evitadas} de ${R.falhas}).</p>`;

  const sel = document.getElementById("replay-dia");
  function itemFalha(f, comModelo) {
    const c = R.custos[f.k].corr;
    const status = !comModelo ? `<span class="etiqueta falha">falhou</span>`
      : f.evitada ? `<span class="etiqueta">evitada pela troca</span>` : `<span class="etiqueta falha">falhou</span>`;
    return `<li><span><b>${MB.esc(nomeMaq(f.m))}</b> · ${MB.marcaPeca(peca(f.k))}</span><span>${status} <span class="num">${comModelo && f.evitada ? "sem corretiva" : MB.reais(c)}</span></span></li>`;
  }
  // rodada da grade às 06:00 do dia: as visitas do calendário (ocupam as vagas) e as trocas preventivas reais (custo)
  function gradeHtml(x) {
    const n = x.grade.reduce((a, b) => a + b, 0), nv = x.visitas.length;
    const porPeca = x.grade.map((q, k) => (q ? `${q} ${MB.esc(MB.nomePeca(peca(k)))}` : "")).filter(Boolean).join(" · ");
    const vis = x.visitas.map(nomeMaq).sort();
    return `<p class="replay-sub">Rodada da grade das ${MB.dataCurta(x.dia)} 06:00: <b>${MB.comDica(`${nv} visita${nv === 1 ? "" : "s"}`, vis.join(", ") || "nenhuma máquina")}</b>
      (ocupam ${Math.min(nv, cap)} de ${cap} técnicos-vaga) · <b>${n} troca${n === 1 ? "" : "s"} preventiva${n === 1 ? "" : "s"}</b> registrada${n === 1 ? "" : "s"}${porPeca ? ` (${porPeca})` : ""} · ${MB.reais(x.gradeCusto)}</p>
      ${vis.length ? `<p class="nota" style="margin:0">Máquinas da rodada: ${vis.map(MB.esc).join(", ")}</p>` : ""}`;
  }
  function render() {
    const x = D[i];
    sel.value = String(i);
    document.getElementById("replay-ant").disabled = i === 0;
    document.getElementById("replay-prox").disabled = i === D.length - 1;
    if (location.hash !== `#/replay/${x.dia}`) history.replaceState(null, "", `#/replay/${x.dia}`);
    const ev = x.falhas.filter(f => f.evitada).length, F = x.falhas.length, dif = x.atual - x.modelo;
    const fimJanela = (() => { const d = new Date(x.dia + "T12:00:00"); d.setDate(d.getDate() + 1); return MB.data(d.toISOString().slice(0, 10)); })();
    const quando = `Em ${MB.data(x.dia)}`;
    document.getElementById("replay-frase").innerHTML = !x.recomendadas.length
      ? `${quando}, o modelo não pediu nenhuma troca fora da grade: os dois caminhos custam o mesmo (${MB.reais(x.atual)})${F === 0 ? " e não houve falha"
        : F === 1 ? " e a falha do dia aconteceria igual" : ` e as ${F} falhas do dia aconteceriam igual`}.`
      : `${quando}, o plano com o modelo teria custado <b>${MB.reais(Math.abs(dif))} ${dif >= 0 ? "a menos" : "a mais"}</b> que só a grade e evitado <b>${ev} de ${F}</b> falha${F === 1 ? "" : "s"} até as 06:00 de ${fimJanela}.`;
    const recHtml = x.recomendadas.length
      ? `<ul class="replay-lista">${x.recomendadas.map(t => `<li><span><b>${MB.esc(nomeMaq(t.m))}</b> · ${MB.marcaPeca(peca(t.k))} <span class="nota num">${pct(t.v)}</span></span>
          <span>${t.aproveita ? `<span class="etiqueta cinza" title="A máquina tinha visita na rodada das 06:00: a troca não ocupou vaga">aproveitou a visita das 06:00</span> ` : ""}${t.falhou ? `<span class="etiqueta">peça falharia: evitada</span>` : `<span class="etiqueta cinza">não falhou</span>`} <span class="num">${MB.reais(R.custos[t.k].prev)}</span></span></li>`).join("")}</ul>`
      : `<p class="nota" style="margin:0">Nenhuma troca pedida neste dia (nenhuma peça passou do limiar dentro das ${x.vagas} vagas: capacidade ${cap} − ${x.visitas.length} visitas da grade).</p>`;
    const falhasHtml = (comModelo) => F ? `<ul class="replay-lista">${x.falhas.map(f => itemFalha(f, comModelo)).join("")}</ul>`
      : `<p class="nota" style="margin:0">Nenhuma falha até as 06:00 de ${fimJanela}.</p>`;
    const corrSem = x.falhas.reduce((a, f) => a + R.custos[f.k].corr, 0);
    const corrCom = x.falhas.filter(f => !f.evitada).reduce((a, f) => a + R.custos[f.k].corr, 0);
    const prevCom = x.recomendadas.reduce((a, t) => a + R.custos[t.k].prev, 0);
    document.getElementById("replay-colunas").innerHTML = `
      <div class="cartao replay-col">
        <div class="cartao-cab"><div><h2>Sem o modelo</h2><p>Só a grade de 15 dias.</p></div></div>
        ${gradeHtml(x)}
        <h3 class="subtitulo">Falhas até 06:00 de ${fimJanela}: ${F}</h3>${falhasHtml(false)}
        <dl class="replay-conta">
          <div><dt>Trocas da grade</dt><dd class="num">${MB.reais(x.gradeCusto)}</dd></div>
          <div><dt>Corretivas (${F} falha${F === 1 ? "" : "s"})</dt><dd class="num">${MB.reais(corrSem)}</dd></div>
          <div class="total"><dt>Custo do dia</dt><dd class="num">${MB.reais(x.atual)}</dd></div>
        </dl>
      </div>
      <div class="cartao replay-col">
        <div class="cartao-cab"><div><h2>Com o modelo</h2><p>A grade mais as trocas que o plano pediu às 05:00 (${x.usadas} de ${x.vagas} vagas = capacidade ${cap} − ${x.visitas.length} visitas${x.aproveitadas ? `; ${x.aproveitadas} na visita das 06:00, sem vaga` : ""}${x.fila ? `; ${x.fila} ficaram na fila` : ""}).</p></div></div>
        ${gradeHtml(x)}
        <h3 class="subtitulo">Trocas pedidas pelo plano: ${x.recomendadas.length}</h3>${recHtml}
        <h3 class="subtitulo">Falhas: ${ev} evitada${ev === 1 ? "" : "s"}, ${F - ev} não</h3>${falhasHtml(true)}
        <dl class="replay-conta">
          <div><dt>Trocas da grade</dt><dd class="num">${MB.reais(x.gradeCusto)}</dd></div>
          <div><dt>Trocas pedidas pelo plano</dt><dd class="num">${MB.reais(prevCom)}</dd></div>
          <div><dt>Corretivas (${F - ev} falha${F - ev === 1 ? "" : "s"} não evitada${F - ev === 1 ? "" : "s"})</dt><dd class="num">${MB.reais(corrCom)}</dd></div>
          <div class="total"><dt>Custo do dia</dt><dd class="num">${MB.reais(x.modelo)}</dd></div>
        </dl>
      </div>`;
  }
  sel.addEventListener("change", () => { i = +sel.value; render(); });
  document.getElementById("replay-ant").addEventListener("click", () => { if (i > 0) { i--; render(); } });
  document.getElementById("replay-prox").addEventListener("click", () => { if (i < D.length - 1) { i++; render(); } });
  el.querySelectorAll("[data-ir]").forEach(b => b.addEventListener("click", () => { i = +b.dataset.ir; render(); }));
  // setas do teclado trocam de dia (fora de campos e da busca), para percorrer o período na apresentação
  const setas = ev => {
    if (ev.altKey || ev.ctrlKey || ev.metaKey || document.getElementById("busca").open) return;
    if (ev.target.closest && ev.target.closest("input, select, textarea, [contenteditable]")) return;
    if (ev.key === "ArrowLeft" && i > 0) { i--; render(); }
    else if (ev.key === "ArrowRight" && i < D.length - 1) { i++; render(); }
  };
  document.addEventListener("keydown", setas);
  MB.aoSair(() => document.removeEventListener("keydown", setas));
  render();
};
