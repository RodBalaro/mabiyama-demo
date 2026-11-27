/* Tela 2: Máquinas (tabela) e tela 3: Detalhe da máquina. */
MB.telaMaquinas = async function (el) {
  const r = await MB.resumo();
  const { PECAS, LETRA, pct } = MB;
  MB.cabecalho("Máquinas", `${r.maquinas.length} máquinas · risco de cada peça na janela de hoje`);
  const linhas = [...new Set(r.maquinas.map(m => m.linha))].sort();
  const modelos = [...new Set(r.maquinas.map(m => m.modelo))].sort();
  const f = MB.estado.filtroMaquinas = MB.estado.filtroMaquinas ||
    { busca: "", linha: "", modelo: "", nivel: "", grade: false, chave: "max", asc: false };

  el.innerHTML = `
  <div class="cartao">
    <div class="filtros" style="margin-bottom:14px">
      <input type="search" id="f-busca" aria-label="Buscar máquina" placeholder="Buscar máquina (ex.: M002)" value="${MB.esc(f.busca)}">
      <select id="f-linha" aria-label="Filtrar por linha"><option value="">Todas as linhas</option>${linhas.map(l => `<option ${f.linha === l ? "selected" : ""}>${l}</option>`).join("")}</select>
      <select id="f-modelo" aria-label="Filtrar por modelo"><option value="">Todos os modelos</option>${modelos.map(l => `<option value="${l}" ${f.modelo === l ? "selected" : ""}>${MB.nomeModelo(l)}</option>`).join("")}</select>
      <select id="f-nivel" aria-label="Filtrar por nível de risco"><option value="">Todos os níveis</option>${["alto", "medio", "baixo"].map(n => `<option value="${n}" ${f.nivel === n ? "selected" : ""}>Risco ${MB.NOME_NIVEL[n].toLowerCase()}</option>`).join("")}</select>
      <label class="check"><input type="checkbox" id="f-grade" ${f.grade ? "checked" : ""}> Só da próxima rodada da grade (${MB.rodadas(r).proxima})</label>
      <div class="acoes"><span class="nota" id="contagem" role="status"></span>
      <button class="botao" id="exportar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>Exportar CSV</button></div>
    </div>
    <div class="tabela-envoltorio tabela-rolagem"><table id="tabela" class="compacta"></table></div>
    <p class="nota" style="margin-top:10px">Mini barras: risco das peças A, B, C e D em escala log (0,01% a 100%). Clique numa linha para ver o detalhe.</p>
  </div>`;

  const COLS = [
    { k: "id", t: "Máquina", v: m => m.id },
    { k: "modelo", t: "Modelo", v: m => m.modelo },
    { k: "linha", t: "Linha", v: m => m.linha },
    { k: "idade", t: "Idade (anos)", v: m => m.idade, dir: true },
    { k: "barras", t: "P(A · B · C · D)", v: null },
    ...PECAS.map(p => ({ k: p, t: `P(${LETRA(p)})`, v: m => m.p[p], dir: true })),
    { k: "max", t: "Maior risco", v: m => MB.pMax(m), dir: true },
    { k: "nivel", t: "Nível", v: m => MB.pMax(m) },
    { k: "grade", t: "Próxima rodada", titulo: `Na próxima rodada da grade: ${MB.rodadas(r).proxima}`, v: m => (m.grade_hoje ? 1 : 0) },
    { k: "manut", t: "Dias s/ troca", titulo: "Dias desde a última troca (preventiva ou corretiva) da peça de maior risco", v: m => m.dias_manut[MB.pecaMax(m)], dir: true },
  ];

  function filtradas() {
    const b = f.busca.trim().toUpperCase();
    return r.maquinas.filter(m => (!b || m.id.toUpperCase().includes(b)) && (!f.linha || m.linha === f.linha) &&
      (!f.modelo || m.modelo === f.modelo) && (!f.nivel || MB.nivel(MB.pMax(m)) === f.nivel) && (!f.grade || m.grade_hoje));
  }

  function desenhar() {
    const col = COLS.find(c => c.k === f.chave) || COLS[0];
    const lst = MB.ordenar(filtradas(), col.v, f.asc);
    document.getElementById("contagem").textContent = `${lst.length} de ${r.maquinas.length} máquinas`;
    document.getElementById("tabela").innerHTML = `<thead><tr>${COLS.map(c => `<th class="${c.v ? "ordenavel" : ""} ${c.dir ? "dir" : ""} ${c.k === f.chave ? "ativo" : ""}" data-k="${c.k}" ${c.titulo ? `title="${c.titulo}"` : ""}>${c.t}${c.v ? `<span class="seta">${c.k === f.chave ? (f.asc ? "▲" : "▼") : "↕"}</span>` : ""}</th>`).join("")}</tr></thead>
      <tbody>${lst.map(m => {
        const pc = MB.pecaMax(m);
        return `<tr class="clicavel" data-id="${m.id}">
        <td><a href="#/maquina/${m.id}"><b>${m.id}</b></a></td><td>${MB.nomeModelo(m.modelo)}</td><td>${m.linha}</td><td class="dir num">${MB.num(m.idade)}</td>
        <td>${MB.minibarras(m)}</td>
        ${PECAS.map(p => `<td class="dir num">${pct(m.p[p])}</td>`).join("")}
        <td class="dir num"><b>${pct(MB.pMax(m))}</b> <span class="nota">${LETRA(pc)}</span></td>
        <td>${MB.seloNivel(MB.pMax(m))}</td>
        <td>${m.grade_hoje ? '<span class="etiqueta">sim</span>' : '<span class="nota">não</span>'}</td>
        <td class="dir num">${MB.num(m.dias_manut[pc], 0)}</td></tr>`;
      }).join("") || `<tr><td colspan="${COLS.length}" class="vazio">Nenhuma máquina com esses filtros.</td></tr>`}</tbody>`;
    document.querySelectorAll("#tabela th.ordenavel").forEach(th => th.addEventListener("click", () => {
      if (f.chave === th.dataset.k) f.asc = !f.asc; else { f.chave = th.dataset.k; f.asc = ["id", "modelo", "linha"].includes(th.dataset.k); }
      desenhar();
    }));
    document.querySelectorAll("#tabela tbody tr.clicavel").forEach(tr => tr.addEventListener("click", ev => {
      if (ev.target.closest("a")) return;
      location.hash = `#/maquina/${tr.dataset.id}`;
    }));
  }

  const liga = (id, campo, ev = "change", val = e => e.target.value) =>
    document.getElementById(id).addEventListener(ev, e => { f[campo] = val(e); desenhar(); });
  liga("f-busca", "busca", "input");
  liga("f-linha", "linha"); liga("f-modelo", "modelo"); liga("f-nivel", "nivel");
  liga("f-grade", "grade", "change", e => e.target.checked);
  document.getElementById("exportar").addEventListener("click", () => {
    const col = COLS.find(c => c.k === f.chave) || COLS[0];
    const lst = MB.ordenar(filtradas(), col.v, f.asc);
    MB.baixarCSV(`maquinas_risco_${r.hoje}.csv`, [
      ["maquina", "modelo", "linha", "planta", "idade", ...PECAS.map(p => `prob_${p}`), "maior_risco", "peca_critica", "nivel",
       "visita_proxima_rodada_grade", ...PECAS.map(p => `dias_desde_troca_${p}`), "data_referencia", "dados_ate"],
      ...lst.map(m => [m.id, m.modelo, m.linha, m.planta, m.idade, ...PECAS.map(p => MB.csvNum(m.p[p], 6)), MB.csvNum(MB.pMax(m), 6),
        MB.pecaMax(m), MB.NOME_NIVEL[MB.nivel(MB.pMax(m))], m.grade_hoje ? "sim" : "nao",
        ...PECAS.map(p => MB.csvNum(m.dias_manut[p], 1)), r.hoje, r.corte]),
    ]);
  });
  desenhar();
};
