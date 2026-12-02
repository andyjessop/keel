import type { ReactNode } from 'react';
import { Popover } from './popover';

export const SpeedDial = ({ label, children }: { label: string; children: ReactNode }): ReactNode => {
    return (
        <Popover trigger={label} label={label} popupClassName="ui-speed-dial">
            {children}
        </Popover>
    );
};
