import React from 'react';

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'text' | 'circular' | 'rectangular' | 'card';
  width?: string | number;
  height?: string | number;
}

export const Skeleton: React.FC<SkeletonProps> = ({
  variant = 'text',
  width,
  height,
  className = '',
  style,
  ...props
}) => {
  const getVariantClasses = () => {
    switch (variant) {
      case 'circular':
        return 'rounded-full';
      case 'card':
        return 'rounded-2xl h-32 w-full';
      case 'rectangular':
        return 'rounded-xl';
      case 'text':
      default:
        return 'rounded-md h-4 w-full';
    }
  };

  return (
    <div
      className={`skeleton-shimmer bg-[var(--surface-hover)] ${getVariantClasses()} ${className}`}
      style={{
        width,
        height,
        ...style,
      }}
      {...props}
    />
  );
};

export const TableSkeleton: React.FC<{ rows?: number; cols?: number }> = ({
  rows = 5,
  cols = 4,
}) => {
  return (
    <div className="w-full space-y-2.5 p-4 bg-[var(--surface)] rounded-2xl border border-[var(--border)]">
      <div className="h-6 skeleton-shimmer bg-[var(--surface-hover)] rounded-lg w-1/3 sm:w-1/4 mb-4" />
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex gap-3 sm:gap-4 py-2 border-b border-[var(--border-subtle)] last:border-none">
          {Array.from({ length: cols }).map((_, c) => (
            <div
              key={c}
              className="h-4 skeleton-shimmer bg-[var(--surface-subtle)] rounded"
              style={{ width: `${100 / cols}%` }}
            />
          ))}
        </div>
      ))}
    </div>
  );
};

export const KpiGridSkeleton: React.FC<{ count?: number }> = ({ count = 4 }) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 sm:gap-4">
    {Array.from({ length: count }).map((_, idx) => (
      <div
        key={idx}
        className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3 min-h-[140px]"
      >
        <div className="flex items-center justify-between">
          <div className="w-9 h-9 rounded-xl skeleton-shimmer bg-[var(--surface-hover)]" />
          <div className="w-7 h-7 rounded-full skeleton-shimmer bg-[var(--surface-subtle)]" />
        </div>
        <div className="space-y-2 pt-2">
          <div className="h-3 w-24 rounded skeleton-shimmer bg-[var(--surface-subtle)]" />
          <div className="h-6 w-32 rounded skeleton-shimmer bg-[var(--surface-hover)]" />
          <div className="h-2.5 w-20 rounded skeleton-shimmer bg-[var(--surface-subtle)]" />
        </div>
      </div>
    ))}
  </div>
);
