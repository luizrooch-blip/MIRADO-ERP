import { clsx } from "clsx";
import { LoaderCircle } from "lucide-react";
import Link from "next/link";
import type { ComponentProps } from "react";

const variants = {
  primary: "bg-accent text-on-accent shadow-raised hover:opacity-85 active:opacity-100 active:scale-[.98]",
  secondary: "raised text-text",
  ghost: "text-text hover:bg-sunken",
  danger: "bg-danger text-on-danger shadow-raised hover:opacity-85 active:opacity-100",
};
const sizes = { sm: "h-8 px-3.5 gap-1.5", md: "h-11 px-5 gap-2.5", lg: "h-12 px-6 gap-2 text-base" };
const square = { sm: "size-8", md: "size-11", lg: "size-12" };
const base = "inline-flex shrink-0 items-center justify-center rounded-pill text-sm font-medium whitespace-nowrap transition disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-4 [&_svg]:shrink-0";

type Props = ComponentProps<"button"> & { variant?: keyof typeof variants; size?: keyof typeof sizes };

export function Button({ variant = "secondary", size = "md", loading, className, children, disabled, ...props }: Props & { loading?: boolean }) {
  return (
    <button type="button" aria-busy={loading || undefined} disabled={disabled || loading} className={clsx(base, variants[variant], sizes[size], className)} {...props}>
      {loading && <LoaderCircle className="animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

/** Botão só com ícone. O nome é obrigatório: é o que o leitor de tela fala. */
export function IconButton({ label, variant = "ghost", size = "md", className, ...props }: Omit<Props, "aria-label"> & { label: string }) {
  return <button type="button" aria-label={label} title={label} className={clsx(base, variants[variant], square[size], className)} {...props} />;
}

/** Link com cara de botão: para o que leva a outra tela. */
export function ButtonLink({ variant = "secondary", size = "md", className, ...props }: ComponentProps<typeof Link> & Pick<Props, "variant" | "size">) {
  return <Link className={clsx(base, variants[variant], sizes[size], className)} {...props} />;
}
