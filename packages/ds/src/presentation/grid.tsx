import type { ReactNode } from 'react';
import { gridTracks } from './grid-tracks';
import { cx, type ThemeStyle } from './shared';
import type { DivProps } from './layout-props';

export const Grid = ({ columns, style, className, ...props }: DivProps & { columns?: number }): ReactNode => {
    const tracks: ThemeStyle | undefined =
        columns === undefined ? style : { '--ui-grid-columns': gridTracks(columns), ...style };
    return (
        <div
            style={tracks}
            data-columns={columns === undefined ? undefined : ''}
            className={cx('ui-grid', className)}
            {...props}
        />
    );
};
