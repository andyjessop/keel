/**
 * Toast strings for every locale in the pinned React Aria release (Adobe
 * react-spectrum commit aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2), from
 * packages/react-aria/intl/toast/*.json: the region's count-dependent label
 * ("notifications") and the close button's name ("close").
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
 * Messages use ICU plural syntax for `{count, plural, ...}`; `formatToastMessage`
 * below resolves it with Intl.PluralRules. The table is data, ported unchanged.
 */
export interface ToastStringTable {
    readonly close: string;
    readonly notifications: string;
}

export const TOAST_STRINGS: Readonly<Record<string, ToastStringTable>> = {
    "ar-AE": {
        close: "إغلاق",
        notifications: "{count, plural, one {# إشعار} other {# إشعارات}}.",
    },
    "bg-BG": {
        close: "Затвори",
        notifications: "{count, plural, one {# известие} other {# известия}}.",
    },
    "cs-CZ": {
        close: "Zavřít",
        notifications: "{count, plural, one {# oznámení} other {# oznámení}}.",
    },
    "da-DK": {
        close: "Luk",
        notifications: "{count, plural, one {# besked} other {# beskeder}}.",
    },
    "de-DE": {
        close: "Schließen",
        notifications: "{count, plural, one {# Benachrichtigung} other {# Benachrichtigungen}}.",
    },
    "el-GR": {
        close: "Κλείσιμο",
        notifications: "{count, plural, one {# ειδοποίηση} other {# ειδοποιήσεις}}.",
    },
    "en-US": {
        close: "Close",
        notifications: "{count, plural, one {# notification} other {# notifications}}.",
    },
    "es-ES": {
        close: "Cerrar",
        notifications: "{count, plural, one {# notificación} other {# notificaciones}}.",
    },
    "et-EE": {
        close: "Sule",
        notifications: "{count, plural, one {# teatis} other {# teatist}}.",
    },
    "fi-FI": {
        close: "Sulje",
        notifications: "{count, plural, one {# ilmoitus} other {# ilmoitusta}}.",
    },
    "fr-FR": {
        close: "Fermer",
        notifications: "{count, plural, one {# notification} other {# notifications}}.",
    },
    "he-IL": {
        close: "סגור",
        notifications: "{count, plural, one {# התראה} other {# התראות}}.",
    },
    "hr-HR": {
        close: "Zatvori",
        notifications: "{count, plural, one {# obavijest} other {# obavijesti}}.",
    },
    "hu-HU": {
        close: "Bezárás",
        notifications: "{count, plural, one {# értesítés} other {# értesítés}}.",
    },
    "it-IT": {
        close: "Chiudi",
        notifications: "{count, plural, one {# notifica} other {# notifiche}}.",
    },
    "ja-JP": {
        close: "閉じる",
        notifications: "{count, plural, one {# 個の通知} other {# 個の通知}}。",
    },
    "ko-KR": {
        close: "닫기",
        notifications: "{count, plural, one {#개 알림} other {#개 알림}}.",
    },
    "lt-LT": {
        close: "Uždaryti",
        notifications: "{count, plural, one {# pranešimas} other {# pranešimai}}.",
    },
    "lv-LV": {
        close: "Aizvērt",
        notifications: "{count, plural, one {# paziņojums} other {# paziņojumi}}.",
    },
    "nb-NO": {
        close: "Lukk",
        notifications: "{count, plural, one {# varsling} other {# varsler}}.",
    },
    "nl-NL": {
        close: "Sluiten",
        notifications: "{count, plural, one {# melding} other {# meldingen}}.",
    },
    "pl-PL": {
        close: "Zamknij",
        notifications: "{count, plural, one {# powiadomienie} few {# powiadomienia} many {# powiadomień} other {# powiadomienia}}.",
    },
    "pt-BR": {
        close: "Fechar",
        notifications: "{count, plural, one {# notificação} other {# notificações}}.",
    },
    "pt-PT": {
        close: "Fechar",
        notifications: "{count, plural, one {# notificação} other {# notificações}}.",
    },
    "ro-RO": {
        close: "Închideţi",
        notifications: "{count, plural, one {# notificare} other {# notificări}}.",
    },
    "ru-RU": {
        close: "Закрыть",
        notifications: "{count, plural, one {# уведомление} other {# уведомления}}.",
    },
    "sk-SK": {
        close: "Zatvoriť",
        notifications: "{count, plural, one {# oznámenie} few {# oznámenia} other {# oznámení}}.",
    },
    "sl-SI": {
        close: "Zapri",
        notifications: "{count, plural, one {# obvestilo} two {# obvestili} few {# obvestila} other {# obvestil}}.",
    },
    "sr-SP": {
        close: "Zatvori",
        notifications: "{count, plural, one {# obaveštenje} other {# obaveštenja}}.",
    },
    "sv-SE": {
        close: "Stäng",
        notifications: "{count, plural, one {# meddelande} other {# meddelanden}}.",
    },
    "tr-TR": {
        close: "Kapat",
        notifications: "{count, plural, one {# bildirim} other {# bildirim}}.",
    },
    "uk-UA": {
        close: "Закрити",
        notifications: "{count, plural, one {# сповіщення} other {# сповіщення}}.",
    },
    "zh-CN": {
        close: "关闭",
        notifications: "{count, plural, one {# 个通知} other {# 个通知}}。",
    },
    "zh-TW": {
        close: "關閉",
        notifications: "{count, plural, one {# 個通知} other {# 個通知}}。",
    },
};

const ENGLISH = TOAST_STRINGS['en-US'] as ToastStringTable;

/** The strings for `locale`: an exact tag, then a same-language tag, then English. */
export function toastStringsFor(locale: string): ToastStringTable {
    const exact = TOAST_STRINGS[locale];
    if (exact) return exact;
    const language = locale.split('-')[0]?.toLowerCase();
    const key = Object.keys(TOAST_STRINGS).find((tag) => tag.split('-')[0]?.toLowerCase() === language);
    return key ? (TOAST_STRINGS[key] as ToastStringTable) : ENGLISH;
}

const PLURAL = /\{count, plural, ((?:\s*[a-z]+\s*\{[^{}]*\})+)\s*\}/;

/**
 * Resolve `{count, plural, one {…} other {…}}` for `locale` and replace `#` with
 * the locale-formatted count. Templates without a plural block are returned as is.
 */
export function formatToastMessage(template: string, count: number, locale: string): string {
    const match = PLURAL.exec(template);
    if (!match) return template;
    const forms = new Map<string, string>();
    for (const [, category, text] of (match[1] ?? '').matchAll(/([a-z]+)\s*\{([^{}]*)\}/g)) {
        if (category && text !== undefined) forms.set(category, text);
    }
    const category = new Intl.PluralRules(locale).select(count);
    const chosen = forms.get(category) ?? forms.get('other') ?? '';
    const number = new Intl.NumberFormat(locale).format(count);
    return (template.slice(0, match.index) + chosen + template.slice(match.index + match[0].length)).replaceAll('#', number);
}

