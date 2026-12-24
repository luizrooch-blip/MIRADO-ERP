import { Skeleton } from "@/components/ui/surface";

export default function Loading() {
  return (
    <div role="status" className="grid grid-cols-1 gap-6">
      <span className="sr-only">Carregando</span>
      <Skeleton className="h-9 w-56" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-40 rounded-lg" />)}</div>
    </div>
  );
}
