import type { ReactNode } from 'react';
import { IdentityRow, type IdentityRowProps } from './identity-row';
import { SectionedCard } from './sectioned-card';

export function ProfileCard({ title = 'Profile', footer, children, ...identity }: IdentityRowProps & {
    title?: string;
    children?: ReactNode;
    footer?: ReactNode;
}) {
    return (
        <SectionedCard title={title} footer={footer}>
            <IdentityRow {...identity} />
            {children}
        </SectionedCard>
    );
}
