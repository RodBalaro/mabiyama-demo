/* Núcleo 3D comum (Detalhe da máquina e Visão Geral).
   Three.js 0.160.0 vem do CDN pelo importmap do index.html e só é baixado quando uma tela chama MB.visor3d.
   O visor cuida do que é igual nas duas cenas: renderizador, câmera com OrbitControls, laço de quadros,
   apontar/clicar (raycaster), redimensionamento e a liberação de memória ao sair da tela. */
(function () {
  let carga = null;
  function tres() {   // import dinâmico: as outras telas nunca baixam o Three.js
    return carga || (carga = Promise.all([
      import("three"),
      import("three/addons/controls/OrbitControls.js"),
      import("three/addons/environments/RoomEnvironment.js"),
      import("three/addons/utils/BufferGeometryUtils.js"),
      import("three/addons/geometries/RoundedBoxGeometry.js"),
    ]).then(([THREE, oc, re, bgu, rb]) => ({
      THREE, OrbitControls: oc.OrbitControls, RoomEnvironment: re.RoomEnvironment,
      mergeGeometries: bgu.mergeGeometries, RoundedBoxGeometry: rb.RoundedBoxGeometry,
    }))
      .catch(e => { carga = null; throw e; }));
  }

  let webgl;
  function temWebGL() {   // ?3d=0 força o desenho 2D (útil para conferir o fallback)
    if (new URLSearchParams(location.search).get("3d") === "0") return false;
    if (webgl !== undefined) return webgl;
    try {
      const c = document.createElement("canvas");
      const gl = c.getContext("webgl2") || c.getContext("webgl");
      webgl = !!gl;
      if (gl) { const x = gl.getExtension("WEBGL_lose_context"); if (x) x.loseContext(); }
    } catch (e) { webgl = false; }
    return webgl;
  }
  // celular, tela de toque ou máquina fraca: menos pixels, sem antialias e geometria mais simples
  const leve = () => matchMedia("(max-width: 760px), (pointer: coarse)").matches || (navigator.hardwareConcurrency || 8) <= 4;
  const cor = (THREE, token) => new THREE.Color(MB.css(token) || "gray");

  /* alvo: elemento que recebe o canvas (posição relativa). opcoes:
       camera: { pos: [x,y,z], olhar: [x,y,z], fov }, distancia: [min, max], autoRotacao (velocidade),
       sobDemanda (o laço só roda enquanto app.ritmo() pede ou a câmera se mexe; "pulso" = no máximo 24 quadros/s),
       persistente (não é solta ao trocar de tela: quem montou chama h.liberar; usado pela planta montada no login),
       rotulo (aria-label do canvas), luzes (false: a cena põe as suas), ambiente (reflexos de estúdio: RoomEnvironment
       + PMREMGenerator), montar(ctx) → { quadro(t, dt), alvos, aoApontar(obj), aoClicar(obj), aposRender(),
       preaquecer() (async, antes do primeiro quadro: compila shaders que a cena só usaria depois) } */
  async function visor3d(alvo, opcoes) {
    const geracao = MB.geracaoTela();
    const T3 = await tres();
    const { THREE, OrbitControls } = T3;
    if ((!opcoes.persistente && geracao !== MB.geracaoTela()) || !alvo.isConnected) return null;   // o usuário já saiu da tela

    const ehLeve = leve(), reduzido = MB.movimentoReduzido();
    const renderer = new THREE.WebGLRenderer({ antialias: !ehLeve, alpha: true, powerPreference: ehLeve ? "low-power" : "high-performance" });
    const prBase = Math.min(window.devicePixelRatio || 1, ehLeve ? 1.25 : 2);
    renderer.setPixelRatio(prBase);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = !ehLeve;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const canvas = renderer.domElement;
    canvas.className = "canvas-3d";
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", opcoes.rotulo || "Visualização 3D");
    alvo.appendChild(canvas);

    const cena = new THREE.Scene();
    const c = opcoes.camera || {};
    const camera = new THREE.PerspectiveCamera(c.fov || 35, 1, c.perto || 0.1, c.longe || 200);
    camera.position.set(...(c.pos || [6, 4, 6]));
    const controles = new OrbitControls(camera, canvas);
    controles.target.set(...(c.olhar || [0, 0, 0]));
    controles.enableDamping = !reduzido;
    controles.dampingFactor = 0.08;
    controles.enablePan = false;
    const [dmin, dmax] = opcoes.distancia || [3, 20];
    controles.minDistance = dmin; controles.maxDistance = dmax;
    controles.maxPolarAngle = Math.PI * 0.47;   // não deixa a câmera passar por baixo do piso
    controles.autoRotate = !reduzido && !!opcoes.autoRotacao;
    controles.autoRotateSpeed = opcoes.autoRotacao || 0;
    controles.update();
    // prévia (bloco do Início): sem câmera manual nem apontar; o clique vai para o bloco que contém a cena
    if (opcoes.interativo === false) {
      controles.enabled = false;
      canvas.style.pointerEvents = "none";
      canvas.removeAttribute("role"); canvas.removeAttribute("aria-label");
      canvas.setAttribute("aria-hidden", "true");
    }

    // reflexos: sala de estúdio pré-filtrada (metal escovado, pintura e ferro fundido refletem algo além do céu)
    if (opcoes.ambiente) {
      const pm = new THREE.PMREMGenerator(renderer);
      cena.environment = pm.fromScene(new T3.RoomEnvironment(), 0.04).texture;
      pm.dispose();
    }

    // luz de estúdio: céu/chão + sol com sombra suave (sem sombra no modo leve)
    if (opcoes.luzes !== false) {
    cena.add(new THREE.HemisphereLight(cor(THREE, "--cartao"), cor(THREE, "--metal-3"), 1.4));
    const sol = new THREE.DirectionalLight("white", 2.2);
    sol.position.set(5, 9, 6);
    sol.castShadow = !ehLeve;
    sol.shadow.mapSize.set(1024, 1024);
    sol.shadow.camera.left = sol.shadow.camera.bottom = -8;
    sol.shadow.camera.right = sol.shadow.camera.top = 8;
    sol.shadow.bias = -0.0005;
    cena.add(sol);
    const preenchimento = new THREE.DirectionalLight(cor(THREE, "--agua-claro"), 0.7);
    preenchimento.position.set(-6, 3, -4);
    cena.add(preenchimento);
    }

    const h = {
      THREE, T3, cena, camera, controles, renderer, canvas, leve: ehLeve, reduzido, cor: tk => cor(THREE, tk),
      pedirQuadro, liberar, projetar, pausar, resolucao,
    };
    const app = opcoes.montar(h) || {};

    // ---------------------------------------------------------------- apontar e clicar
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
    let ponteiro = null, apontado = null, inicio = null;
    function alvoSob() {
      if (!ponteiro || !app.alvos || !app.alvos.length) return null;
      ndc.set(ponteiro.x, ponteiro.y);
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects(app.alvos, true)[0];
      if (!hit) return null;
      let o = hit.object;
      while (o && o.userData.chave == null) o = o.parent;
      return o ? { obj: o, instancia: hit.instanceId, chave: o.userData.chave } : null;
    }
    function apontar() {
      const a = alvoSob();
      const ch = a ? `${a.chave}|${a.instancia ?? ""}` : null, antes = apontado ? `${apontado.chave}|${apontado.instancia ?? ""}` : null;
      if (ch === antes) return;
      apontado = a;
      canvas.style.cursor = a ? "pointer" : "";
      if (app.aoApontar) app.aoApontar(a, ultimoEvento);
    }
    let ultimoEvento = null;
    function mover(ev) {
      const r = canvas.getBoundingClientRect();
      ponteiro = { x: ((ev.clientX - r.left) / r.width) * 2 - 1, y: -((ev.clientY - r.top) / r.height) * 2 + 1 };
      ultimoEvento = ev;
      if (app.aoMover) app.aoMover(apontado, ev);
      pedirQuadro();
    }
    function saiuCanvas() { ponteiro = null; pedirQuadro(); }
    function baixou(ev) { inicio = { x: ev.clientX, y: ev.clientY }; }
    function subiu(ev) {
      if (!inicio || Math.hypot(ev.clientX - inicio.x, ev.clientY - inicio.y) > 6) { inicio = null; return; }
      inicio = null;
      mover(ev);
      if (app.aoClicar) app.aoClicar(alvoSob(), ev);
    }
    canvas.addEventListener("pointermove", mover);
    canvas.addEventListener("pointerleave", saiuCanvas);
    canvas.addEventListener("pointerdown", baixou);
    canvas.addEventListener("pointerup", subiu);
    // a primeira interação para a rotação automática de vez
    controles.addEventListener("start", () => { controles.autoRotate = false; if (app.aoInteragir) app.aoInteragir(); });
    // o "change" que os próprios controles disparam dentro do quadro não pede outro quadro (no 0.160 ele vem a cada
    // update() por arredondamento do alvo, e com movimento reduzido isso virava um laço contínuo)
    let noQuadro = false;
    controles.addEventListener("change", () => { if (!noQuadro) pedirQuadro(); });

    // ---------------------------------------------------------------- projeção (rótulos em HTML)
    const v = new THREE.Vector3();
    function projetar(p) {
      v.copy(p).project(camera);
      return { x: (v.x + 1) / 2 * largura, y: (1 - v.y) / 2 * altura, visivel: v.z < 1 };
    }

    // ---------------------------------------------------------------- tamanho
    let largura = 1, altura = 1;
    function medir() {
      largura = Math.max(1, alvo.clientWidth); altura = Math.max(1, alvo.clientHeight);
      renderer.setSize(largura, altura, false);
      canvas.style.width = largura + "px"; canvas.style.height = altura + "px";
      camera.aspect = largura / altura;
      if (app.aoRedimensionar) app.aoRedimensionar(largura, altura);
      camera.updateProjectionMatrix();
      pedirQuadro();
    }
    const ro = new ResizeObserver(medir);
    ro.observe(alvo);

    // ---------------------------------------------------------------- laço de quadros
    // um único requestAnimationFrame por cena; para com a aba oculta, com a cena fora da tela e ao sair.
    // Modo leve: no máximo 30 quadros/s. Movimento reduzido: sem laço, desenha só quando algo muda.
    const intervalo = opcoes.fps ? 1000 / opcoes.fps - 2 : ehLeve ? 1000 / 30 - 2 : 0;   // opcoes.fps: teto de quadros/s
    let raf = 0, t = 0, anterior = null, liberado = false, naTela = true, pausado = false;
    const ultima = { pos: new THREE.Vector3(), alvo: new THREE.Vector3(), giro: new THREE.Quaternion() };
    function desenhar(dt) {
      if (ponteiro || apontado) apontar();
      if (app.quadro) app.quadro(t, dt);
      noQuadro = true; controles.update(); noQuadro = false;
      // a câmera mexeu? (o update() dos controles 0.160 devolve true para sempre por arredondamento do alvo)
      const mexeu = camera.position.distanceToSquared(ultima.pos) > 1e-10 || controles.target.distanceToSquared(ultima.alvo) > 1e-10 ||
        8 * (1 - Math.abs(camera.quaternion.dot(ultima.giro))) > 1e-10;
      if (mexeu) { ultima.pos.copy(camera.position); ultima.alvo.copy(controles.target); ultima.giro.copy(camera.quaternion); }
      renderer.render(cena, camera);
      if (app.aposRender) app.aposRender();
      registro.quadros++;
      // quadros por segundo medidos (janela de 1 s): MB.cenas3d() mostra
      const agora = performance.now();
      if (!registro.t0) registro.t0 = agora, registro.q0 = registro.quadros;
      if (agora - registro.t0 >= 1000) {
        registro.fps = Math.round((registro.quadros - registro.q0) * 1000 / (agora - registro.t0));
        registro.t0 = agora; registro.q0 = registro.quadros;
      }
      return mexeu;
    }
    function passo(agora) {
      raf = 0;
      if (liberado || document.hidden || !naTela || pausado) { anterior = null; return; }   // volta pelo visibilitychange/observer/pausar
      raf = requestAnimationFrame(passo);   // agenda antes de desenhar: o "change" dos controles não abre outro laço
      const ritmo = opcoes.sobDemanda && app.ritmo ? app.ritmo() : true;
      if (anterior != null && agora - anterior < (ritmo === "pulso" ? 1000 / 24 - 2 : intervalo)) return;
      const dt = anterior == null ? 0 : Math.min(0.05, (agora - anterior) / 1000);
      anterior = agora;
      t += dt;
      const mexeu = desenhar(dt);
      // sob demanda: nada animando e a câmera parada → o laço para (volta com pedirQuadro: mouse, controles, estado)
      if (opcoes.sobDemanda && !ritmo && !mexeu && !(app.ritmo && app.ritmo())) { cancelAnimationFrame(raf); raf = 0; anterior = null; }
    }
    function pedirQuadro() {
      if (liberado) return;
      if (reduzido) { if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (!liberado && !document.hidden) desenhar(0); }); return; }
      if (!raf && !document.hidden && naTela && !pausado) raf = requestAnimationFrame(passo);
    }
    // pausa o laço (a cena continua montada): a transição do login segura a planta parada por baixo do véu
    function pausar(sim) { pausado = !!sim; if (!pausado) pedirQuadro(); }
    // resolução do canvas em fração da normal (a transição do login desenha a planta com menos pixels)
    function resolucao(fator = 1) { renderer.setPixelRatio(Math.max(0.5, prBase * fator)); medir(); }
    function visibilidade() { if (!document.hidden) pedirQuadro(); }
    document.addEventListener("visibilitychange", visibilidade);
    const io = new IntersectionObserver(es => { naTela = es[es.length - 1].isIntersecting; if (naTela) pedirQuadro(); });
    io.observe(alvo);

    // contexto WebGL perdido (driver, aba em segundo plano por muito tempo): troca pelo desenho 2D
    function perdeuContexto(ev) {
      if (liberado) return;
      ev.preventDefault();
      liberar();
      if (opcoes.aoFalhar) opcoes.aoFalhar(new Error("contexto WebGL perdido"));
    }
    canvas.addEventListener("webglcontextlost", perdeuContexto);

    // ---------------------------------------------------------------- liberar memória ao sair
    const registro = { nome: opcoes.nome || "cena", quadros: 0, fps: null, leve: ehLeve, reduzido, info: renderer.info };
    ativas.add(registro);
    function liberar() {
      if (liberado) return;
      liberado = true;
      ativas.delete(registro);
      canvas.removeEventListener("webglcontextlost", perdeuContexto);
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect(); io.disconnect();
      document.removeEventListener("visibilitychange", visibilidade);
      canvas.removeEventListener("pointermove", mover);
      canvas.removeEventListener("pointerleave", saiuCanvas);
      canvas.removeEventListener("pointerdown", baixou);
      canvas.removeEventListener("pointerup", subiu);
      if (app.liberar) app.liberar();
      controles.dispose();
      cena.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
        ms.forEach(m => { Object.values(m).forEach(x => { if (x && x.isTexture) x.dispose(); }); m.dispose(); });
        if (o.dispose && o.isInstancedMesh) o.dispose();
      });
      if (cena.environment) cena.environment.dispose();
      renderer.renderLists.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    }
    if (!opcoes.persistente) MB.aoSair(liberar);

    medir();
    // shaders compilados em paralelo (KHR_parallel_shader_compile) antes do primeiro quadro: sem isso o primeiro
    // render da planta travava a página por ~1,4 s (medido na transição do login, GPU Intel integrada)
    if (renderer.compileAsync) {
      try {
        await renderer.compileAsync(cena, camera);
        // a cena pode pedir mais uma rodada (ex.: a vista explodida compila já a variante translúcida dos materiais)
        if (app.preaquecer && !liberado) await app.preaquecer();
      } catch (e) { /* compila no primeiro quadro */ }
      if (liberado) return null;
    }
    pedirQuadro();
    return h;
  }

  // cenas vivas (para conferir que a memória é liberada ao trocar de tela): MB.cenas3d()
  const ativas = new Set();
  const cenas3d = () => [...ativas].map(({ info, t0, q0, ...r }) => ({ ...r, chamadas: info.render.calls, triangulos: info.render.triangles }));

  Object.assign(MB, { tres, temWebGL, leve, visor3d, cenas3d });
})();
