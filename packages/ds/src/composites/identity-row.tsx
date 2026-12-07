import type { ReactNode } from 'react';
import { Avatar } from '../react/avatar';

export interface IdentityRowProps {
    name: string;
    detail?: string;
    image?: string;
    initials: string;
    action?: ReactNode;
}

export function IdentityRow({ name, detail, image, initials, action }: IdentityRowProps) {
    return (
        <span className="ui-identity-row">
            <Avatar src={image} alt="" fallback={initials} aria-hidden="true" />
            <span className="ui-identity-text"><strong>{name}</strong>{detail && <span>{detail}</span>}</span>
            {action != null && <span className="ui-identity-action">{action}</span>}
        </span>
    );
}
