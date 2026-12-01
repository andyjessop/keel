/**
 * Default English strings of `@react-aria/datepicker` (intl/datepicker/en-US.json at aadf9e27).
 * Other locales are not ported yet; every locale uses these strings (recorded in the contract).
 */
export const DATE_PICKER_STRINGS = {
    calendar: 'Calendar',
    selectedDateDescription: 'Selected Date: {date}',
} as const;

export type DatePickerStringKey = keyof typeof DATE_PICKER_STRINGS;

export function stringFor(key: DatePickerStringKey): string {
    return DATE_PICKER_STRINGS[key];
}

/** The `Selected Date: {date}` sentence. `date` is the formatted date the picker builds from the value. */
export function selectedDateSentence(date: string): string {
    return DATE_PICKER_STRINGS.selectedDateDescription.replace('{date}', date);
}
