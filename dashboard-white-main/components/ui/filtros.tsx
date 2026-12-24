"use client";
import { LayoutGrid, List } from "lucide-react";
import type { ComponentProps } from "react";
import { IconButton } from "./button";

/** Lista de escolha curta, ao lado da busca. */
export function Escolha({ label, opcoes, onChange, ...props }: { label: string; opcoes: [string, string][]; onChange: (v: string) => void } & Omit<ComponentProps<"select">, "onChange">) {
  return <select aria-label={label} onChange={(e) => onChange(e.target.value)} className="raised h-11 max-w-full min-w-0 rounded-pill px-4 text-base font-medium sm:text-sm" {...props}>{opcoes.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>;
}
/** Alterna entre grade e lista. */
export function Vista({ grade, onChange }: { grade: boolean; onChange: (g: boolean) => void }) {
  return <IconButton variant="secondary" label={grade ? "Ver em lista" : "Ver em grade"} onClick={() => onChange(!grade)}>{grade ? <List /> : <LayoutGrid />}</IconButton>;
}
