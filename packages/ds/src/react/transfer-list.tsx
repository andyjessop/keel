'use client';
import { useReducer, type ReactNode } from 'react';
import { Button } from '../presentation/button';
import { Checkbox } from '../presentation/checkbox';

export interface TransferItem {
    id: string;
    label: string;
}

type TransferEvent = { type: 'toggle'; id: string } | { type: 'moved' } | { type: 'items-removed'; remaining: string[] };

function transferReducer(checked: string[], event: TransferEvent): string[] {
    if (event.type === 'moved') return [];
    if (event.type === 'items-removed') return event.remaining;
    return checked.includes(event.id) ? checked.filter(id => id !== event.id) : [...checked, event.id];
}

export const TransferList = ({
    items,
    value,
    onValueChange,
    label = 'Transfer items',
}: {
    items: TransferItem[];
    value: string[];
    onValueChange: (value: string[]) => void;
    label?: string;
}): ReactNode => {
    const [selected, dispatch] = useReducer(transferReducer, []);
    const remaining = selected.filter(id => items.some(item => item.id === id));
    if (remaining.length !== selected.length) dispatch({ type: 'items-removed', remaining });
    const move = (toRight: boolean): void => {
        const ids = selected.filter((id) => items.some((i) => i.id === id) && value.includes(id) !== toRight);
        onValueChange(toRight ? [...new Set([...value, ...ids])] : value.filter((id) => !ids.includes(id)));
        dispatch({ type: 'moved' });
    };
    return (
        <section className="ui-transfer" aria-label={label}>
            {[false, true].map((right) => (
                <fieldset className="ui-paper" key={String(right)}>
                    <legend>{right ? 'Selected' : 'Available'}</legend>
                    {items
                        .filter((i) => value.includes(i.id) === right)
                        .map((i) => (
                            <label className="ui-transfer-item" key={i.id}>
                                <Checkbox
                                    checked={selected.includes(i.id)}
                                    onChange={() => {
                                        dispatch({ type: 'toggle', id: i.id });
                                    }}
                                />
                                {i.label}
                            </label>
                        ))}
                    <Button
                        variant="outline"
                        disabled={!items.some(item => selected.includes(item.id) && value.includes(item.id) === right)}
                        onClick={() => {
                            move(!right);
                        }}
                    >
                        {right ? 'Remove selected' : 'Add selected'}
                    </Button>
                </fieldset>
            ))}
        </section>
    );
};
