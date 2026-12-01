import type { ComponentProps, ReactNode } from 'react';
import { cx } from '../presentation/shared';

export function FilterToolbar({ label, children, additional, actions, className, ...props }: Omit<ComponentProps<'form'>, 'aria-label'> & {
    label: string;
    additional?: ReactNode;
    actions: ReactNode;
}) {
    return <form {...props} className={cx('ui-filter-toolbar', className)} aria-label={label}>
        <div className="ui-filter-fields">{children}</div>
        <div className="ui-filter-actions">{additional}<div className="ui-section-actions">{actions}</div></div>
    </form>;
}
