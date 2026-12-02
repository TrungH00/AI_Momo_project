import type { ComponentPropsWithoutRef } from 'react';

type BadgeProps = ComponentPropsWithoutRef<'span'> & {
  tone?: 'neutral' | 'pending' | 'in-progress' | 'resolved';
};

export function Badge({ tone = 'neutral', className, ...props }: BadgeProps) {
  return (
    <span
      className={['badge', `badge--${tone}`, className].filter(Boolean).join(' ')}
      {...props}
    />
  );
}
