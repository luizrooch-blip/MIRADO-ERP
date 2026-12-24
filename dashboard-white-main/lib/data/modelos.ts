import type { Modelo } from "./tipos";

export const modelos: Modelo[] = [
  { id: "m-site", titulo: "Site novo", tipo: "projeto", categoria: "Planejamento", descricao: "Do briefing à publicação.", texto: "Objetivo do site, público, páginas necessárias, tom de voz e referências." },
  { id: "m-redes", titulo: "Mês de redes sociais", tipo: "projeto", categoria: "Conteúdo", descricao: "Temas, legendas e calendário.", texto: "Marca, público, redes usadas, frequência e assuntos proibidos." },
  { id: "m-podcast", titulo: "Temporada de podcast", tipo: "projeto", categoria: "Conteúdo", descricao: "Pauta, convidados e roteiro.", texto: "Tema da temporada, duração, formato e lista de convidados." },
  { id: "m-lanc", titulo: "Lançamento de produto", tipo: "projeto", categoria: "Vendas", descricao: "Mensagem, canais e prazos.", texto: "Produto, data, público, preço, canais e meta." },
  { id: "m-marca", titulo: "Marca do zero", tipo: "projeto", categoria: "Planejamento", descricao: "Nome, voz e cara da marca.", texto: "O que a marca faz, para quem, o que a diferencia, três palavras que a descrevem e marcas que admira." },
  { id: "m-equipe", titulo: "Chegada de alguém na equipe", tipo: "projeto", categoria: "Equipe", descricao: "Primeira semana, acessos e combinados.", texto: "Nome e função, data de início, quem acompanha, ferramentas que vai usar e o que se espera no primeiro mês." },
  { id: "m-proposta", titulo: "Proposta comercial", tipo: "documento", categoria: "Vendas", descricao: "Problema, entrega, prazo e preço.", texto: "Proposta para [cliente]\n\nO que você precisa\n\nO que vamos entregar\n\nPrazo\n\nInvestimento\n\nPróximo passo" },
  { id: "m-ata", titulo: "Ata de reunião", tipo: "documento", categoria: "Equipe", descricao: "Decisões e responsáveis.", texto: "Reunião de [data]\n\nQuem participou\n\nO que decidimos\n\nQuem faz o quê\n\nPróxima reunião" },
  { id: "m-brief", titulo: "Briefing", tipo: "documento", categoria: "Planejamento", descricao: "Tudo o que é preciso saber antes de começar.", texto: "Briefing de [projeto]\n\nObjetivo\n\nPúblico\n\nO que não pode faltar\n\nO que evitar\n\nPrazo e orçamento" },
  { id: "m-roteiro", titulo: "Roteiro de vídeo", tipo: "documento", categoria: "Conteúdo", descricao: "Cena, fala e duração.", texto: "Roteiro: [título]\n\nAbertura (10 s)\n\nDesenvolvimento (40 s)\n\nChamada final (10 s)" },
  { id: "m-email", titulo: "E-mail de retorno", tipo: "documento", categoria: "Vendas", descricao: "Para quem recebeu a proposta e sumiu.", texto: "Assunto: [projeto], seguimos?\n\nOi, [nome].\n\nO que ficou combinado\n\nO que falta decidir\n\nUma pergunta fácil de responder" },
  { id: "m-retro", titulo: "Conversa de fim de projeto", tipo: "documento", categoria: "Equipe", descricao: "O que manter, mudar e tentar.", texto: "Fim de [projeto]\n\nO que deu certo\n\nO que atrapalhou\n\nO que vamos mudar\n\nQuem cuida de cada mudança" },
];
