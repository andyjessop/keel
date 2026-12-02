/**
 * Localised strings for NumberField: the stepper names, the role description and
 * the word announced for an empty field. Ported from React Aria at aadf9e2:
 * packages/react-aria/intl/numberfield/*.json and packages/react-aria/intl/spinbutton/*.json,
 * Copyright 2020 Adobe, licensed under the Apache License, Version 2.0
 * (http://www.apache.org/licenses/LICENSE-2.0). Keys are the source file names.
 */
export interface NumberFieldStrings {
    readonly increase: string;
    readonly decrease: string;
    readonly numberField: string;
    readonly empty: string;
}

const STRINGS: Record<string, NumberFieldStrings> = {
    'ar-AE': { increase: "زيادة {fieldLabel}", decrease: "خفض {fieldLabel}", numberField: "حقل رقمي", empty: "فارغ" },
    'bg-BG': { increase: "Усилване {fieldLabel}", decrease: "Намаляване {fieldLabel}", numberField: "Номер на полето", empty: "Изпразни" },
    'cs-CZ': { increase: "Zvýšit {fieldLabel}", decrease: "Snížit {fieldLabel}", numberField: "Číselné pole", empty: "Prázdné" },
    'da-DK': { increase: "Øg {fieldLabel}", decrease: "Reducer {fieldLabel}", numberField: "Talfelt", empty: "Tom" },
    'de-DE': { increase: "{fieldLabel} erhöhen", decrease: "{fieldLabel} verringern", numberField: "Nummernfeld", empty: "Leer" },
    'el-GR': { increase: "Αύξηση {fieldLabel}", decrease: "Μείωση {fieldLabel}", numberField: "Πεδίο αριθμού", empty: "Άδειο" },
    'en-US': { increase: "Increase {fieldLabel}", decrease: "Decrease {fieldLabel}", numberField: "Number field", empty: "Empty" },
    'es-ES': { increase: "Aumentar {fieldLabel}", decrease: "Reducir {fieldLabel}", numberField: "Campo de número", empty: "Vacío" },
    'et-EE': { increase: "Suurenda {fieldLabel}", decrease: "Vähenda {fieldLabel}", numberField: "Numbri väli", empty: "Tühjenda" },
    'fi-FI': { increase: "Lisää {fieldLabel}", decrease: "Vähennä {fieldLabel}", numberField: "Numerokenttä", empty: "Tyhjä" },
    'fr-FR': { increase: "Augmenter {fieldLabel}", decrease: "Diminuer {fieldLabel}", numberField: "Champ de nombre", empty: "Vide" },
    'he-IL': { increase: "הגדל {fieldLabel}", decrease: "הקטן {fieldLabel}", numberField: "שדה מספר", empty: "ריק" },
    'hr-HR': { increase: "Povećaj {fieldLabel}", decrease: "Smanji {fieldLabel}", numberField: "Polje broja", empty: "Prazno" },
    'hu-HU': { increase: "{fieldLabel} növelése", decrease: "{fieldLabel} csökkentése", numberField: "Számmező", empty: "Üres" },
    'it-IT': { increase: "Aumenta {fieldLabel}", decrease: "Riduci {fieldLabel}", numberField: "Campo numero", empty: "Vuoto" },
    'ja-JP': { increase: "{fieldLabel}を拡大", decrease: "{fieldLabel}を縮小", numberField: "数値フィールド", empty: "空" },
    'ko-KR': { increase: "{fieldLabel} 증가", decrease: "{fieldLabel} 감소", numberField: "번호 필드", empty: "비어 있음" },
    'lt-LT': { increase: "Padidinti {fieldLabel}", decrease: "Sumažinti {fieldLabel}", numberField: "Numerio laukas", empty: "Tuščias" },
    'lv-LV': { increase: "Palielināšana {fieldLabel}", decrease: "Samazināšana {fieldLabel}", numberField: "Skaitļu lauks", empty: "Tukšs" },
    'nb-NO': { increase: "Øk {fieldLabel}", decrease: "Reduser {fieldLabel}", numberField: "Tallfelt", empty: "Tom" },
    'nl-NL': { increase: "{fieldLabel} verhogen", decrease: "{fieldLabel} verlagen", numberField: "Getalveld", empty: "Leeg" },
    'pl-PL': { increase: "Zwiększ {fieldLabel}", decrease: "Zmniejsz {fieldLabel}", numberField: "Pole numeru", empty: "Pusty" },
    'pt-BR': { increase: "Aumentar {fieldLabel}", decrease: "Diminuir {fieldLabel}", numberField: "Campo de número", empty: "Vazio" },
    'pt-PT': { increase: "Aumentar {fieldLabel}", decrease: "Diminuir {fieldLabel}", numberField: "Campo numérico", empty: "Vazio" },
    'ro-RO': { increase: "Creștere {fieldLabel}", decrease: "Scădere {fieldLabel}", numberField: "Câmp numeric", empty: "Gol" },
    'ru-RU': { increase: "Увеличение {fieldLabel}", decrease: "Уменьшение {fieldLabel}", numberField: "Числовое поле", empty: "Не заполнено" },
    'sk-SK': { increase: "Zvýšiť {fieldLabel}", decrease: "Znížiť {fieldLabel}", numberField: "Číselné pole", empty: "Prázdne" },
    'sl-SI': { increase: "Povečajte {fieldLabel}", decrease: "Upadati {fieldLabel}", numberField: "Številčno polje", empty: "Prazen" },
    'sr-SP': { increase: "Povećaj {fieldLabel}", decrease: "Smanji {fieldLabel}", numberField: "Polje broja", empty: "Prazno" },
    'sv-SE': { increase: "Öka {fieldLabel}", decrease: "Minska {fieldLabel}", numberField: "Nummerfält", empty: "Tomt" },
    'tr-TR': { increase: "{fieldLabel} arttır", decrease: "{fieldLabel} azalt", numberField: "Sayı alanı", empty: "Boş" },
    'uk-UA': { increase: "Збільшити {fieldLabel}", decrease: "Зменшити {fieldLabel}", numberField: "Поле номера", empty: "Пусто" },
    'zh-CN': { increase: "提高 {fieldLabel}", decrease: "降低 {fieldLabel}", numberField: "数字字段", empty: "空" },
    'zh-TW': { increase: "放大 {fieldLabel}", decrease: "縮小 {fieldLabel}", numberField: "數字欄位", empty: "空白" },
};

const FALLBACK = 'en-US';

/** The strings for a locale: exact tag, then the same language, then en-US. */
export function numberFieldStrings(locale: string): NumberFieldStrings {
    if (STRINGS[locale]) return STRINGS[locale];
    const language = locale.split('-')[0];
    const sameLanguage = Object.keys(STRINGS).find((tag) => tag.split('-')[0] === language);
    return STRINGS[sameLanguage ?? FALLBACK];
}

/** Fill a template such as "Increase {fieldLabel}" (the source's message formatting). */
export function fillLabel(template: string, fieldLabel: string): string {
    return template.replace('{fieldLabel}', fieldLabel).trim();
}
