/* Desenho 2D (SVG) para quando não há WebGL, o Three.js não carrega ou o contexto 3D é perdido.
   Mostra o mesmo conteúdo das cenas 3D: bomba com as peças A–D na cor do risco (posição ilustrativa) e a
   planta com as máquinas por linha. Mesma interação: hover/foco mostra, clique fixa ou abre. */
(function () {
  const { PECAS, LETRA } = MB;
  const COR_NIVEL = { baixo: "var(--ok)", medio: "var(--atencao)", alto: "var(--critico)" };
  // o cartão deixa de prometer 3D: título sem "em 3D" e instrução sem girar/aproximar
  function ajustarCartao(visor, instrucao) {
    const cartao = visor.closest(".cartao");
    const h2 = cartao && cartao.querySelector(".cartao-cab h2");
    if (h2) h2.textContent = h2.textContent.replace(/ em 3D$/, "");
    const p = cartao && cartao.querySelector(".cartao-cab p");
    if (p && instrucao) p.textContent = instrucao;
  }

  // ---------------------------------------------------------------- bomba (vista lateral esquemática)
  // acoes: { fixar(p), apontar(p | null) }
  MB.bomba2d = function (visor, m, acoes) {
    const cor = p => COR_NIVEL[MB.nivel(m.p[p])];
    const peca = (p, corpo, lx, ly) => `<g class="peca-2d ${MB.nivel(m.p[p])}" data-p="${p}" tabindex="0" role="button"
        aria-label="${MB.rotuloPeca(p)}: ${MB.pct(m.p[p])}, risco ${MB.NOME_NIVEL[MB.nivel(m.p[p])]}" style="--cor:${cor(p)}">
        ${corpo}<circle class="selo" cx="${lx}" cy="${ly}" r="13"/><text x="${lx}" y="${ly + 4.5}" text-anchor="middle">${LETRA(p)}</text></g>`;
    const aletas = Array.from({ length: 7 }, (_, i) => `<line x1="80" x2="226" y1="${152 + i * 12}" y2="${152 + i * 12}"/>`).join("");
    const pas = Array.from({ length: 7 }, (_, i) => {
      const a = (i / 7) * Math.PI * 2;
      return `<line x1="${410 + 14 * Math.cos(a)}" y1="${190 + 14 * Math.sin(a)}" x2="${410 + 44 * Math.cos(a + 0.5)}" y2="${190 + 44 * Math.sin(a + 0.5)}"/>`;
    }).join("");
    ajustarCartao(visor, "Cada peça aparece na cor do risco de hoje. Passe o mouse, toque ou use Tab numa peça para ver os detalhes; clique para fixar.");
    visor.classList.add("visor-2d");
    visor.innerHTML = `<svg class="bomba-2d" viewBox="0 0 600 320" role="img"
        aria-label="Desenho 2D da bomba ${MB.esc(m.id)} (sem 3D neste navegador). ${PECAS.map(p => `${MB.rotuloPeca(p)} ${MB.pct(m.p[p])}`).join(", ")}.">
      <rect class="piso" x="20" y="286" width="560" height="6" rx="3"/>
      <rect class="base" x="40" y="266" width="510" height="20" rx="3"/>
      <rect class="metal2" x="96" y="230" width="24" height="36"/><rect class="metal2" x="190" y="230" width="24" height="36"/>
      <rect class="pintura" x="70" y="140" width="168" height="94" rx="14"/>
      <g class="aletas">${aletas}</g>
      <rect class="metal2" x="44" y="152" width="30" height="70" rx="6"/>
      <rect class="pintura" x="128" y="118" width="46" height="24" rx="3"/>
      <rect class="metal" x="236" y="182" width="120" height="14"/>
      ${peca("peca_D", `<rect x="262" y="164" width="18" height="50" rx="4"/><rect x="284" y="164" width="18" height="50" rx="4"/>`, 282, 146)}
      ${peca("peca_A", `<rect x="312" y="160" width="58" height="58" rx="8"/>`, 341, 140)}
      <rect class="metal2" x="322" y="218" width="40" height="48"/>
      <circle class="metal" cx="410" cy="190" r="72"/>
      <circle class="vidro" cx="410" cy="190" r="58"/>
      ${peca("peca_B", `<rect x="330" y="172" width="12" height="36" rx="3"/>`, 336, 240)}
      ${peca("peca_C", `<circle cx="410" cy="190" r="50" class="disco"/><circle cx="410" cy="190" r="14"/><g class="pas">${pas}</g>`, 410, 190)}
      <rect class="metal2" x="386" y="258" width="48" height="8"/>
      <rect class="metal2" x="482" y="170" width="86" height="40" rx="4"/>
      <rect class="metal2" x="398" y="40" width="34" height="84"/>
      <rect class="metal2" x="398" y="40" width="170" height="30" rx="4"/>
      <rect class="metal2" x="470" y="30" width="44" height="50" rx="10"/><rect class="metal2" x="489" y="10" width="6" height="22"/><rect class="metal2" x="470" y="6" width="44" height="7" rx="3"/>
    </svg>
    <span class="aviso-2d">Desenho 2D: este navegador não exibe 3D. Posição das peças ilustrativa.</span>`;
    visor.querySelectorAll(".peca-2d").forEach(g => {
      const p = g.dataset.p;
      g.addEventListener("mouseenter", () => acoes.apontar(p));
      g.addEventListener("mouseleave", () => acoes.apontar(null));
      g.addEventListener("focus", () => acoes.apontar(p));
      g.addEventListener("blur", () => acoes.apontar(null));
      g.addEventListener("click", () => acoes.fixar(p));
      g.addEventListener("keydown", ev => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); acoes.fixar(p); } });
    });
  };

  MB.dicaMaquina = function (m) {
    const p = MB.pecaMax(m), v = MB.pMax(m);
    return `<b>${MB.esc(m.id)}</b> · linha ${MB.esc(m.linha)} · ${MB.nomeModelo(m.modelo)}<br>
      Maior risco: <b>${MB.rotuloPeca(p)} ${MB.pct(v)}</b> (${MB.NOME_NIVEL[MB.nivel(v)]})<br>
      ${MB.PECAS.map(x => `${MB.LETRA(x)} ${MB.pct(m.p[x])}`).join(" · ")}<br>
      ${m.grade_hoje ? `Na próxima rodada da grade: ${MB.rodadas().proxima}` : "Fora da próxima rodada da grade"}<br><span class="nota">Clique para abrir a máquina</span>`;
  };

  // ---------------------------------------------------------------- planta (vista de cima)
  MB.planta2d = function (visor, L, abrir) {
    const passo = 30, linhaAlt = 46, margemE = 46, topo = 14;
    const porLinha = {};
    L.itens.forEach(it => (porLinha[it.m.linha] = porLinha[it.m.linha] || []).push(it));
    const maxN = Math.max(...L.linhas.map(l => porLinha[l].length));
    const W = margemE + maxN * passo + 10, H = topo + L.linhas.length * linhaAlt + 6;
    ajustarCartao(visor, null);
    visor.classList.add("visor-2d");
    visor.innerHTML = `<svg class="planta-2d" viewBox="0 0 ${W} ${H}" role="img" aria-label="Planta em 2D com ${L.itens.length} máquinas (sem 3D neste navegador)">
      ${L.linhas.map((l, li) => {
        const y = topo + li * linhaAlt;
        return `<text class="rotulo" x="6" y="${y + 20}">${MB.esc(l)}</text>
          <rect class="trilho" x="${margemE - 6}" y="${y + 2}" width="${porLinha[l].length * passo + 4}" height="30" rx="4"/>
          ${porLinha[l].map((it, i) => {
            const v = MB.pMax(it.m), nv = MB.nivel(v), x = margemE + i * passo;
            const alt = Math.max(2, 22 * Math.min(1, (Math.log10(Math.max(v, 1e-3)) + 3) / (Math.log10(0.6) + 3)));
            return `<a href="#/maquina/${it.m.id}" class="maq-2d ${nv}" data-id="${it.m.id}" aria-label="${it.m.id}, linha ${MB.esc(l)}, maior risco ${MB.pct(v)} (${MB.NOME_NIVEL[nv]})">
              <rect x="${x}" y="${y + 8}" width="20" height="20" rx="4" style="fill:${COR_NIVEL[nv]}"/>
              <rect class="barra" x="${x + 7}" y="${y + 6 - alt}" width="6" height="${alt}" style="fill:${COR_NIVEL[nv]}"/></a>`;
          }).join("")}`;
      }).join("")}
    </svg>
    <span class="aviso-2d">Desenho 2D: este navegador não exibe 3D. A barra acima de cada máquina é o maior risco (escala log).</span>`;
    const porId = Object.fromEntries(L.itens.map(it => [it.m.id, it.m]));
    visor.querySelectorAll(".maq-2d").forEach(a => {
      const m = porId[a.dataset.id];
      a.addEventListener("mousemove", ev => MB.dica(ev, MB.dicaMaquina(m)));
      a.addEventListener("mouseleave", () => MB.dica(null, null));
      a.addEventListener("focus", () => { const c = a.getBoundingClientRect(); MB.dica({ clientX: c.left, clientY: c.bottom }, MB.dicaMaquina(m)); });
      a.addEventListener("blur", () => MB.dica(null, null));
      a.addEventListener("click", ev => { ev.preventDefault(); MB.dica(null, null); abrir(m); });
    });
  };
})();
