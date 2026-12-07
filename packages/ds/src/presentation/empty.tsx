import type { ComponentProps, ReactNode } from 'react';
import { cx } from './shared';
import { Icon } from './icon';

const EmptyGlyph = (): ReactNode => (
    <Icon>
        <rect x="4" y="6" width="16" height="13" rx="2" />
        <path d="M4 10h16" />
    </Icon>
);

export const Empty = ({
    className,
    icon = <EmptyGlyph />,
    title,
    description,
    action,
    children,
    ...props
}: Omit<ComponentProps<'div'>, 'title'> & {
    title: ReactNode;
    description?: ReactNode;
    action?: ReactNode;
    icon?: ReactNode;
}): ReactNode => {
    return (
        <div className={cx('ui-empty', className)} {...props}>
            {icon ? (
                <div className="ui-empty-icon" aria-hidden="true">
                    {icon}
                </div>
            ) : null}
            <h2>{title}</h2>
            {description ? <p>{description}</p> : null}
            {action ? <div className="ui-empty-action">{action}</div> : null}
            {children}
        </div>
    );
};
