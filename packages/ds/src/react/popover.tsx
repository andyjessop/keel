'use client';
import { useId, useImperativeHandle, type Ref, type ReactNode } from 'react';
import { useNativePopover, type PopoverOptions } from './internal/native-popover';
import type { Visibility } from './dialog';
import { cx } from '../presentation/shared';

export interface PopoverProps extends PopoverOptions {
    label: string;
    trigger: ReactNode;
    children: ReactNode;
    className?: string;
    popupClassName?: string;
    triggerClassName?: string;
    triggerVariant?: 'outline' | 'ghost';
    ref?: Ref<Visibility>;
}
export const Popover = ({
    label,
    trigger,
    children,
    className,
    popupClassName,
    triggerClassName,
    triggerVariant,
    ref,
    onOpenChange,
    ...options
}: PopoverProps): ReactNode => {
    const id = useId();
    const native = useNativePopover(id, { ...options, onOpenChange });
    useImperativeHandle(ref, () => ({ show: () => native.request(true), hide: () => native.request(false) }), [native.request]);
    return (
        <div data-ui-root="popover" className={className}>
            <span style={native.anchorStyle} ref={native.anchor} className="ui-popup-invoker">
                <button
                    type="button"
                    ref={native.trigger}
                    className={cx('ui-button', triggerClassName)}
                    data-ui-part="trigger"
                    data-variant={triggerVariant}
                    disabled={options.disabled}
                    {...native.triggerProps}
                    aria-controls={id}
                >
                    {trigger}
                    {typeof trigger !== 'string' && typeof trigger !== 'number' && (
                        <span className="ui-visually-hidden">{label}</span>
                    )}
                </button>
            </span>
            <div
                id={id}
                {...native.popupProps}
                ref={native.popup}
                className={cx('ui-popover', popupClassName)}
                data-ui-part="popup"
                popover={native.mode}
                aria-label={label}
                onBeforeToggle={(event) => {
                    native.onBeforeToggle(event);
                    if (options.open === undefined && event.target === event.currentTarget && event.oldState !== event.newState)
                        onOpenChange?.(event.newState === 'open');
                }}
            >
                {children}
            </div>
        </div>
    );
};
