import { Skeleton } from "@/components/ui/surface";
export default function Loading() {
  return <div role="status" className="m-auto grid w-full max-w-2xl gap-4"><span className="sr-only">Carregando</span><Skeleton className="h-9 w-64" /><Skeleton className="h-32 rounded-lg" /></div>;
}
