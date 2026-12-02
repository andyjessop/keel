import { gridTracks } from './grid-tracks';
import type { ReactNode } from 'react';
import type { DivProps } from './layout-props';
import { cx, type ThemeStyle } from './shared';

type Span = number | { base?: number; medium?: number; large?: number };

export function GridColumn({ span = 1, style, className, ...props }: DivProps & { span?: Span }): ReactNode {
    const sizes = typeof span === 'number' ? { base: span } : span;
    const rules: ThemeStyle = {
        '--ui-span-base': gridTracks(sizes.base ?? 1),
        '--ui-span-medium': gridTracks(sizes.medium ?? sizes.base ?? 1),
        '--ui-span-large': gridTracks(sizes.large ?? sizes.medium ?? sizes.base ?? 1),
        ...style,
    };
    return <div {...props} className={cx('ui-grid-column', className)} style={rules} />;
}
