import type { ComponentProps, ReactNode } from 'react';
import { Input } from './input';

export const TimePicker = (props: Omit<ComponentProps<'input'>, 'type'>): ReactNode => {
    return <Input {...props} type="time" />;
};
