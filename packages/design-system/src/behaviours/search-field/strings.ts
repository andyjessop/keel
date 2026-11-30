/**
 * The SearchField messages for every locale supported by the pinned React Aria
 * release (Adobe react-spectrum commit aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2),
 * from packages/react-aria/intl/searchfield/*.json, plus the locale lookup the
 * search field uses for its clear button name.
 *
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not
 * use this file except in compliance with the License. You may obtain a copy of
 * the License at http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS, WITHOUT
 * WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the
 * License for the specific language governing permissions and limitations.
 *
 * Do not edit the table by hand: it is data, ported unchanged.
 */

const SEARCH_FIELD_STRINGS: Readonly<Record<string, string>> = {
    "ar-AE": "مسح البحث",
    "bg-BG": "Изчистване на търсене",
    "cs-CZ": "Vymazat hledání",
    "da-DK": "Ryd søgning",
    "de-DE": "Suche zurücksetzen",
    "el-GR": "Απαλοιφή αναζήτησης",
    "en-US": "Clear search",
    "es-ES": "Borrar búsqueda",
    "et-EE": "Tühjenda otsing",
    "fi-FI": "Tyhjennä haku",
    "fr-FR": "Effacer la recherche",
    "he-IL": "נקה חיפוש",
    "hr-HR": "Obriši pretragu",
    "hu-HU": "Keresés törlése",
    "it-IT": "Cancella ricerca",
    "ja-JP": "検索をクリア",
    "ko-KR": "검색 지우기",
    "lt-LT": "Išvalyti iešką",
    "lv-LV": "Notīrīt meklēšanu",
    "nb-NO": "Tøm søk",
    "nl-NL": "Zoekactie wissen",
    "pl-PL": "Wyczyść zawartość wyszukiwania",
    "pt-BR": "Limpar pesquisa",
    "pt-PT": "Limpar pesquisa",
    "ro-RO": "Ştergeţi căutarea",
    "ru-RU": "Очистить поиск",
    "sk-SK": "Vymazať vyhľadávanie",
    "sl-SI": "Počisti iskanje",
    "sr-SP": "Obriši pretragu",
    "sv-SE": "Rensa sökning",
    "tr-TR": "Aramayı temizle",
    "uk-UA": "Очистити пошук",
    "zh-CN": "清除搜索",
    "zh-TW": "清除搜尋條件",
};

const FALLBACK = "en-US";

/** The clear button name for `locale`: exact tag, else the same language, else Chinese by script or region, else English. */
export function clearSearchLabel(locale: string): string {
    const table = SEARCH_FIELD_STRINGS;
    const tag = locale.replace(/_/g, "-");
    const exact = table[tag];
    if (exact !== undefined) return exact;
    const [language = "", ...rest] = tag.split("-");
    const lower = language.toLowerCase();
    if (lower === "zh") {
        const upper = rest.map((part) => part.toUpperCase());
        const traditional = upper.includes("HANT") || upper.includes("TW") || upper.includes("HK") || upper.includes("MO");
        return (traditional ? table["zh-TW"] : table["zh-CN"]) as string;
    }
    for (const key of Object.keys(table)) if (key.split("-")[0]?.toLowerCase() === lower) return table[key] as string;
    return table[FALLBACK] as string;
}
