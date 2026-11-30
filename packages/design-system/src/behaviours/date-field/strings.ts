/**
 * Localised strings for the date field: segment names, the value descriptions,
 * the built-in validation messages and the year, month and day placeholders.
 *
 * Source: https://github.com/adobe/react-spectrum at commit
 * aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2, files
 * packages/react-aria/intl/datepicker/<locale>.json (segment names and the
 * value descriptions), packages/react-stately/intl/datepicker/<locale>.json
 * (validation messages) and packages/react-stately/src/datepicker/placeholders.ts
 * (year, month and day placeholders).
 *
 * Copyright 2020 Adobe. All rights reserved.
 * This file is licensed to you under the Apache License, Version 2.0 (the
 * "License"); you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Changes from the source: plain objects looked up by tag (then language, then
 * English) instead of @internationalized/string, which is not a dependency of
 * this package. Only the keys this family uses are kept.
 */

export type DateStringKey =
    | 'era'
    | 'year'
    | 'month'
    | 'day'
    | 'hour'
    | 'minute'
    | 'second'
    | 'dayPeriod'
    | 'timeZoneName'
    | 'selectedDateDescription'
    | 'selectedTimeDescription'
    | 'rangeUnderflow'
    | 'rangeOverflow'
    | 'unavailableDate';

export type DatePlaceholderField = 'year' | 'month' | 'day';

const STRINGS: Readonly<Record<string, Readonly<Record<DateStringKey, string>>>> = {
    "ar-AE": {
        "era": "العصر",
        "year": "السنة",
        "month": "الشهر",
        "day": "يوم",
        "hour": "الساعات",
        "minute": "الدقائق",
        "second": "الثواني",
        "dayPeriod": "ص/م",
        "timeZoneName": "التوقيت",
        "selectedDateDescription": "تاريخ محدد: {date}",
        "selectedTimeDescription": "الوقت المحدد: {time}",
        "rangeUnderflow": "يجب أن تكون القيمة {minValue} أو بعد ذلك.",
        "rangeOverflow": "يجب أن تكون القيمة {maxValue} أو قبل ذلك.",
        "unavailableDate": "البيانات المحددة غير متاحة."
    },
    "bg-BG": {
        "era": "ера",
        "year": "година",
        "month": "месец",
        "day": "ден",
        "hour": "час",
        "minute": "минута",
        "second": "секунда",
        "dayPeriod": "пр.об./сл.об.",
        "timeZoneName": "часова зона",
        "selectedDateDescription": "Избрана дата: {date}",
        "selectedTimeDescription": "Избрано време: {time}",
        "rangeUnderflow": "Стойността трябва да е {minValue} или по-късно.",
        "rangeOverflow": "Стойността трябва да е {maxValue} или по-ранна.",
        "unavailableDate": "Избраната дата не е налична."
    },
    "cs-CZ": {
        "era": "letopočet",
        "year": "rok",
        "month": "měsíc",
        "day": "den",
        "hour": "hodina",
        "minute": "minuta",
        "second": "sekunda",
        "dayPeriod": "část dne",
        "timeZoneName": "časové pásmo",
        "selectedDateDescription": "Vybrané datum: {date}",
        "selectedTimeDescription": "Vybraný čas: {time}",
        "rangeUnderflow": "Hodnota musí být {minValue} nebo pozdější.",
        "rangeOverflow": "Hodnota musí být {maxValue} nebo dřívější.",
        "unavailableDate": "Vybrané datum není k dispozici."
    },
    "da-DK": {
        "era": "æra",
        "year": "år",
        "month": "måned",
        "day": "dag",
        "hour": "time",
        "minute": "minut",
        "second": "sekund",
        "dayPeriod": "AM/PM",
        "timeZoneName": "tidszone",
        "selectedDateDescription": "Valgt dato: {date}",
        "selectedTimeDescription": "Valgt tidspunkt: {time}",
        "rangeUnderflow": "Værdien skal være {minValue} eller nyere.",
        "rangeOverflow": "Værdien skal være {maxValue} eller tidligere.",
        "unavailableDate": "Den valgte dato er ikke tilgængelig."
    },
    "de-DE": {
        "era": "Epoche",
        "year": "Jahr",
        "month": "Monat",
        "day": "Tag",
        "hour": "Stunde",
        "minute": "Minute",
        "second": "Sekunde",
        "dayPeriod": "Tageshälfte",
        "timeZoneName": "Zeitzone",
        "selectedDateDescription": "Ausgewähltes Datum: {date}",
        "selectedTimeDescription": "Ausgewählte Zeit: {time}",
        "rangeUnderflow": "Der Wert muss {minValue} oder später sein.",
        "rangeOverflow": "Der Wert muss {maxValue} oder früher sein.",
        "unavailableDate": "Das ausgewählte Datum ist nicht verfügbar."
    },
    "el-GR": {
        "era": "περίοδος",
        "year": "έτος",
        "month": "μήνας",
        "day": "ημέρα",
        "hour": "ώρα",
        "minute": "λεπτό",
        "second": "δευτερόλεπτο",
        "dayPeriod": "π.μ./μ.μ.",
        "timeZoneName": "ζώνη ώρας",
        "selectedDateDescription": "Επιλεγμένη ημερομηνία: {date}",
        "selectedTimeDescription": "Επιλεγμένη ώρα: {time}",
        "rangeUnderflow": "Η τιμή πρέπει να είναι {minValue} ή μεταγενέστερη.",
        "rangeOverflow": "Η τιμή πρέπει να είναι {maxValue} ή παλαιότερη.",
        "unavailableDate": "Η επιλεγμένη ημερομηνία δεν είναι διαθέσιμη."
    },
    "en-US": {
        "era": "era",
        "year": "year",
        "month": "month",
        "day": "day",
        "hour": "hour",
        "minute": "minute",
        "second": "second",
        "dayPeriod": "AM/PM",
        "timeZoneName": "time zone",
        "selectedDateDescription": "Selected Date: {date}",
        "selectedTimeDescription": "Selected Time: {time}",
        "rangeUnderflow": "Value must be {minValue} or later.",
        "rangeOverflow": "Value must be {maxValue} or earlier.",
        "unavailableDate": "Selected date unavailable."
    },
    "es-ES": {
        "era": "era",
        "year": "año",
        "month": "mes",
        "day": "día",
        "hour": "hora",
        "minute": "minuto",
        "second": "segundo",
        "dayPeriod": "a. m./p. m.",
        "timeZoneName": "zona horaria",
        "selectedDateDescription": "Fecha seleccionada: {date}",
        "selectedTimeDescription": "Hora seleccionada: {time}",
        "rangeUnderflow": "El valor debe ser {minValue} o posterior.",
        "rangeOverflow": "El valor debe ser {maxValue} o anterior.",
        "unavailableDate": "Fecha seleccionada no disponible."
    },
    "et-EE": {
        "era": "ajastu",
        "year": "aasta",
        "month": "kuu",
        "day": "päev",
        "hour": "tund",
        "minute": "minut",
        "second": "sekund",
        "dayPeriod": "enne/pärast lõunat",
        "timeZoneName": "ajavöönd",
        "selectedDateDescription": "Valitud kuupäev: {date}",
        "selectedTimeDescription": "Valitud aeg: {time}",
        "rangeUnderflow": "Väärtus peab olema {minValue} või hilisem.",
        "rangeOverflow": "Väärtus peab olema {maxValue} või varasem.",
        "unavailableDate": "Valitud kuupäev pole saadaval."
    },
    "fi-FI": {
        "era": "aikakausi",
        "year": "vuosi",
        "month": "kuukausi",
        "day": "päivä",
        "hour": "tunti",
        "minute": "minuutti",
        "second": "sekunti",
        "dayPeriod": "vuorokaudenaika",
        "timeZoneName": "aikavyöhyke",
        "selectedDateDescription": "Valittu päivämäärä: {date}",
        "selectedTimeDescription": "Valittu aika: {time}",
        "rangeUnderflow": "Arvon on oltava {minValue} tai sitä myöhäisempi.",
        "rangeOverflow": "Arvon on oltava {maxValue} tai sitä aikaisempi.",
        "unavailableDate": "Valittu päivämäärä ei ole käytettävissä."
    },
    "fr-FR": {
        "era": "ère",
        "year": "année",
        "month": "mois",
        "day": "jour",
        "hour": "heure",
        "minute": "minute",
        "second": "seconde",
        "dayPeriod": "cadran",
        "timeZoneName": "fuseau horaire",
        "selectedDateDescription": "Date sélectionnée : {date}",
        "selectedTimeDescription": "Heure choisie : {time}",
        "rangeUnderflow": "La valeur doit être {minValue} ou ultérieure.",
        "rangeOverflow": "La valeur doit être {maxValue} ou antérieure.",
        "unavailableDate": "La date sélectionnée n’est pas disponible."
    },
    "he-IL": {
        "era": "תקופה",
        "year": "שנה",
        "month": "חודש",
        "day": "יום",
        "hour": "שעה",
        "minute": "דקה",
        "second": "שנייה",
        "dayPeriod": "לפנה״צ/אחה״צ",
        "timeZoneName": "אזור זמן",
        "selectedDateDescription": "תאריך נבחר: {date}",
        "selectedTimeDescription": "זמן נבחר: {time}",
        "rangeUnderflow": "הערך חייב להיות {minValue} או מאוחר יותר.",
        "rangeOverflow": "הערך חייב להיות {maxValue} או מוקדם יותר.",
        "unavailableDate": "התאריך הנבחר אינו זמין."
    },
    "hr-HR": {
        "era": "era",
        "year": "godina",
        "month": "mjesec",
        "day": "dan",
        "hour": "sat",
        "minute": "minuta",
        "second": "sekunda",
        "dayPeriod": "AM/PM",
        "timeZoneName": "vremenska zona",
        "selectedDateDescription": "Odabrani datum: {date}",
        "selectedTimeDescription": "Odabrano vrijeme: {time}",
        "rangeUnderflow": "Vrijednost mora biti {minValue} ili kasnije.",
        "rangeOverflow": "Vrijednost mora biti {maxValue} ili ranije.",
        "unavailableDate": "Odabrani datum nije dostupan."
    },
    "hu-HU": {
        "era": "éra",
        "year": "év",
        "month": "hónap",
        "day": "nap",
        "hour": "óra",
        "minute": "perc",
        "second": "másodperc",
        "dayPeriod": "napszak",
        "timeZoneName": "időzóna",
        "selectedDateDescription": "Kijelölt dátum: {date}",
        "selectedTimeDescription": "Kijelölt idő: {time}",
        "rangeUnderflow": "Az értéknek {minValue} vagy későbbinek kell lennie.",
        "rangeOverflow": "Az értéknek {maxValue} vagy korábbinak kell lennie.",
        "unavailableDate": "A kiválasztott dátum nem érhető el."
    },
    "it-IT": {
        "era": "era",
        "year": "anno",
        "month": "mese",
        "day": "giorno",
        "hour": "ora",
        "minute": "minuto",
        "second": "secondo",
        "dayPeriod": "AM/PM",
        "timeZoneName": "fuso orario",
        "selectedDateDescription": "Data selezionata: {date}",
        "selectedTimeDescription": "Ora selezionata: {time}",
        "rangeUnderflow": "Il valore deve essere {minValue} o successivo.",
        "rangeOverflow": "Il valore deve essere {maxValue} o precedente.",
        "unavailableDate": "Data selezionata non disponibile."
    },
    "ja-JP": {
        "era": "時代",
        "year": "年",
        "month": "月",
        "day": "日",
        "hour": "時",
        "minute": "分",
        "second": "秒",
        "dayPeriod": "午前/午後",
        "timeZoneName": "タイムゾーン",
        "selectedDateDescription": "選択した日付 : {date}",
        "selectedTimeDescription": "選択した時間 : {time}",
        "rangeUnderflow": "値は {minValue} 以上にする必要があります。",
        "rangeOverflow": "値は {maxValue} 以下にする必要があります。",
        "unavailableDate": "選択した日付は使用できません。"
    },
    "ko-KR": {
        "era": "연호",
        "year": "년",
        "month": "월",
        "day": "일",
        "hour": "시",
        "minute": "분",
        "second": "초",
        "dayPeriod": "오전/오후",
        "timeZoneName": "시간대",
        "selectedDateDescription": "선택 일자: {date}",
        "selectedTimeDescription": "선택 시간: {time}",
        "rangeUnderflow": "값은 {minValue} 이후여야 합니다.",
        "rangeOverflow": "값은 {maxValue} 이전이어야 합니다.",
        "unavailableDate": "선택한 날짜를 사용할 수 없습니다."
    },
    "lt-LT": {
        "era": "era",
        "year": "metai",
        "month": "mėnuo",
        "day": "diena",
        "hour": "valanda",
        "minute": "minutė",
        "second": "sekundė",
        "dayPeriod": "iki pietų / po pietų",
        "timeZoneName": "laiko juosta",
        "selectedDateDescription": "Pasirinkta data: {date}",
        "selectedTimeDescription": "Pasirinktas laikas: {time}",
        "rangeUnderflow": "Reikšmė turi būti {minValue} arba naujesnė.",
        "rangeOverflow": "Reikšmė turi būti {maxValue} arba ankstesnė.",
        "unavailableDate": "Pasirinkta data nepasiekiama."
    },
    "lv-LV": {
        "era": "ēra",
        "year": "gads",
        "month": "mēnesis",
        "day": "diena",
        "hour": "stundas",
        "minute": "minūtes",
        "second": "sekundes",
        "dayPeriod": "priekšpusdienā/pēcpusdienā",
        "timeZoneName": "laika josla",
        "selectedDateDescription": "Atlasītais datums: {date}",
        "selectedTimeDescription": "Atlasītais laiks: {time}",
        "rangeUnderflow": "Vērtībai ir jābūt {minValue} vai vēlākai.",
        "rangeOverflow": "Vērtībai ir jābūt {maxValue} vai agrākai.",
        "unavailableDate": "Atlasītais datums nav pieejams."
    },
    "nb-NO": {
        "era": "tidsalder",
        "year": "år",
        "month": "måned",
        "day": "dag",
        "hour": "time",
        "minute": "minutt",
        "second": "sekund",
        "dayPeriod": "a.m./p.m.",
        "timeZoneName": "tidssone",
        "selectedDateDescription": "Valgt dato: {date}",
        "selectedTimeDescription": "Valgt tid: {time}",
        "rangeUnderflow": "Verdien må være {minValue} eller senere.",
        "rangeOverflow": "Verdien må være {maxValue} eller tidligere.",
        "unavailableDate": "Valgt dato utilgjengelig."
    },
    "nl-NL": {
        "era": "tijdperk",
        "year": "jaar",
        "month": "maand",
        "day": "dag",
        "hour": "uur",
        "minute": "minuut",
        "second": "seconde",
        "dayPeriod": "a.m./p.m.",
        "timeZoneName": "tijdzone",
        "selectedDateDescription": "Geselecteerde datum: {date}",
        "selectedTimeDescription": "Geselecteerde tijd: {time}",
        "rangeUnderflow": "Waarde moet {minValue} of later zijn.",
        "rangeOverflow": "Waarde moet {maxValue} of eerder zijn.",
        "unavailableDate": "Geselecteerde datum niet beschikbaar."
    },
    "pl-PL": {
        "era": "era",
        "year": "rok",
        "month": "miesiąc",
        "day": "dzień",
        "hour": "godzina",
        "minute": "minuta",
        "second": "sekunda",
        "dayPeriod": "rano / po południu / wieczorem",
        "timeZoneName": "strefa czasowa",
        "selectedDateDescription": "Wybrana data: {date}",
        "selectedTimeDescription": "Wybrany czas: {time}",
        "rangeUnderflow": "Wartość musi mieć wartość {minValue} lub późniejszą.",
        "rangeOverflow": "Wartość musi mieć wartość {maxValue} lub wcześniejszą.",
        "unavailableDate": "Wybrana data jest niedostępna."
    },
    "pt-BR": {
        "era": "era",
        "year": "ano",
        "month": "mês",
        "day": "dia",
        "hour": "hora",
        "minute": "minuto",
        "second": "segundo",
        "dayPeriod": "AM/PM",
        "timeZoneName": "fuso horário",
        "selectedDateDescription": "Data selecionada: {date}",
        "selectedTimeDescription": "Hora selecionada: {time}",
        "rangeUnderflow": "O valor deve ser {minValue} ou posterior.",
        "rangeOverflow": "O valor deve ser {maxValue} ou anterior.",
        "unavailableDate": "Data selecionada indisponível."
    },
    "pt-PT": {
        "era": "era",
        "year": "ano",
        "month": "mês",
        "day": "dia",
        "hour": "hora",
        "minute": "minuto",
        "second": "segundo",
        "dayPeriod": "am/pm",
        "timeZoneName": "fuso horário",
        "selectedDateDescription": "Data selecionada: {date}",
        "selectedTimeDescription": "Hora selecionada: {time}",
        "rangeUnderflow": "O valor tem de ser {minValue} ou posterior.",
        "rangeOverflow": "O valor tem de ser {maxValue} ou anterior.",
        "unavailableDate": "Data selecionada indisponível."
    },
    "ro-RO": {
        "era": "eră",
        "year": "an",
        "month": "lună",
        "day": "zi",
        "hour": "oră",
        "minute": "minut",
        "second": "secundă",
        "dayPeriod": "a.m/p.m.",
        "timeZoneName": "fus orar",
        "selectedDateDescription": "Dată selectată: {date}",
        "selectedTimeDescription": "Ora selectată: {time}",
        "rangeUnderflow": "Valoarea trebuie să fie {minValue} sau ulterioară.",
        "rangeOverflow": "Valoarea trebuie să fie {maxValue} sau anterioară.",
        "unavailableDate": "Data selectată nu este disponibilă."
    },
    "ru-RU": {
        "era": "эра",
        "year": "год",
        "month": "месяц",
        "day": "день",
        "hour": "час",
        "minute": "минута",
        "second": "секунда",
        "dayPeriod": "AM/PM",
        "timeZoneName": "часовой пояс",
        "selectedDateDescription": "Выбранная дата: {date}",
        "selectedTimeDescription": "Выбранное время: {time}",
        "rangeUnderflow": "Значение должно быть не раньше {minValue}.",
        "rangeOverflow": "Значение должно быть не позже {maxValue}.",
        "unavailableDate": "Выбранная дата недоступна."
    },
    "sk-SK": {
        "era": "letopočet",
        "year": "rok",
        "month": "mesiac",
        "day": "deň",
        "hour": "hodina",
        "minute": "minúta",
        "second": "sekunda",
        "dayPeriod": "AM/PM",
        "timeZoneName": "časové pásmo",
        "selectedDateDescription": "Vybratý dátum: {date}",
        "selectedTimeDescription": "Vybratý čas: {time}",
        "rangeUnderflow": "Hodnota musí byť {minValue} alebo neskoršia.",
        "rangeOverflow": "Hodnota musí byť {maxValue} alebo skoršia.",
        "unavailableDate": "Vybratý dátum je nedostupný."
    },
    "sl-SI": {
        "era": "doba",
        "year": "leto",
        "month": "mesec",
        "day": "dan",
        "hour": "ura",
        "minute": "minuta",
        "second": "sekunda",
        "dayPeriod": "dop/pop",
        "timeZoneName": "časovni pas",
        "selectedDateDescription": "Izbrani datum: {date}",
        "selectedTimeDescription": "Izbrani čas: {time}",
        "rangeUnderflow": "Vrednost mora biti {minValue} ali novejša.",
        "rangeOverflow": "Vrednost mora biti {maxValue} ali starejša.",
        "unavailableDate": "Izbrani datum ni na voljo."
    },
    "sr-SP": {
        "era": "ера",
        "year": "година",
        "month": "месец",
        "day": "дан",
        "hour": "сат",
        "minute": "минут",
        "second": "секунд",
        "dayPeriod": "пре подне/по подне",
        "timeZoneName": "временска зона",
        "selectedDateDescription": "Izabrani datum: {date}",
        "selectedTimeDescription": "Izabrano vreme: {time}",
        "rangeUnderflow": "Vrednost mora da bude {minValue} ili novija.",
        "rangeOverflow": "Vrednost mora da bude {maxValue} ili starija.",
        "unavailableDate": "Izabrani datum nije dostupan."
    },
    "sv-SE": {
        "era": "era",
        "year": "år",
        "month": "månad",
        "day": "dag",
        "hour": "timme",
        "minute": "minut",
        "second": "sekund",
        "dayPeriod": "fm/em",
        "timeZoneName": "tidszon",
        "selectedDateDescription": "Valt datum: {date}",
        "selectedTimeDescription": "Vald tid: {time}",
        "rangeUnderflow": "Värdet måste vara {minValue} eller senare.",
        "rangeOverflow": "Värdet måste vara {maxValue} eller tidigare.",
        "unavailableDate": "Det valda datumet är inte tillgängligt."
    },
    "tr-TR": {
        "era": "çağ",
        "year": "yıl",
        "month": "ay",
        "day": "gün",
        "hour": "saat",
        "minute": "dakika",
        "second": "saniye",
        "dayPeriod": "ÖÖ/ÖS",
        "timeZoneName": "saat dilimi",
        "selectedDateDescription": "Seçilen Tarih: {date}",
        "selectedTimeDescription": "Seçilen Zaman: {time}",
        "rangeUnderflow": "Değer, {minValue} veya sonrası olmalıdır.",
        "rangeOverflow": "Değer, {maxValue} veya öncesi olmalıdır.",
        "unavailableDate": "Seçilen tarih kullanılamıyor."
    },
    "uk-UA": {
        "era": "ера",
        "year": "рік",
        "month": "місяць",
        "day": "день",
        "hour": "година",
        "minute": "хвилина",
        "second": "секунда",
        "dayPeriod": "дп/пп",
        "timeZoneName": "часовий пояс",
        "selectedDateDescription": "Вибрана дата: {date}",
        "selectedTimeDescription": "Вибраний час: {time}",
        "rangeUnderflow": "Значення має бути не раніше {minValue}.",
        "rangeOverflow": "Значення має бути не пізніше {maxValue}.",
        "unavailableDate": "Вибрана дата недоступна."
    },
    "zh-CN": {
        "era": "纪元",
        "year": "年",
        "month": "月",
        "day": "日",
        "hour": "小时",
        "minute": "分钟",
        "second": "秒",
        "dayPeriod": "上午/下午",
        "timeZoneName": "时区",
        "selectedDateDescription": "选定的日期：{date}",
        "selectedTimeDescription": "选定的时间：{time}",
        "rangeUnderflow": "值必须是 {minValue} 或更晚日期。",
        "rangeOverflow": "值必须是 {maxValue} 或更早日期。",
        "unavailableDate": "所选日期不可用。"
    },
    "zh-TW": {
        "era": "纪元",
        "year": "年",
        "month": "月",
        "day": "日",
        "hour": "小时",
        "minute": "分钟",
        "second": "秒",
        "dayPeriod": "上午/下午",
        "timeZoneName": "时区",
        "selectedDateDescription": "選定的日期：{date}",
        "selectedTimeDescription": "選定的時間：{time}",
        "rangeUnderflow": "值必須是 {minValue} 或更晚。",
        "rangeOverflow": "值必須是 {maxValue} 或更早。",
        "unavailableDate": "所選日期無法使用。"
    }
};

const PLACEHOLDERS: Readonly<Record<string, Readonly<Record<DatePlaceholderField, string>>>> = {
    "ach": {
        "year": "mwaka",
        "month": "dwe",
        "day": "nino"
    },
    "af": {
        "year": "jjjj",
        "month": "mm",
        "day": "dd"
    },
    "am": {
        "year": "ዓዓዓዓ",
        "month": "ሚሜ",
        "day": "ቀቀ"
    },
    "an": {
        "year": "aaaa",
        "month": "mm",
        "day": "dd"
    },
    "ar": {
        "year": "سنة",
        "month": "شهر",
        "day": "يوم"
    },
    "ast": {
        "year": "aaaa",
        "month": "mm",
        "day": "dd"
    },
    "az": {
        "year": "iiii",
        "month": "aa",
        "day": "gg"
    },
    "be": {
        "year": "гггг",
        "month": "мм",
        "day": "дд"
    },
    "bg": {
        "year": "гггг",
        "month": "мм",
        "day": "дд"
    },
    "bn": {
        "year": "yyyy",
        "month": "মিমি",
        "day": "dd"
    },
    "br": {
        "year": "bbbb",
        "month": "mm",
        "day": "dd"
    },
    "bs": {
        "year": "gggg",
        "month": "mm",
        "day": "dd"
    },
    "ca": {
        "year": "aaaa",
        "month": "mm",
        "day": "dd"
    },
    "cak": {
        "year": "jjjj",
        "month": "ii",
        "day": "q'q'"
    },
    "ckb": {
        "year": "ساڵ",
        "month": "مانگ",
        "day": "ڕۆژ"
    },
    "cs": {
        "year": "rrrr",
        "month": "mm",
        "day": "dd"
    },
    "cy": {
        "year": "bbbb",
        "month": "mm",
        "day": "dd"
    },
    "da": {
        "year": "åååå",
        "month": "mm",
        "day": "dd"
    },
    "de": {
        "year": "jjjj",
        "month": "mm",
        "day": "tt"
    },
    "dsb": {
        "year": "llll",
        "month": "mm",
        "day": "źź"
    },
    "el": {
        "year": "εεεε",
        "month": "μμ",
        "day": "ηη"
    },
    "en": {
        "year": "yyyy",
        "month": "mm",
        "day": "dd"
    },
    "eo": {
        "year": "jjjj",
        "month": "mm",
        "day": "tt"
    },
    "es": {
        "year": "aaaa",
        "month": "mm",
        "day": "dd"
    },
    "et": {
        "year": "aaaa",
        "month": "kk",
        "day": "pp"
    },
    "eu": {
        "year": "uuuu",
        "month": "hh",
        "day": "ee"
    },
    "fa": {
        "year": "سال",
        "month": "ماه",
        "day": "روز"
    },
    "ff": {
        "year": "hhhh",
        "month": "ll",
        "day": "ññ"
    },
    "fi": {
        "year": "vvvv",
        "month": "kk",
        "day": "pp"
    },
    "fr": {
        "year": "aaaa",
        "month": "mm",
        "day": "jj"
    },
    "fy": {
        "year": "jjjj",
        "month": "mm",
        "day": "dd"
    },
    "ga": {
        "year": "bbbb",
        "month": "mm",
        "day": "ll"
    },
    "gd": {
        "year": "bbbb",
        "month": "mm",
        "day": "ll"
    },
    "gl": {
        "year": "aaaa",
        "month": "mm",
        "day": "dd"
    },
    "he": {
        "year": "שנה",
        "month": "חודש",
        "day": "יום"
    },
    "hr": {
        "year": "gggg",
        "month": "mm",
        "day": "dd"
    },
    "hsb": {
        "year": "llll",
        "month": "mm",
        "day": "dd"
    },
    "hu": {
        "year": "éééé",
        "month": "hh",
        "day": "nn"
    },
    "ia": {
        "year": "aaaa",
        "month": "mm",
        "day": "dd"
    },
    "id": {
        "year": "tttt",
        "month": "bb",
        "day": "hh"
    },
    "is": {
        "year": "áááá",
        "month": "mm",
        "day": "dd"
    },
    "it": {
        "year": "aaaa",
        "month": "mm",
        "day": "gg"
    },
    "ja": {
        "year": "年",
        "month": "月",
        "day": "日"
    },
    "ka": {
        "year": "წწწწ",
        "month": "თთ",
        "day": "რრ"
    },
    "kk": {
        "year": "жжжж",
        "month": "аа",
        "day": "кк"
    },
    "kn": {
        "year": "ವವವವ",
        "month": "ಮಿಮೀ",
        "day": "ದಿದಿ"
    },
    "ko": {
        "year": "연도",
        "month": "월",
        "day": "일"
    },
    "lb": {
        "year": "jjjj",
        "month": "mm",
        "day": "dd"
    },
    "lo": {
        "year": "ປປປປ",
        "month": "ດດ",
        "day": "ວວ"
    },
    "lt": {
        "year": "mmmm",
        "month": "mm",
        "day": "dd"
    },
    "lv": {
        "year": "gggg",
        "month": "mm",
        "day": "dd"
    },
    "meh": {
        "year": "aaaa",
        "month": "mm",
        "day": "dd"
    },
    "ml": {
        "year": "വർഷം",
        "month": "മാസം",
        "day": "തീയതി"
    },
    "ms": {
        "year": "tttt",
        "month": "mm",
        "day": "hh"
    },
    "nb": {
        "year": "åååå",
        "month": "mm",
        "day": "dd"
    },
    "nl": {
        "year": "jjjj",
        "month": "mm",
        "day": "dd"
    },
    "nn": {
        "year": "åååå",
        "month": "mm",
        "day": "dd"
    },
    "no": {
        "year": "åååå",
        "month": "mm",
        "day": "dd"
    },
    "oc": {
        "year": "aaaa",
        "month": "mm",
        "day": "jj"
    },
    "pl": {
        "year": "rrrr",
        "month": "mm",
        "day": "dd"
    },
    "pt": {
        "year": "aaaa",
        "month": "mm",
        "day": "dd"
    },
    "rm": {
        "year": "oooo",
        "month": "mm",
        "day": "dd"
    },
    "ro": {
        "year": "aaaa",
        "month": "ll",
        "day": "zz"
    },
    "ru": {
        "year": "гггг",
        "month": "мм",
        "day": "дд"
    },
    "sc": {
        "year": "aaaa",
        "month": "mm",
        "day": "dd"
    },
    "scn": {
        "year": "aaaa",
        "month": "mm",
        "day": "jj"
    },
    "sk": {
        "year": "rrrr",
        "month": "mm",
        "day": "dd"
    },
    "sl": {
        "year": "llll",
        "month": "mm",
        "day": "dd"
    },
    "sr": {
        "year": "гггг",
        "month": "мм",
        "day": "дд"
    },
    "sv": {
        "year": "åååå",
        "month": "mm",
        "day": "dd"
    },
    "szl": {
        "year": "rrrr",
        "month": "mm",
        "day": "dd"
    },
    "tg": {
        "year": "сссс",
        "month": "мм",
        "day": "рр"
    },
    "th": {
        "year": "ปปปป",
        "month": "ดด",
        "day": "วว"
    },
    "tr": {
        "year": "yyyy",
        "month": "aa",
        "day": "gg"
    },
    "uk": {
        "year": "рррр",
        "month": "мм",
        "day": "дд"
    }
};

function lookup<T>(table: Readonly<Record<string, T>>, locale: string): T {
    if (table[locale]) return table[locale];
    const parts = locale.split('-');
    for (let end = parts.length - 1; end >= 1; end--) {
        const candidate = parts.slice(0, end).join('-');
        if (table[candidate]) return table[candidate];
    }
    const language = parts[0] ?? '';
    if (table[language]) return table[language];
    return (table.en ?? table['en-US']) as T;
}

/** The localised string for `key` in `locale`, falling back to English. */
export function dateString(locale: string, key: DateStringKey): string {
    return (lookup(STRINGS, locale) as Record<DateStringKey, string>)[key] ?? (STRINGS['en-US'] as Record<DateStringKey, string>)[key];
}

/** The year, month or day placeholder for `locale`, falling back to English. */
export function datePlaceholder(locale: string, field: DatePlaceholderField): string {
    return (lookup(PLACEHOLDERS, locale) as Record<DatePlaceholderField, string>)[field] ?? (PLACEHOLDERS['en-US'] as Record<DatePlaceholderField, string>)[field];
}
