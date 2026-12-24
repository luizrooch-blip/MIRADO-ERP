// Tudo aqui é inventado: pessoas, empresas e textos.
const MIN = 60_000, H = 60 * MIN, D = 24 * H, MB = 1024 ** 2;

export function exemplos() {
  const t = Date.now();
  const conversa = (id, titulo, projetoId, atras, pergunta, resposta, modelo = "equilibrado", fixada = false) =>
    ({ id, titulo, projetoId, modelo, fixada, em: t - atras, mensagens: [{ id: `${id}-1`, autor: "pessoa", texto: pergunta, em: t - atras - MIN }, { id: `${id}-2`, autor: "ia", texto: resposta, em: t - atras }] });

  const proposta = "Proposta para a Clínica Vereda\n\nO que vocês precisam\nUm site que explique os tratamentos sem assustar e deixe marcar consulta em dois toques.\n\nO que vamos entregar\nSeis páginas, agenda online e textos revisados por quem atende.\n\nPrazo\nCinco semanas a partir do aceite.";
  const cardapio = "Cardápio de verão da Padaria Aurora\n\nPão de milho com ervas\nFermentação de 18 horas, casca fina.\n\nSuco de caju com limão\nBatido na hora.\n\nTorta fria de palmito\nFatia ou inteira, por encomenda.";
  const versoes = (titulo, texto, atras) => [
    { numero: 1, autor: "Caio Prado", titulo, texto: texto.split("\n\n").slice(0, 2).join("\n\n"), em: t - atras - 2 * D },
    { numero: 2, autor: "Marina Duarte", titulo, texto, em: t - atras },
  ];

  return {
        creditos: { total: 12000, bonus: 0, renova: t + 9 * D, porUso: { Equilibrado: 1610, Imagens: 980, Detalhado: 910, Rápido: 620 }, semanas: [880, 1040, 930, 1270] },
    projetos: [
      { id: "aurora", nome: "Padaria Aurora", sobre: "Cardápio, redes sociais e embalagem da padaria. Tom caseiro e direto, sem gírias.", status: "ativo", progresso: 65, favorito: true, em: t - 8 * MIN },
      { id: "quintal", nome: "Podcast Quintal", sobre: "Segunda temporada: conversas sobre plantas, vizinhança e comida.", status: "ativo", progresso: 40, favorito: true, em: t - H },
      { id: "vereda", nome: "Clínica Vereda", sobre: "Site novo para uma clínica de fisioterapia. Público acima de 50 anos.", status: "ativo", progresso: 20, favorito: false, em: t - D },
      { id: "mare", nome: "Loja Maré", sobre: "Descrições de produto e e-mails de uma loja de roupa de praia.", status: "ativo", progresso: 85, favorito: false, em: t - 2 * D },
      { id: "horta", nome: "Horta do Bairro", sobre: "Cartazes e avisos da horta comunitária. Volta em fevereiro.", status: "pausado", progresso: 30, favorito: false, em: t - 12 * D },
      { id: "receitas", nome: "Livro de receitas", sobre: "Oitenta receitas de família, revisadas e padronizadas.", status: "concluido", progresso: 100, favorito: false, em: t - 25 * D },
    ],
    conversas: [
      conversa("c1", "Cardápio de verão", "aurora", 8 * MIN, "Sugira três itens leves para o cardápio de verão, usando ingredientes da região.", "Três ideias que usam o que a padaria já compra:\n\n1. Pão de milho com ervas, servido morno.\n2. Suco de caju com limão.\n3. Torta fria de palmito, por fatia.\n\nA torta rende melhor margem e pode ser feita na véspera.", "equilibrado", true),
      conversa("c2", "Roteiro do episódio 12", "quintal", H, "Monte a estrutura do episódio sobre hortas em apartamento.", "Abertura com o barulho da varanda.\n\nBloco 1: o que cresce com pouca luz.\nBloco 2: a convidada mostra a própria janela.\nBloco 3: perguntas dos ouvintes.\n\nFecha com a planta da semana.", "detalhado"),
      conversa("c3", "Proposta para a clínica", "vereda", 5 * H, "Reescreva a proposta para soar menos técnica.", "Troquei os termos médicos por situações do dia a dia. Em vez de “reabilitação funcional”, usei “voltar a andar sem dor”."),
      conversa("c4", "Descrição da canga listrada", "mare", 26 * H, "Escreva uma descrição de até 40 palavras.", "Algodão leve que seca no caminho de casa. As listras são tingidas no fio, então não desbotam no sol. Vira canga, saia ou toalha.", "rapido"),
      conversa("c5", "Nomes para o pão de fermentação", "aurora", 28 * H, "Cinco nomes curtos para o pão novo.", "Vagaroso, Dezoito, Madrugada, Casca e Sossego. Eu ficaria com Dezoito: são as horas de fermentação."),
      conversa("c6", "E-mail de boas-vindas", "mare", 2 * D, "E-mail para quem comprou pela primeira vez.", "Assunto: Chegou bem?\n\nOi, sua compra já saiu daqui. Se a peça não servir, a troca é por nossa conta em até 30 dias."),
      conversa("c7", "Perguntas para a convidada", "quintal", 3 * D, "Dez perguntas para uma botânica.", "Comece pelo pessoal: qual foi a primeira planta que você matou? Depois, siga para o trabalho dela com sementes."),
      conversa("c8", "Mapa do site", "vereda", 4 * D, "Quais páginas a clínica precisa?", "Seis: início, tratamentos, equipe, como chegar, dúvidas e marcar consulta."),
      conversa("c9", "Legendas da semana", "aurora", 6 * D, "Sete legendas, uma por dia.", "Segunda: “O forno acordou antes de você.”\nTerça: “Tem pão de milho até acabar.”", "rapido"),
      conversa("c10", "Como cobrar por hora ou por projeto", undefined, 9 * D, "Qual é melhor para um estúdio pequeno?", "Por projeto, quando a entrega é clara. Por hora, quando o cliente ainda está descobrindo o que quer."),
      conversa("c11", "Cartaz do mutirão", "horta", 13 * D, "Texto para o cartaz do mutirão de sábado.", "Sábado, 8h. Traga luva e boné. A gente entra com a enxada e o café."),
      conversa("c12", "Padronizar medidas", "receitas", 26 * D, "Converta xícaras para gramas.", "Farinha: 120 g por xícara. Açúcar: 200 g. Manteiga: 227 g."),
    ],
    imagens: [
      ["Relevo de pão visto de cima", "1:1", "aurora", true], ["Bairro em blocos de papel", "16:9", "horta", false], ["Capa da temporada", "1:1", "quintal", true], ["Ondas em camadas", "4:3", "mare", false],
      ["Escadaria de gesso", "9:16", "vereda", false], ["Canteiro em grade", "4:3", "horta", false], ["Vitrine vazia", "4:3", "aurora", true], ["Fita de áudio dobrada", "16:9", "quintal", false],
    ].map(([descricao, proporcao, projetoId, favorita], i) => ({ id: `i${i + 1}`, descricao, proporcao, projetoId, favorita, semente: 101 + i * 37, em: t - i * 1.6 * D - H })),
    arquivos: [
      { id: "d1", nome: "Proposta da Clínica Vereda", tipo: "documento", tamanho: 48_000, projetoId: "vereda", em: t - 5 * H },
      { id: "d2", nome: "Cardápio de verão", tipo: "documento", tamanho: 31_000, projetoId: "aurora", em: t - 7 * H },
      { id: "a3", nome: "entrevista-botanica.mp3", tipo: "audio", tamanho: 22 * MB, projetoId: "quintal", em: t - D },
      { id: "a4", nome: "custos-dezembro.xlsx", tipo: "planilha", tamanho: 1.2 * MB, projetoId: "aurora", em: t - 2 * D },
      { id: "a5", nome: "manual-da-marca.pdf", tipo: "pdf", tamanho: 18 * MB, projetoId: "mare", em: t - 3 * D },
      { id: "a6", nome: "fachada-clinica.jpg", tipo: "imagem", tamanho: 6.4 * MB, projetoId: "vereda", em: t - 4 * D },
      { id: "a7", nome: "estoque-verao.xlsx", tipo: "planilha", tamanho: 2.8 * MB, projetoId: "mare", em: t - 6 * D },
      { id: "a8", nome: "contrato-assinado.pdf", tipo: "pdf", tamanho: 3.1 * MB, projetoId: "vereda", em: t - 8 * D },
      { id: "a9", nome: "vitrine-noite.jpg", tipo: "imagem", tamanho: 9.7 * MB, projetoId: "aurora", em: t - 10 * D },
    ],
    documentos: [
      { id: "d1", titulo: "Proposta da Clínica Vereda", texto: proposta, revisao: 2, em: t - 5 * H, versoes: versoes("Proposta da Clínica Vereda", proposta, 5 * H) },
      { id: "d2", titulo: "Cardápio de verão", texto: cardapio, revisao: 2, em: t - 7 * H, versoes: versoes("Cardápio de verão", cardapio, 7 * H) },
    ],
    fontes: [
      { id: "f1", nome: "Manual da marca Maré", tipo: "arquivo", local: "manual-da-marca.pdf", projetoId: "mare", status: "pronta", em: t - 3 * D },
      { id: "f2", nome: "Site atual da clínica", tipo: "site", local: "https://clinica.example", projetoId: "vereda", status: "pronta", em: t - 2 * D },
      { id: "f3", nome: "Tom de voz da padaria", tipo: "texto", local: "Frases curtas. Nada de exclamação. Falar de comida como quem cozinha.", projetoId: "aurora", status: "pronta", em: t - 5 * D },
      { id: "f4", nome: "Blog do podcast", tipo: "site", local: "https://quintal.example/blog", projetoId: "quintal", status: "erro", em: t - D },
    ],
    prompts: [
      { id: "p1", titulo: "Legenda curta", categoria: "Redes sociais", texto: "Escreva uma legenda de até 20 palavras sobre {{produto}}, no tom {{tom}}.", usos: 42, favorito: true, autor: "Marina Duarte" },
      { id: "p2", titulo: "Resumo de reunião", categoria: "Trabalho", texto: "Resuma a reunião abaixo em decisões e responsáveis:\n\n{{anotações}}", usos: 31, favorito: true, autor: "Caio Prado" },
      { id: "p3", titulo: "Descrição de produto", categoria: "Vendas", texto: "Descreva {{produto}} para {{público}} em até 40 palavras, sem adjetivos vazios.", usos: 27, favorito: false, autor: "Marina Duarte" },
      { id: "p4", titulo: "Perguntas de entrevista", categoria: "Conteúdo", texto: "Crie dez perguntas para entrevistar {{pessoa}} sobre {{assunto}}.", usos: 18, favorito: false, autor: "Lia Torres" },
      { id: "p5", titulo: "E-mail de cobrança gentil", categoria: "Trabalho", texto: "Escreva um e-mail educado lembrando {{cliente}} da fatura de {{valor}}.", usos: 9, favorito: false, autor: "Caio Prado" },
    ],
    avisos: [
      { id: "n1", titulo: "Caio editou um documento", texto: "Proposta da Clínica Vereda", href: "/documentos/d1", lido: false, em: t - 5 * H },
      { id: "n2", titulo: "Uma fonte não atualizou", texto: "Blog do podcast", href: "/conhecimento", lido: false, em: t - D },
      { id: "n3", titulo: "Convite enviado a Bento Reis", texto: "Falta Bento aceitar", href: "/equipe", lido: true, em: t - 3 * D },
    ],
  };
}
