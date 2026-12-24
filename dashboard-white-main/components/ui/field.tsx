"use client";
import { clsx } from "clsx";
import { ChevronDown, Search } from "lucide-react";
import { Switch as RSwitch } from "radix-ui";
import { useId, type ComponentProps } from "react";

const control = "w-full border border-border-input bg-surface px-4 text-base text-text placeholder:text-text-muted sm:text-sm aria-invalid:border-danger disabled:opacity-50";

type FieldProps = { label: string; hint?: string; error?: string };

function useField({ hint, error }: Omit<FieldProps, "label">) {
  const id = useId();
  const note = error ?? hint;
  return { id, note, aria: { id, "aria-invalid": error ? (true as const) : undefined, "aria-describedby": note ? `${id}-note` : undefined } };
}

function Wrap({ id, label, note, error, children }: { id: string; label: string; note?: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-1.5">
      <label htmlFor={id} className="font-semibold">{label}</label>
      {children}
      {note && <p id={`${id}-note`} className={error ? "text-danger" : "text-text-muted"}>{note}</p>}
    </div>
  );
}

export function Input({ label, hint, error, className, ...props }: FieldProps & ComponentProps<"input">) {
  const f = useField({ hint, error });
  return <Wrap id={f.id} label={label} note={f.note} error={error}><input {...f.aria} className={clsx(control, "h-11 rounded-pill", className)} {...props} /></Wrap>;
}

export function Textarea({ label, hint, error, className, ...props }: FieldProps & ComponentProps<"textarea">) {
  const f = useField({ hint, error });
  return <Wrap id={f.id} label={label} note={f.note} error={error}><textarea {...f.aria} rows={3} className={clsx(control, "resize-y rounded-md py-3", className)} {...props} /></Wrap>;
}

export function Select({ label, hint, error, className, children, ...props }: FieldProps & ComponentProps<"select">) {
  const f = useField({ hint, error });
  return (
    <Wrap id={f.id} label={label} note={f.note} error={error}>
      <div className="relative">
        <select {...f.aria} className={clsx(control, "h-11 appearance-none rounded-pill pr-10", className)} {...props}>{children}</select>
        <ChevronDown aria-hidden className="pointer-events-none absolute top-3.5 right-4 size-4 text-text-muted" />
      </div>
    </Wrap>
  );
}

export function SearchInput({ label, className, ...props }: { label: string } & ComponentProps<"input">) {
  return (
    <div className={clsx("relative", className)}>
      <Search aria-hidden className="pointer-events-none absolute top-3.5 left-4 size-4 text-text-muted" />
      <input type="search" aria-label={label} placeholder={label} className={clsx(control, "h-11 rounded-pill border-(--glass-edge)! pl-10 shadow-raised")} {...props} />
    </div>
  );
}

export function Switch({ label, hint, ...props }: { label: string; hint?: string } & ComponentProps<typeof RSwitch.Root>) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-6 py-3">
      <div>
        <label htmlFor={id} className="font-semibold">{label}</label>
        {hint && <p id={`${id}-note`} className="text-text-muted">{hint}</p>}
      </div>
      <RSwitch.Root id={id} aria-describedby={hint ? `${id}-note` : undefined} className="h-6 w-10 shrink-0 rounded-pill border border-border-input bg-sunken p-0.5 transition data-[state=checked]:border-accent data-[state=checked]:bg-accent disabled:opacity-45" {...props}>
        <RSwitch.Thumb className="block size-[18px] rounded-pill bg-border-input transition-transform data-[state=checked]:translate-x-4 data-[state=checked]:bg-on-accent" />
      </RSwitch.Root>
    </div>
  );
}
