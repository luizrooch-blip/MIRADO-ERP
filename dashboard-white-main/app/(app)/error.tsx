"use client";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/surface";

export default function Erro({ retry }: { error: unknown; retry: () => void }) {
  return <Notice tone="error" title="Esta tela não carregou" action={<Button onClick={() => retry()}>Tentar de novo</Button>}>Seus dados continuam guardados. Verifique a internet e tente de novo.</Notice>;
}
