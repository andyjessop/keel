import type { ComponentProps, ReactNode } from 'react';
import { cx } from './shared';

export type SkeletonProps = ComponentProps<'span'> & {
    visible?: boolean;
    shape?: 'text' | 'avatar' | 'image' | 'button' | 'block';
    animation?: 'pulse' | 'none';
};

export const Skeleton = ({ className, children, visible = true, shape = 'text', animation = 'pulse', ...props }: SkeletonProps): ReactNode => {
    if (children != null) return (
        <span {...props} className={cx('ui-skeleton-wrap', className)} data-visible={visible || undefined}
            data-animation={animation} aria-busy={visible || undefined}>
            <span inert={visible} className="ui-skeleton-content">{children}</span>
        </span>
    );
    return visible ? <span {...props} aria-hidden="true" className={cx('ui-skeleton', className)} data-shape={shape} data-animation={animation} /> : null;
};
