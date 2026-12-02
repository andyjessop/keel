import { Button } from '@keel/ds/button';
import { CardGrid } from '@keel/ds/card-grid';
import { MoneyField } from '@keel/ds/money-field';
import { PasswordStrengthField } from '@keel/ds/password-strength-field';
import { PreferencesCard } from '@keel/ds/preferences-card';
import { SectionFooter } from '@keel/ds/section-footer';
import { SectionedCard } from '@keel/ds/sectioned-card';
import { SelectableCard } from '@keel/ds/selectable-card';
import { SelectableCardGroup } from '@keel/ds/selectable-card-group';
import { SliderField } from '@keel/ds/slider-field';
import type { PassphraseSample, WorkspaceSettings } from './workflow';

type ChartPreference = 'showIntake' | 'showWorkload';
type FormSettings = Omit<WorkspaceSettings, ChartPreference>;

const currencies = ['GBP', 'EUR', 'USD'].map(value => ({ value, label: value }));
const samples = { short: 'desk', long: 'copper lantern bridge' };

function readSettings(data: FormData): FormSettings | undefined {
    const density = data.get('density');
    const currency = data.get('currency');
    const cost = data.get('overdueCost');
    const target = data.get('slaTarget');
    const overdueCost = Number(cost);
    const slaTarget = Number(target);
    if ((density !== 'comfortable' && density !== 'compact') ||
        typeof currency !== 'string' || !currencies.some(option => option.value === currency) ||
        typeof cost !== 'string' || !cost || !Number.isFinite(overdueCost) || overdueCost < 0 ||
        typeof target !== 'string' || !target || slaTarget < 50 || slaTarget > 100 || slaTarget % 5 !== 0) return;
    return { density, currency, overdueCost, slaTarget };
}

export function WorkspaceSettingsForm({ settings, charts, onPreference, onApply, onCancel }: {
    settings: WorkspaceSettings;
    charts: Pick<WorkspaceSettings, ChartPreference>;
    onPreference: (id: ChartPreference, checked: boolean) => void;
    onApply: (value: FormSettings) => void;
    onCancel: () => void;
}) {
    return (
        <div className="desk-settings">
            <form aria-label="Dashboard settings" onSubmit={event => {
                event.preventDefault();
                const values = readSettings(new FormData(event.currentTarget));
                if (values) onApply(values);
            }}>
                <SelectableCardGroup legend="Queue density">
                    <SelectableCard type="radio" name="density" value="comfortable" title="Comfortable"
                        description="More space between rows" defaultChecked={settings.density === 'comfortable'} />
                    <SelectableCard type="radio" name="density" value="compact" title="Compact"
                        description="Fit more cases on screen" defaultChecked={settings.density === 'compact'} />
                </SelectableCardGroup>
                <PreferencesCard title="Charts" preferences={[
                    { id: 'showIntake', label: 'Case intake', checked: charts.showIntake },
                    { id: 'showWorkload', label: 'Team workload', checked: charts.showWorkload },
                ]} onChange={(id, checked) => {
                    if (id === 'showIntake' || id === 'showWorkload') onPreference(id, checked);
                }} />
                <SectionedCard title="SLA planning">
                    <CardGrid>
                        <SliderField label="Target within SLA (%)" name="slaTarget" min={50} max={100} step={5}
                            defaultValue={settings.slaTarget} />
                        <MoneyField label="Cost per overdue case" name="overdueCost" min={0} required
                            defaultValue={settings.overdueCost} currencies={currencies}
                            currency={{ name: 'currency', defaultValue: settings.currency }} />
                    </CardGrid>
                </SectionedCard>
                <SectionFooter note="Applies to this session." actions={<>
                    <Button variant="ghost" onClick={onCancel}>Cancel settings</Button>
                    <Button type="submit">Apply settings</Button>
                </>} />
            </form>

        </div>
    );
}

export function PassphrasePreview({ sample, onSample }: {
    sample?: PassphraseSample;
    onSample: (sample?: PassphraseSample) => void;
}) {
    return (
        <details className="desk-sample" onToggle={event => { if (!event.currentTarget.open) onSample(); }}>
            <summary>Passphrase strength preview</summary>
            <div className="desk-sample-content">
                <div className="button-row">
                    <Button variant="outline" aria-pressed={sample === 'short'} onClick={() => onSample('short')}>Short sample</Button>
                    <Button variant="outline" aria-pressed={sample === 'long'} onClick={() => onSample('long')}>Long sample</Button>
                </div>
                <PasswordStrengthField label="Sample passphrase" hint="The preview checks example length."
                    defaultVisible passwordManager="ignore" readOnly value={sample ? samples[sample] : ''}
                    strength={sample && (sample === 'long'
                        ? { score: 4, label: 'Meets the 12-character example minimum' }
                        : { score: 1, label: 'Below the 12-character example minimum' })} />
            </div>
        </details>
    );
}
