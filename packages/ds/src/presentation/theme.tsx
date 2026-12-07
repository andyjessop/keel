import type { ReactNode } from 'react';
import { cx } from './shared';
import type { DivProps } from './layout-props';

export const Theme = ({
    scheme,
    density,
    className,
    ...props
}: DivProps & {
    scheme?: 'auto' | 'light' | 'dark';
    density?: 'compact' | 'comfortable' | 'spacious';
}): ReactNode => {
    return (
        <div
            data-ui-scope=""
            data-ui-theme={scheme}
            data-ui-density={density}
            className={cx('ui-theme', className)}
            {...props}
        />
    );
};
