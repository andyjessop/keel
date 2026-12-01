import type { ComponentProps, ReactNode } from 'react';
import { cx, type Tone } from './shared';

export const Alert = ({
    className,
    tone = 'info',
    action,
    children,
    ...props
}: ComponentProps<'div'> & { tone?: Tone; action?: ReactNode }): ReactNode => {
    let glyph = 'i';
    if (tone === 'success') glyph = '✓';
    else if (tone === 'warning') glyph = '!';
    else if (tone === 'danger') glyph = '×';
    return (
        <div className={cx('ui-alert', className)} data-tone={tone} {...props}>
            <span className="ui-alert-icon" aria-hidden="true">
                {glyph}
            </span>
            <div className="ui-alert-body">{children}</div>
            {action ? <div className="ui-alert-action">{action}</div> : null}
        </div>
    );
};
