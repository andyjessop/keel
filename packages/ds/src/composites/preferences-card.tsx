'use client';
import { useId, type ReactNode } from 'react';
import { Switch } from '../presentation/switch';
import { SectionedCard } from './sectioned-card';

type Preference = { id: string; label: string; description?: string; checked: boolean; disabled?: boolean };

export function PreferencesCard({ title, description, preferences, onChange, busy, footer }: {
    title: string;
    description?: string;
    preferences: readonly Preference[];
    onChange: (id: string, checked: boolean) => void;
    busy?: boolean;
    footer?: ReactNode;
}) {
    const id = useId();
    return (
        <SectionedCard title={title} description={description} footer={footer}>
            <div className="ui-preferences-list" aria-busy={busy || undefined}>
                {preferences.map(preference => {
                    const base = id + '-' + encodeURIComponent(preference.id);
                    return (
                        <label className="ui-preference" key={preference.id}>
                            <span>
                                <strong id={base}>{preference.label}</strong>
                                {preference.description && <small id={base + '-hint'}>{preference.description}</small>}
                            </span>
                            <Switch checked={preference.checked} disabled={busy || preference.disabled}
                                aria-labelledby={base} aria-describedby={preference.description ? base + '-hint' : undefined}
                                onChange={event => onChange(preference.id, event.target.checked)} />
                        </label>
                    );
                })}
            </div>
        </SectionedCard>
    );
}
