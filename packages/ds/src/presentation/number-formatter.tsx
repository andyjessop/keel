import type { ReactNode } from 'react';

export function NumberFormatter({ value, locale, options, prefix, suffix }: {
    value: number | bigint;
    locale?: string | string[];
    options?: Intl.NumberFormatOptions;
    prefix?: string;
    suffix?: string;
}): ReactNode {
    return <>{prefix}{new Intl.NumberFormat(locale, options).format(value)}{suffix}</>;
}
