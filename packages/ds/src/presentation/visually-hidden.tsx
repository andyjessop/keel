import type { ReactNode } from 'react';

export const VisuallyHidden = ({ children }: { children: ReactNode }): ReactNode => {
    return <span className="ui-visually-hidden">{children}</span>;
};
