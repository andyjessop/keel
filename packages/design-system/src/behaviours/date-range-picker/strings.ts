/**
 * Date range picker strings. The range wording (startDate, endDate, selectedRangeDescription, calendar)
 * comes from the date picker's table, which holds the source's `intl/datepicker` for all 34 locales at the
 * pinned commit. The reversed-range message is the source's `rangeReversed` from
 * `packages/react-stately/intl/datepicker/*.json` at the same commit, ported verbatim here.
 *
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not use this file except in
 * compliance with the License. You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software distributed under the License is
 * distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR REPRESENTATIONS OF ANY KIND, either express or
 * implied. See the License for the specific language governing permissions and limitations under the License.
 *
 * Lookup: exact tag, then the first tag with the same language, then en-US.
 */
import { stringsFor, type DatePickerStrings } from '../date-picker/strings';

export type { DatePickerStrings };
export { stringsFor };

export const RANGE_REVERSED: Record<string, string> = {
    "ar-AE": "تاريخ البدء يجب أن يكون قبل تاريخ الانتهاء.",
    "bg-BG": "Началната дата трябва да е преди крайната.",
    "cs-CZ": "Datum zahájení musí předcházet datu ukončení.",
    "da-DK": "Startdatoen skal være før slutdatoen.",
    "de-DE": "Das Startdatum muss vor dem Enddatum liegen.",
    "el-GR": "Η ημερομηνία έναρξης πρέπει να είναι πριν από την ημερομηνία λήξης.",
    "en-US": "Start date must be before end date.",
    "es-ES": "La fecha de inicio debe ser anterior a la fecha de finalización.",
    "et-EE": "Alguskuupäev peab olema enne lõppkuupäeva.",
    "fi-FI": "Aloituspäivän on oltava ennen lopetuspäivää.",
    "fr-FR": "La date de début doit être antérieure à la date de fin.",
    "he-IL": "תאריך ההתחלה חייב להיות לפני תאריך הסיום.",
    "hr-HR": "Datum početka mora biti prije datuma završetka.",
    "hu-HU": "A kezdő dátumnak a befejező dátumnál korábbinak kell lennie.",
    "it-IT": "La data di inizio deve essere antecedente alla data di fine.",
    "ja-JP": "開始日は終了日より前にする必要があります。",
    "ko-KR": "시작일은 종료일 이전이어야 합니다.",
    "lt-LT": "Pradžios data turi būti ankstesnė nei pabaigos data.",
    "lv-LV": "Sākuma datumam ir jābūt pirms beigu datuma.",
    "nb-NO": "Startdatoen må være før sluttdatoen.",
    "nl-NL": "De startdatum moet voor de einddatum liggen.",
    "pl-PL": "Data rozpoczęcia musi być wcześniejsza niż data zakończenia.",
    "pt-BR": "A data inicial deve ser anterior à data final.",
    "pt-PT": "A data de início deve ser anterior à data de fim.",
    "ro-RO": "Data de început trebuie să fie anterioară datei de sfârșit.",
    "ru-RU": "Дата начала должна предшествовать дате окончания.",
    "sk-SK": "Dátum začiatku musí byť skorší ako dátum konca.",
    "sl-SI": "Začetni datum mora biti pred končnim datumom.",
    "sr-SP": "Datum početka mora biti pre datuma završetka.",
    "sv-SE": "Startdatumet måste vara före slutdatumet.",
    "tr-TR": "Başlangıç tarihi bitiş tarihinden önce olmalıdır.",
    "uk-UA": "Дата початку має передувати даті завершення.",
    "zh-CN": "开始日期必须早于结束日期。",
    "zh-TW": "開始日期必須在結束日期之前。",
};

const DEFAULT_LOCALE = 'en-US';

/** The reversed-range message for `locale`, by the same lookup as the other strings. */
export function rangeReversedFor(locale: string): string {
    const exact = RANGE_REVERSED[locale];
    if (exact) return exact;
    let language = locale.split('-')[0] ?? '';
    try {
        language = new Intl.Locale(locale).language;
    } catch {
        // An invalid tag falls through to the plain prefix.
    }
    for (const tag of Object.keys(RANGE_REVERSED)) {
        if (tag.split('-')[0] === language) return RANGE_REVERSED[tag] as string;
    }
    return RANGE_REVERSED[DEFAULT_LOCALE] as string;
}

/** The "Selected Range: {startDate} to {endDate}" sentence in the locale. */
export function selectedRangeSentence(locale: string, startDate: string, endDate: string): string {
    return stringsFor(locale).selectedRangeDescription.replace('{startDate}', startDate).replace('{endDate}', endDate);
}
