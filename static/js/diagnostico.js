/* Configurações > Diagnóstico das bases: o que veio em cada tabela, o que o tratamento corrigiu e o que merece
   atenção. Só contagens (nenhuma linha dos dados). Fonte: /api/diagnostico?fonte=padrao|upload, montado por
   ETL/diagnostico.py (base bruta logo depois do envio; com as contagens do ETL depois da rodada). */
(function () {
  const SIT = { ok: ["baixo", "ok"], atencao: ["medio", "atenção"], problema: ["alto", "problema"] };
  const NOME_ETL = {
    leituras_suspeitas: "leituras marcadas como suspeitas (sensores anulados)",
    sensor_b_do_aux: "sensor 2 refeito a partir do sensor 2 auxiliar",
    horas_duplicadas: "leituras repetidas na mesma máquina e hora, combinadas pela mediana",
    corretivas_marcadas: "trocas marcadas como corretivas (gêmeas de uma falha)",
  };
  const n = v => MB.num(v, 0);
  const pct = (v, tot) => (tot ? ` (${MB.num(100 * v / tot, v / tot < 0.01 ? 1 : 0)}%)` : "");
  const dataHora = s => MB.data(s, s.length > 10);
  const listaCols = (obj, tot, sufixo = "") => Object.entries(obj || {}).filter(([, v]) => v)
    .map(([c, v]) => `<code>${MB.esc(c)}</code> ${n(v)}${pct(v, tot)}${sufixo}`).join(" · ");

  function item(rotulo, html) { return html ? `<li><span>${rotulo}</span><span>${html}</span></li>` : ""; }

  function blocoTabela(e) {
    const [cls, txt] = SIT[e.situacao] || SIT.ok, tot = e.linhas_recebidas || 0;
    const tel = e.telemetria;
    let corpo = "";
    if (!e.enviado || e.erro_leitura) {
      corpo = "";   // o motivo (logo acima) já diz o que houve
    } else {
      const etl = e.etl || {};
      const linhasEtl = [
        ...Object.entries(etl.leituras_invalidas ? { leituras_invalidas: etl.leituras_invalidas } : {}).map(([, v]) =>
          item("Leituras inválidas anuladas (≤ 0 ou suspeitas)", listaCols(v, tot))),
        item("Escala ×10 corrigida", listaCols(etl.escala_x10, tot)),
        item("Vazios que ficaram (início de cada máquina, sem passado)", listaCols(etl.nulos_restantes, tot)),
        ...["leituras_suspeitas", "sensor_b_do_aux", "horas_duplicadas", "corretivas_marcadas"].filter(k => etl[k])
          .map(k => item(NOME_ETL[k][0].toUpperCase() + NOME_ETL[k].slice(1), n(etl[k]))),
      ].join("");
      const restantes = Object.entries(e.acentos_restantes || {}).map(([c, v]) =>
        `<code>${MB.esc(c)}</code> ${n(v.valores)} (${v.exemplos.map(MB.esc).join("; ")})`).join(" · ");
      corpo = `<ul class="diag-lista">
        ${e.colunas_faltando && e.colunas_faltando.length ? item("Colunas obrigatórias que faltam", `<b>${e.colunas_faltando.map(c => `<code>${MB.esc(c)}</code>`).join(", ")}</b>`) : ""}
        ${item(e.etapa === "rodada" ? "Duplicadas removidas" : "Duplicadas (serão removidas)", e.duplicadas ? n(e.duplicadas) + pct(e.duplicadas, tot) : "nenhuma")}
        ${item("Linhas vazias removidas", e.linhas_vazias ? n(e.linhas_vazias) : "")}
        ${item("Datas ilegíveis", e.datas_ilegiveis ? n(e.datas_ilegiveis) + pct(e.datas_ilegiveis, tot) : "")}
        ${item("Vazios por coluna", listaCols(e.nulos, tot) || "nenhum")}
        ${item("Vazios preenchidos no tratamento", listaCols(e.nulos_preenchidos, tot))}
        ${item(`Números escritos como texto (vírgula, aspas ou %)${e.etapa === "rodada" ? ", convertidos" : ", serão convertidos"}`, listaCols(e.texto_para_numero, tot))}
        ${item("Grafias padronizadas (caixa, espaços, nomes)", listaCols(e.grafias, tot))}
        ${item("Acentos e cedilhas corrigidos", listaCols(e.acentos, tot))}
        ${item("Ainda com variação de acento depois do tratamento", restantes)}
        ${linhasEtl}
        ${e.sem_cadastro && e.sem_cadastro.length ? item("Máquinas sem cadastro em maquinas.csv", e.sem_cadastro.map(MB.esc).join(", ")) : ""}
        ${tel ? item("Máquinas do cadastro sem nenhuma leitura", tel.sem_dados.length ? tel.sem_dados.map(MB.esc).join(", ") : "nenhuma") : ""}
        ${tel ? item("Sem leitura nas últimas 24 h da base", tel.sem_leitura_24h.length ? tel.sem_leitura_24h.map(MB.esc).join(", ") : "nenhuma") : ""}
        ${tel ? item(`Maiores buracos de telemetria (${n(tel.maquinas_com_buraco)} máquinas com algum)`, tel.maiores.length
          ? `<ol class="diag-buracos">${tel.maiores.map(b => `<li><b>${MB.esc(b.maquina)}</b> · ${n(b.horas)} h sem leitura <span class="nota">(${dataHora(b.de)} a ${dataHora(b.ate)})</span></li>`).join("")}</ol>`
          : "nenhum") : ""}
      </ul>`;
    }
    return `<div class="diag-bloco" data-situacao="${e.situacao}">
      <div class="diag-bloco-cab"><h3 class="subtitulo" style="margin:0">${MB.esc(e.arquivo)}${e.obrigatoria ? "" : ' <span class="etiqueta cinza">opcional</span>'}</h3>
        <span class="nivel ${cls}">${txt}</span></div>
      <p class="diag-motivo">${MB.esc(e.motivo)}</p>${corpo}</div>`;
  }

  // linhas do CSV: tabela; item; coluna; valor; detalhe
  function linhasCSV(d) {
    const L = [["tabela", "item", "coluna", "valor", "detalhe"]];
    d.tabelas.forEach(e => {
      const t = e.tabela, add = (it, c, v, det = "") => L.push([t, it, c, v, det]);
      add("situacao", "", e.situacao, e.motivo);
      if (!e.enviado) return;
      add("linhas_recebidas", "", e.linhas_recebidas ?? "");
      if (e.linhas_usadas != null) add("linhas_usadas", "", e.linhas_usadas);
      if (e.periodo) add("periodo", "", `${e.periodo[0]} a ${e.periodo[1]}`);
      (e.colunas_faltando || []).forEach(c => add("coluna_faltando", c, ""));
      add("duplicadas", "", e.duplicadas ?? 0);
      if (e.datas_ilegiveis) add("datas_ilegiveis", "", e.datas_ilegiveis);
      [["nulos", "nulos"], ["nulos_preenchidos", "nulos_preenchidos"], ["texto_para_numero", "texto_para_numero"],
        ["grafias", "grafias_padronizadas"], ["acentos", "acentos_corrigidos"]].forEach(([k, nome]) =>
        Object.entries(e[k] || {}).forEach(([c, v]) => add(nome, c, v)));
      Object.entries(e.acentos_restantes || {}).forEach(([c, v]) => add("acentos_restantes", c, v.valores, v.exemplos.join("; ")));
      Object.entries(e.etl || {}).forEach(([k, v]) => (typeof v === "object"
        ? Object.entries(v).forEach(([c, x]) => add(k, c, x)) : add(k, "", v)));
      (e.sem_cadastro || []).forEach(m => add("maquina_sem_cadastro", "", m));
      if (e.telemetria) {
        e.telemetria.sem_dados.forEach(m => add("maquina_sem_dados", "", m));
        e.telemetria.sem_leitura_24h.forEach(m => add("maquina_sem_leitura_24h", "", m));
        e.telemetria.maiores.forEach(b => add("buraco_telemetria_horas", b.maquina, b.horas, `${b.de} a ${b.ate}`));
      }
    });
    return L;
  }

  MB.diagnosticoBases = async function (alvo, fonte) {
    alvo.innerHTML = `<p class="nota">Montando o diagnóstico das bases…</p>`;
    let d;
    try {
      d = await MB.json(`/api/diagnostico?fonte=${encodeURIComponent(fonte)}`);
    } catch (e) {
      alvo.innerHTML = `<div class="aviso erro"><b>Não foi possível montar o diagnóstico.</b> ${MB.esc(e.message)}</div>`;
      return;
    }
    if (d.vazio) {
      alvo.innerHTML = `<p class="vazio">${fonte === "upload" ? "Nenhuma base enviada ainda. Envie os CSVs na seção 1." : "As bases do projeto não foram encontradas."}</p>`;
      return;
    }
    const R = d.resumo, nomeFonte = fonte === "upload" ? "Base enviada" : "Bases do projeto";
    const etapa = d.etapa === "rodada"
      ? `depois da rodada de ${MB.data(d.gerado_em.replace("T", " ").slice(0, 16), true)}: inclui o que o tratamento corrigiu`
      : `base bruta, antes do tratamento (${MB.data(d.gerado_em.replace("T", " ").slice(0, 16), true)}); rode o modelo para ver o que o tratamento corrige`;
    alvo.innerHTML = `
      <p class="nota" style="margin:0 0 10px">${nomeFonte} · ${etapa}. ${R.problema ? `<b>${R.problema} tabela(s) com problema</b> impedem a rodada. ` : ""}${R.atencao ? `${R.atencao} com atenção. ` : ""}${R.ok} ok.</p>
      <div class="tabela-envoltorio"><table class="compacta">
        <thead><tr><th>Tabela</th><th>Situação</th><th class="dir">Linhas recebidas</th><th class="dir">Linhas usadas</th><th>Período</th><th>Motivo</th></tr></thead>
        <tbody>${d.tabelas.map(e => { const [cls, txt] = SIT[e.situacao] || SIT.ok; return `<tr>
          <td><b>${MB.esc(e.arquivo)}</b></td><td><span class="nivel ${cls}">${txt}</span></td>
          <td class="dir num">${e.linhas_recebidas != null ? n(e.linhas_recebidas) : "–"}</td>
          <td class="dir num">${e.linhas_usadas != null ? n(e.linhas_usadas) : "–"}</td>
          <td class="num">${e.periodo ? `${dataHora(e.periodo[0])} a ${dataHora(e.periodo[1])}` : "–"}</td>
          <td class="diag-motivo-celula">${MB.esc(e.motivo)}</td></tr>`; }).join("")}</tbody></table></div>
      <div class="grade g-3 diag-grade">${d.tabelas.map(blocoTabela).join("")}</div>
      <details class="tecnico"><summary>Detalhes técnicos</summary><p>Montado por <code>ETL/diagnostico.py</code> com as contagens que
        <code>ETL/tratamento-pre-exploratoria.py</code> anota em <code>CONTAGENS</code> (só contam; o tratamento não muda). Limites:
        atenção com mais de ${MB.num(100 * d.limites.nulos_atencao, 0)}% de vazios numa coluna obrigatória, buraco de telemetria de
        ${d.limites.buraco_atencao_h} h ou mais, ou máquina sem leitura nas últimas ${d.limites.sem_leitura_h} h; problema com tabela
        obrigatória ausente, coluna obrigatória faltando, arquivo ilegível ou mais de ${MB.num(100 * d.limites.datas_problema, 0)}% de datas ilegíveis.
        "Linhas usadas" = linhas depois do tratamento (o modelo ainda corta tudo às 05:00 do dia da previsão).</p></details>`;
    const botao = document.getElementById("diag-csv");
    if (botao) {
      botao.disabled = false;
      botao.onclick = () => MB.baixarCSV(`diagnostico_bases_${fonte}_${d.gerado_em.slice(0, 10)}.csv`, linhasCSV(d));
    }
  };
})();
