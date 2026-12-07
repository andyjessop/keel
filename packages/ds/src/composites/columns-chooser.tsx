'use client';
import { Checkbox } from '../presentation/checkbox';
import { Popover } from '../react/popover';

type Column = { id: string; label: string; required?: boolean };

export function ColumnsChooser({ columns, value, onChange, label = 'Columns', disabled }: {
    columns: readonly Column[];
    value: readonly string[];
    onChange: (ids: string[]) => void;
    label?: string;
    disabled?: boolean;
}) {
    const current = new Set(value);
    function change(id: string, checked: boolean) {
        onChange(columns.filter(column => column.required || (column.id === id ? checked : current.has(column.id)))
            .map(column => column.id));
    }
    return (
        <Popover label={label} trigger={label} align="end" triggerVariant="outline" disabled={disabled || !columns.length}>
            <fieldset className="ui-column-choices">
                <legend>Visible columns</legend>
                {columns.map(column => (
                    <label key={column.id}>
                        <Checkbox checked={column.required || current.has(column.id)} disabled={column.required || disabled}
                            onChange={event => change(column.id, event.target.checked)} />
                        <span>{column.label}</span>
                    </label>
                ))}
            </fieldset>
        </Popover>
    );
}
