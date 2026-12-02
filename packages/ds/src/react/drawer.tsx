'use client';
import type { ReactNode } from 'react';
import { Dialog, type DialogProps } from './dialog';

export const Drawer = ({ className = '', edge = 'end', ...props }: DialogProps & { edge?: 'start' | 'end' | 'top' | 'bottom' }): ReactNode => {
    return <Dialog backdropDismiss {...props} className={`ui-drawer ui-drawer-${edge} ${className}`} />;
};
