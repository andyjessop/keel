/**
 * Default accessible name of the breadcrumbs navigation landmark, for every locale in the pinned React Aria
 * release (Adobe react-spectrum commit aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2,
 * packages/react-aria/intl/breadcrumbs/*.json). The table is data, copied unchanged from those files.
 *
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not use this file except in
 * compliance with the License. You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software distributed under the License is
 * distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 */
export const BREADCRUMBS_LABELS: Readonly<Record<string, string>> = {
    "ar-AE": "عناصر الواجهة",
    "bg-BG": "Трохи хляб",
    "cs-CZ": "Popis cesty",
    "da-DK": "Brødkrummer",
    "de-DE": "Breadcrumbs",
    "el-GR": "Πλοηγήσεις breadcrumb",
    "en-US": "Breadcrumbs",
    "es-ES": "Migas de pan",
    "et-EE": "Lingiread",
    "fi-FI": "Navigointilinkit",
    "fr-FR": "Chemin de navigation",
    "he-IL": "שבילי ניווט",
    "hr-HR": "Navigacijski putovi",
    "hu-HU": "Morzsamenü",
    "it-IT": "Breadcrumb",
    "ja-JP": "パンくずリスト",
    "ko-KR": "탐색 표시",
    "lt-LT": "Naršymo kelias",
    "lv-LV": "Atpakaļceļi",
    "nb-NO": "Navigasjonsstier",
    "nl-NL": "Broodkruimels",
    "pl-PL": "Struktura nawigacyjna",
    "pt-BR": "Caminho detalhado",
    "pt-PT": "Categorias",
    "ro-RO": "Miez de pâine",
    "ru-RU": "Навигация",
    "sk-SK": "Navigačné prvky Breadcrumbs",
    "sl-SI": "Drobtine",
    "sr-SP": "Putanje navigacije",
    "sv-SE": "Sökvägar",
    "tr-TR": "İçerik haritaları",
    "uk-UA": "Навігаційна стежка",
    "zh-CN": "导航栏",
    "zh-TW": "導覽列",
};

function own(locale: string): string | undefined {
    return Object.prototype.hasOwnProperty.call(BREADCRUMBS_LABELS, locale) ? BREADCRUMBS_LABELS[locale] : undefined;
}

/** The language and script of a BCP 47 tag, read the way the source reads them (Intl.Locale). */
function tagParts(locale: string): { language: string; script: string | undefined } {
    try {
        const parsed = new Intl.Locale(locale) as Intl.Locale & { script?: string };
        return { language: parsed.language, script: parsed.script };
    } catch {
        return { language: (locale.split('-')[0] ?? '').toLowerCase(), script: undefined };
    }
}

/**
 * The label for `locale`, found in the order of the source's `LocalizedStringDictionary` (@internationalized/string):
 * an exact tag; then language and script; then the language alone; then the first entry whose tag starts with that
 * language; then en-US. Keel takes the locale from the nearest `lang` attribute (K19), not from React Aria's provider.
 */
export function breadcrumbsLabelFor(locale: string): string {
    const exact = own(locale);
    if (exact !== undefined) return exact;
    const { language, script } = tagParts(locale);
    const scripted = script ? own(`${language}-${script}`) : undefined;
    if (scripted !== undefined) return scripted;
    const bare = own(language);
    if (bare !== undefined) return bare;
    const prefixed = Object.keys(BREADCRUMBS_LABELS).find((tag) => tag.startsWith(`${language}-`));
    if (prefixed !== undefined) return BREADCRUMBS_LABELS[prefixed] as string;
    return BREADCRUMBS_LABELS['en-US'] as string;
}
