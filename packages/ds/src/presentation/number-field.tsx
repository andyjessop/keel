'use client';
import type { ComponentProps, ReactNode } from 'react';
import type { ControlSizing } from './control-sizing';
import { Input } from './input';

export const NumberField = (props: Omit<ComponentProps<'input'>, 'type'> & ControlSizing): ReactNode => {
    return <Input {...props} type="number" />;
};
