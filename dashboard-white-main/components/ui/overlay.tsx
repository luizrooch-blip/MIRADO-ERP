"use client";
import { Command } from "cmdk";
import { clsx } from "clsx";
import { Search, X, type LucideIcon } from "lucide-react";
import { Dialog, DropdownMenu, Tabs as RTabs, Tooltip as RTooltip } from "radix-ui";
import { useRef, useState, type ReactNode } from "react";
import { semAcento } from "@/lib/formato";
import { Button, IconButton } from "./button";

const veil = "fixed inset-0 z-40 bg-[rgb(0_0_0/0.4)] backdrop-blur-sm animate-[fade_120ms]";

type ModalProps = { trigger?: ReactNode; title: string; note?: string; children: ReactNode; open?: boolean; onOpenChange?: (open: boolean) => void };

/** Sem botão próprio, a janela não sabe para onde devolver o foco do teclado: guarda quem a abriu. Num menu, o botão dele. */
function useFoco() {
  const quem = useRef<HTMLElement>(null);
  const guardar = () => { const a = document.activeElement as HTMLElement | null, m = a?.closest("[role=menu]"); quem.current = m ? document.getElementById(m.getAttribute("aria-labelledby") ?? "") : a; };
  const devolver = (e: Event) => { if (quem.current?.isConnected && quem.current !== document.body) { e.preventDefault(); quem.current.focus(); } };
  return [guardar, devolver] as const;
}

/** Janela no centro, ou painel que entra por um lado. */
export function Modal({ trigger, title, note, children, side, ...state }: ModalProps & { side?: "left" | "right" }) {
  const [guardar, devolver] = useFoco();
  return (
    <Dialog.Root {...state}>
      {trigger && <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>}
      <Dialog.Portal>
        <Dialog.Overlay className={veil} />
        <Dialog.Content
          {...(note ? {} : { "aria-describedby": undefined })}
          onCloseAutoFocus={trigger ? undefined : devolver}
          onOpenAutoFocus={(e) => { guardar(); // Num formulário, começa no primeiro campo, e não no botão de fechar.
            const campo = (e.currentTarget as HTMLElement).querySelector<HTMLElement>("form input:not([hidden]), form textarea, form select");
            if (campo) { e.preventDefault(); campo.focus(); }
          }}
          className={clsx("fixed z-50 flex flex-col overflow-y-auto bg-surface p-6 text-text shadow-pop",
            side === "right" ? "inset-y-3 right-3 w-[calc(100%-1.5rem)] max-w-sm animate-[slide_260ms_var(--ease-out)] rounded-lg" : side === "left" ? "inset-y-3 left-3 w-[calc(100%-1.5rem)] max-w-72 animate-[slide-left_260ms_var(--ease-out)] rounded-lg" : "inset-x-4 top-[8vh] mx-auto max-h-[84vh] max-w-lg animate-[pop_200ms_var(--ease-out)] rounded-lg")}
        >
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <Dialog.Title className="wide text-lg font-semibold">{title}</Dialog.Title>
              {note && <Dialog.Description className="text-text-muted">{note}</Dialog.Description>}
            </div>
            <Dialog.Close asChild><IconButton label="Fechar" size="sm"><X /></IconButton></Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export const ModalClose = Dialog.Close;

export type CommandEntry = { id?: string; label: string; icon: LucideIcon; onSelect: () => void };
export function CommandMenu({ open, onOpenChange, groups }: { open: boolean; onOpenChange: (open: boolean) => void; groups: { title: string; items: CommandEntry[] }[] }) {
  const [guardar, devolver] = useFoco();
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={veil} />
        <Dialog.Content aria-describedby={undefined} onOpenAutoFocus={guardar} onCloseAutoFocus={devolver} className="fixed inset-x-4 top-[12vh] z-50 mx-auto max-w-lg animate-[pop_200ms_var(--ease-out)] overflow-hidden rounded-lg bg-surface text-text shadow-pop">
          <Dialog.Title className="sr-only">Buscar</Dialog.Title>
          <Command label="Buscar" loop filter={(_, busca, [nome = ""] = []) => { const b = semAcento(busca).trim(); return !semAcento(nome).includes(b) ? 0 : nome.startsWith(b) ? 1 : 0.5; }}>
            <div className="flex items-center gap-3 border-b px-4">
              <Search aria-hidden className="size-4 text-text-muted" />
              <Command.Input placeholder="Buscar telas, projetos e conversas" className="h-14 flex-1 bg-transparent text-base outline-none placeholder:text-text-muted" />
            </div>
            <Command.List className="max-h-[50vh] overflow-y-auto p-2">
              <Command.Empty className="p-4 text-text-muted">Nada encontrado. Tente outra palavra.</Command.Empty>
              {groups.map((g) => (
                <Command.Group key={g.title} heading={g.title} className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-text-muted">
                  {g.items.map(({ id, label, icon: Icon, onSelect }) => (
                    <Command.Item key={id ?? label} value={`${label} ${id ?? ""}`} keywords={[semAcento(label)]} onSelect={() => { onOpenChange(false); onSelect(); }} className="flex h-11 cursor-pointer items-center gap-3 rounded-pill px-4 font-medium data-[selected=true]:bg-accent data-[selected=true]:text-on-accent">
                      <Icon aria-hidden className="size-4 shrink-0" /><span className="truncate">{label}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              ))}
            </Command.List>
          </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function Tabs({ label, items }: { label: string; items: { value: string; label: string; content: ReactNode }[] }) {
  return (
    <RTabs.Root defaultValue={items[0].value}>
      <RTabs.List aria-label={label} className="-m-1 mb-4 flex max-w-[calc(100%+.5rem)] gap-2 overflow-x-auto p-1 [scrollbar-width:none]">
        {items.map((i) => <RTabs.Trigger key={i.value} value={i.value} className="vidro-linha h-10 shrink-0 rounded-pill px-4 font-medium transition hover:bg-surface data-[state=active]:[background:var(--c-accent)] data-[state=active]:text-on-accent">{i.label}</RTabs.Trigger>)}
      </RTabs.List>
      {items.map((i) => <RTabs.Content key={i.value} value={i.value}>{i.content}</RTabs.Content>)}
    </RTabs.Root>
  );
}

export function Tooltip({ text, children }: { text: string; children: ReactNode }) {
  return (
    <RTooltip.Root>
      <RTooltip.Trigger asChild>{children}</RTooltip.Trigger>
      <RTooltip.Portal>
        <RTooltip.Content sideOffset={6} className="z-50 rounded-sm bg-inverse px-2 py-1 text-xs font-medium text-on-inverse">{text}</RTooltip.Content>
      </RTooltip.Portal>
    </RTooltip.Root>
  );
}

export type MenuEntry = { label: string; icon: LucideIcon; onSelect: () => void; danger?: boolean };
/** Menu de ações de um item. */
export function Menu({ trigger, items }: { trigger: ReactNode; items: MenuEntry[] }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={4} className="z-50 min-w-44 animate-[pop_120ms_var(--ease-out)] rounded-lg bg-surface p-1 text-text shadow-pop">
          {items.map(({ label, icon: Icon, onSelect, danger }) => (
            <DropdownMenu.Item key={label} onSelect={onSelect} className={clsx("flex h-10 cursor-pointer items-center gap-3 rounded-md px-3 font-medium outline-none data-[highlighted]:bg-sunken", danger && "text-danger")}>
              <Icon aria-hidden className="size-4" />{label}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Pergunta antes de apagar. */
export function Confirm({ open, onOpenChange, title, note, action, onConfirm }: { open: boolean; onOpenChange: (open: boolean) => void; title: string; note: string; action: string; onConfirm: () => void }) {
  return (
    <Modal open={open} onOpenChange={onOpenChange} title={title} note={note}>
      <div className="flex justify-end gap-3">
        <ModalClose asChild><Button>Cancelar</Button></ModalClose>
        <Button variant="danger" onClick={() => { onOpenChange(false); onConfirm(); }}>{action}</Button>
      </div>
    </Modal>
  );
}

/** Filtro de uma escolha só. */
export function Segments<T extends string>({ label, value, onChange, items }: { label: string; value: T; onChange: (v: T) => void; items: { value: T; label: string }[] }) {
  return (
    <div role="group" aria-label={label} className="-m-1 flex max-w-[calc(100%+.5rem)] gap-2 overflow-x-auto p-1 [scrollbar-width:none]">
      {items.map((i) => <button key={i.value} type="button" aria-pressed={i.value === value} onClick={() => onChange(i.value)} className={clsx("h-10 shrink-0 rounded-pill px-4 font-medium transition", i.value === value ? "bg-accent text-on-accent shadow-raised" : "vidro-linha text-text hover:bg-surface")}>{i.label}</button>)}
    </div>
  );
}

/** Formulário numa janela: abre limpo a cada vez. */
export function useModal() {
  const [open, setOpen] = useState(false);
  return { open, onOpenChange: setOpen, abrir: () => setOpen(true), fechar: () => setOpen(false) };
}
