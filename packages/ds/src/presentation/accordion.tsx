import type { ComponentProps, ReactNode } from 'react';
import { cx } from './shared';

export const Accordion = ({
    title,
    children,
    className,
    ...props
}: Omit<ComponentProps<'details'>, 'title'> & { title: ReactNode }): ReactNode => {
    return (
        <details className={cx('ui-accordion', className)} {...props}>
            <summary>{title}</summary>
            <div className="ui-accordion-content">{children}</div>
        </details>
    );
};
