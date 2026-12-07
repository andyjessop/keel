import type { ComponentProps, ReactNode } from 'react';
import { CardGrid } from './card-grid';

export function SelectableCardGroup({ legend, children, ...props }: Omit<ComponentProps<'fieldset'>, 'children'> & {
    legend: string;
    children: ReactNode;
}) {
    return <fieldset {...props} className={['ui-choice-group', props.className].filter(Boolean).join(' ')}>
        <legend>{legend}</legend><CardGrid>{children}</CardGrid>
    </fieldset>;
}
