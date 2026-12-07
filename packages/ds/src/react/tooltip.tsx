'use client';
import type { ReactNode } from 'react';
import { TooltipAnchor, type TooltipOptions } from './internal/tooltip-anchor';

export interface TooltipProps extends TooltipOptions {
    label: string;
    children: ReactNode;
}
export const Tooltip = ({ label, children, ...options }: TooltipProps): ReactNode => (
    <TooltipAnchor label={label} options={options}>
        {(props) => (
            <button {...props} type="button" className="ui-button" disabled={options.disabled}>
                {children}
            </button>
        )}
    </TooltipAnchor>
);
