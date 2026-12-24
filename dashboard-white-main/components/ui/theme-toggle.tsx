"use client";
import { Moon, Sun } from "lucide-react";

export function ThemeToggle() {
  function toggle() {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("theme", next); } catch {}
  }
  const lado = "grid size-7 place-items-center rounded-pill transition [&>svg]:size-4";
  return (
    <button type="button" aria-label="Alternar modo claro e escuro" title="Alternar modo claro e escuro" onClick={toggle} className="flex h-9 shrink-0 items-center gap-0.5 rounded-pill border border-(--glass-edge) bg-text/6 px-1">
      <span aria-hidden className={`${lado} bg-surface shadow-raised dark:bg-transparent dark:shadow-none`}><Sun strokeWidth={1.75} /></span>
      <span aria-hidden className={`${lado} dark:bg-accent dark:text-on-accent`}><Moon strokeWidth={1.75} /></span>
    </button>
  );
}
