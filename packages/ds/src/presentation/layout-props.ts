import type { ComponentProps } from 'react';
import type { ThemeStyle } from './shared';

export type DivProps = Omit<ComponentProps<'div'>, 'style'> & { style?: ThemeStyle };
