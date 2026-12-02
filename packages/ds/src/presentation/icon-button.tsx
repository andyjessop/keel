'use client';
import type { ReactNode } from 'react';
import { cx } from './shared';
import { Button, type ButtonProps } from './button';

export type IconButtonProps = ButtonProps & ({ 'aria-label': string } | { 'aria-labelledby': string });

function iconButton({ className, variant = 'outline', ...props }: ButtonProps): ReactNode {
    return <Button variant={variant} className={cx('ui-icon-button', className)} {...props} />;
}

/** A square native button for a labelled icon. */
export const IconButton: (props: IconButtonProps) => ReactNode = iconButton;

/** @deprecated Use IconButton with an accessible name. */
export const Fab = iconButton;
