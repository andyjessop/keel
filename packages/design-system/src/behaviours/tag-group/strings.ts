/**
 * Tag strings for every locale supported by the pinned React Aria release
 * (Adobe react-spectrum commit aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2),
 * from packages/react-aria/intl/tag/*.json: the remove button label and the
 * keyboard hint for removable tags (useTag, useTagGroup).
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
export type TagStringKey = "removeButtonLabel" | "removeDescription";
export type TagStringTable = Readonly<Record<TagStringKey, string>>;

export const TAG_STRINGS: Readonly<Record<string, TagStringTable>> = {
    "ar-AE": {
        removeButtonLabel: "إزالة",
        removeDescription: "اضغط على مفتاح DELETE لإزالة علامة.",
    },
    "bg-BG": {
        removeButtonLabel: "Премахване",
        removeDescription: "Натиснете Delete, за да премахнете маркера.",
    },
    "cs-CZ": {
        removeButtonLabel: "Odebrat",
        removeDescription: "Stisknutím klávesy Delete odeberete značku.",
    },
    "da-DK": {
        removeButtonLabel: "Fjern",
        removeDescription: "Tryk på Slet for at fjerne tag.",
    },
    "de-DE": {
        removeButtonLabel: "Entfernen",
        removeDescription: "Auf „Löschen“ drücken, um das Tag zu entfernen.",
    },
    "el-GR": {
        removeButtonLabel: "Κατάργηση",
        removeDescription: "Πατήστε Διαγραφή για να καταργήσετε την ετικέτα.",
    },
    "en-US": {
        removeButtonLabel: "Remove",
        removeDescription: "Press Delete to remove tag.",
    },
    "es-ES": {
        removeButtonLabel: "Quitar",
        removeDescription: "Pulse Eliminar para quitar la etiqueta.",
    },
    "et-EE": {
        removeButtonLabel: "Eemalda",
        removeDescription: "Sildi eemaldamiseks vajutage kustutusklahvi Delete.",
    },
    "fi-FI": {
        removeButtonLabel: "Poista",
        removeDescription: "Poista tunniste painamalla Poista-painiketta.",
    },
    "fr-FR": {
        removeButtonLabel: "Supprimer",
        removeDescription: "Appuyez sur Supprimer pour supprimer l’étiquette.",
    },
    "he-IL": {
        removeButtonLabel: "הסר",
        removeDescription: "לחץ על מחק כדי להסיר תג.",
    },
    "hr-HR": {
        removeButtonLabel: "Ukloni",
        removeDescription: "Pritisnite Delete za uklanjanje oznake.",
    },
    "hu-HU": {
        removeButtonLabel: "Eltávolítás",
        removeDescription: "Nyomja meg a Delete billentyűt a címke eltávolításához.",
    },
    "it-IT": {
        removeButtonLabel: "Rimuovi",
        removeDescription: "Premi Elimina per rimuovere il tag.",
    },
    "ja-JP": {
        removeButtonLabel: "削除",
        removeDescription: "タグを削除するには、Delete キーを押します。",
    },
    "ko-KR": {
        removeButtonLabel: "제거",
        removeDescription: "태그를 제거하려면 Delete 키를 누르십시오.",
    },
    "lt-LT": {
        removeButtonLabel: "Pašalinti",
        removeDescription: "Norėdami pašalinti žymą, paspauskite „Delete“ klavišą.",
    },
    "lv-LV": {
        removeButtonLabel: "Noņemt",
        removeDescription: "Nospiediet Delete [Dzēst], lai noņemtu tagu.",
    },
    "nb-NO": {
        removeButtonLabel: "Fjern",
        removeDescription: "Trykk på Slett for å fjerne taggen.",
    },
    "nl-NL": {
        removeButtonLabel: "Verwijderen",
        removeDescription: "Druk op Verwijderen om de tag te verwijderen.",
    },
    "pl-PL": {
        removeButtonLabel: "Usuń",
        removeDescription: "Naciśnij Usuń, aby usunąć znacznik.",
    },
    "pt-BR": {
        removeButtonLabel: "Remover",
        removeDescription: "Pressione Delete para remover a tag.",
    },
    "pt-PT": {
        removeButtonLabel: "Eliminar",
        removeDescription: "Prima Delete para eliminar a tag.",
    },
    "ro-RO": {
        removeButtonLabel: "Îndepărtaţi",
        removeDescription: "Apăsați pe Delete (Ștergere) pentru a elimina eticheta.",
    },
    "ru-RU": {
        removeButtonLabel: "Удалить",
        removeDescription: "Нажмите DELETE, чтобы удалить тег.",
    },
    "sk-SK": {
        removeButtonLabel: "Odstrániť",
        removeDescription: "Ak chcete odstrániť značku, stlačte kláves Delete.",
    },
    "sl-SI": {
        removeButtonLabel: "Odstrani",
        removeDescription: "Pritisnite Delete, da odstranite oznako.",
    },
    "sr-SP": {
        removeButtonLabel: "Ukloni",
        removeDescription: "Pritisnite Obriši da biste uklonili oznaku.",
    },
    "sv-SE": {
        removeButtonLabel: "Ta bort",
        removeDescription: "Tryck på Radera för att ta bort taggen.",
    },
    "tr-TR": {
        removeButtonLabel: "Kaldır",
        removeDescription: "Etiketi kaldırmak için Sil tuşuna basın.",
    },
    "uk-UA": {
        removeButtonLabel: "Вилучити",
        removeDescription: "Натисніть Delete, щоб вилучити тег.",
    },
    "zh-CN": {
        removeButtonLabel: "删除",
        removeDescription: "按下“删除”以删除标记。",
    },
    "zh-TW": {
        removeButtonLabel: "移除",
        removeDescription: "按 Delete 鍵以移除標記。",
    },
};

const ENGLISH = TAG_STRINGS["en-US"] as TagStringTable;

/** The string table for `locale`: exact match, then same language, then English (the lookup used by grid strings). */
export function tagStringsFor(locale: string): TagStringTable {
    const parts = locale.replace("_", "-").split("-");
    const language = (parts[0] ?? "en").toLowerCase();
    const rest = parts.slice(1).map((part) => part.toUpperCase());
    const exact = TAG_STRINGS[`${language}-${rest.find((part) => part.length === 2) ?? ""}`];
    if (exact) return exact;
    if (language === "zh") {
        const traditional = rest.includes("HANT") || rest.some((part) => ["TW", "HK", "MO"].includes(part));
        return TAG_STRINGS[traditional ? "zh-TW" : "zh-CN"] as TagStringTable;
    }
    const alias = language === "no" || language === "nn" ? "nb" : language;
    const key = Object.keys(TAG_STRINGS).find((tag) => tag.toLowerCase().startsWith(`${alias}-`));
    return (key ? TAG_STRINGS[key] : ENGLISH) as TagStringTable;
}
