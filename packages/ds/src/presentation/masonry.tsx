import type { ReactNode } from 'react';

/** Multi-column visual masonry. DOM reading order is column-major. */
export const Masonry = ({ children }: { children: ReactNode }): ReactNode => {
    return <div className="ui-masonry">{children}</div>;
};
