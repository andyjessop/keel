'use client';
import { Menu, type MenuProps } from '../react/menu';
import { IdentityRow, type IdentityRowProps } from './identity-row';

export function AccountMenu({ account, label = account.name + ' account menu', triggerVariant = 'outline', ...menu }:
    Omit<MenuProps, 'label' | 'trigger' | 'triggerClassName'> & {
        label?: string;
        account: Omit<IdentityRowProps, 'action'>;
    }) {
    return <Menu {...menu} label={label} triggerVariant={triggerVariant} triggerClassName="ui-account-trigger"
        trigger={<span className="ui-menu-trigger-label" aria-hidden="true"><IdentityRow {...account} /><span>▾</span></span>} />;
}
