/* Transição do login para a Início: "Briefing da frota" (~5,8 s), tocada a cada "Entrar" na tela de login (só ali:
   navegar entre telas ou recarregar a Início não toca).
   Coreografia e tempos da referência interface/referencias/referencia_transicao_briefing_frota.html (id "resumo");
   os números, as datas, as máquinas e as posições vêm da API e da planta 3D de verdade.

   1. o botão carrega (~0,5 s) e o cartão sobe e some;
   2. um véu marinho cobre a tela; saudação e "Previsão das 05:00 de … · válida até 06:00 de …" (resumo.json);
      com o véu fechado, o roteador monta a Início por baixo (a planta 3D carrega ali, sem aparecer);
   3. as máquinas surgem como pontos numa grade, em ondas (ordem: linha de produção, depois id), "N máquinas
      monitoradas". Só começa com os dados da Início carregados e o primeiro quadro da planta desenhado. A planta
      já vem montada da tela de login (MB.prepararFabrica): a Início só a adota e a grade sai em 1,4 s, como no
      protótipo. Sem ela (login curto demais), a montagem segura a GPU por ~0,7 s e a grade espera, com a saudação
      parada; se demora bem mais, um indicador discreto; passou de 8 s, vai direto para a Início com um fade;
   4. as máquinas em risco alto e médio mudam de cor (--critico, --atencao) e crescem um pouco;
   5. os quatro números do painel Visão do dia contam a partir de zero (MB.numerosDoDia, a mesma regra do painel;
      valor que não existe, como falhas sem tabela, aparece "–" sem contar);
   6. saída: cada ponto em risco voa até a máquina na planta (MB.posicaoMaquinaNaTela, de js/fabrica3d.js), os outros
      somem, os números voam e encolhem até os cartões do painel e a saudação até o cumprimento do topo;
   7. o véu se dissolve sobre a planta, que chega com um avanço de câmera de 4%, e os painéis entram cada um do seu
      lado (opacidade, desfoque de 6 px a 0, 760 ms, cubic-bezier(.16,1,.3,1), 65 ms entre eles).
   Clicar ou apertar qualquer tecla pula para o fim. Com prefers-reduced-motion a transição não toca (troca direta).
   Tudo com Web Animations API; o único laço é um requestAnimationFrame que conta os números e mede os quadros/s
   (MB.briefing.medida()). Estilo em css/briefing.css. */
(function () {
  const OUT = "cubic-bezier(.16,1,.3,1)", STD = "cubic-bezier(.4,0,.2,1)", INN = "cubic-bezier(.5,0,.9,.5)", VOO = "cubic-bezier(.6,0,.2,1)";
  // tempos da referência (ms desde o clique). B: início da grade de pontos; S: saída (relativos a B)
  const T = {
    botao: 560, veu: 700, ola: 1000, sub: 1180, grade: 1400,
    pontos: 0, legenda: 500, cor: 950, kpis: 1100, conta: 1150, saida: 2600,
    limite: 8000,
  };
  let atual = null, medida = null;

  // o login chama a cada "Entrar"; com movimento reduzido (ou sem Web Animations) a troca é direta
  const deveTocar = () => !MB.movimentoReduzido() && typeof document.body.animate === "function";
  const ativo = () => !!atual;
  const plural = (n, s, p) => (n === 1 ? s : p);

  function simulacao() {
    if (MB.estado.simulacao) return Promise.resolve(MB.estado.simulacao);
    return MB.json("/api/dados/simulacao").then(s => (MB.estado.simulacao = MB.prepararSimulacao(s))).catch(() => null);
  }

  // ---------------------------------------------------------------- marcação
  function marcacao() {
    const el = document.createElement("div");
    el.className = "briefing";
    el.setAttribute("aria-hidden", "true");   // decorativa: a Início que vem depois mostra os mesmos números
    el.innerHTML = `
      <div class="briefing-veu" aria-hidden="true"></div>
      <div class="briefing-palco">
        <p class="briefing-ola"></p>
        <p class="briefing-sub"></p>
        <div class="briefing-espera" aria-hidden="true"><i></i><i></i><i></i></div>
        <div class="briefing-frota" aria-hidden="true"></div>
        <p class="briefing-legenda"></p>
        <div class="briefing-kpis"></div>
      </div>`;
    return el;
  }

  // ---------------------------------------------------------------- tocar
  function iniciar(login) {
    if (atual) return;
    const t0 = performance.now();
    const s = atual = { t0, anims: [], fim: false, quadros: [], inicio: null, avisar: null, numeros: null, contagem: [] };
    const agora = s.agora = () => performance.now() - t0;
    const em = t => Math.max(0, t - agora());   // atraso para começar no instante t (ms desde o clique)
    const an = (el, kf, op) => { if (!el) return null; const a = el.animate(kf, { fill: "both", easing: STD, ...op }); s.anims.push(a); return a; };
    s.an = an; s.em = em;
    document.documentElement.classList.add("em-briefing");

    // dados da Início e Three.js começam a carregar já no clique
    const dados = Promise.all([MB.resumo(), MB.historico().catch(() => null), simulacao()]);
    if (MB.temWebGL()) MB.tres().catch(() => {});
    s.inicio = new Promise(ok => { s.avisar = ok; });
    // a Início montada e, com planta 3D, o primeiro quadro desenhado. A montagem e o primeiro quadro seguram a GPU
    // (~0,7 s numa Intel integrada, nem o compositor desenha): nada se move na tela até aqui, só a saudação parada.
    // Depois a planta fica pausada por baixo do véu até a saída.
    const pronta = s.inicio.then(async info => {
      // a Início entra pela coreografia da transição: sem a entrada própria dos painéis, também depois dela
      if (info.raiz) info.raiz.classList.add("sem-entrada");
      if (info.cena && info.cena.pronta) {
        await info.cena.pronta;
        // planta em resolução menor e sem sombras enquanto o véu está na tela (volta ao normal no fim). Trocar a
        // resolução sincroniza com a GPU (~50 ms): aqui, com a saudação parada, e não no meio da grade
        if (!s.fim) { info.cena.modoTransicao(true); s.modoTransicao = info.cena; info.cena.pausar(true); }
      }
      return info;
    });

    const ov = s.ov = marcacao();
    document.body.appendChild(ov);
    const $ = q => ov.querySelector(q);
    const ola = $(".briefing-ola"), sub = $(".briefing-sub");
    ola.textContent = `${MB.saudacao()}, gestor.`;
    MB.resumo().then(r => {
      const [dc, hc] = r.corte.split(" "), [dv, hv] = r.horizonte[1].split(" ");
      sub.innerHTML = `Previsão das <b>${hc}</b> de ${MB.data(dc)} · válida até ${hv} de ${MB.data(dv).slice(0, 5)}`;
    }).catch(() => {});

    // 1. botão carregando e cartão saindo
    const bt = login && login.querySelector(".login-form .botao.primario");
    if (bt) {
      bt.setAttribute("aria-busy", "true");
      const giro = document.createElement("span");
      giro.className = "briefing-giro"; giro.setAttribute("aria-hidden", "true");
      bt.appendChild(giro);
      [...bt.children].filter(c => c !== giro).forEach(c => an(c, [{ opacity: 1 }, { opacity: 0 }], { duration: 120, delay: 80 }));
      an(giro, [{ opacity: 0, transform: "rotate(0deg)" }, { opacity: 1, offset: 0.2 }, { opacity: 1, transform: "rotate(600deg)" }],
        { duration: T.botao - 80, delay: 120, easing: "linear" });
      an(bt, [{ transform: "scale(1)" }, { transform: "scale(.97)" }, { transform: "scale(1)" }], { duration: 220, fill: "none" });
    }
    if (login) [".login-form", ".login-marca", ".login-credito"].forEach((q, i) =>
      an(login.querySelector(q), [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-14px)" }],
        { duration: 420, delay: T.botao + i * 35, easing: INN }));

    // 2. véu; com ele fechado, a Início é montada por baixo
    const veu = an($(".briefing-veu"), [{ opacity: 0 }, { opacity: 1 }], { duration: T.veu, delay: T.botao, easing: "ease-in-out" });
    veu.finished.then(() => { if (!s.fim) location.hash = "#/inicio"; }).catch(() => {});
    an(ola, [{ opacity: 0, transform: "translateY(18px)" }, { opacity: 1, transform: "none" }], { duration: 700, delay: T.ola, easing: OUT });
    an(sub, [{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }], { duration: 600, delay: T.sub, easing: OUT });

    // pular: clique, Esc ou qualquer tecla
    s.pular = () => encerrar(s, true);
    ov.addEventListener("pointerdown", s.pular);
    document.addEventListener("keydown", s.pular, true);
    // saiu da Início no meio (voltar do navegador): encerra
    s.rota = () => { if (!/^#\/inicio/.test(location.hash) && agora() > T.botao + T.veu + 50) encerrar(s, false); };
    window.addEventListener("hashchange", s.rota);

    // laço único: conta os números e mede os quadros
    const laco = ts => {
      if (s.fim) return;
      s.quadros.push(ts);
      const t = ts - t0;
      s.contagem.forEach(c => {
        const k = Math.min(1, Math.max(0, (t - c.de) / 1000)), e = 1 - Math.pow(1 - k, 3);
        const txt = c.fmt(c.alvo * e);
        if (txt !== c.ultimo) { c.el.textContent = txt; c.ultimo = txt; }
      });
      // a Início volta a ser pintada aos pedaços (de uma vez, a GPU segurava um quadro de ~150 ms)
      if (s.revelar && s.revelar.length) revelarPasso(s);
      s.raf = requestAnimationFrame(laco);
    };
    s.raf = requestAnimationFrame(laco);

    // espera os dados (no máximo 8 s desde o clique) e segue para a grade
    const espera = $(".briefing-espera");
    let segurando = null;
    const segurar = t => { if (!segurando) segurando = an(espera, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: em(t) }); };
    const limite = new Promise(ok => setTimeout(() => ok("limite"), T.limite));
    // API (ou planta) bem mais lenta que o normal: indicador discreto embaixo da saudação
    const vigia = setTimeout(() => segurar(0), T.grade + 1200);
    s.timers = [vigia];
    // a grade (pontos, legenda, números) é montada assim que os dados chegam, com as animações pausadas: no primeiro
    // quadro dela só se soltam as animações (criar 92 pontos e ~200 animações ali custava um quadro de ~70 ms)
    dados.then(res => { if (!s.fim && !s.grade) montarGrade(s, res[0]); }).catch(() => {});
    Promise.race([Promise.all([dados, pronta]), limite]).then(res => {
      clearTimeout(vigia);
      if (s.fim) return;
      if (res === "limite") { encerrar(s, true); return; }
      if (segurando) an(espera, [{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: "forwards" });
      if (!s.grade) montarGrade(s, res[0][0]);
      // dois quadros para a Início recém-montada ser pintada por baixo do véu antes de os pontos começarem
      requestAnimationFrame(() => requestAnimationFrame(() => { if (!s.fim) grade(s, res[1], Math.max(T.grade, agora())); }));
    }).catch(() => encerrar(s, true));
  }

  // ---------------------------------------------------------------- 3 a 5: grade de pontos e números do dia
  // montagem: DOM e animações (pausadas, com os atrasos contados a partir do início da grade)
  function montarGrade(s, r) {
    const { ov } = s;
    const $ = q => ov.querySelector(q);
    const anims = s.grade = [];
    const an = (el, kf, op) => { const a = s.an(el, kf, op); a.pause(); anims.push(a); return a; };
    // máquinas por linha de produção, depois por id
    const ms = [...r.maquinas].sort((a, b) => String(a.linha).localeCompare(String(b.linha), "pt-BR", { numeric: true }) || a.id.localeCompare(b.id, "pt-BR", { numeric: true }));
    const n = ms.length, filas = Math.max(1, Math.round(Math.sqrt(n / 5.75))), colunas = Math.ceil(n / filas);
    const frota = $(".briefing-frota");
    frota.style.setProperty("--colunas", colunas);
    frota.innerHTML = ms.map(m => {
      const nv = MB.nivel(MB.pMax(m));
      return `<i class="briefing-ponto" data-id="${MB.esc(m.id)}" data-nivel="${nv}">${nv === "baixo" ? "" : `<i class="${nv}"></i>`}</i>`;
    }).join("");
    s.pontos = [...frota.children];
    s.pontos.forEach((p, k) => {
      const fila = Math.floor(k / colunas), col = k % colunas;
      p.dataset.fila = fila;
      an(p, [{ opacity: 0, transform: "scale(0)" }, { opacity: 1, transform: "scale(1)" }], { duration: 380, delay: T.pontos + fila * 70 + col * 20, easing: OUT });
      if (p.dataset.nivel === "baixo") return;
      // cor por cima do ponto (só opacidade e escala: o compositor anima sem repintar)
      an(p.firstElementChild, [{ opacity: 0 }, { opacity: 1, offset: 0.5 }, { opacity: 1 }], { duration: 600, delay: T.cor + fila * 90 });
      an(p, [{ transform: "scale(1)" }, { transform: "scale(1.7)", offset: 0.5 }, { transform: "scale(1.25)" }], { duration: 600, delay: T.cor + fila * 90, fill: "forwards" });
    });
    const leg = $(".briefing-legenda");
    leg.textContent = `${MB.num(n, 0)} ${plural(n, "máquina monitorada", "máquinas monitoradas")}`;
    an(leg, [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: 500, delay: T.legenda, easing: OUT });

    // os quatro números do painel Visão do dia
    const N = s.numeros = MB.numerosDoDia(r);
    const inteiro = v => MB.num(Math.round(v), 0);
    const kp = [
      { k: "emAlto", v: N.emAlto, fmt: inteiro, rot: plural(N.emAlto, "máquina em risco alto", "máquinas em risco alto") },
      { k: "trocas", v: N.trocas, fmt: inteiro, rot: plural(N.trocas, "troca no plano de hoje", "trocas no plano de hoje") },
      { k: "economia", v: N.economia, fmt: v => MB.reais(Math.round(v)), rot: "economia esperada", nota: "aproximação do cliente" },
      { k: "falhas", v: N.falhas, fmt: inteiro, rot: plural(N.falhas, "falha nos últimos 30 dias", "falhas nos últimos 30 dias") },
    ];
    const caixa = $(".briefing-kpis");
    caixa.innerHTML = kp.map(x => `<div class="briefing-kpi" data-k="${x.k}"><b class="num">${x.v == null ? "–" : x.fmt(0)}</b><span>${x.rot}${x.nota ? `<small>${x.nota}</small>` : ""}</span></div>`).join("");
    s.kpis = [...caixa.children];
    s.kpisDados = kp;
    s.kpis.forEach((el, i) => {
      an(el, [{ opacity: 0, transform: "translateY(16px)" }, { opacity: 1, transform: "none" }], { duration: 600, delay: T.kpis + i * 130, easing: OUT });
    });
  }

  // início da grade (B, ms desde o clique): solta as animações, liga a contagem e agenda a saída
  function grade(s, info, B) {
    const { em } = s;
    s.B = B;
    const inicio = document.timeline.currentTime;
    s.grade.forEach(a => { a.startTime = inicio; });
    s.kpis.forEach((el, i) => {
      const x = s.kpisDados[i];
      if (x.v != null && isFinite(x.v)) s.contagem.push({ el: el.querySelector("b"), alvo: x.v, fmt: x.fmt, de: B + T.conta + i * 130, ultimo: null, final: x.fmt(x.v) });
    });

    // pouco antes da saída (números quase no fim da contagem, nada voando): guarda onde cada máquina em risco
    // aparece na vista inicial, solta a planta e afasta a câmera 4%. Na saída a câmera avança até a vista inicial.
    const S = B + T.saida;
    s.alvos = {};
    // 900 ms antes da saída a Início começa a voltar (ainda sob o véu fechado), em pedaços de área limitada por quadro
    // (revelarPasso); cada painel que vai entrar ganha camada própria já aqui
    const g = info.raiz;
    s.timers.push(setTimeout(() => {
      if (s.fim || !g) return;
      s.revelados = s.revelados || [];
      [document.querySelector(".menu-trilho"), ...[".gemeo-marca", ".gemeo-busca", ".gemeo-ola", ".gemeo-acoes", ".gemeo-dia", ".gemeo-alertas",
        ".gemeo-frota", ".gemeo-falhas", ".gemeo-vista", ".gemeo-camadas", ".gemeo-legenda"].map(q => g.querySelector(q))]
        .filter(Boolean).forEach(el => { el.style.willChange = "transform, opacity"; s.revelados.push(el); });
      s.revelar = [document.querySelector(".menu-trilho"), ...[".gemeo-topo", ".gemeo-direita", ".gemeo-baixo", ".gemeo-vista",
        ".gemeo-camadas", ".gemeo-legenda", ".fabrica-rotulos"].map(q => g.querySelector(q))].filter(Boolean);
    }, em(S - 900)));
    const preparo = setTimeout(() => {
      if (s.fim) return;
      // a chegada enquadra todas as máquinas em risco alto e médio (ou a planta inteira, se ficarem longe demais):
      // nenhum ponto voa para fora da tela. O usuário fica nesse enquadramento depois da transição
      const risco = s.pontos.filter(p => p.dataset.nivel !== "baixo").map(p => p.dataset.id);
      if (info.cena && risco.length) info.cena.enquadrar(risco);
      s.pontos.forEach(p => { if (p.dataset.nivel !== "baixo") s.alvos[p.dataset.id] = MB.posicaoMaquinaNaTela(p.dataset.id); });
      if (info.cena) { info.cena.pausar(false); info.cena.afastar(1.04); }
      while (s.revelar && s.revelar.length) { const el = s.revelar.shift(); el.style.visibility = "visible"; s.revelados.push(el); }   // o que faltou
    }, em(S - 350));
    s.timers.push(preparo, setTimeout(() => { if (!s.fim) saida(s, info, S); }, em(S)));
  }

  // mostra pedaços da Início escondida sob o véu (css/briefing.css) até ~70 mil px² de área por quadro: bloco grande é
  // aberto (fica visível só o fundo dele) e os filhos entram na fila. Rasterizar a coluna da direita inteira de uma vez
  // segurava a GPU por 30 a 50 ms
  function revelarPasso(s) {
    let orcamento = 70000;
    while (s.revelar.length && orcamento > 0) {
      const el = s.revelar.shift();
      el.style.visibility = "visible"; s.revelados.push(el);
      const r = el.getBoundingClientRect(), area = r.width * r.height, filhos = [...el.children];
      if (area > 70000 && filhos.length) {
        filhos.forEach(c => { c.style.visibility = "hidden"; s.revelados.push(c); });
        s.revelar.unshift(...filhos);
        orcamento -= 0.2 * area;
      } else orcamento -= area;
    }
  }

  // ---------------------------------------------------------------- 6 e 7: voo para a planta e entrada da Início
  function saida(s, info, E) {
    const { an, em, ov } = s;
    s.E = E;
    const $ = q => ov.querySelector(q);
    const raiz = info.raiz;
    const centro = b => ({ x: b.left + b.width / 2, y: b.top + b.height / 2 });
    const mover = (de, para, esc = 1) => `translate(${(para.x - de.x).toFixed(1)}px, ${(para.y - de.y).toFixed(1)}px) scale(${esc.toFixed(3)})`;
    const fonte = el => parseFloat(getComputedStyle(el).fontSize) || 1;
    // os alvos são medidos antes de os painéis começarem a entrar (cada um deslocado do seu lado)
    const espera = $(".briefing-espera");
    an(espera, [{ opacity: getComputedStyle(espera).opacity }, { opacity: 0 }], { duration: 150, fill: "forwards" });

    // saudação até o cumprimento do topo
    const ola = $(".briefing-ola"), alvoOla = raiz.querySelector(".gemeo-ola > b");
    if (alvoOla) {
      const t = mover(centro(ola.getBoundingClientRect()), centro(alvoOla.getBoundingClientRect()), fonte(alvoOla) / fonte(ola));
      an(ola, [{ transform: "none", opacity: 1 }, { transform: t, opacity: 0 }], { duration: 700, delay: em(E), easing: VOO, fill: "forwards" });
    } else an(ola, [{ opacity: 1 }, { opacity: 0 }], { duration: 300, delay: em(E), fill: "forwards" });
    [".briefing-sub", ".briefing-legenda"].forEach(q => an($(q), [{ opacity: 1 }, { opacity: 0 }], { duration: 300, delay: em(E - 80), fill: "forwards" }));

    // pontos em risco voam até a máquina na planta; os outros somem
    let j = 0;
    (s.pontos || []).forEach(p => {
      if (p.dataset.nivel === "baixo") { an(p, [{ opacity: 1 }, { opacity: 0 }], { duration: 420, delay: em(E + (j++ % 9) * 22), fill: "forwards" }); return; }
      const alvo = s.alvos[p.dataset.id];
      if (!alvo || !alvo.visivel) { an(p, [{ opacity: 1 }, { opacity: 0 }], { duration: 420, delay: em(E), fill: "forwards" }); return; }
      const t = mover(centro(p.getBoundingClientRect()), alvo, 1.1);
      an(p, [{ transform: "scale(1.25)", opacity: 1 }, { transform: t, opacity: 1, offset: 0.55 }, { transform: t, opacity: 1, offset: 0.86 }, { transform: t, opacity: 0 }],
        { duration: 1650, delay: em(E), easing: VOO, fill: "forwards" });
    });

    // números até os cartões do painel Visão do dia
    s.contagem.forEach(c => { c.de = -1e9; c.el.textContent = c.final; c.ultimo = c.final; });   // já no valor
    (s.kpis || []).forEach((el, i) => {
      const alvo = raiz.querySelector(`[data-numero-dia="${el.dataset.k}"]`), b = el.querySelector("b");
      if (!alvo) { an(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 300, delay: em(E), fill: "forwards" }); return; }
      const t = mover(centro(b.getBoundingClientRect()), centro(alvo.getBoundingClientRect()), fonte(alvo) / fonte(b));
      // a origem da escala é o número (não o bloco com o rótulo), para ele pousar em cima do valor do cartão
      const bb = b.getBoundingClientRect(), eb = el.getBoundingClientRect();
      el.style.transformOrigin = `${(bb.left + bb.width / 2 - eb.left).toFixed(1)}px ${(bb.top + bb.height / 2 - eb.top).toFixed(1)}px`;
      an(el, [{ transform: "none", opacity: 1 }, { transform: t, opacity: 1, offset: 0.75 }, { transform: t, opacity: 0 }],
        { duration: 820, delay: em(E + 60 + i * 70), easing: VOO, fill: "forwards" });
    });

    // véu se dissolve sobre a planta, que chega com um avanço de câmera curto
    if (info.cena) info.cena.chegada(1.25);
    const veu = an($(".briefing-veu"), [{ opacity: 1 }, { opacity: 0 }], { duration: 1250, delay: em(E + 60), easing: STD, fill: "forwards" });

    // painéis da Início, cada um do seu lado
    const lado = { esq: [-48, 0], cima: [0, -26], dir: [64, 0], baixo: [0, 48], fade: [0, 0] };
    const ordem = [
      [document.querySelector(".menu-trilho"), "esq"],
      [raiz.querySelector(".gemeo-marca"), "cima"], [raiz.querySelector(".gemeo-busca"), "cima"],
      [raiz.querySelector(".gemeo-ola"), "cima"], [raiz.querySelector(".gemeo-acoes"), "cima"],
      [raiz.querySelector(".gemeo-dia"), "dir"], [raiz.querySelector(".gemeo-alertas"), "dir"],
      [raiz.querySelector(".gemeo-frota"), "baixo"], [raiz.querySelector(".gemeo-falhas"), "baixo"],
      [[raiz.querySelector(".gemeo-camadas"), raiz.querySelector(".gemeo-vista")], "fade"], [raiz.querySelector(".gemeo-legenda"), "fade"],
    ];
    ordem.forEach(([els, k], i) => [].concat(els).forEach(el => {
      const [dx, dy] = lado[k];
      // o trilho já usa a propriedade `translate` (centrado na altura): o deslocamento vai em `transform`
      // só transform e opacity (o compositor anima sem repintar): o desfoque 6 px → 0 da referência saiu, o filtro sobre
      // painéis grandes derrubava a saída para ~20 quadros/s
      an(el, [{ opacity: 0, transform: `translate(${dx}px, ${dy}px)` }, { opacity: 1, transform: "translate(0, 0)" }],
        { duration: 760, delay: em(E + 200 + i * 65), easing: OUT, fill: "backwards" });
    }));

    Promise.allSettled([veu.finished, ...s.anims.map(a => a.finished)]).then(() => encerrar(s, false));
  }

  // ---------------------------------------------------------------- fim (normal ou pulado)
  function encerrar(s, pulou) {
    if (s.fim) return;
    s.fim = true;
    if (atual === s) atual = null;
    cancelAnimationFrame(s.raf);
    (s.timers || []).forEach(clearTimeout);
    document.removeEventListener("keydown", s.pular, true);
    window.removeEventListener("hashchange", s.rota);
    const fps = medir(s, pulou);
    // pulou: os painéis e o véu vão direto para o estado final; o véu some num fade curto
    if (pulou) {
      // o véu fica na opacidade em que estava e some num fade curto (antes de fechar, o login ainda aparece: troca direta)
      const veu = s.ov.querySelector(".briefing-veu"), op = +getComputedStyle(veu).opacity || 0;
      s.anims.forEach(a => { try { a.cancel(); } catch (e) { /* já acabou */ } });
      s.ov.querySelector(".briefing-palco").style.opacity = 0;
      veu.style.opacity = op;
      s.ov.style.pointerEvents = "none";
      if (op > 0.05) s.ov.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, easing: STD, fill: "forwards" }).finished.then(() => s.ov.remove());
      else s.ov.remove();
      if (!/^#\/inicio/.test(location.hash)) location.hash = "#/inicio";
      s.inicio.then(info => { if (info && info.cena) info.cena.pausar(false); });
    } else s.ov.remove();
    document.documentElement.classList.remove("em-briefing");
    (s.revelados || []).forEach(el => { el.style.visibility = ""; el.style.willChange = ""; });
    // resolução cheia e sombras de volta quando a página fica ociosa (o quadro da troca cai depois da transição)
    if (s.modoTransicao) {
      const cena = s.modoTransicao, voltar = () => cena.modoTransicao(false);
      if (window.requestIdleCallback) requestIdleCallback(voltar, { timeout: 600 }); else setTimeout(voltar, 100);
    }
    if (fps) console.info(`Briefing da frota: ${fps.fps} quadros/s em ${fps.duracao} ms (pior quadro ${fps.pior} ms, ${fps.lentos} acima de 33 ms)` +
      (fps.grade ? `; grade e números ${fps.grade.fps}, saída ${fps.saida ? fps.saida.fps : "–"}` : "") + (pulou ? ", pulado" : ""));
  }

  // quadros/s (requestAnimationFrame) da transição inteira e por trecho: até a grade (inclui a montagem da planta,
  // com a saudação parada), grade e números, saída
  function medir(s, pulou) {
    const q = s.quadros;
    if (q.length < 2) return null;
    const trecho = (de, ate) => {
      const x = q.filter(t => t - s.t0 >= de && t - s.t0 <= ate);
      if (x.length < 2) return null;
      let pior = 0, lentos = 0;
      for (let i = 1; i < x.length; i++) { const d = x[i] - x[i - 1]; pior = Math.max(pior, d); if (d > 33.4) lentos++; }
      return { fps: Math.round((x.length - 1) * 1000 / (x[x.length - 1] - x[0])), pior: Math.round(pior), lentos };
    };
    const tudo = trecho(0, Infinity);
    medida = { ...tudo, duracao: Math.round(q[q.length - 1] - s.t0), quadros: q.length, pulou: !!pulou,
      ateGrade: s.B ? trecho(0, s.B) : null, grade: s.B && s.E ? trecho(s.B, s.E) : null, saida: s.E ? trecho(s.E, Infinity) : null,
      grade_ms: s.B ? Math.round(s.B) : null, janela: `${innerWidth}×${innerHeight}`, dpr: devicePixelRatio,
      // onde cada ponto em risco pousou (px da janela), para conferir que nenhum saiu da tela
      pousos: Object.fromEntries(Object.entries(s.alvos || {}).map(([id, a]) => [id, a ? [Math.round(a.x), Math.round(a.y)] : null])) };
    return medida;
  }

  // a Início avisa quando está montada (js/inicio.js); sem transição em curso, não faz nada
  function avisarInicio(info) { if (atual && atual.avisar) atual.avisar(info); }

  MB.briefing = { deveTocar, iniciar, ativo, avisarInicio, medida: () => medida };
})();
