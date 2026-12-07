import type { ComponentProps, ReactNode } from 'react';
import { cx } from './shared';

export const ImageList = ({ className, ...props }: ComponentProps<'ul'>): ReactNode => {
    return <ul className={cx('ui-image-list', className)} {...props} />;
};
