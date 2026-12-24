"use client";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import { numero } from "@/lib/formato";

/** Marca quando o bloco aparece na tela: é a deixa para os gráficos de dentro se desenharem. */
function useVisto<T extends Element>() {
  const ref = useRef<T>(null);
  const [visto, setVisto] = useState(false);
  useEffect(() => {
    const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setVisto(true); o.disconnect(); } }, { threshold: 0.15 });
    o.observe(ref.current!);
    return () => o.disconnect();
  }, []);
  return [ref, visto] as const;
}
export function Entra(props: ComponentProps<"div">) {
  const [ref, visto] = useVisto<HTMLDivElement>();
  return <div ref={ref} data-visto={visto} {...props} />;
}

/** Número que sobe do zero quando aparece. Quem usa leitor de tela ouve só o valor final. */
export function Sobe({ valor }: { valor: number }) {
  const [ref, visto] = useVisto<HTMLSpanElement>();
  const [agora, setAgora] = useState(valor);
  useEffect(() => {
    if (!visto || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let quadro = 0, inicio = 0;
    const passo = (t: number) => {
      inicio ||= t;
      const x = Math.min(1, (t - inicio) / 900);
      setAgora(Math.round(valor * (1 - (1 - x) ** 4)));
      if (x < 1) quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => { cancelAnimationFrame(quadro); setAgora(valor); };
  }, [visto, valor]);
  return <span ref={ref} className="tabular-nums"><span className="sr-only">{numero(valor)}</span><span aria-hidden>{numero(agora)}</span></span>;
}
