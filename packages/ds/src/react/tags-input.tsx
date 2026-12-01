'use client';
import { useReducer, useRef, type ReactNode } from 'react';
import { Chip } from '../presentation/chip';
import { TextField } from '../presentation/text-field';
import { useFormReset } from './internal/use-form-reset';

export interface TagsInputProps {
    label: string;
    name?: string;
    value?: readonly string[];
    defaultValue?: readonly string[];
    onValueChange?: (value: string[]) => boolean | void;
    disabled?: boolean;
    readOnly?: boolean;
    hint?: string;
    placeholder?: string;
}
const delimiters = /[,\r\n]/;
function unique(values: readonly string[]): string[] {
    const seen = new Set<string>();
    return values
        .map((value) => value.trim())
        .filter((value) => {
            const key = value.toLocaleLowerCase();
            if (!key || seen.has(key)) return false;
            seen.add(key);
            return true;
        });
}
interface TagsState {
    tags: string[];
    draft: string;
    phase: 'editing' | 'composing';
}
type MembershipEvent =
    | { type: 'commit'; text: string; draft: string }
    | { type: 'remove'; tag: string }
    | { type: 'reset'; defaults: readonly string[] };
type TagsEvent =
    | MembershipEvent
    | { type: 'edit'; draft: string }
    | { type: 'composition-start' | 'composition-end' }
    | { type: 'finish-edit'; draft: string };
function tagsReducer(state: TagsState, event: TagsEvent): TagsState {
    switch (event.type) {
        case 'edit':
            return { ...state, draft: event.draft };
        case 'composition-start':
            return { ...state, phase: 'composing' };
        case 'composition-end':
            return { ...state, phase: 'editing' };
        case 'finish-edit':
            return { ...state, draft: event.draft, phase: 'editing' };
        case 'remove':
            return { ...state, tags: state.tags.filter((tag) => tag !== event.tag) };
        case 'commit':
            if (state.phase === 'composing') return state;
            return {
                tags: unique([...state.tags, ...event.text.split(delimiters)]),
                draft: event.draft,
                phase: 'editing',
            };
        case 'reset':
            return { tags: unique(event.defaults), draft: '', phase: 'editing' };
    }
}

export function TagsInput({
    label,
    name,
    value,
    defaultValue = [],
    onValueChange,
    disabled,
    readOnly,
    hint,
    placeholder,
}: TagsInputProps): ReactNode {
    const input = useRef<HTMLInputElement>(null);
    const defaults = useRef(defaultValue);
    const [state, send] = useReducer(tagsReducer, defaults.current, (tags): TagsState => ({
        tags: unique(tags),
        draft: '',
        phase: 'editing',
    }));
    const tags = value === undefined ? state.tags : unique(value);
    function request(event: MembershipEvent) {
        if (event.type !== 'reset' && (disabled || readOnly)) return;
        if (event.type !== 'reset') supersedeReset();
        const next = tagsReducer({ ...state, tags }, event);
        const changed = next.tags.length !== tags.length || next.tags.some((tag, index) => tag !== tags[index]);
        if ((changed || event.type === 'reset') && onValueChange?.(next.tags) === false) return;
        if (value === undefined) send(event);
        else if (event.type !== 'remove') send({ type: 'finish-edit', draft: next.draft });
    }
    function commit(text: string, draft = '') {
        request({ type: 'commit', text, draft });
    }
    function remove(tag: string) {
        request({ type: 'remove', tag });
        input.current?.focus();
    }
    const supersedeReset = useFormReset(input, () => request({ type: 'reset', defaults: defaults.current }));
    return (
        <div className="ui-field" data-ui-root="tags-input">
            {tags.length > 0 && (
                <div role="group" aria-label={'Selected ' + label} className="ui-selection-pills">
                    {tags.map((tag) =>
                        disabled || readOnly ? (
                            <Chip key={tag}>{tag}</Chip>
                        ) : (
                            <Chip key={tag} deleteLabel={'Remove ' + tag} onDelete={() => remove(tag)}>
                                {tag}
                            </Chip>
                        ),
                    )}
                </div>
            )}
            <TextField
                label={label}
                ref={input}
                value={state.draft}
                hint={hint ?? (disabled || readOnly ? undefined : 'Press Enter or comma to add a tag.')}
                disabled={disabled}
                readOnly={readOnly}
                placeholder={placeholder}
                onChange={(event) => {
                    supersedeReset();
                    const text = event.currentTarget.value;
                    if (state.phase === 'editing' && !(event.nativeEvent as InputEvent).isComposing && delimiters.test(text)) {
                        const parts = text.split(delimiters);
                        const draft = parts.pop() ?? '';
                        commit(parts.join(','), draft);
                    } else send({ type: 'edit', draft: text });
                }}
                onCompositionStart={() => { supersedeReset(); send({ type: 'composition-start' }); }}
                onCompositionEnd={() => send({ type: 'composition-end' })}
                onPaste={(event) => {
                    const text = event.clipboardData.getData('text');
                    if (disabled || readOnly || state.phase === 'composing' || !delimiters.test(text)) return;
                    event.preventDefault();
                    const el = event.currentTarget;
                    commit(
                        el.value.slice(0, el.selectionStart ?? 0) +
                            text +
                            el.value.slice(el.selectionEnd ?? el.value.length),
                    );
                }}
                onKeyDown={(event) => {
                    if (
                        disabled ||
                        readOnly ||
                        state.phase === 'composing' ||
                        event.nativeEvent.isComposing ||
                        event.keyCode === 229 ||
                        event.altKey ||
                        event.ctrlKey ||
                        event.metaKey
                    )
                        return;
                    if ((event.key === 'Enter' || event.key === ',') && (state.draft || event.key === ',')) {
                        event.preventDefault();
                        commit(state.draft);
                    } else if (event.key === 'Backspace' && !state.draft && tags.length) {
                        event.preventDefault();
                        remove(tags[tags.length - 1]);
                    }
                }}
            />
            {name && tags.map((tag) => <input key={tag} type="hidden" name={name} value={tag} disabled={disabled} />)}
        </div>
    );
}
