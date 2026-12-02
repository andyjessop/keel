/**
 * The default Select placeholder for every locale supported by the pinned
 * React Aria release (Adobe react-spectrum commit
 * aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2), from the `selectPlaceholder`
 * message in packages/react-aria-components/intl/*.json.
 *
 * Copyright 2022 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not
 * use this file except in compliance with the License. You may obtain a copy of
 * the License at http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS, WITHOUT
 * WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the
 * License for the specific language governing permissions and limitations.
 *
 * Do not edit by hand: the table is data, ported unchanged.
 */
export const PLACEHOLDERS: Readonly<Record<string, string>> = {
    "ar-AE": "حدد عنصرًا",
    "bg-BG": "Изберете предмет",
    "cs-CZ": "Vyberte položku",
    "da-DK": "Vælg et element",
    "de-DE": "Element wählen",
    "el-GR": "Επιλέξτε ένα αντικείμενο",
    "en-US": "Select an item",
    "es-ES": "Seleccionar un artículo",
    "et-EE": "Valige üksus",
    "fi-FI": "Valitse kohde",
    "fr-FR": "Sélectionner un élément",
    "he-IL": "בחר פריט",
    "hr-HR": "Odaberite stavku",
    "hu-HU": "Válasszon ki egy elemet",
    "it-IT": "Seleziona un elemento",
    "ja-JP": "項目を選択",
    "ko-KR": "항목 선택",
    "lt-LT": "Pasirinkite elementą",
    "lv-LV": "Izvēlēties vienumu",
    "nb-NO": "Velg et element",
    "nl-NL": "Selecteer een item",
    "pl-PL": "Wybierz element",
    "pt-BR": "Selecione um item",
    "pt-PT": "Selecione um item",
    "ro-RO": "Selectați un element",
    "ru-RU": "Выберите элемент",
    "sk-SK": "Vyberte položku",
    "sl-SI": "Izberite element",
    "sr-SP": "Izaberite stavku",
    "sv-SE": "Välj en artikel",
    "tr-TR": "Bir öğe seçin",
    "uk-UA": "Виберіть елемент",
    "zh-CN": "选择一个项目",
    "zh-TW": "選取項目",
};

const FALLBACK = 'en-US';

/**
 * The placeholder for `locale`: the exact tag, else the first table entry with
 * the same language (`de` finds `de-DE`), else English. Chinese resolves by
 * script or region (`zh-Hant`, `zh-HK` and `zh-MO` use the Traditional table).
 */
export function placeholderFor(locale: string): string {
    const table = PLACEHOLDERS;
    const tag = locale.replace(/_/g, '-');
    const exact = table[tag];
    if (exact !== undefined) return exact;
    const [language = '', ...rest] = tag.split('-');
    const lower = language.toLowerCase();
    if (lower === 'zh') {
        const upper = rest.map((part) => part.toUpperCase());
        const traditional = upper.includes('HANT') || upper.includes('TW') || upper.includes('HK') || upper.includes('MO');
        return (traditional ? table['zh-TW'] : table['zh-CN']) as string;
    }
    for (const key of Object.keys(table)) {
        if (key.split('-')[0]?.toLowerCase() === lower) return table[key] as string;
    }
    return table[FALLBACK] as string;
}
