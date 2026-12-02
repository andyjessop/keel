import type { ComponentProps, ReactNode } from 'react';
import { cx } from './shared';

export type FilterChipProps = Omit<ComponentProps<'input'>, 'type' | 'children'> & {
    type?: 'checkbox' | 'radio';
    children: ReactNode;
};

/** A native form choice with a pill-shaped label. */
export function FilterChip({ type = 'checkbox', children, className, ...input }: FilterChipProps): ReactNode {
    return (
        <label className={cx('ui-filter-chip', className)}>
            <input {...input} type={type} />
            <span>
                <span className="ui-filter-chip-check" aria-hidden="true" />
                {children}
            </span>
        </label>
    );
}
