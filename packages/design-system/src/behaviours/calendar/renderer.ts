/**
 * The opt-in generated-parts renderer (contract 5.7, proposal P-1).
 *
 * Off by default. With `generateParts` the view owner uses it to render each
 * descriptor into the host's empty containers, so a plain HTML page needs no
 * rendering code. It owns **all child nodes** of every `grid-header`,
 * `grid-body`, `month-picker` and `year-picker` part and nothing else: it
 * never touches a node outside those containers and never creates a
 * container. Week rows and option lists are reused by key and signature, so a
 * re-render that keeps a row leaves its nodes (and focus inside them) alone.
 * Content found in a container at its first render is replaced and not
 * restored; `clear` removes the nodes the renderer created.
 */
import type { Parts } from './dom';
import type { CalendarCellView, CalendarGridView, CalendarPickerView, CalendarView } from './types';

export interface Renderer {
    /** Render `view` into the containers of `parts`. Grids without a grid part are skipped. */
    render: (parts: Parts, view: CalendarView) => void;
    /** Remove every node this renderer created. */
    clear: () => void;
}

export function createRenderer(): Renderer {
    const touched = new Set<Element>();
    const signatures = new WeakMap<Element, string>();

    const claim = (container: Element): void => {
        if (touched.has(container)) return;
        touched.add(container);
        container.replaceChildren();
    };

    function headerRow(doc: Document, grid: CalendarGridView): HTMLElement {
        const row = doc.createElement('tr');
        for (const day of grid.weekdays) {
            const th = doc.createElement('th');
            th.setAttribute('data-ui-part', 'header-cell');
            th.setAttribute('abbr', day.long);
            th.textContent = day.text;
            row.append(th);
        }
        return row;
    }

    function dateCell(doc: Document, cell: CalendarCellView): HTMLElement {
        const td = doc.createElement('td');
        td.setAttribute('data-ui-part', 'cell');
        td.setAttribute('data-ui-key', cell.key);
        const button = doc.createElement('button');
        button.type = 'button';
        button.tabIndex = -1;
        button.setAttribute('data-ui-part', 'date');
        button.textContent = cell.text;
        td.append(button);
        return td;
    }

    function weekRow(doc: Document, week: CalendarGridView['weeks'][number]): HTMLElement {
        const tr = doc.createElement('tr');
        tr.setAttribute('data-ui-key', week.key);
        for (const cell of week.cells) tr.append(cell ? dateCell(doc, cell) : doc.createElement('td'));
        return tr;
    }

    const weekSignature = (week: CalendarGridView['weeks'][number]): string =>
        JSON.stringify(week.cells.map((cell) => (cell ? [cell.key, cell.text] : null)));

    function reconcile(container: Element, nodes: readonly Element[]): void {
        nodes.forEach((node, index) => {
            const at = container.children[index] ?? null;
            if (at !== node) container.insertBefore(node, at);
        });
        while (container.children.length > nodes.length) container.lastElementChild?.remove();
    }

    function renderGrid(parts: Parts, index: number, grid: CalendarGridView): void {
        const header = parts.headers[index];
        const body = parts.bodies[index];
        if (header) {
            claim(header);
            const signature = JSON.stringify(grid.weekdays.map((day) => [day.key, day.text, day.long]));
            if (signatures.get(header) !== signature) {
                signatures.set(header, signature);
                header.replaceChildren(headerRow(header.ownerDocument, grid));
            }
        }
        if (body) {
            claim(body);
            const existing = new Map<string, Element>();
            for (const row of Array.from(body.children)) {
                const key = row.getAttribute('data-ui-key');
                if (key) existing.set(key, row);
            }
            const nodes = grid.weeks.map((week) => {
                const signature = weekSignature(week);
                const kept = existing.get(week.key);
                if (kept && signatures.get(kept) === signature) return kept;
                const row = weekRow(body.ownerDocument, week);
                signatures.set(row, signature);
                return row;
            });
            reconcile(body, nodes);
        }
    }

    function renderPicker(select: HTMLSelectElement | null, picker: CalendarPickerView): void {
        if (!select) return;
        claim(select);
        const signature = JSON.stringify(picker.items.map((item) => [item.id, item.text]));
        if (signatures.get(select) === signature) return;
        signatures.set(select, signature);
        select.replaceChildren(
            ...picker.items.map((item) => {
                const option = select.ownerDocument.createElement('option');
                option.value = item.id;
                option.textContent = item.text;
                return option;
            }),
        );
    }

    return {
        render(parts, view) {
            view.grids.forEach((grid, index) => {
                if (parts.grids[index]) renderGrid(parts, index, grid);
            });
            renderPicker(parts.monthPicker, view.monthPicker);
            renderPicker(parts.yearPicker, view.yearPicker);
        },
        clear() {
            for (const container of touched) container.replaceChildren();
            touched.clear();
        },
    };
}
