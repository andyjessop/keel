import { Fragment, type ReactNode } from 'react';
import { Link } from './link';

export const Pagination = ({
    page,
    count,
    href,
    label = 'Pagination',
}: {
    page: number;
    count: number;
    href: (page: number) => string;
    label?: string;
}): ReactNode => {
    const total = Math.max(1, Math.floor(count));
    const current = Math.max(1, Math.min(total, page));
    const pages = [...new Set([1, total, current - 1, current, current + 1].filter((n) => n >= 1 && n <= total))].sort(
        (a, b) => a - b,
    );
    return (
        <nav className="ui-pagination" aria-label={label}>
            {current > 1 && (
                <Link href={href(current - 1)} rel="prev" aria-label="Previous">
                    <span className="ui-page-direction">Previous</span>
                    <span aria-hidden="true" className="ui-page-arrow">‹</span>
                </Link>
            )}
            <span className="ui-page-numbers">
                {pages.map((n, i) => {
                    const previous = pages[i - 1];
                    return (
                        <Fragment key={n}>
                            {i > 0 && previous !== undefined && n - previous > 1 && <span aria-hidden="true">…</span>}
                            <Link href={href(n)} aria-label={`Page ${n}`} aria-current={n === current ? 'page' : undefined}>
                                {n}
                            </Link>
                        </Fragment>
                    );
                })}
            </span>
            {current < total && (
                <Link href={href(current + 1)} rel="next" aria-label="Next">
                    <span className="ui-page-direction">Next</span>
                    <span aria-hidden="true" className="ui-page-arrow">›</span>
                </Link>
            )}
        </nav>
    );
};
