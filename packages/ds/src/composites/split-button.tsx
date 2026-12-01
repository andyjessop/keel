'use client';
import { Button } from '../presentation/button';
import { Menu, type MenuProps } from '../react/menu';

export function SplitButton({ label, onAction, menu, loading, disabled }: {
    label: string;
    onAction: () => void;
    menu: Omit<MenuProps, 'trigger' | 'triggerClassName' | 'className'>;
    loading?: boolean;
    disabled?: boolean;
}) {
    return (
        <div className="ui-split-button" role="group" aria-label={label + ' actions'}>
            <Button className="ui-split-primary" onClick={onAction} loading={loading} disabled={disabled}>{label}</Button>
            <Menu {...menu} className="ui-split-menu" triggerClassName="ui-split-trigger"
                trigger={<span aria-hidden="true">▾</span>} disabled={disabled || loading || menu.disabled} />
        </div>
    );
}
