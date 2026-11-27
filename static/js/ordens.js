/* Ordens de serviço para imprimir (#/ordens ou #/ordens/<capacidade>): uma folha A4 por troca planejada no Plano do
   dia, com a mesma regra e a mesma capacidade do Plano. Histórico da máquina só com registros até as 05:00 do dia
   da previsão (manutenções cortadas no pipeline; falhas depois do corte ficam de fora). */
MB.telaOrdens = async function (el, arg) {
  const [r, hist] = await Promise.all([MB.resumo(), MB.historico()]);
  const { LETRA, pct } = MB;
  const capP = MB.capacidade();
  const pedida = parseInt(arg, 10);
  const cap = Number.isFinite(pedida) ? Math.min(capP.maximo, Math.max(capP.minimo, pedida))
    : (MB.estado.plano && MB.estado.plano.cap) || capP.padrao;
  const P = MB.planoHoje(r, cap);
  const Rg = MB.rodadas(r);   // rodadas da grade pelo horário
  const corte = r.corte;                                   // "AAAA-MM-DD 05:00"
  const dia = MB.data(r.hoje), fimJanela = MB.data(r.horizonte[1], true);
  const gerado = new Date();
  const geradoTxt = `${gerado.toLocaleDateString("pt-BR")} às ${gerado.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;
  MB.cabecalho("Ordens de serviço", `${P.trocas} troca${P.trocas === 1 ? "" : "s"} planejada${P.trocas === 1 ? "" : "s"} para ${dia} (capacidade ${cap}) · uma folha A4 por troca`);

  // só registros até as 05:00 do dia da previsão
  const ateCorte = e => e.t <= corte;
  const manut = (hist.manutencoes || []).filter(ateCorte);
  const falhas = (hist.falhas || []).filter(e => !e.apos_corte && ateCorte(e));
  const tecnico = MB.tecnicoSugerido(manut);   // mesma regra da Início
  const diasDesde = t => Math.round((new Date(corte.replace(" ", "T")) - new Date(t.replace(" ", "T"))) / 864e5);

  const linha = (rot, val) => `<div><dt>${rot}</dt><dd>${val}</dd></div>`;
  function folha(x, i) {
    const c = MB.custosPeca(x.p), t = tecnico(x.m.id);
    const ultTroca = manut.filter(e => e.maquina === x.m.id && e.peca === x.p).sort((a, b) => (a.t < b.t ? 1 : -1))[0];
    const ultFalhas = falhas.filter(e => e.maquina === x.m.id).sort((a, b) => (a.t < b.t ? 1 : -1)).slice(0, 3);
    const provisorio = MB.estado.nomes && MB.estado.nomes[x.p] && MB.estado.nomes[x.p].provisorio;
    return `<section class="folha" aria-label="Ordem de serviço ${i + 1} de ${P.trocas}">
      <header class="folha-cab">
        <div><span class="folha-marca">MaBiYama · Ordem de serviço</span><h2>${MB.esc(x.m.id)} · Linha ${MB.esc(String(x.m.linha).replace(/^L/, ""))}</h2></div>
        <div class="folha-num">nº ${i + 1} de ${P.trocas}<br><span>${dia}</span></div>
      </header>
      <dl class="folha-dados">
        ${linha("Peça", `<b>${MB.esc(MB.nomePeca(x.p))} (peça ${LETRA(x.p)})</b> · ${MB.esc(MB.conjuntoPeca(x.p))}${provisorio ? " · nome provisório" : ""}`)}
        ${linha("Data e janela", `Troca preventiva encaixada na programação de ${dia}, antes das ${fimJanela}. ${x.aproveita
          ? `Aproveitar a visita de agora da grade de 15 dias (${Rg.agora}): a troca é feita nessa visita e não ocupa vaga extra.`
          : x.m.grade_hoje ? `Intervenção extra hoje: esta máquina só está na próxima rodada da grade (${Rg.proxima}).` : `Intervenção extra: a máquina não está nas visitas de agora (${Rg.agora}) nem na próxima rodada (${Rg.proxima}).`}`)}
        ${linha(`Chance de falha até ${fimJanela}`, `<b>${pct(x.v)}</b> (previsão das 05:00 de ${dia})`)}
        ${linha("Custo da troca preventiva", MB.reais(c.preventiva))}
        ${linha("Custo da troca corretiva, se a peça falhar", MB.reais(c.corretiva))}
        ${linha("Economia esperada", `<b>${MB.reais(MB.economiaTroca(x.p, x.v))}</b> = ${pct(x.v)} × ${MB.reais(c.corretiva)} − ${MB.reais(c.preventiva)} · custos aproximados do cliente`)}
        ${linha("Técnico sugerido", t ? `${MB.esc(t)} (o da última manutenção registrada nesta máquina)` : "a definir")}
      </dl>
      <h3>Histórico da máquina <span>(registros até as 05:00 de ${dia})</span></h3>
      <dl class="folha-dados">
        ${linha(`Última troca desta peça`, ultTroca ? `${MB.data(ultTroca.t, true)} · ${ultTroca.corretiva ? "corretiva" : "preventiva"} · há ${diasDesde(ultTroca.t)} dias` : "nenhuma registrada")}
        ${linha("Últimas falhas da máquina", ultFalhas.length
          ? ultFalhas.map(f => `${MB.data(f.t, true)} · ${MB.esc(MB.rotuloPeca(f.peca))}`).join("<br>") : "nenhuma registrada")}
      </dl>
      <h3>Preenchido pelo técnico</h3>
      <div class="folha-campos">
        <div class="campo-linha"><span>Hora de início</span><i></i></div>
        <div class="campo-linha"><span>Hora de fim</span><i></i></div>
        <div class="campo-linha"><span>Peça trocada</span><b>(&nbsp;&nbsp;) sim&nbsp;&nbsp;&nbsp;&nbsp;(&nbsp;&nbsp;) não</b></div>
        <div class="campo-bloco"><span>Observações (estado da peça retirada, o que foi feito)</span><i></i><i></i><i></i></div>
        <div class="campo-linha assinatura"><span>Assinatura do técnico</span><i></i></div>
      </div>
      <footer class="folha-rodape">Gerado pela plataforma MaBiYama em ${geradoTxt}. Previsão das 05:00 de ${dia}.</footer>
    </section>`;
  }

  el.innerHTML = `
    <div class="ordens-barra nao-imprimir">
      <a class="botao" href="#/plano">Voltar ao plano</a>
      <button class="botao primario" type="button" id="imprimir" ${P.trocas ? "" : "disabled"}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M7 9V3h10v6M7 18H5a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M7 14h10v7H7z"/></svg>Imprimir</button>
      <span class="nota">A4, uma folha por troca, sem menus nem cores de fundo. Use "Salvar como PDF" na janela de impressão para guardar.</span>
    </div>
    ${MB.semConferencia(r) ? `<p class="nota nao-imprimir" style="margin:0">${MB.esc(MB.semConferencia(r))}</p>` : ""}
    ${P.trocas ? `<div class="folhas">${P.recomendadas.map(folha).join("")}</div>`
      : `<div class="cartao vazio">Nenhuma troca planejada para ${dia}: nenhuma peça tem economia esperada positiva dentro das vagas do dia.</div>`}`;
  document.getElementById("imprimir").addEventListener("click", () => window.print());
};
