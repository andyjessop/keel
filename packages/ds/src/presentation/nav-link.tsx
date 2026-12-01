import type { ReactNode } from 'react';
import { Link } from './link';

type NavDestination = { href: string; children?: never; defaultOpen?: never }
    | { href?: never; children: ReactNode; defaultOpen?: boolean };

export type NavLinkProps = NavDestination & {
    label: string;
    leading?: ReactNode;
    trailing?: ReactNode;
    active?: boolean;
    disabled?: boolean;
};

export function NavLink({ label, leading, trailing, active, href, children, defaultOpen, disabled }: NavLinkProps): ReactNode {
    const content = <>
        {leading != null && <span aria-hidden="true">{leading}</span>}
        <span className="ui-nav-label">{label}</span>{trailing}
    </>;
    if (disabled) return <span role={href !== undefined ? 'link' : 'button'} aria-disabled="true" className="ui-nav-row">{content}</span>;
    if (href !== undefined) return <Link href={href} className="ui-nav-row" aria-current={active ? 'page' : undefined}>{content}</Link>;
    return <details className="ui-nav-group" open={defaultOpen}>
        <summary className="ui-nav-row">{content}</summary>
        <div className="ui-nav-children">{children}</div>
    </details>;
}
