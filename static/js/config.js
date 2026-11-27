/* Tela 7: Configurações — upload das bases, rodar o modelo, limiares de risco, custos e capacidade. */
MB.telaConfig = async function (el) {
  const info = await MB.json("/api/info");
  let r = null;
  try { r = await MB.resumo(); } catch (e) { /* ainda sem resultados */ }
  const { PECAS, LETRA, pct } = MB;
  const cfg = MB.estado.config;
  MB.cabecalho("Configurações", "Bases do cliente, rodada do modelo, limiares de risco, custos e capacidade");
  const prem = MB.estado.premissas;
  const meta = info.modelo_meta;

  el.innerHTML = `
  <div class="grade g-2">
    <div class="cartao">
      <div class="cartao-cab"><div><h2>1. Enviar as bases</h2>
        <p>Os mesmos 6 CSVs que o cliente envia. O nome do arquivo identifica a tabela; se não bater, as colunas obrigatórias (e, se ainda houver dúvida, você escolhe).</p></div>
        <button class="botao" id="limpar-envio">Limpar envio</button></div>
      <label class="zona-upload" id="zona"><input type="file" id="arquivos" class="visualmente-oculto" accept=".csv" multiple aria-label="Escolher os CSVs das bases">
        <b>Arraste os CSVs aqui</b> ou clique para escolher<br><span class="nota">telemetria, erros, manutencao, maquinas, operacao e falhas (falhas é opcional)</span></label>
      <div id="envio-msg" style="margin-top:12px" role="status" aria-live="polite"></div>
      <div class="tabela-envoltorio" style="margin-top:12px"><table id="tabelas-envio"></table></div>
      <details class="tecnico"><summary>Detalhes técnicos</summary><p>As bases do projeto ficam em <code>dados/extraídos/</code> (o envio segue o mesmo formato) e o envio fica em <code>interface/uploads/atual/</code>.</p></details>
    </div>

    <div class="cartao">
      ${r && r.sem_falhas ? `<div class="aviso alerta" style="margin-bottom:12px" role="status"><b>Previsão sem histórico de falhas: qualidade reduzida.</b> ${MB.esc((r.aviso_base || "").replace(/^Previsão sem histórico de falhas: qualidade reduzida\.\s*/, ""))}</div>` : ""}
      <div class="cartao-cab"><div><h2>2. Rodar o modelo</h2>
        <p>Trata as bases (ETL do repositório) e prevê com o modelo ativo, usando só dados até 05:00 de "hoje".</p></div></div>
      <div class="filtros" style="gap:16px">
        <label class="campo"><span>Bases</span><select id="fonte">
          <option value="padrao">Bases do projeto</option>
          <option value="upload">Base enviada</option></select></label>
        <label class="campo"><span>Dia da previsão</span><input type="date" id="dia" aria-describedby="dia-ajuda"></label>
        <button class="botao" type="button" id="dia-padrao" style="align-self:flex-end">Usar o dia padrão</button>
      </div>
      <p class="nota" id="dia-ajuda" style="margin:-4px 0 10px"></p>
      <div class="linha-botoes">
        <button class="botao primario" id="rodar" title="Usa o modelo salvo e só prevê: segundos para um dia já calculado, alguns minutos para um dia novo"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>Rodar modelo</button>
        <button class="botao" id="retreinar" title="Treina o modelo ativo de novo com as bases escolhidas (exige falhas.csv) e depois prevê (~3 a 6 min)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8M21 3v5h-5M21 12a9 9 0 0 1-15.5 6.2L3 16M3 21v-5h5"/></svg>Retreinar modelo</button>
        <span class="nota" id="rodar-msg" role="status" aria-live="polite"></span></div>
      <p class="nota" style="margin:8px 0 0"><b>Rodar modelo</b> só prevê com o modelo salvo. <b>Retreinar modelo</b> treina de novo e depois prevê: use quando a modelagem mudar ou chegarem meses novos com falhas. ${info.modelo_ativo === "unificado"
        ? "O modelo unificado treina com as falhas até 2 dias antes do período mostrado (os últimos 91 dias), re-treina a cada 15 dias dentro dele e calibra a probabilidade nas 4 datas anteriores da validação do notebook (≈ 10 min)."
        : "Split 70/15/15 por data, avaliado uma vez no teste."}</p>
      <div style="margin-top:14px"><div class="progresso" id="progresso" role="progressbar" aria-label="Progresso da rodada" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i id="barra" style="width:0%"></i></div>
        <div class="nota" id="etapa" style="margin-top:6px" aria-live="polite">${info.job.rodando ? "Rodando…" : "Parado."}</div></div>
      <div class="log" id="log" style="margin-top:8px;display:none"></div>
      <div style="margin-top:14px;font-size:12.5px;color:var(--texto-2)">
        <b style="color:var(--texto)">Modelo salvo (${MB.esc(info.modelo_ativo)}):</b> ${meta ? `treinado em ${MB.data(meta.treinado_em.replace("T", " ").slice(0, 16), true)} ·
          treino ${MB.data(meta.treino[0])}–${MB.data(meta.treino[1])} · ${meta.datas_calibracao ? "calibração" : "validação"} até ${MB.data(meta.validacao[1])} · ${meta.observacao_teste ? "período avaliado" : "teste"} ${MB.data(meta.teste[0])}–${MB.data(meta.teste[1])}
          · MAP ${meta.observacao_teste ? "no período" : "no teste"} ${MB.num(meta.map_teste, 4)} (${PECAS.map(p => `${LETRA(p)} ${MB.num(meta.ap_teste[p], 3)}`).join(" · ")})
          <span class="explica">AP: quanto o modelo acerta ao apontar as falhas de cada peça, de 0 a 1. MAP: a média das 4 peças.</span>` : "nenhum (a primeira rodada treina)"}
        ${r ? `<br><b style="color:var(--texto)">Resultados atuais:</b> hoje = ${MB.data(r.hoje)}, gerados em ${MB.data(r.gerado_em.replace("T", " ").slice(0, 16), true)}.` : ""}
        ${r && MB.semConferencia(r) ? `<br>${MB.esc(MB.semConferencia(r))}` : ""}
      </div>
      <details class="tecnico"><summary>Detalhes técnicos</summary>
        <p>Modelo ativo: <code>${MB.esc(info.modelo_ativo)}</code> (variável <code>MODELO_ATIVO</code> em <code>modelos/modelo_interface.py</code>).
          Modelo salvo em <code>interface/modelos_salvos/</code>.${r ? ` Bases dos resultados atuais: <code>${MB.esc(r.fonte)}</code>.` : ""}</p></details>
    </div>
  </div>

  <div class="cartao" id="diag-cartao">
    <div class="cartao-cab"><div><h2>Diagnóstico das bases</h2>
      <p>O que veio em cada tabela, o que o tratamento corrige e o que merece atenção, para as bases escolhidas em "2. Rodar o modelo". Só contagens: nenhuma linha dos dados aparece aqui.</p></div>
      <button class="botao" type="button" id="diag-csv" disabled><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>Baixar diagnóstico (CSV)</button></div>
    <div id="diag" aria-live="polite"></div>
  </div>

  <div class="grade g-2" style="align-items:start">
    <div class="cartao">
      <div class="cartao-cab"><div><h2>3. Níveis de risco</h2><p>Só as cores (baixo, médio, alto). A decisão de troca é pela economia esperada, com os custos da seção 4.</p></div></div>
      <div class="grade g-2" style="gap:12px">
        <label class="campo">Risco médio a partir de (%)<input type="number" id="l-medio" min="0.1" max="99" step="0.5" value="${+(cfg.limiares.medio * 100).toFixed(2)}"><span class="ajuda">abaixo disso: baixo</span></label>
        <label class="campo">Risco alto a partir de (%)<input type="number" id="l-alto" min="0.1" max="99" step="0.5" value="${+(cfg.limiares.alto * 100).toFixed(2)}"><span class="ajuda">tem de ser maior que o médio</span></label>
      </div>
      <div class="linha-botoes">
        <button class="botao primario" id="salvar-lim">Salvar níveis</button><button class="botao" id="padrao-lim">Voltar ao padrão</button><span class="nota" id="lim-msg" role="status" aria-live="polite"></span></div>
      ${r ? `<p class="nota" style="margin-top:12px">Hoje ${r.maquinas.filter(m => MB.pMax(m) >= cfg.limiares.alto).length} máquinas ficam em risco alto e
        ${MB.planoHoje(r).candidatos.length} peças têm economia esperada positiva (limiar de troca: ${PECAS.map(p => `${LETRA(p)} ${pct(MB.limiarTroca(p), 0)}`).join(" · ")}).</p>` : ""}
      <details class="tecnico"><summary>Detalhes técnicos</summary><p>Os limiares de risco ficam guardados em <code>interface/dados/config.json</code>.</p></details>
    </div>

    <div class="cartao" id="cartao-premissas">
      <div class="cartao-cab"><div><h2>4. Custos e capacidade</h2>
        <p>Premissas enviadas pelo cliente. Custo por troca = peça + mão de obra. Não há custo de parada: a máquina opera degradada até a ronda das 06:00 e a troca preventiva entra na programação do dia.</p></div>
        <span id="selo-premissas">${MB.seloPremissa(MB.premissasDoCliente() ? MB.FONTE_CLIENTE : "editado")}</span></div>
      <div class="tabela-envoltorio"><table>
        <thead><tr><th>Peça</th><th>Preventiva (R$)</th><th>Corretiva (R$)</th><th class="dir" title="Limiar de troca: trocar compensa quando probabilidade × corretiva > preventiva">Limiar</th></tr></thead>
        <tbody>${PECAS.map(p => `<tr><td>${MB.marcaPeca(p)}</td>
          <td><input type="number" min="1" step="50" data-k="custos.${p}.preventiva" aria-label="Troca preventiva, ${MB.rotuloPeca(p)} (R$)" value="${prem.custos[p].preventiva.valor}" style="width:92px"> ${MB.seloSeEditado(prem.custos[p].preventiva.fonte)}</td>
          <td><input type="number" min="1" step="50" data-k="custos.${p}.corretiva" aria-label="Troca corretiva, ${MB.rotuloPeca(p)} (R$)" value="${prem.custos[p].corretiva.valor}" style="width:92px"> ${MB.seloSeEditado(prem.custos[p].corretiva.fonte)}</td>
          <td class="dir num" id="limiar-${p}"></td></tr>`).join("")}</tbody></table></div>
      <div class="grade g-4" style="gap:12px;margin-top:12px">
        <label class="campo">Técnico (R$/h)<input type="number" min="1" step="5" data-k="tecnico_hora" value="${prem.tecnico_hora.valor}"><span class="ajuda">${MB.seloSeEditado(prem.tecnico_hora.fonte)} já incluído no custo por troca</span></label>
        ${["minimo", "padrao", "maximo"].map(k => `<label class="campo">Capacidade ${{ minimo: "mínima", padrao: "padrão", maximo: "máxima" }[k]} (intervenções/dia)<input type="number" min="1" step="1" data-k="capacidade_equipe.${k}" value="${prem.capacidade_equipe[k].valor}"><span class="ajuda">${MB.seloSeEditado(prem.capacidade_equipe[k].fonte)}</span></label>`).join("")}
      </div>
      <p class="nota" style="margin-top:8px">A capacidade conta todas as intervenções do dia, inclusive as trocas da grade de 15 dias. Não há teto mensal de orçamento: o limite é a capacidade.</p>
      <div class="linha-botoes"><button class="botao primario" id="salvar-premissas">Salvar custos e capacidade</button>
        <button class="botao" id="restaurar-premissas">Voltar aos valores do cliente</button><span class="nota" id="premissas-msg" role="status" aria-live="polite"></span></div>
      <details class="tecnico"><summary>Detalhes técnicos</summary><p>Guardado em <code>interface/config/premissas.json</code> (com o valor original do cliente em <code>valor_cliente</code>). Limiar de troca = preventiva ÷ corretiva.</p></details>
    </div>
  </div>

  <div class="cartao">
    <div class="cartao-cab"><div><h2>Formato esperado das bases</h2><p>Colunas obrigatórias de cada arquivo (outras colunas são aceitas e ignoradas quando não usadas).</p></div></div>
    <div class="tabela-envoltorio"><table><thead><tr><th>Arquivo</th><th>Colunas obrigatórias</th></tr></thead>
      <tbody>${Object.entries(info.colunas).map(([t, cols]) => `<tr><td><b>${t}.csv</b>${info.opcionais.includes(t) ? ' <span class="etiqueta cinza">opcional</span>' : ""}</td>
        <td style="white-space:normal"><code>${cols.map(c => c.replace(/_/g, "_<wbr>")).join(", ")}</code></td></tr>`).join("")}</tbody></table></div>
  </div>`;

  // ---------------- envio
  function mostrarEnvio(estado, extra) {
    const recebidos = new Set(estado.arquivos || []);
    // arquivos que estão valendo: os do último envio (cada envio limpa a pasta antes de gravar)
    const man = estado.manifesto, porTabela = {};
    ((man && man.arquivos) || []).forEach(a => { porTabela[a.tabela] = a; });
    const tamanho = b => (b >= 1048576 ? `${MB.num(b / 1048576, 1)} MB` : `${MB.num(Math.max(b, 1) / 1024, 0)} KB`);
    document.getElementById("tabelas-envio").innerHTML = `<thead><tr><th>Tabela</th><th>Arquivo valendo</th><th>Situação</th></tr></thead><tbody>${Object.keys(info.colunas).map(t => {
      const erro = (estado.erros || []).find(e => e.startsWith(t + ".csv"));
      const veio = recebidos.has(t + ".csv");
      const sit = veio ? (erro ? `<span class="nivel alto">com erro</span>` : `<span class="nivel baixo">ok</span>`)
        : info.opcionais.includes(t) ? `<span class="nota">não enviada (opcional)</span>`
        : estado.existe ? `<span class="nivel alto">falta (obrigatória)</span>` : `<span class="nota">não enviada</span>`;
      const a = porTabela[t];
      const como = a && a.como === "colunas" ? ' <span class="etiqueta cinza" title="O nome do arquivo não é o da tabela: reconhecido pelas colunas obrigatórias">pelas colunas</span>'
        : a && a.como === "escolha" ? ' <span class="etiqueta cinza">escolhida na tela</span>' : "";
      const arq = a ? `${MB.esc(a.arquivo)}${como} <span class="nota num">${tamanho(a.bytes || 0)}</span>` : recebidos.has(t + ".csv") ? `${t}.csv` : `<span class="nota">–</span>`;
      return `<tr><td><b>${t}.csv</b></td><td style="white-space:normal">${arq}</td><td>${sit}</td></tr>`;
    }).join("")}</tbody>`;
    const msgs = [];
    if (man && estado.existe) msgs.push(`<p class="nota" style="margin:0 0 8px">Valendo: o envio de ${MB.data(man.quando.replace("T", " ").slice(0, 16), true)}
      (${man.arquivos.length} arquivo${man.arquivos.length === 1 ? "" : "s"}). Cada envio novo substitui o anterior por inteiro: envie as tabelas juntas.</p>`);
    // arquivos que o nome e as colunas não bastaram para identificar: a pessoa escolhe a tabela
    const pend = estado.pendentes || [];
    if (pend.length) msgs.push(`<div class="aviso alerta pendentes-envio"><b>Escolha a tabela de ${pend.length === 1 ? "um arquivo" : `${pend.length} arquivos`}:</b>
      ${pend.map(p => {
        const c0 = p.candidatos[0], usadas = new Set(((man && man.arquivos) || []).map(a => a.tabela));
        const motivo = p.motivo === "ambiguo" ? "as colunas servem para mais de uma tabela"
          : `nenhuma tabela tem todas as colunas obrigatórias no arquivo${c0 ? ` (a mais parecida, ${c0.tabela}, não tem: ${c0.faltam.join(", ")})` : ""}`;
        return `<div class="pendente" data-salvo="${MB.esc(p.salvo)}"><p style="margin:6px 0 4px"><b>${MB.esc(p.arquivo)}</b>: o nome não é de uma tabela e ${MB.esc(motivo)}.</p>
          <div class="pendente-linha"><label class="visualmente-oculto" for="pend-${MB.esc(p.salvo)}">Tabela de ${MB.esc(p.arquivo)}</label><select class="pendente-tabela" id="pend-${MB.esc(p.salvo)}">${p.candidatos.map(c =>
            `<option value="${c.tabela}" ${usadas.has(c.tabela) ? "disabled" : ""}>${c.tabela}.csv · ${c.tem} de ${c.total} colunas obrigatórias${c.faltam.length ? ` (faltam ${c.faltam.length})` : ""}${usadas.has(c.tabela) ? " · já enviada" : ""}</option>`).join("")}</select>
          <button type="button" class="botao primario pendente-usar">Usar esta tabela</button><button type="button" class="botao pendente-descartar">Descartar o arquivo</button></div></div>`;
      }).join("")}</div>`);
    if (extra && extra.ignorados && extra.ignorados.length) msgs.push(`<div class="aviso erro"><b>Arquivos ignorados:</b><ul>${extra.ignorados.map(e => `<li>${MB.esc(e)}</li>`).join("")}</ul></div>`);
    if (estado.erros && estado.erros.length && estado.existe) msgs.push(`<div class="aviso erro"><b>Corrija antes de rodar:</b><ul>${estado.erros.map(e => `<li>${MB.esc(e)}</li>`).join("")}</ul></div>`);
    if (estado.avisos && estado.avisos.length && estado.existe) msgs.push(`<div class="aviso alerta"><ul style="margin:0">${estado.avisos.map(e => `<li>${MB.esc(e)}</li>`).join("")}</ul></div>`);
    if (estado.valido) msgs.push(`<div class="aviso info">Base enviada pronta para rodar (${estado.arquivos.length} arquivos). Escolha <b>Base enviada</b> e clique em <b>Rodar modelo</b>.</div>`);
    document.getElementById("envio-msg").innerHTML = msgs.join("");
    document.querySelectorAll("#envio-msg .pendente").forEach(el => {
      const escolher = async tabela => {
        try { mostrarEnvio(await MB.json("/api/upload/escolher", { method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ salvo: el.dataset.salvo, tabela }) })); }
        catch (e) { el.insertAdjacentHTML("beforeend", `<div class="aviso erro">${MB.esc(e.message)}</div>`); }
      };
      el.querySelector(".pendente-usar").addEventListener("click", () => escolher(el.querySelector(".pendente-tabela").value));
      el.querySelector(".pendente-descartar").addEventListener("click", () => escolher(null));
    });
    const fonte = document.getElementById("fonte");
    if (estado.valido || (estado.existe && estado.erros && estado.erros.length)) {
      fonte.value = "upload";
      fonte.dispatchEvent(new Event("change"));
    } else if (!estado.existe && fonte.value === "upload") {
      // o envio ficou vazio (arquivo pendente descartado, ou só arquivos recusados): volta para as bases do projeto,
      // senão "Rodar modelo" ficava apontando para uma base enviada que não existe
      fonte.value = "padrao";
      fonte.dispatchEvent(new Event("change"));
    }
  }
  mostrarEnvio(info.upload);

  async function enviar(arquivos) {
    if (!arquivos.length) return;
    const fd = new FormData();
    [...arquivos].forEach(f => fd.append("arquivos", f));
    const mb = [...arquivos].reduce((a, f) => a + f.size, 0) / 1048576;
    document.getElementById("envio-msg").innerHTML = `<div class="aviso info">Enviando ${arquivos.length} arquivo(s), ${MB.num(mb, 1)} MB…</div>`;
    try {
      const resp = await fetch("/api/upload", { method: "POST", body: fd });
      const j = await resp.json();
      if (!resp.ok && !j.arquivos) throw new Error((j.erros || [resp.statusText]).join(" "));
      mostrarEnvio(j, j);
    } catch (e) {
      document.getElementById("envio-msg").innerHTML = `<div class="aviso erro">Falha no envio: ${MB.esc(e.message)}</div>`;
    }
  }
  const zona = document.getElementById("zona");
  document.getElementById("arquivos").addEventListener("change", e => enviar(e.target.files));
  zona.addEventListener("dragover", e => { e.preventDefault(); zona.classList.add("sobre"); });
  zona.addEventListener("dragleave", () => zona.classList.remove("sobre"));
  zona.addEventListener("drop", e => { e.preventDefault(); zona.classList.remove("sobre"); enviar(e.dataTransfer.files); });
  document.getElementById("limpar-envio").addEventListener("click", async () => {
    mostrarEnvio(await MB.json("/api/upload/limpar", { method: "POST" }));
    document.getElementById("fonte").value = "padrao";
    document.getElementById("fonte").dispatchEvent(new Event("change"));
  });

  // ---------------- dia da previsão: vale para as bases dos resultados atuais (as datas possíveis vêm da última
  // rodada com elas). Com a outra fonte ainda não rodada, o dia segue a regra do pipeline.
  const campoDia = document.getElementById("dia"), ajudaDia = document.getElementById("dia-ajuda");
  const fonteSel = document.getElementById("fonte");
  function atualizarDia() {
    const d = r && r.dia, mesma = d && r.fonte_tipo === fonteSel.value;
    campoDia.disabled = document.getElementById("dia-padrao").disabled = !mesma;
    if (!mesma) {
      campoDia.value = "";
      ajudaDia.textContent = fonteSel.value === "upload"
        ? "Base enviada: a primeira rodada usa o último dia com telemetria até as 05:00. Depois dela, outros dias podem ser escolhidos aqui."
        : "Bases do projeto: a primeira rodada usa o último dia com falha conhecida para conferir. Depois dela, outros dias podem ser escolhidos aqui.";
      return;
    }
    campoDia.min = d.inicio; campoDia.max = d.fim;
    if (!campoDia.value) campoDia.value = r.hoje;
    const regra = r.fonte_tipo === "padrao" ? "último dia com falha conhecida para conferir" : "último dia com telemetria até as 05:00";
    const prontos = (d.calculados || []).map(x => MB.data(x));
    ajudaDia.textContent = `Dias possíveis: ${MB.data(d.inicio)} a ${MB.data(d.fim)}. Padrão: ${MB.data(d.padrao)} (${regra}). `
      + `Trocar o dia não retreina: refaz só a previsão e as telas${prontos.length ? `; já calculados (abrem em segundos): ${prontos.join(", ")}` : ""}. Os outros dias levam alguns minutos.`;
  }
  fonteSel.addEventListener("change", atualizarDia);
  const diag = () => MB.diagnosticoBases(document.getElementById("diag"), fonteSel.value);
  fonteSel.addEventListener("change", diag);
  diag();
  document.getElementById("dia-padrao").addEventListener("click", () => { if (r && r.dia) campoDia.value = r.dia.padrao; });
  atualizarDia();

  // ---------------- rodar
  let timer = null;
  async function acompanhar() {
    const j = await MB.json("/api/status");
    document.getElementById("barra").style.width = `${j.pct || 0}%`;
    document.getElementById("progresso").setAttribute("aria-valuenow", String(Math.round(j.pct || 0)));
    document.getElementById("etapa").innerHTML = j.erro ? `<span class="mensagem-erro"><b>Erro:</b> ${MB.esc(j.erro)}</span>` : MB.esc(j.msg || "");
    const log = document.getElementById("log");
    if (j.log && j.log.length) { log.style.display = "block"; log.textContent = j.log.join("\n"); log.scrollTop = log.scrollHeight; }
    document.getElementById("rodar").disabled = document.getElementById("retreinar").disabled = !!j.rodando;
    if (j.rodando) { timer = setTimeout(acompanhar, 1500); return; }
    if (j.fim && !j.erro && timer !== null) {
      await MB.recarregarTudo();
      timer = null;
      await MB.telaConfig(el);   // redesenha com os resultados novos (dia, resultados atuais, avisos)
      document.getElementById("rodar-msg").innerHTML = `<span class="mensagem-ok">Pronto.</span> Telas atualizadas · <a href="#/visao">abrir a Visão Geral</a>`;
      return;
    }
    timer = null;
  }
  async function disparar(retreinar) {
    document.getElementById("rodar-msg").textContent = "";
    if (retreinar && !confirm(`Retreinar o modelo ${info.modelo_ativo}? O modelo salvo será substituído (leva alguns minutos).`)) return;
    try {
      await MB.json("/api/rodar", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fonte: fonteSel.value, retreinar, dia: !campoDia.disabled && campoDia.value ? campoDia.value : null }) });
      document.getElementById("log").textContent = "";
      timer = 0;
      acompanhar();
    } catch (e) {
      document.getElementById("rodar-msg").innerHTML = `<span class="mensagem-erro" style="white-space:pre-line">${MB.esc(e.message)}</span>`;
    }
  }
  document.getElementById("rodar").addEventListener("click", () => disparar(false));
  document.getElementById("retreinar").addEventListener("click", () => disparar(true));
  if (info.job.rodando) { timer = 0; acompanhar(); }

  // ---------------- limiares
  const ok = (id, txt) => { const e = document.getElementById(id); e.innerHTML = txt; setTimeout(() => { e.innerHTML = ""; }, 2500); };
  document.getElementById("salvar-lim").addEventListener("click", async () => {
    const v = k => Number(document.getElementById(`l-${k}`).value) / 100;
    const l = { medio: v("medio"), alto: v("alto") };
    if (Object.values(l).some(x => !(x > 0 && x < 1))) return ok("lim-msg", `<span class="mensagem-erro">Use valores entre 0 e 100%.</span>`);
    if (l.medio >= l.alto) return ok("lim-msg", `<span class="mensagem-erro">O limiar médio tem de ser menor que o alto.</span>`);
    await MB.salvarConfig({ ...MB.estado.config, limiares: l });
    ok("lim-msg", `<span class="mensagem-ok">Salvo.</span> As telas já usam os novos níveis.`);
  });
  document.getElementById("padrao-lim").addEventListener("click", () => {
    ["medio", "alto"].forEach(k => { document.getElementById(`l-${k}`).value = MB.PADRAO.limiares[k] * 100; });
    ok("lim-msg", "Valores padrão preenchidos. Clique em <b>Salvar níveis</b> para aplicar.");
  });

  // ---------------- custos e capacidade (premissas do cliente)
  const camposPremissa = () => [...document.querySelectorAll("#cartao-premissas input[data-k]")];
  function mostrarLimiares() {
    const v = k => Number(document.querySelector(`input[data-k="${k}"]`).value);
    PECAS.forEach(p => {
      const lim = v(`custos.${p}.preventiva`) / v(`custos.${p}.corretiva`);
      document.getElementById(`limiar-${p}`).innerHTML = isFinite(lim) && lim > 0 ? `<b>${pct(lim, 0)}</b>` : "–";
    });
  }
  camposPremissa().forEach(i => i.addEventListener("input", mostrarLimiares));
  mostrarLimiares();
  document.getElementById("salvar-premissas").addEventListener("click", async () => {
    const valores = Object.fromEntries(camposPremissa().map(i => [i.dataset.k, Number(i.value)]));
    try {
      const j = await MB.json("/api/premissas", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ valores }) });
      MB.estado.premissas = j.premissas;
      await MB.telaConfig(el);   // redesenha com as fontes novas
      ok("premissas-msg", `<span class="mensagem-ok">Salvo.</span> O Plano e as outras telas já usam estes valores.`);
    } catch (e) {
      ok("premissas-msg", `<span class="mensagem-erro">${MB.esc(e.message)}</span>`);
    }
  });
  document.getElementById("restaurar-premissas").addEventListener("click", () => {
    const p = MB.estado.premissas;
    camposPremissa().forEach(i => {
      const item = i.dataset.k.split(".").reduce((o, k) => o[k], p);
      i.value = item.valor_cliente;
    });
    mostrarLimiares();
    ok("premissas-msg", "Valores do cliente preenchidos. Clique em <b>Salvar custos e capacidade</b> para aplicar.");
  });
};
