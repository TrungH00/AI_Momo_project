import type { ComponentPropsWithoutRef } from 'react';

export function Table({ className, scrollLabel, ...props }: ComponentPropsWithoutRef<'table'> & { scrollLabel?: string }) {
  return (
    <div className="table-scroll" role={scrollLabel ? 'region' : undefined} aria-label={scrollLabel} tabIndex={scrollLabel ? 0 : undefined}>
      <table className={['table', className].filter(Boolean).join(' ')} {...props} />
    </div>
  );
}

export function TableHeaderCell({ scope = 'col', ...props }: ComponentPropsWithoutRef<'th'>) {
  return <th scope={scope} {...props} />;
}
