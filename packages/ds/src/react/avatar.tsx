'use client';
import { useReducer, type ComponentProps, type ReactNode } from 'react';

import { cx } from '../presentation/shared';

type AvatarProps = Omit<ComponentProps<'span'>, 'children'> & {
    src?: string;
    alt: string;
    fallback: ReactNode;
};

function AvatarImage({ src, alt, fallback }: Pick<AvatarProps, 'alt' | 'fallback'> & { src: string }): ReactNode {
    const [status, dispatch] = useReducer(
        (_status: 'image' | 'fallback', _event: 'loadFailed') => 'fallback' as const,
        'image',
    );
    return status === 'image'
        ? <img src={src} alt={alt} onError={() => dispatch('loadFailed')} />
        : <span role="img" aria-label={alt}>{fallback}</span>;
}

export const Avatar = ({ src, alt, fallback, className, ...props }: AvatarProps): ReactNode => (
    <span className={cx('ui-avatar', className)} {...props}>
        {src ? <AvatarImage key={src} src={src} alt={alt} fallback={fallback} />
            : <span role="img" aria-label={alt}>{fallback}</span>}
    </span>
);
