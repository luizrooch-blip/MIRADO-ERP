import type { Metadata, Viewport } from "next";
import { Providers } from "@/components/providers";
import "./globals.css";

export const metadata: Metadata = { title: { default: "Dashboard White", template: "%s | Dashboard White" }, description: "Seu espaço de trabalho com IA." };
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

// O app abre no claro, que é o visual principal; o escuro só para quem escolheu. Aplica o tema e o menu salvos antes de a página aparecer, para não piscar.
const themeScript = `try{document.documentElement.dataset.theme=localStorage.getItem("theme")==="dark"?"dark":"light"}catch(e){document.documentElement.dataset.theme="light"}try{if(localStorage.getItem("menu")==="curto")document.documentElement.dataset.menu="curto"}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <div aria-hidden className="cenario"><i /><i /><i /></div>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
