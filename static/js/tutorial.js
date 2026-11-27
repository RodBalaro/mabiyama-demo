/* Tutorial guiado por aba: botão "Tutorial" no cabeçalho de cada aba; ao clicar, a tela escurece com um recorte em
   volta da parte explicada, um guia (Maria, Beatriz ou Lucas) entra pela lateral e um balão explica passo a passo.
   Os passos e o liga/desliga (TUTORIAL_ATIVO) ficam em js/tutorial_passos.js.

   O contorno envolve a parte inteira: a parte rola (scrollIntoView) para a faixa livre acima do guia ou para o lado
   oposto a ele; se não couber, o guia fica compacto. ResizeObserver na parte, rolagem, redimensionar e uma conferência
   300 ms depois de mostrar o passo (gráficos crescem depois de desenhar) recalculam a posição.

   Desempenho: nada roda com o tutorial fechado (só o botão existe). Aberto, um laço de quadros só lê a posição da
   parte destacada e mexe no recorte quando ela muda (rolagem, cena 3D, redimensionar). Sem backdrop-filter: o véu é
   a sombra do recorte (box-shadow), que não refaz a pintura das cenas 3D embaixo. */
(function () {
  if (typeof TUTORIAL_PASSOS === "undefined") return;
  const ASPECTO = 520 / 784;   // largura ÷ altura da imagem "neutro" (reserva até a pose carregar)
  const POSES = ["neutro", "ola", "apresenta_esq", "apresenta_dir", "joinha"];
  const ESTREITA = 700;        // até aqui: guia menor e balão embaixo, na largura toda
  const reduzido = () => MB.movimentoReduzido();
  const espera = ms => new Promise(ok => setTimeout(ok, ms));

  // ------------------------------------------------------------------ aba → guia e passos
  function abaDe(rota) {
    const c = TUTORIAL_PASSOS[rota];
    if (!TUTORIAL_ATIVO || !c) return null;
    const passos = Array.isArray(c) ? c : c.passos;
    const menu = (!Array.isArray(c) && c.menu) || rota;
    const ordem = [...document.querySelectorAll("#menu a[data-rota]")].map(a => a.dataset.rota);
    const chave = TUTORIAL_RODIZIO[Math.max(0, ordem.indexOf(menu)) % TUTORIAL_RODIZIO.length];
    return passos && passos.length ? { rota, passos, guia: chave, nome: TUTORIAL_GUIAS[chave].nome } : null;
  }

  // elementos visíveis que casam com o seletor (as seções escondidas da tela Peças têm tamanho 0)
  function visiveis(sel) {
    let lista;
    try { lista = document.querySelectorAll(sel); } catch (e) { return []; }
    return [...lista].filter(el => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
    });
  }
  // a parte do passo: o primeiro elemento visível, ou todos eles com `todos: true` (o contorno envolve a união)
  function alvosDo(p) {
    if (!p.alvo) return null;
    const v = visiveis(p.alvo);
    return v.length ? (p.todos ? v : [v[0]]) : null;
  }
  function uniao(els) {
    const rs = els.map(e => e.getBoundingClientRect());
    const u = { left: Math.min(...rs.map(r => r.left)), top: Math.min(...rs.map(r => r.top)),
      right: Math.max(...rs.map(r => r.right)), bottom: Math.max(...rs.map(r => r.bottom)) };
    u.width = u.right - u.left; u.height = u.bottom - u.top;
    return u;
  }

  // ------------------------------------------------------------------ imagens (sem 404: só pede o que existe)
  let imagens = null;
  async function carregarImagens() {
    if (imagens) return imagens;
    try {
      const r = await fetch("/api/guias");
      imagens = new Set(r.ok ? (await r.json()).imagens : []);
    } catch (e) { imagens = new Set(); }
    return imagens;
  }
  function srcPose(guia, pose) {
    const nome = `guia_${guia}_${pose}`, neutro = `guia_${guia}_neutro`;
    const arq = imagens.has(nome) ? nome : imagens.has(neutro) ? neutro : null;
    return arq ? `static/guias/${arq}.webp` : null;
  }
  // as poses têm larguras diferentes (braço aberto é mais largo): o guia é dimensionado pela altura e a largura sai
  // da proporção de cada imagem, lida quando ela carrega
  const preCarregadas = {}, aspectos = {};
  const fontesDo = guia => [...new Set(POSES.map(p => srcPose(guia, p)).filter(Boolean))];
  function preCarregar(guia) {
    return Promise.all(fontesDo(guia).map(src => {
      if (!preCarregadas[src]) {
        const img = new Image();
        img.src = src;
        preCarregadas[src] = (img.decode ? img.decode() : Promise.resolve()).catch(() => {})
          .then(() => { if (img.naturalWidth && img.naturalHeight) aspectos[src] = img.naturalWidth / img.naturalHeight; });
      }
      return preCarregadas[src];
    }));
  }
  const aspecto = src => aspectos[src] || ASPECTO;
  const aspectoMax = guia => Math.max(ASPECTO, ...fontesDo(guia).map(aspecto));

  // ------------------------------------------------------------------ botão em cada aba
  const ICONE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.2a2.6 2.6 0 0 1 5 .9c0 1.8-2.5 2.3-2.5 3.9"/><path d="M12 17.4h.01"/></svg>`;
  function montarBotao(rota) {
    document.querySelectorAll(".botao-tutorial").forEach(b => b.remove());
    const titulo = document.querySelector(".titulo-pagina");
    if (titulo) titulo.classList.remove("com-tutorial");
    if (!abaDe(rota)) return;
    const b = document.createElement("button");
    b.type = "button";
    b.innerHTML = `${ICONE}<span>Tutorial</span>`;
    b.title = "Tutorial desta tela";
    b.setAttribute("aria-haspopup", "dialog");
    b.addEventListener("click", () => abrir(rota, b));
    const acoes = document.querySelector("#conteudo .gemeo-acoes");   // Início: tela cheia, cabeçalho próprio
    if (acoes) {
      b.className = "botao-tutorial gemeo-tutorial vidro";
      acoes.prepend(b);
    } else if (titulo) {
      b.className = "botao botao-tutorial";
      titulo.appendChild(b);
      titulo.classList.add("com-tutorial");
    }
  }

  // ------------------------------------------------------------------ geometria
  function faixaTopo() {   // altura coberta pelo topo fixo (some na Início)
    const t = document.querySelector(".app:not(.tela-cheia) .topo");
    if (!t) return 0;
    const r = t.getBoundingClientRect();
    return r.height > 0 ? Math.max(0, r.bottom - 6) : 0;
  }
  // O guia é cortado na cintura: a base encosta na borda de baixo da tela e a altura é fixa. O balão fica ao lado da
  // cabeça. Modo compacto (parte alta e larga, que não caberia acima do guia normal): guia menor e balão mais estreito,
  // descendo até a borda de baixo. Em tela estreita é sempre assim, menor ainda.
  function geometria(t, compacto) {
    const vw = document.documentElement.clientWidth, vh = window.innerHeight;
    const estreita = vw <= ESTREITA;
    const gh = estreita ? Math.round(Math.max(100, Math.min(124, vh * 0.16)))
      : compacto ? Math.round(Math.max(160, Math.min(180, vh * 0.23))) : Math.round(Math.max(200, Math.min(260, vh * 0.34)));
    const recuo = estreita ? 6 : 16;
    const gwMax = Math.round(gh * aspectoMax(t.guia));   // a pose mais larga: o espaço do canto não muda entre passos
    const bw = estreita ? vw - recuo - Math.round(gwMax * 0.95) - 10 : Math.min(compacto ? 320 : 360, vw - gwMax - 64);
    t.el.balao.style.width = `${bw}px`;
    const bh = t.el.balao.offsetHeight;
    const g = { vw, vh, estreita, compacto: !!compacto, gh, gwMax, bw, bh, recuo };
    g.baseBalao = estreita || compacto ? 8 : Math.round(gh * 0.42);
    g.zonaTopo = vh - Math.max(gh, g.baseBalao + bh) - 10;
    g.zonaLargura = estreita ? vw : recuo + Math.round(gwMax * 0.95) + bw + 14;
    return g;
  }
  function zona(g, lado) {   // canto ocupado por guia + balão
    return lado === "esq" || g.estreita
      ? { x0: 0, x1: g.zonaLargura, y0: g.zonaTopo, y1: g.vh }
      : { x0: g.vw - g.zonaLargura, x1: g.vw, y0: g.zonaTopo, y1: g.vh };
  }
  const cruza = (a, z) => a.x0 < z.x1 && a.x1 > z.x0 && a.y0 < z.y1 && a.y1 > z.y0;
  const MARGEM = 6;   // folga do contorno em volta da parte

  // Onde ficam o guia e a parte. O guia vai para o lado oposto ao da parte; a parte tem de caber inteira na faixa
  // livre (abaixo do topo fixo e, se cruzar o canto do guia na horizontal, acima dele). Tenta o guia normal nos dois
  // lados, depois o compacto. Se nada couber (parte mais alta que a tela), compacto e a parte rola para o início.
  function planejar(t, U) {
    const topo = faixaTopo() + 12;
    const vw = document.documentElement.clientWidth;
    const pref = U.left + U.width / 2 > vw / 2 ? "esq" : "dir", outro = pref === "esq" ? "dir" : "esq";
    const modos = vw <= ESTREITA ? [false] : [false, true];
    for (const compacto of modos) {
      const g = geometria(t, compacto);
      for (const lado of g.estreita ? [pref] : [pref, outro]) {
        const z = zona(g, lado);
        const livre = !(U.left - MARGEM < z.x1 && U.right + MARGEM > z.x0);   // o guia não está embaixo da parte
        const fundo = (livre ? g.vh : z.y0) - 12;
        if (U.height <= fundo - topo) return { g, lado, cabe: true, topo, fundo };
      }
    }
    const g = geometria(t, vw > ESTREITA);
    const z = zona(g, pref), livre = !(U.left - MARGEM < z.x1 && U.right + MARGEM > z.x0);
    return { g, lado: pref, cabe: false, topo, fundo: (livre ? g.vh : z.y0) - 12 };
  }

  // retângulo do recorte: a parte inteira com uma margem, recortada só pela tela e pelo topo fixo. Em tela estreita o
  // balão ocupa a largura toda embaixo: ali o contorno para acima dele
  function recorte(t, els) {
    const g = t.g, r = uniao(els), m = MARGEM;
    const topo = faixaTopo();
    const q = { x0: Math.max(4, r.left - m), x1: Math.min(g.vw - 4, r.right + m),
      y0: Math.max(topo + 2, r.top - m), y1: Math.min(g.vh - 4, r.bottom + m) };
    if (g.estreita) {
      const z = zona(g, t.lado);
      if (cruza(q, z) && z.y0 - 8 - q.y0 >= 48) q.y1 = Math.min(q.y1, z.y0 - 8);
    }
    return q.x1 - q.x0 < 8 || q.y1 - q.y0 < 8 ? null : q;
  }

  // ------------------------------------------------------------------ rolagem até a parte
  function esperarRolagem(t) {
    return new Promise(ok => {
      const inicio = performance.now();
      t.ultimaRolagem = inicio;
      const ver = agora => {
        if (T !== t || agora - t.ultimaRolagem > 110 || agora - inicio > 1100) ok();
        else requestAnimationFrame(ver);
      };
      requestAnimationFrame(ver);
    });
  }
  // scrollIntoView no primeiro elemento, com scroll-margin que estica a área até a união das partes, desconta o topo
  // fixo e o canto do guia: 'center' põe a parte no meio da faixa livre; 'start' (parte mais alta que a faixa), logo
  // abaixo do topo. Também rola as caixas com rolagem própria (coluna da direita da Início).
  const emFaixa = (U, plano) => U.top >= plano.topo - 2 && U.bottom <= plano.fundo + 2;
  async function rolarAte(t, els, plano) {
    const U = uniao(els);
    if (plano.cabe && emFaixa(U, plano)) return;   // já está no lugar: não mexe na tela
    const el = els[0], r = el.getBoundingClientRect(), s = el.style;
    s.scrollMarginTop = `${plano.topo + (r.top - U.top)}px`;
    s.scrollMarginBottom = `${window.innerHeight - plano.fundo + (U.bottom - r.bottom)}px`;
    el.scrollIntoView({ block: plano.cabe ? "center" : "start", inline: "nearest", behavior: reduzido() ? "auto" : "smooth" });
    await esperarRolagem(t);
    s.scrollMarginTop = s.scrollMarginBottom = "";
  }

  // ------------------------------------------------------------------ guia e balão
  // pose pela posição final do guia (não pela da tela, que pode estar no meio da entrada)
  function poseDo(t, i, r, lado) {   // r: retângulo da parte (ou null)
    const p = t.passos[i], g = t.g;
    if (p.pose) return p.pose;
    if (i === 0) return "ola";
    if (i === t.passos.length - 1) return "joinha";
    if (!r) return "neutro";
    const gw = g.gh * ASPECTO;
    const centroGuia = lado === "esq" ? g.recuo + gw / 2 : g.vw - g.recuo - gw / 2;
    return r.left + r.width / 2 >= centroGuia ? "apresenta_dir" : "apresenta_esq";
  }
  function trocarImagem(t, src) {
    t.src = src;
    t.el.guia.classList.toggle("sem-imagem", !src);
    if (src && t.el.img.getAttribute("src") !== src) t.el.img.setAttribute("src", src);
  }

  function colocar(t) {   // posição do guia e do balão para o lado atual e a pose atual
    const g = t.g, gs = t.el.guia.style, bs = t.el.balao.style;
    const gw = Math.round(g.gh * aspecto(t.src));   // altura fixa; a largura é a da pose
    gs.height = `${g.gh}px`; gs.width = `${gw}px`;
    gs.left = gs.right = bs.left = bs.right = "";
    t.raiz.classList.toggle("estreita", g.estreita);
    t.raiz.classList.toggle("lado-esq", t.lado === "esq");
    t.raiz.classList.toggle("lado-dir", t.lado === "dir");
    const lado = t.lado === "esq" ? "left" : "right";
    gs[lado] = `${g.recuo}px`;
    bs[lado] = `${g.recuo + Math.round(gw * 0.95)}px`;   // depois da mão aberta das poses de apresentar
    bs.bottom = `${g.baseBalao}px`;
    // a ponta do balão mira a altura da cabeça do guia (~72% da imagem a partir de baixo)
    const daBase = Math.round(g.gh * 0.72 - g.baseBalao);
    t.el.balao.style.setProperty("--cauda", `${Math.max(14, Math.min(g.bh - 30, g.bh - daBase - 8))}px`);
  }

  async function trocarLado(t, lado, src) {
    const guia = t.el.guia;
    if (t.lado === lado) { trocarImagem(t, src); colocar(t); return; }   // mesmo lado: o guia fica parado
    const anima = !reduzido();
    if (t.lado && anima) {
      guia.classList.remove("entra");
      t.raiz.classList.add("trocando");
      await espera(200);
      if (T !== t) return;
    }
    t.lado = lado;
    trocarImagem(t, src);
    colocar(t);
    t.raiz.classList.remove("trocando");
    if (anima) { guia.classList.remove("entra"); void guia.offsetWidth; guia.classList.add("entra"); }
  }

  // ------------------------------------------------------------------ abrir, passos, fechar
  let T = null;

  async function abrir(rota, origem) {
    if (T) fechar(true);
    const aba = abaDe(rota);
    if (!aba) return;
    const passos = aba.passos.filter(p => !p.alvo || alvosDo(p));
    if (!passos.length) return;
    const raiz = document.createElement("div");
    raiz.className = "tut";
    raiz.innerHTML = `
      <div class="tut-bloqueio"></div>
      <div class="tut-recorte vazio" aria-hidden="true"></div>
      <div class="tut-guia" aria-hidden="true"><img alt="" decoding="async"></div>
      <div class="tut-balao" role="dialog" aria-modal="true" aria-labelledby="tut-nome" aria-describedby="tut-texto">
        <div class="tut-cab"><b id="tut-nome">${MB.esc(aba.nome)}</b><span class="tut-conta num"></span></div>
        <p class="tut-texto" id="tut-texto" aria-live="polite"></p>
        <div class="tut-botoes">
          <button type="button" class="tut-pular">Pular</button>
          <button type="button" class="botao tut-voltar">Voltar</button>
          <button type="button" class="botao primario tut-proximo">Próximo</button>
        </div>
      </div>`;
    const $ = s => raiz.querySelector(s);
    const t = T = {
      rota, passos, guia: aba.guia, i: -1, seq: 0, lado: null, alvo: null, raf: 0, ultimo: "", origem, raiz,
      el: { recorte: $(".tut-recorte"), guia: $(".tut-guia"), img: $(".tut-guia img"), balao: $(".tut-balao"),
        conta: $(".tut-conta"), texto: $(".tut-texto"), voltar: $(".tut-voltar"), proximo: $(".tut-proximo") },
    };
    t.el.voltar.addEventListener("click", () => irPara(t, t.i - 1, -1));
    t.el.proximo.addEventListener("click", () => (t.i >= t.passos.length - 1 ? fechar() : irPara(t, t.i + 1, 1)));
    $(".tut-pular").addEventListener("click", () => fechar());
    t.aoRolar = () => { t.ultimaRolagem = performance.now(); t.mexeu = true; };
    t.aoRedimensionar = () => { t.redimensionou = true; };
    // gráfico que cresce depois de desenhar, tabela que carrega: replaneja (e rola, se a parte saiu da faixa)
    t.ro = "ResizeObserver" in window ? new ResizeObserver(() => { if (t.pronto) t.redimensionou = true; }) : null;
    window.addEventListener("keydown", tecla, true);
    document.addEventListener("scroll", t.aoRolar, true);
    window.addEventListener("resize", t.aoRedimensionar);

    // folga no fim da página enquanto o tutorial está aberto: até a última parte consegue subir acima do guia
    if (!document.getElementById("app").classList.contains("tela-cheia")) document.body.classList.add("tut-folga");
    document.body.appendChild(raiz);
    document.getElementById("app").inert = true;   // leitor de tela e Tab ficam só no balão
    await carregarImagens();
    await Promise.race([preCarregar(t.guia), espera(1500)]);
    if (T !== t) return;
    raiz.classList.add("aberto");
    laco(t);
    irPara(t, 0, 1);
  }

  async function irPara(t, i, dir) {
    if (T !== t) return;
    const minha = ++t.seq;
    // pula os passos cuja parte não existe agora (outro dia, estado vazio)
    while (i >= 0 && i < t.passos.length && t.passos[i].alvo && !alvosDo(t.passos[i])) i += dir;
    if (i < 0) { if (t.i < 0) return fechar(); i = t.i; }   // nada antes: fica onde está
    if (i >= t.passos.length) return fechar();
    const p = t.passos[i], els = alvosDo(p);
    t.i = i;
    t.alvos = null;   // o laço não mexe no recorte enquanto rola
    t.pronto = false;
    clearTimeout(t.reaj);
    if (t.ro) t.ro.disconnect();
    const n = t.passos.length;
    const texto = typeof p.texto === "function" ? p.texto(els && els[0]) : p.texto;
    t.el.balao.classList.remove("troca"); void t.el.balao.offsetWidth; t.el.balao.classList.add("troca");
    t.el.texto.textContent = texto;
    t.el.conta.textContent = `${i + 1} de ${n}`;
    t.el.voltar.disabled = i === 0;
    t.el.proximo.textContent = i === n - 1 ? "Concluir" : "Próximo";
    let plano = { g: geometria(t, false), lado: "dir" };
    if (els) {
      await rolarAte(t, els, planejar(t, uniao(els)));
      if (T !== t || minha !== t.seq) return;
      plano = planejar(t, uniao(els));
    }
    t.g = plano.g;
    t.alvos = els;
    t.raiz.classList.toggle("sem-alvo", !els);
    t.el.recorte.classList.toggle("anima", !reduzido());
    clearTimeout(t.fimAnima);
    t.fimAnima = setTimeout(() => t.el.recorte.classList.remove("anima"), 420);
    desenharRecorte(t, true);
    t.el.proximo.focus({ preventScroll: true });
    if (els && t.ro) els.forEach(e => t.ro.observe(e));
    // gráficos crescem depois de desenhar: confere de novo 300 ms depois de mostrar o passo
    t.reaj = setTimeout(() => reajustar(t, minha), 300);
    await trocarLado(t, plano.lado, srcPose(t.guia, poseDo(t, i, els && uniao(els), plano.lado)));
  }

  // a parte mudou de tamanho ou a tela mudou: replaneja guia e balão e, se a parte saiu da faixa livre, rola de novo
  async function reajustar(t, minha) {
    if (T !== t || minha !== t.seq || t.reajustando) return;
    const els = t.alvos;
    if (!els || !els.every(e => e.isConnected)) { t.pronto = true; return; }
    t.reajustando = true;
    try {
      let plano = planejar(t, uniao(els));
      if (plano.cabe && !emFaixa(uniao(els), plano)) {
        await rolarAte(t, els, plano);
        if (T !== t || minha !== t.seq) return;
        plano = planejar(t, uniao(els));
      }
      t.g = plano.g;
      desenharRecorte(t, true);
      await trocarLado(t, plano.lado, srcPose(t.guia, poseDo(t, t.i, uniao(els), plano.lado)));
    } finally {
      t.reajustando = false;
      if (minha === t.seq) t.pronto = true;
    }
  }

  function desenharRecorte(t, forcar) {
    const q = t.alvos && t.alvos.every(e => e.isConnected) ? recorte(t, t.alvos) : null;
    const chave = q ? `${Math.round(q.x0)},${Math.round(q.y0)},${Math.round(q.x1)},${Math.round(q.y1)}` : "vazio";
    if (!forcar && chave === t.ultimo) return;
    t.ultimo = chave;
    const s = t.el.recorte.style;
    t.el.recorte.classList.toggle("vazio", !q);
    if (!q) return;
    s.transform = `translate(${q.x0}px, ${q.y0}px)`;
    s.width = `${q.x1 - q.x0}px`;
    s.height = `${q.y1 - q.y0}px`;
  }

  // enquanto aberto: o contorno acompanha a parte (rolagem, cena 3D que mexe a etiqueta); redimensionar a tela ou a
  // parte (ResizeObserver) replaneja tudo
  function laco(t) {
    const quadro = () => {
      if (T !== t) return;
      if (t.redimensionou && t.pronto && !t.reajustando) {
        t.redimensionou = false;
        reajustar(t, t.seq);
      }
      if (t.alvos) desenharRecorte(t, false);
      t.raf = requestAnimationFrame(quadro);
    };
    t.raf = requestAnimationFrame(quadro);
  }

  function tecla(ev) {
    const t = T;
    if (!t) return;
    const k = ev.key;
    if (k === "Escape") fechar();
    else if (k === "ArrowRight") t.el.proximo.click();
    else if (k === "ArrowLeft") { if (!t.el.voltar.disabled) t.el.voltar.click(); }
    else if (k === "Tab") {   // o foco não sai do balão
      const bt = [...t.el.balao.querySelectorAll("button:not(:disabled)")];
      const i = bt.indexOf(document.activeElement);
      (ev.shiftKey ? bt[(i - 1 + bt.length) % bt.length] : bt[(i + 1) % bt.length]).focus();
    } else if ((ev.ctrlKey || ev.metaKey) && k.toLowerCase() === "k") { /* a busca não abre por baixo do tutorial */ }
    else return;
    ev.preventDefault();
    ev.stopPropagation();
  }

  function fechar(imediato) {
    const t = T;
    if (!t) return;
    T = null;
    cancelAnimationFrame(t.raf);
    clearTimeout(t.fimAnima);
    clearTimeout(t.reaj);
    if (t.ro) t.ro.disconnect();
    document.body.classList.remove("tut-folga");
    window.removeEventListener("keydown", tecla, true);
    document.removeEventListener("scroll", t.aoRolar, true);
    window.removeEventListener("resize", t.aoRedimensionar);
    document.getElementById("app").inert = false;
    if (imediato || reduzido()) t.raiz.remove();
    else { t.raiz.classList.add("fechando"); setTimeout(() => t.raiz.remove(), 200); }
    if (!imediato && t.origem && t.origem.isConnected) t.origem.focus({ preventScroll: true });
  }

  // parte(): retângulo da parte do passo atual (para conferir o contorno nos testes de tela)
  MB.tutorial = { montarBotao, abrir, fechar, aberto: () => !!T, parte: () => (T && T.alvos ? uniao(T.alvos) : null) };
})();
