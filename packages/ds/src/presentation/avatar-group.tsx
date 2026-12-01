import type { ComponentProps, ReactNode } from 'react';
import { cx } from './shared';

/** Overlap the supplied avatars in reading order. Individual accessible names stay intact. */
export const AvatarGroup = ({className, ...props}: ComponentProps<'div'>): ReactNode => (
    <div role="group" className={cx('ui-avatar-group', className)} {...props}/>
);
