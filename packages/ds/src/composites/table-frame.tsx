import type { ComponentProps } from 'react';
import { cx } from '../presentation/shared';

export function TableFrame({ label, className, ...props }: Omit<ComponentProps<'div'>, 'role' | 'aria-label'> & { label: string }) {
    return (
        <div {...props} className={cx('ui-table-frame', className)} role="region" aria-label={label} tabIndex={props.tabIndex ?? 0} />
    );
}
