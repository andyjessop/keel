import type { ReactNode } from 'react';

export function Highlight({ text, query }: { text: string; query: string }): ReactNode {
    if (!query) return text;
    const literal = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const parts: ReactNode[] = [];
    let start = 0;
    for (const match of text.matchAll(new RegExp(literal, 'giu'))) {
        parts.push(
            text.slice(start, match.index),
            <mark className="ui-highlight" key={match.index}>
                {match[0]}
            </mark>,
        );
        start = match.index! + match[0].length;
    }
    parts.push(text.slice(start));
    return <>{parts}</>;
}
