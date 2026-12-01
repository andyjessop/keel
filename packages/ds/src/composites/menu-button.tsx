'use client';
import { Menu, type MenuProps } from '../react/menu';

export function MenuButton({ label, ...props }: Omit<MenuProps, 'trigger'>) {
    return <Menu {...props} label={label} trigger={<span className="ui-menu-trigger-label" aria-hidden="true">{label}<span>▾</span></span>} />;
}
