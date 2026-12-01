'use client';
import { useReducer } from 'react';
import { TextField } from '../presentation/text-field';
import { NavLink } from '../presentation/nav-link';

type Destination = { id?: string; label: string; href: string; keywords?: string; disabled?: boolean };
type Group = { label: string; links: readonly Destination[] };

function search(_query: string, event: { type: 'search'; value: string }) {
    return event.value;
}

export function NavigationList({ label, groups, current, searchable = true }: {
    label: string;
    groups: readonly Group[];
    current?: string;
    searchable?: boolean;
}) {
    const [query, send] = useReducer(search, '');
    const normalized = searchable ? query.trim().toLocaleLowerCase() : '';
    const filtered = groups.map(group => ({ ...group, links: group.links.filter(link =>
        `${link.label} ${link.keywords ?? ''} ${group.label}`.toLocaleLowerCase().includes(normalized)) }))
        .filter(group => group.links.length);
    return (
        <nav className="ui-navigation-list" aria-label={label}>
            {searchable && <TextField type="search" label={'Find in ' + label} value={query}
                onChange={event => send({ type: 'search', value: event.target.value })} />}
            {filtered.map(group => <section key={group.label}>
                <p className="ui-nav-group-label">{group.label}</p>
                <ul>{group.links.map(link => <li key={link.id ?? link.href}>
                    <NavLink label={link.label} href={link.href} active={current === link.href} disabled={link.disabled} />
                </li>)}</ul>
            </section>)}
            {!filtered.length && <p role="status">No matching destinations.</p>}
        </nav>
    );
}
