import React, { forwardRef } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { KineticLoader } from './EffectsLibrary';
import { cn } from '../../lib/utils';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'danger'
  | 'destructive'
  | 'success'
  | 'gold'
  | 'subtle';

export type ButtonSize = 'xs' | 'sm' | 'md' | 'lg' | 'icon';

export const buttonVariants = cva(
  'group inline-flex items-center justify-center font-semibold transition-all duration-150 select-none cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none active:scale-[0.97] whitespace-nowrap shrink-0',
  {
    variants: {
      variant: {
        primary:
          'bg-[var(--primary)] text-[var(--primary-foreground)] hover:bg-[var(--primary-hover)] shadow-xs hover:shadow-[var(--glow-primary-sm)] border border-transparent',
        secondary:
          'bg-[var(--secondary)] text-[var(--secondary-foreground)] hover:bg-[var(--secondary-hover)] border border-transparent shadow-xs',
        outline:
          'bg-[var(--surface)] text-[var(--fg-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] border border-[var(--border)] hover:border-[var(--border-strong)] shadow-2xs',
        ghost:
          'bg-transparent text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)]',
        danger:
          'bg-rose-600 text-white hover:bg-rose-700 hover:shadow-[var(--glow-danger-sm)] active:bg-rose-800 shadow-xs border border-transparent',
        destructive:
          'bg-rose-600 text-white hover:bg-rose-700 hover:shadow-[var(--glow-danger-sm)] active:bg-rose-800 shadow-xs border border-transparent',
        success:
          'bg-[var(--accent)] text-[var(--accent-foreground)] hover:bg-[var(--accent-hover)] hover:shadow-[var(--glow-accent-sm)] shadow-xs border border-transparent',
        gold:
          'bg-[var(--primary)] text-[var(--primary-foreground)] hover:bg-[var(--primary-hover)] hover:shadow-[var(--glow-primary-sm)] font-bold shadow-xs border border-[var(--primary-soft-border)]',
        subtle:
          'bg-[var(--primary-soft)] text-[var(--fg)] hover:brightness-95 border border-[var(--primary-soft-border)]',
      },
      size: {
        xs: 'text-[11px] px-2.5 py-1 rounded-full gap-1.5 min-h-[28px]',
        sm: 'text-xs px-3.5 py-1.5 rounded-full gap-1.5 min-h-[34px]',
        md: 'text-[13px] px-4 py-2 rounded-full gap-2 min-h-[38px]',
        lg: 'text-sm px-5 py-2.5 rounded-full gap-2 min-h-[44px]',
        icon: 'h-9 w-9 rounded-full',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  icon?: React.ReactNode;
  fullWidth?: boolean;
  beam?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      children,
      variant = 'primary',
      size = 'md',
      isLoading = false,
      leftIcon,
      rightIcon,
      icon,
      fullWidth = false,
      beam = false,
      disabled = false,
      className,
      type = 'button',
      ...props
    },
    ref
  ) => {
    const effectiveLeftIcon = leftIcon || icon;
    const isDisabled = disabled || isLoading;

    const btn = (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        className={cn(
          buttonVariants({ variant, size }),
          fullWidth && 'w-full',
          className
        )}
        {...props}
      >
        {isLoading ? (
          <KineticLoader
            variant="spinner"
            size={size === 'xs' || size === 'sm' ? 14 : 16}
            colorClass="text-current"
          />
        ) : effectiveLeftIcon ? (
          <span className="shrink-0 inline-flex items-center transition-transform duration-150 group-hover:scale-105">
            {effectiveLeftIcon}
          </span>
        ) : null}

        {children && <span className="truncate leading-none">{children}</span>}

        {!isLoading && rightIcon ? (
          <span className="shrink-0 inline-flex items-center kinetic-arrow-shift">
            {rightIcon}
          </span>
        ) : null}
      </button>
    );

    if (beam && !isDisabled) {
      return (
        <span className={cn('mirado-beam-container rounded-full', fullWidth && 'w-full flex')}>
          <span className="mirado-beam-border" aria-hidden="true" />
          <span className="mirado-beam-inner inline-flex">{btn}</span>
        </span>
      );
    }

    return btn;
  }
);

Button.displayName = 'Button';
