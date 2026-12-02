/**
 * Grid strings for every locale supported by the pinned React Aria release
 * (Adobe react-spectrum commit aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2),
 * from packages/react-aria/intl/grid/*.json: the selection announcements and the
 * long-press hint used by grid lists (and later tables and trees).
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
 * Messages use ICU syntax for `{name}` and `{count, plural, one {...} other {...}}`
 * (format them with `formatMessage` from `dnd.ts`).
 * Do not edit the table by hand: it is data, ported unchanged.
 */
export type GridStringKey = "deselectedItem" | "select" | "selectedAll" | "selectedCount" | "selectedItem" | "longPressToSelect";
export type GridStringTable = Readonly<Record<GridStringKey, string>>;

export const GRID_STRINGS: Readonly<Record<string, GridStringTable>> = {
    "ar-AE": {
        deselectedItem: "{item} غير المحدد",
        select: "تحديد",
        selectedAll: "جميع العناصر المحددة.",
        selectedCount: "{count, plural, =0 {لم يتم تحديد عناصر} one {# عنصر محدد} other {# عنصر محدد}}.",
        selectedItem: "{item} المحدد",
        longPressToSelect: "اضغط مطولًا للدخول إلى وضع التحديد.",
    },
    "bg-BG": {
        deselectedItem: "{item} не е избран.",
        select: "Изберете",
        selectedAll: "Всички елементи са избрани.",
        selectedCount: "{count, plural, =0 {Няма избрани елементи} one {# избран елемент} other {# избрани елементи}}.",
        selectedItem: "{item} избран.",
        longPressToSelect: "Натиснете и задръжте за да влезете в избирателен режим.",
    },
    "cs-CZ": {
        deselectedItem: "Položka {item} není vybrána.",
        select: "Vybrat",
        selectedAll: "Vybrány všechny položky.",
        selectedCount: "{count, plural, =0 {Nevybrány žádné položky} one {Vybrána # položka} other {Vybráno # položek}}.",
        selectedItem: "Vybrána položka {item}.",
        longPressToSelect: "Dlouhým stisknutím přejdete do režimu výběru.",
    },
    "da-DK": {
        deselectedItem: "{item} ikke valgt.",
        select: "Vælg",
        selectedAll: "Alle elementer valgt.",
        selectedCount: "{count, plural, =0 {Ingen elementer valgt} one {# element valgt} other {# elementer valgt}}.",
        selectedItem: "{item} valgt.",
        longPressToSelect: "Lav et langt tryk for at aktivere valgtilstand.",
    },
    "de-DE": {
        deselectedItem: "{item} nicht ausgewählt.",
        select: "Auswählen",
        selectedAll: "Alle Elemente ausgewählt.",
        selectedCount: "{count, plural, =0 {Keine Elemente ausgewählt} one {# Element ausgewählt} other {# Elemente ausgewählt}}.",
        selectedItem: "{item} ausgewählt.",
        longPressToSelect: "Gedrückt halten, um Auswahlmodus zu öffnen.",
    },
    "el-GR": {
        deselectedItem: "Δεν επιλέχθηκε το στοιχείο {item}.",
        select: "Επιλογή",
        selectedAll: "Επιλέχθηκαν όλα τα στοιχεία.",
        selectedCount: "{count, plural, =0 {Δεν επιλέχθηκαν στοιχεία} one {Επιλέχθηκε # στοιχείο} other {Επιλέχθηκαν # στοιχεία}}.",
        selectedItem: "Επιλέχθηκε το στοιχείο {item}.",
        longPressToSelect: "Πατήστε παρατεταμένα για να μπείτε σε λειτουργία επιλογής.",
    },
    "en-US": {
        deselectedItem: "{item} not selected.",
        select: "Select",
        selectedAll: "All items selected.",
        selectedCount: "{count, plural, =0 {No items selected} one {# item selected} other {# items selected}}.",
        selectedItem: "{item} selected.",
        longPressToSelect: "Long press to enter selection mode.",
    },
    "es-ES": {
        deselectedItem: "{item} no seleccionado.",
        select: "Seleccionar",
        selectedAll: "Todos los elementos seleccionados.",
        selectedCount: "{count, plural, =0 {Ningún elemento seleccionado} one {# elemento seleccionado} other {# elementos seleccionados}}.",
        selectedItem: "{item} seleccionado.",
        longPressToSelect: "Mantenga pulsado para abrir el modo de selección.",
    },
    "et-EE": {
        deselectedItem: "{item} pole valitud.",
        select: "Vali",
        selectedAll: "Kõik üksused valitud.",
        selectedCount: "{count, plural, =0 {Üksusi pole valitud} one {# üksus valitud} other {# üksust valitud}}.",
        selectedItem: "{item} valitud.",
        longPressToSelect: "Valikurežiimi sisenemiseks vajutage pikalt.",
    },
    "fi-FI": {
        deselectedItem: "Kohdetta {item} ei valittu.",
        select: "Valitse",
        selectedAll: "Kaikki kohteet valittu.",
        selectedCount: "{count, plural, =0 {Ei yhtään kohdetta valittu} one {# kohde valittu} other {# kohdetta valittu}}.",
        selectedItem: "{item} valittu.",
        longPressToSelect: "Siirry valintatilaan painamalla pitkään.",
    },
    "fr-FR": {
        deselectedItem: "{item} non sélectionné.",
        select: "Sélectionner",
        selectedAll: "Tous les éléments sélectionnés.",
        selectedCount: "{count, plural, =0 {Aucun élément sélectionné} one {# élément sélectionné} other {# éléments sélectionnés}}.",
        selectedItem: "{item} sélectionné.",
        longPressToSelect: "Appuyez de manière prolongée pour passer en mode de sélection.",
    },
    "he-IL": {
        deselectedItem: "{item} לא נבחר.",
        select: "בחר",
        selectedAll: "כל הפריטים נבחרו.",
        selectedCount: "{count, plural, =0 {לא נבחרו פריטים} one {פריט # נבחר} other {# פריטים נבחרו}}.",
        selectedItem: "{item} נבחר.",
        longPressToSelect: "הקשה ארוכה לכניסה למצב בחירה.",
    },
    "hr-HR": {
        deselectedItem: "Stavka {item} nije odabrana.",
        select: "Odaberite",
        selectedAll: "Odabrane su sve stavke.",
        selectedCount: "{count, plural, =0 {Nije odabrana nijedna stavka} one {Odabrana je # stavka} other {Odabrano je # stavki}}.",
        selectedItem: "Stavka {item} je odabrana.",
        longPressToSelect: "Dugo pritisnite za ulazak u način odabira.",
    },
    "hu-HU": {
        deselectedItem: "{item} nincs kijelölve.",
        select: "Kijelölés",
        selectedAll: "Az összes elem kijelölve.",
        selectedCount: "{count, plural, =0 {Egy elem sincs kijelölve} one {# elem kijelölve} other {# elem kijelölve}}.",
        selectedItem: "{item} kijelölve.",
        longPressToSelect: "Nyomja hosszan a kijelöléshez.",
    },
    "it-IT": {
        deselectedItem: "{item} non selezionato.",
        select: "Seleziona",
        selectedAll: "Tutti gli elementi selezionati.",
        selectedCount: "{count, plural, =0 {Nessun elemento selezionato} one {# elemento selezionato} other {# elementi selezionati}}.",
        selectedItem: "{item} selezionato.",
        longPressToSelect: "Premi a lungo per passare alla modalità di selezione.",
    },
    "ja-JP": {
        deselectedItem: "{item} が選択されていません。",
        select: "選択",
        selectedAll: "すべての項目を選択しました。",
        selectedCount: "{count, plural, =0 {項目が選択されていません} one {# 項目を選択しました} other {# 項目を選択しました}}。",
        selectedItem: "{item} を選択しました。",
        longPressToSelect: "長押しして選択モードを開きます。",
    },
    "ko-KR": {
        deselectedItem: "{item}이(가) 선택되지 않았습니다.",
        select: "선택",
        selectedAll: "모든 항목이 선택되었습니다.",
        selectedCount: "{count, plural, =0 {선택된 항목이 없습니다} one {#개 항목이 선택되었습니다} other {#개 항목이 선택되었습니다}}.",
        selectedItem: "{item}이(가) 선택되었습니다.",
        longPressToSelect: "선택 모드로 들어가려면 길게 누르십시오.",
    },
    "lt-LT": {
        deselectedItem: "{item} nepasirinkta.",
        select: "Pasirinkti",
        selectedAll: "Pasirinkti visi elementai.",
        selectedCount: "{count, plural, =0 {Nepasirinktas nė vienas elementas} one {Pasirinktas # elementas} other {Pasirinkta elementų: #}}.",
        selectedItem: "Pasirinkta: {item}.",
        longPressToSelect: "Norėdami įjungti pasirinkimo režimą, paspauskite ir palaikykite.",
    },
    "lv-LV": {
        deselectedItem: "Vienums {item} nav atlasīts.",
        select: "Atlasīt",
        selectedAll: "Atlasīti visi vienumi.",
        selectedCount: "{count, plural, =0 {Nav atlasīts neviens vienums} one {Atlasīto vienumu skaits: #} other {Atlasīto vienumu skaits: #}}.",
        selectedItem: "Atlasīts vienums {item}.",
        longPressToSelect: "Ilgi turiet nospiestu. lai ieslēgtu atlases režīmu.",
    },
    "nb-NO": {
        deselectedItem: "{item} er ikke valgt.",
        select: "Velg",
        selectedAll: "Alle elementer er valgt.",
        selectedCount: "{count, plural, =0 {Ingen elementer er valgt} one {# element er valgt} other {# elementer er valgt}}.",
        selectedItem: "{item} er valgt.",
        longPressToSelect: "Bruk et langt trykk for å gå inn i valgmodus.",
    },
    "nl-NL": {
        deselectedItem: "{item} niet geselecteerd.",
        select: "Selecteren",
        selectedAll: "Alle items geselecteerd.",
        selectedCount: "{count, plural, =0 {Geen items geselecteerd} one {# item geselecteerd} other {# items geselecteerd}}.",
        selectedItem: "{item} geselecteerd.",
        longPressToSelect: "Druk lang om de selectiemodus te openen.",
    },
    "pl-PL": {
        deselectedItem: "Nie zaznaczono {item}.",
        select: "Zaznacz",
        selectedAll: "Wszystkie zaznaczone elementy.",
        selectedCount: "{count, plural, =0 {Nie zaznaczono żadnych elementów} one {# zaznaczony element} other {# zaznaczonych elementów}}.",
        selectedItem: "Zaznaczono {item}.",
        longPressToSelect: "Naciśnij i przytrzymaj, aby wejść do trybu wyboru.",
    },
    "pt-BR": {
        deselectedItem: "{item} não selecionado.",
        select: "Selecionar",
        selectedAll: "Todos os itens selecionados.",
        selectedCount: "{count, plural, =0 {Nenhum item selecionado} one {# item selecionado} other {# itens selecionados}}.",
        selectedItem: "{item} selecionado.",
        longPressToSelect: "Mantenha pressionado para entrar no modo de seleção.",
    },
    "pt-PT": {
        deselectedItem: "{item} não selecionado.",
        select: "Selecionar",
        selectedAll: "Todos os itens selecionados.",
        selectedCount: "{count, plural, =0 {Nenhum item selecionado} one {# item selecionado} other {# itens selecionados}}.",
        selectedItem: "{item} selecionado.",
        longPressToSelect: "Prima continuamente para entrar no modo de seleção.",
    },
    "ro-RO": {
        deselectedItem: "{item} neselectat.",
        select: "Selectare",
        selectedAll: "Toate elementele selectate.",
        selectedCount: "{count, plural, =0 {Niciun element selectat} one {# element selectat} other {# elemente selectate}}.",
        selectedItem: "{item} selectat.",
        longPressToSelect: "Apăsați lung pentru a intra în modul de selectare.",
    },
    "ru-RU": {
        deselectedItem: "{item} не выбрано.",
        select: "Выбрать",
        selectedAll: "Выбраны все элементы.",
        selectedCount: "{count, plural, =0 {Нет выбранных элементов} one {# элемент выбран} other {# элементов выбрано}}.",
        selectedItem: "{item} выбрано.",
        longPressToSelect: "Нажмите и удерживайте для входа в режим выбора.",
    },
    "sk-SK": {
        deselectedItem: "Nevybraté položky: {item}.",
        select: "Vybrať",
        selectedAll: "Všetky vybraté položky.",
        selectedCount: "{count, plural, =0 {Žiadne vybraté položky} one {# vybratá položka} other {Počet vybratých položiek:#}}.",
        selectedItem: "Vybraté položky: {item}.",
        longPressToSelect: "Dlhším stlačením prejdite do režimu výberu.",
    },
    "sl-SI": {
        deselectedItem: "Element {item} ni izbran.",
        select: "Izberite",
        selectedAll: "Vsi elementi so izbrani.",
        selectedCount: "{count, plural, =0 {Noben element ni izbran} one {# element je izbran} other {# elementov je izbranih}}.",
        selectedItem: "Element {item} je izbran.",
        longPressToSelect: "Za izbirni način pritisnite in dlje časa držite.",
    },
    "sr-SP": {
        deselectedItem: "{item} nije izabrano.",
        select: "Izaberite",
        selectedAll: "Izabrane su sve stavke.",
        selectedCount: "{count, plural, =0 {Nije izabrana nijedna stavka} one {Izabrana je # stavka} other {Izabrano je # stavki}}.",
        selectedItem: "{item} je izabrano.",
        longPressToSelect: "Dugo pritisnite za ulazak u režim biranja.",
    },
    "sv-SE": {
        deselectedItem: "{item} ej markerat.",
        select: "Markera",
        selectedAll: "Alla markerade objekt.",
        selectedCount: "{count, plural, =0 {Inga markerade objekt} one {# markerat objekt} other {# markerade objekt}}.",
        selectedItem: "{item} markerat.",
        longPressToSelect: "Tryck länge när du vill öppna väljarläge.",
    },
    "tr-TR": {
        deselectedItem: "{item} seçilmedi.",
        select: "Seç",
        selectedAll: "Tüm ögeler seçildi.",
        selectedCount: "{count, plural, =0 {Hiçbir öge seçilmedi} one {# öge seçildi} other {# öge seçildi}}.",
        selectedItem: "{item} seçildi.",
        longPressToSelect: "Seçim moduna girmek için uzun basın.",
    },
    "uk-UA": {
        deselectedItem: "{item} не вибрано.",
        select: "Вибрати",
        selectedAll: "Усі елементи вибрано.",
        selectedCount: "{count, plural, =0 {Жодних елементів не вибрано} one {# елемент вибрано} other {Вибрано елементів: #}}.",
        selectedItem: "{item} вибрано.",
        longPressToSelect: "Виконайте довге натиснення, щоб перейти в режим вибору.",
    },
    "zh-CN": {
        deselectedItem: "未选择 {item}。",
        select: "选择",
        selectedAll: "已选择所有项目。",
        selectedCount: "{count, plural, =0 {未选择项目} one {已选择 # 个项目} other {已选择 # 个项目}}。",
        selectedItem: "已选择 {item}。",
        longPressToSelect: "长按以进入选择模式。",
    },
    "zh-TW": {
        deselectedItem: "未選取「{item}」。",
        select: "選取",
        selectedAll: "已選取所有項目。",
        selectedCount: "{count, plural, =0 {未選取任何項目} one {已選取 # 個項目} other {已選取 # 個項目}}。",
        selectedItem: "已選取「{item}」。",
        longPressToSelect: "長按以進入選擇模式。",
    },
};

const ENGLISH = GRID_STRINGS['en-US'] as GridStringTable;

/** The string table for `locale`: exact match, then same language, then English (the lookup of `dndStringsFor`). */
export function gridStringsFor(locale: string): GridStringTable {
    const parts = locale.replace('_', '-').split('-');
    const language = (parts[0] ?? 'en').toLowerCase();
    const rest = parts.slice(1).map((part) => part.toUpperCase());
    const exact = GRID_STRINGS[`${language}-${rest.find((part) => part.length === 2) ?? ''}`];
    if (exact) return exact;
    if (language === 'zh') {
        const traditional = rest.includes('HANT') || rest.some((part) => ['TW', 'HK', 'MO'].includes(part));
        return GRID_STRINGS[traditional ? 'zh-TW' : 'zh-CN'] as GridStringTable;
    }
    const alias = language === 'no' || language === 'nn' ? 'nb' : language;
    const key = Object.keys(GRID_STRINGS).find((tag) => tag.toLowerCase().startsWith(`${alias}-`));
    return (key ? GRID_STRINGS[key] : ENGLISH) as GridStringTable;
}

/** Strings for `locale` with the host's overrides applied. */
export function gridMessagesFor(locale: string, overrides?: Partial<GridStringTable>): GridStringTable {
    return { ...gridStringsFor(locale), ...overrides };
}
