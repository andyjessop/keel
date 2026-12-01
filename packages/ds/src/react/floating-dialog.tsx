'use client';
import type { ReactNode } from 'react';
import { Dialog, type DialogProps } from './dialog';

export const FloatingDialog = ({ className = '', ...props }: Omit<DialogProps, 'modal'>): ReactNode => (
    <Dialog {...props} modal={false} className={`ui-floating-dialog ${className}`}/>
);
