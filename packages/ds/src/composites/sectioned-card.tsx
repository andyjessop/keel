import { useId, type ReactNode } from 'react';
import { Card } from '../presentation/card';
import { SectionHeader, type SectionHeaderProps } from './section-header';

export interface SectionedCardProps extends Omit<SectionHeaderProps, 'id'> {
    media?: ReactNode;
    children?: ReactNode;
    footer?: ReactNode;
}

export function SectionedCard({ media, children, footer, ...header }: SectionedCardProps) {
    const id = useId();
    return (
        <Card className="ui-sectioned-card" aria-labelledby={id}>
            {media != null && <div className="ui-card-media">{media}</div>}
            <SectionHeader {...header} id={id} />
            {children != null && <div className="ui-card-body">{children}</div>}
            {footer != null && <div className="ui-card-footer">{footer}</div>}
        </Card>
    );
}
