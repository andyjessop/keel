import type { ReactNode } from 'react';

export function SectionFooter({ note, actions }: { note?: ReactNode; actions: ReactNode }) {
    return <footer className="ui-section-footer"><span>{note}</span><div className="ui-section-actions">{actions}</div></footer>;
}
