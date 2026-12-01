/**
 * Numeric rules for NumberField, ported from React Aria at aadf9e2:
 * `react-stately/src/utils/number.ts` (clamp, roundToStepPrecision,
 * snapValueToStep) and `useNumberFieldState.ts` (handleDecimalOperation,
 * the step base and the percent step).
 *
 * `locale.ts` also has a `snapToStep`. It is not used here because it rounds
 * ties and max overflow differently from the source, and the source's rule is
 * the contract (NUMBER-FIELD-003). Parsing and formatting stay in `locale.ts`,
 * which wraps the `@internationalized/number` library that the source uses.
 */

/** Clamp `value` into `[min, max]`. Missing bounds are unbounded. */
export function clamp(value: number, min: number = -Infinity, max: number = Infinity): number {
    return Math.min(Math.max(value, min), max);
}

/** Round to the decimal precision of `step` (source `roundToStepPrecision`). */
export function roundToStepPrecision(value: number, step: number): number {
    let rounded = value;
    let precision = 0;
    const stepString = step.toString();
    const eIndex = stepString.toLowerCase().indexOf('e-');
    if (eIndex > 0) {
        precision = Math.abs(Math.floor(Math.log10(Math.abs(step)))) + eIndex;
    } else {
        const pointIndex = stepString.indexOf('.');
        if (pointIndex >= 0) precision = stepString.length - pointIndex;
    }
    if (precision > 0) {
        const pow = 10 ** precision;
        rounded = Math.round(rounded * pow) / pow;
    }
    return rounded;
}

/**
 * Snap `value` to the nearest step from `min` (or from zero when `min` is
 * missing), then clamp it into `[min, max]` the source's way: a value below the
 * minimum becomes the minimum, and a value above the maximum becomes the last
 * step that fits. Source `snapValueToStep`, `utils/number.ts` 43-73.
 */
export function snapValueToStep(value: number, min: number | undefined, max: number | undefined, step: number): number {
    const lo = Number(min);
    const hi = Number(max);
    const remainder = (value - (Number.isNaN(lo) ? 0 : lo)) % step;
    let snapped = roundToStepPrecision(
        Math.abs(remainder) * 2 >= step ? value + Math.sign(remainder) * (step - Math.abs(remainder)) : value - remainder,
        step,
    );
    if (!Number.isNaN(lo)) {
        if (snapped < lo) {
            snapped = lo;
        } else if (!Number.isNaN(hi) && snapped > hi) {
            snapped = lo + Math.floor(roundToStepPrecision((hi - lo) / step, step)) * step;
        }
    } else if (!Number.isNaN(hi) && snapped > hi) {
        snapped = Math.floor(roundToStepPrecision(hi / step, step)) * step;
    }
    return roundToStepPrecision(snapped, step);
}

/**
 * Add or subtract two decimals exactly by scaling them to integers first
 * (source `handleDecimalOperation`, `useNumberFieldState.ts` 378-400).
 */
export function handleDecimalOperation(operator: '+' | '-', value1: number, value2: number): number {
    let result = operator === '+' ? value1 + value2 : value1 - value2;
    if (value1 % 1 !== 0 || value2 % 1 !== 0) {
        const d1 = value1.toString().split('.');
        const d2 = value2.toString().split('.');
        const l1 = (d1[1]?.length) || 0;
        const l2 = (d2[1]?.length) || 0;
        const multiplier = 10 ** Math.max(l1, l2);
        const a = Math.round(value1 * multiplier);
        const b = Math.round(value2 * multiplier);
        result = operator === '+' ? a + b : a - b;
        result /= multiplier;
    }
    return result;
}

/** The step used for stepping: the configured step, or 1, or 0.01 for a percent style without a step (source 188-191). */
export function effectiveStep(step: number | undefined, style: string | undefined): number {
    if (step !== undefined && !Number.isNaN(step)) return step;
    return style === 'percent' ? 0.01 : 1;
}

/** Whether `value` is a usable number (not NaN and not missing). */
export function isNumber(value: number | null | undefined): value is number {
    return typeof value === 'number' && !Number.isNaN(value);
}

/**
 * The next value one step up or down from `parsed` (the parsed edit buffer),
 * following source `safeNextStep`, `useNumberFieldState.ts` 243-266. When
 * `parsed` is NaN the walk starts from `fallback` (the minimum for an increment,
 * the maximum for a decrement, zero when there is no bound).
 */
export function nextStep(
    operation: '+' | '-',
    parsed: number,
    fallback: number | undefined,
    min: number | undefined,
    max: number | undefined,
    step: number,
): number {
    if (Number.isNaN(parsed)) {
        const start = fallback === undefined || Number.isNaN(fallback) ? 0 : fallback;
        return snapValueToStep(start, min, max, step);
    }
    const snapped = snapValueToStep(parsed, min, max, step);
    if ((operation === '+' && snapped > parsed) || (operation === '-' && snapped < parsed)) return snapped;
    return snapValueToStep(handleDecimalOperation(operation, parsed, step), min, max, step);
}

/** Whether one more step up is possible (source `canIncrement`, 308-318). */
export function canStepUp(parsed: number, min: number | undefined, max: number | undefined, step: number): boolean {
    return (
        Number.isNaN(parsed) ||
        max === undefined ||
        Number.isNaN(max) ||
        snapValueToStep(parsed, min, max, step) > parsed ||
        handleDecimalOperation('+', parsed, step) <= max
    );
}

/** Whether one more step down is possible (source `canDecrement`, 320-330). */
export function canStepDown(parsed: number, min: number | undefined, max: number | undefined, step: number): boolean {
    return (
        Number.isNaN(parsed) ||
        min === undefined ||
        Number.isNaN(min) ||
        snapValueToStep(parsed, min, max, step) < parsed ||
        handleDecimalOperation('-', parsed, step) >= min
    );
}
