/**
 * Tree strings for every locale supported by the pinned React Aria release
 * (Adobe react-spectrum commit aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2),
 * from packages/react-aria/intl/tree/*.json: the accessible names of the
 * expand and collapse toggles (contract decision 31).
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
export interface TreeStrings {
    readonly expand: string;
    readonly collapse: string;
}

export const TREE_STRINGS: Readonly<Record<string, TreeStrings>> = {
    "ar-AE": {
        expand: "تمديد",
        collapse: "طي",
    },
    "bg-BG": {
        expand: "Разширяване",
        collapse: "Свиване",
    },
    "cs-CZ": {
        expand: "Roztáhnout",
        collapse: "Sbalit",
    },
    "da-DK": {
        expand: "Udvid",
        collapse: "Skjul",
    },
    "de-DE": {
        expand: "Erweitern",
        collapse: "Reduzieren",
    },
    "el-GR": {
        expand: "Ανάπτυξη",
        collapse: "Σύμπτυξη",
    },
    "en-US": {
        expand: "Expand",
        collapse: "Collapse",
    },
    "es-ES": {
        expand: "Expandir",
        collapse: "Contraer",
    },
    "et-EE": {
        expand: "Laienda",
        collapse: "Ahenda",
    },
    "fi-FI": {
        expand: "Laajenna",
        collapse: "Pienennä",
    },
    "fr-FR": {
        expand: "Développer",
        collapse: "Réduire",
    },
    "he-IL": {
        expand: "הרחב",
        collapse: "כווץ",
    },
    "hr-HR": {
        expand: "Proširi",
        collapse: "Sažmi",
    },
    "hu-HU": {
        expand: "Kibontás",
        collapse: "Összecsukás",
    },
    "it-IT": {
        expand: "Espandi",
        collapse: "Comprimi",
    },
    "ja-JP": {
        expand: "展開",
        collapse: "折りたたむ",
    },
    "ko-KR": {
        expand: "펼치기",
        collapse: "접기",
    },
    "lt-LT": {
        expand: "Išskleisti",
        collapse: "Sutraukti",
    },
    "lv-LV": {
        expand: "Izvērst",
        collapse: "Sakļaut",
    },
    "nb-NO": {
        expand: "Utvid",
        collapse: "Skjul",
    },
    "nl-NL": {
        expand: "Uitvouwen",
        collapse: "Samenvouwen",
    },
    "pl-PL": {
        expand: "Rozwiń",
        collapse: "Zwiń",
    },
    "pt-BR": {
        expand: "Expandir",
        collapse: "Recolher",
    },
    "pt-PT": {
        expand: "Expandir",
        collapse: "Colapsar",
    },
    "ro-RO": {
        expand: "Extindeți",
        collapse: "Restrângeți",
    },
    "ru-RU": {
        expand: "Развернуть",
        collapse: "Свернуть",
    },
    "sk-SK": {
        expand: "Rozbaliť",
        collapse: "Zbaliť",
    },
    "sl-SI": {
        expand: "Razširi",
        collapse: "Strni",
    },
    "sr-SP": {
        expand: "Proširi",
        collapse: " Skupi",
    },
    "sv-SE": {
        expand: "Expandera",
        collapse: "Dölj",
    },
    "tr-TR": {
        expand: "Genişlet",
        collapse: "Daralt",
    },
    "uk-UA": {
        expand: "Розгорнути",
        collapse: "Згорнути",
    },
    "zh-CN": {
        expand: "扩展",
        collapse: "折叠",
    },
    "zh-TW": {
        expand: "展開",
        collapse: "收合",
    },
};

const ENGLISH = TREE_STRINGS['en-US'] as TreeStrings;

/** The strings for `locale`, matched as grid strings are: exact tag, then language, then English. */
export function treeStringsFor(locale: string): TreeStrings {
    const parts = locale.replace('_', '-').split('-');
    const language = (parts[0] ?? 'en').toLowerCase();
    const rest = parts.slice(1).map((part) => part.toUpperCase());
    const exact = TREE_STRINGS[`${language}-${rest.find((part) => part.length === 2) ?? ''}`];
    if (exact) return exact;
    if (language === 'zh') {
        const traditional = rest.includes('HANT') || rest.some((part) => ['TW', 'HK', 'MO'].includes(part));
        return TREE_STRINGS[traditional ? 'zh-TW' : 'zh-CN'] as TreeStrings;
    }
    const alias = language === 'no' || language === 'nn' ? 'nb' : language;
    const key = Object.keys(TREE_STRINGS).find((tag) => tag.toLowerCase().startsWith(`${alias}-`));
    return (key ? TREE_STRINGS[key] : ENGLISH) as TreeStrings;
}
