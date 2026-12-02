'use client';
import type { ComponentProps, ReactNode } from 'react';
import type { ControlSizing } from './control-sizing';
import { Input } from './input';

export const Slider = (props: Omit<ComponentProps<'input'>, 'type'> & ControlSizing): ReactNode => {
    return <Input {...props} type="range" />;
};
