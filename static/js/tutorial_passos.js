/* Tutorial guiado: os passos de cada aba (o motor está em js/tutorial.js).

   Para desligar o tutorial inteiro (some o botão "Tutorial" de todas as abas): TUTORIAL_ATIVO = false.

   Cada aba (chave = rota do hash: #/visao → "visao") tem uma lista de passos. Cada passo:
     alvo   seletor CSS da parte da tela explicada. Vale o primeiro elemento visível que casar; se nenhum existir
            naquela tela (estado vazio, outro dia), o passo é pulado. A parte tem de caber inteira na tela, acima do
            guia (a 1366×768, até uns 450 px de altura se for larga): para um cartão alto, mire o pedaço que importa.
     todos  opcional: true = o contorno envolve todos os elementos visíveis do seletor (ex.: cabeçalho + 5 linhas).
     texto  o que o guia fala. Até 2 frases curtas (uns 200 caracteres), em primeira pessoa, sem número fixo.
            Também pode ser uma função (elemento) => texto, para ler um número da tela na hora.
     pose   opcional: "ola", "apresenta_esq", "apresenta_dir", "joinha" ou "neutro". Sem pose: o primeiro passo
            acena (ola), o último faz joinha e os do meio apontam para o lado da parte destacada.
   O guia de cada aba segue o rodízio Maria → Beatriz → Lucas pela ordem do menu (js/tutorial.js). Telas que não estão
   no menu dizem de qual item são ("menu"), e usam o mesmo guia dele. */
const TUTORIAL_ATIVO = true;

const TUTORIAL_GUIAS = {
  maria: { nome: "Maria" },
  beatriz: { nome: "Beatriz" },
  lucas: { nome: "Lucas" },
};
const TUTORIAL_RODIZIO = ["maria", "beatriz", "lucas"];

const TUTORIAL_PASSOS = {
  inicio: [
    { alvo: ".gemeo-ola", texto: "Oi, eu sou a Maria. Vou te mostrar a tela Início: aqui diz que a previsão saiu às 05:00, com os dados até as 05:00." },
    { alvo: ".fabrica-rotulos .pilula-maq", texto: "Cada bomba da planta aparece em 3D. As etiquetas marcam as máquinas que pedem atenção; clique numa para abrir o cartão dela." },
    { alvo: ".gemeo-camadas", texto: "Estes botões trocam o que a planta mostra: o risco de cada máquina, a grade de 15 dias ou os técnicos." },
    { alvo: ".gemeo-dia .kpis", texto: "Este é o resumo do dia: máquinas em risco alto, trocas no plano, economia esperada e falhas recentes. Clique num cartão para ver o detalhe." },
    { alvo: ".gemeo-dia .vagas-bloco", texto: "As vagas são os técnicos que sobram depois das Visitas de agora da grade. É nelas que entram as trocas que o modelo pede." },
    { alvo: ".gemeo-frota", texto: "Aqui fica o risco da frota inteira, do alto ao baixo. Comece o dia pelas máquinas em risco alto." },
  ],

  visao: [
    { alvo: "#subtitulo", texto: "Oi, eu sou a Beatriz. Vou te mostrar a Visão Geral, que vale para falhas entre as 06:00 de hoje e as 06:00 de amanhã." },
    { alvo: "#conteudo > .grade.g-4", texto: "Estes cartões resumem o dia: trocas recomendadas, máquinas em risco alto, máquinas monitoradas e falhas dos últimos 30 dias." },
    { alvo: "#visor-planta", texto: "Esta é a planta em 3D, com cada bomba na cor do maior risco do dia. Clique numa bomba para abrir a máquina." },
    { alvo: "#calor", texto: "O mapa de calor cruza as máquinas de maior risco com as quatro peças. Clique numa célula para abrir a máquina." },
    { todos: true, alvo: "#conteudo > .grade.g-7-5 > .cartao:nth-child(2) > .cartao-cab, #conteudo > .grade.g-7-5 > .cartao:nth-child(2) .lista > li:nth-child(-n+5)", texto: "Aqui ficam as dez combinações de máquina e peça com mais risco no dia, da maior para a menor." },
    { todos: true, alvo: "#conteudo > .grade.g-3 > .cartao:has(#grades) > .cartao-cab, #grade-agora, #grade-agora + ul", texto: "Estas são as visitas da grade de 15 dias: primeiro as Visitas de agora; mais abaixo, a Próxima rodada e a seguinte. Para decidir as trocas, abra o Plano de Manutenção." },
  ],

  maquinas: [
    { alvo: "#conteudo .filtros", texto: "Oi, eu sou o Lucas. Vou te mostrar a lista de Máquinas: aqui você filtra a frota por nome, linha, modelo ou nível de risco." },
    { alvo: "label.check:has(#f-grade)", texto: "Marque esta opção para ver só as máquinas que estão na Próxima rodada da grade." },
    { todos: true, alvo: "#tabela thead, #tabela tbody tr:nth-child(-n+6)", texto: "Cada linha é uma máquina, com o risco de cada peça e o maior deles. Clique no título de uma coluna para ordenar." },
    { alvo: "#exportar", texto: "Exportar CSV baixa a lista para usar numa planilha." },
    { alvo: "#tabela tbody tr", texto: "Clique numa máquina para abrir a ficha dela, com a bomba em 3D e os sensores. Comece pelas de risco alto." },
  ],

  // ficha de uma máquina (#/maquina/M001): faz parte do item Máquinas do menu
  maquina: {
    menu: "maquinas",
    passos: [
      { alvo: ".recomendacao", texto: "Oi, eu sou o Lucas. Esta é a ficha da máquina; no topo fica a recomendação, com o custo de trocar e o de esperar a falha." },
      { alvo: ".porque-cartao", texto: "Este quadro conta, em poucas linhas, o que mais pesou no risco desta máquina." },
      { alvo: ".cartao-3d .visor-bomba", texto: "Na bomba em 3D, a peça em risco brilha na cor do nível. Clique numa peça para ver a chance de falha dela." },
      { alvo: "#conteudo > .grade.g-4", texto: "Cada cartão é uma peça: a chance de falhar até as 06:00 de amanhã, os dias desde a última troca e se ela está na Próxima rodada." },
      { todos: true, alvo: "#sec-sensores > .cartao-cab, #sensores > div:nth-child(-n+2)", texto: "Aqui estão as leituras do Sensor 1 a 4 e da vibração nas últimas 72 horas. Confira se algo mudou antes de chamar o técnico." },
    ],
  },

  pecas: [
    { alvo: ".pecas-foco .visor-bomba", texto: "Oi, eu sou a Maria. Vou te mostrar as Peças: na bomba em 3D, a peça escolhida sai do lugar para você ver onde ela fica." },
    { alvo: ".pecas-abas .abas", texto: "Use estas abas para escolher a peça. Tudo o que vem abaixo muda junto." },
    { alvo: ".pecas-abas > section.cartao .grade.g-5", texto: "Estes cartões mostram como o modelo se saiu com esta peça, a partir de que risco vale trocar e quantas falhas ela já teve." },
    { alvo: ".pecas-abas > section.cartao .grade.g-3 > :nth-child(1)", texto: "Aqui estão as máquinas com mais risco nesta peça hoje. Clique numa linha para abrir a máquina." },
    { alvo: ".pecas-abas > section.cartao .grade.g-3 > :nth-child(2)", texto: "Este gráfico mostra o Sensor 1 a 4 nos dias antes das falhas desta peça. Ele não diz qual sensor acompanha a peça." },
    { alvo: ".pecas-abas > section.cartao .grade.g-3 > :nth-child(3)", texto: "Por fim, as falhas desta peça mês a mês. Troque de aba para comparar as quatro peças." },
  ],

  plano: [
    { alvo: "#conteudo > .cartao:first-child", texto: "Oi, eu sou a Beatriz. Vou te mostrar o Plano do dia; aqui você ajusta quantas intervenções a equipe dá conta de fazer hoje." },
    { alvo: ".vagas-cartao", texto: "As vagas são os técnicos que sobram depois das Visitas de agora da grade. Troca numa máquina que já tem visita não gasta vaga." },
    { alvo: "#kpis", texto: "Estes cartões somam o plano: quantas trocas, quanto custam, quantas falhas devem ser evitadas e a economia esperada." },
    { alvo: "#conteudo .tabela-envoltorio:has(#tabela)", texto: "Estas são as trocas para falhas entre as 06:00 de hoje e as 06:00 de amanhã. Uma peça entra quando a falha esperada custa mais que a troca preventiva." },
    { alvo: "#confianca", texto: "Aqui você vê quanto confiar: das trocas que o modelo pediu no passado, quantas eram falha de verdade." },
    { alvo: "#conteudo > .cartao:first-child .acoes", texto: "Com o plano pronto, exporte, copie o resumo ou imprima as ordens de serviço para a equipe." },
  ],

  replay: [
    { alvo: "#conteudo > .cartao:first-child", texto: "Oi, eu sou o Lucas. No Replay você escolhe um dia passado e vê o que teria acontecido com e sem o modelo." },
    { alvo: "#conteudo .linha-botoes", texto: "Estes botões andam um dia para trás ou para a frente, ou pulam para os dias em que o plano mais ganhou ou mais perdeu." },
    { alvo: "#replay-frase", texto: "Esta frase resume o dia escolhido: quanto o plano com o modelo teria economizado e quantas falhas teria evitado." },
    { todos: true, alvo: "#replay-colunas .replay-col > .cartao-cab, #replay-colunas .replay-col > .replay-sub", texto: "À esquerda, o que só a grade de 15 dias fez. À direita, a grade mais as trocas que o plano pediu às 05:00." },
    { alvo: "#replay-total", texto: "Aqui está a soma de todos os dias do período. Use esse total para mostrar o ganho do plano." },
  ],

  historico: [
    { alvo: "#aba", texto: "Oi, eu sou a Maria. No Histórico ficam as falhas e as manutenções registradas; troque entre as duas aqui." },
    { alvo: "#conteudo .filtros", texto: "Filtre por máquina, peça, linha, modelo ou datas. Limpar filtros volta a mostrar tudo." },
    { alvo: "#conteudo .cartao > .grade.g-7-5", texto: "O gráfico e o resumo acompanham os filtros, para comparar peças e períodos." },
    { todos: true, alvo: "#tabela thead, #tabela tbody tr:nth-child(-n+6)", texto: "Cada linha é um registro, do mais recente para o mais antigo. Use Exportar CSV para levar a lista filtrada." },
  ],

  config: [
    { alvo: "#conteudo .cartao:has(#zona)", texto: "Oi, eu sou a Beatriz. Em Configurações você envia as bases novas: arraste aqui os mesmos arquivos CSV que a fábrica já gera." },
    { alvo: "#conteudo .cartao:has(#rodar)", texto: "Aqui você escolhe as bases e o dia e roda a previsão. Ela usa só os dados até as 05:00 desse dia." },
    { alvo: "#diag-cartao > .cartao-cab", texto: "O diagnóstico confere as bases enviadas e avisa o que falta ou parece estranho." },
    { alvo: "#conteudo .cartao:has(#l-medio)", texto: "Aqui você define os níveis baixo, médio e alto. Eles mudam só as cores, não o plano." },
    { alvo: "#cartao-premissas", texto: "Aqui ficam os custos das peças e a capacidade da equipe que o Plano usa. Mantenha esses valores em dia." },
  ],
};
