import { Suspense } from "react";
import { Historico, HistoricoCelular } from "@/components/conversa/historico";
import { Skeleton } from "@/components/ui/surface";
import { conversas } from "@/lib/data";

async function Lista({ celular }: { celular?: boolean }) {
  const lista = await conversas();
  return celular ? <HistoricoCelular lista={lista} /> : <Historico lista={lista} />;
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="lg:grid lg:grid-cols-[260px_1fr] lg:gap-8">
      <aside aria-label="Histórico de conversas" className="hidden lg:block"><div className="sticky top-[33px] flex h-[calc(100dvh-212px)] flex-col"><Suspense fallback={<Skeleton className="h-full rounded-lg" />}><Lista /></Suspense></div></aside>
      <div className="flex min-h-[calc(100dvh-var(--header)-4rem)] lg:min-h-[calc(100dvh-212px)] min-w-0 flex-col">
        <div className="mb-4 lg:hidden"><Suspense fallback={<Skeleton className="h-10 w-32" />}><Lista celular /></Suspense></div>
        {children}
      </div>
    </div>
  );
}
