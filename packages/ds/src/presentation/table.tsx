import type { ComponentProps, ReactNode } from 'react';
import { cx } from './shared';

export interface TableAppearance {
    stickyHeader?: boolean;
    striped?: boolean;
    columnDividers?: boolean;
}

export function Table({
    className,
    stickyHeader,
    striped,
    columnDividers,
    ...props
}: ComponentProps<'table'> & TableAppearance): ReactNode {
    return (
        <table
            {...props}
            className={cx('ui-table', className)}
            data-sticky-header={stickyHeader || undefined}
            data-striped={striped || undefined}
            data-column-dividers={columnDividers || undefined}
        />
    );
}
