import React from 'react';
import { KineticLoader, type KineticLoaderVariant } from './EffectsLibrary';

export type SpinnerSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';
export type SpinnerColor = 'primary' | 'current' | 'white' | 'slate' | 'gold';

export interface SpinnerProps extends React.HTMLAttributes<HTMLDivElement> {
  size?: SpinnerSize;
  color?: SpinnerColor;
  variant?: KineticLoaderVariant;
  label?: string;
}

const sizeMap: Record<SpinnerSize, number> = {
  xs: 14,
  sm: 18,
  md: 24,
  lg: 32,
  xl: 40,
};

const colorClasses: Record<SpinnerColor, string> = {
  primary: 'text-[var(--primary)]',
  current: 'text-current',
  white: 'text-white',
  slate: 'text-[var(--fg-muted)]',
  gold: 'text-[var(--primary)]',
};

export const Spinner: React.FC<SpinnerProps> = ({
  size = 'md',
  color = 'primary',
  variant = 'ring',
  label,
  className = '',
  ...props
}) => {
  const pixelSize = sizeMap[size];

  return (
    <div
      role="status"
      aria-label={label || 'Carregando...'}
      className={`inline-flex items-center gap-2 ${colorClasses[color]} ${className}`}
      {...props}
    >
      <KineticLoader variant={variant} size={pixelSize} colorClass="text-current" />
      {label && (
        <span className="text-xs font-medium text-[var(--fg-muted)] select-none">
          {label}
        </span>
      )}
    </div>
  );
};
