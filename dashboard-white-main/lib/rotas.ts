import { BookOpen, ChartNoAxesColumn, CreditCard, FileText, FolderClosed, House, Image, LayoutTemplate, LifeBuoy, MessageSquare, Settings, Sparkles, Users } from "lucide-react";

export const grupos = [
  { titulo: "Criar", itens: [
    { href: "/", label: "Início", icon: House }, { href: "/conversas", label: "Conversas", icon: MessageSquare }, { href: "/imagens", label: "Imagens", icon: Image }, { href: "/projetos", label: "Projetos", icon: FolderClosed },
    { href: "/arquivos", label: "Arquivos", icon: FileText }, { href: "/conhecimento", label: "Conhecimento", icon: BookOpen }, { href: "/prompts", label: "Prompts", icon: Sparkles }, { href: "/modelos", label: "Modelos", icon: LayoutTemplate },
  ] },
  { titulo: "Espaço", itens: [
    { href: "/equipe", label: "Equipe", icon: Users }, { href: "/uso", label: "Uso", icon: ChartNoAxesColumn }, { href: "/cobranca", label: "Cobrança", icon: CreditCard }, { href: "/ajuda", label: "Ajuda", icon: LifeBuoy }, { href: "/configuracoes", label: "Configurações", icon: Settings },
  ] },
];
export const telas = grupos.flatMap((g) => g.itens);
/** Documentos ficam dentro de Arquivos. */
export const ativa = (href: string, caminho: string) => (href === "/" ? caminho === "/" : caminho.startsWith(href) || (href === "/arquivos" && caminho.startsWith("/documentos")));
