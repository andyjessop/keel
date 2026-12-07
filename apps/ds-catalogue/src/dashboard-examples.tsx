import { useReducer } from 'react';
import { Badge } from '@keel/ds/badge';
import { Button } from '@keel/ds/button';
import { Select } from '@keel/ds/select';
import { NavLink } from '@keel/ds/nav-link';
import { NumberFormatter } from '@keel/ds/number-formatter';
import { SegmentedControl } from '@keel/ds/segmented-control';
import { Stack } from '@keel/ds/stack';
import { TagsInput } from '@keel/ds/tags-input';

export const periods = [
    { value: '7', label: '7 days' },
    { value: '30', label: '30 days' },
    { value: '90', label: '90 days' },
];
const statuses = [
    { value: 'all', label: 'All statuses' },
    { value: 'open', label: 'Open' },
    { value: 'overdue', label: 'Overdue' },
    { value: 'closed', label: 'Closed' },
    { value: 'legacy', label: 'Archived', disabled: true },
];
export function DashboardFilters() {
    const [applied, apply] = useReducer((_previous: string, value: string) => value, '');
    return (
        <form
            onSubmit={(event) => {
                event.preventDefault();
                const data = new FormData(event.currentTarget);
                const status = statuses.find((option) => option.value === data.get('status'))?.label;
                const tags = data.getAll('tag');
                apply([status, data.get('period') + ' days', ...tags].join(' · '));
            }}
            onReset={() => apply('')}
        >
            <Stack>
                <Select label="Status" name="status" options={statuses} defaultValue="all" />
                <SegmentedControl label="Reporting period" name="period" options={periods} defaultValue="30" />
                <TagsInput label="Tags" name="tag" defaultValue={['priority']} />
                <div className="demo-row">
                    <Button type="submit">Apply filters</Button>
                    <Button type="reset" variant="outline">
                        Reset
                    </Button>
                </div>
                {applied && <small role="status">{applied}</small>}
            </Stack>
        </form>
    );
}
export function SidebarExample() {
    return (
        <nav aria-label="Reporting">
            <NavLink label="Overview" href="#navlink" active />
            <NavLink label="Reports" defaultOpen trailing={<Badge variant="light">2</Badge>}>
                <NavLink label="Revenue" href="#numberformatter" />
                <NavLink label="Activity" href="#datatable" />
            </NavLink>
            <NavLink label="Exports" href="#button" disabled />
        </nav>
    );
}
export function RevenueExample() {
    return (
        <span>
            <NumberFormatter value={48219.75} locale="en-GB" options={{ style: 'currency', currency: 'GBP' }} />
        </span>
    );
}
