/**
 * Accessible strings for the preview trigger, ported from React Aria's `intl/previewtrigger/*.json`
 * at commit aadf9e27 (Apache-2.0, Copyright Adobe). One key: `longPressMessage`, the description
 * a touch user hears on the trigger (source usePreviewTrigger.ts lines 194 to 210).
 */
export interface PreviewStrings {
    readonly longPressMessage: string;
}

export const PREVIEW_STRINGS: Readonly<Record<string, PreviewStrings>> = {
    'ar-AE': { longPressMessage: "اضغط مطولاً لفتح المعاينة" },
    'bg-BG': { longPressMessage: "Натиснете продължително, за да отворите предварителен преглед" },
    'cs-CZ': { longPressMessage: "Podržením tlačítka otevřete náhled" },
    'da-DK': { longPressMessage: "Tryk og hold nede for at åbne forhåndsvisningen" },
    'de-DE': { longPressMessage: "Zum Öffnen der Vorschau lange drücken" },
    'el-GR': { longPressMessage: "Πατήστε παρατεταμένα για να ανοίξετε την προεπισκόπηση" },
    'en-US': { longPressMessage: "Long press to open preview" },
    'es-ES': { longPressMessage: "Pulse para abrir la vista previa" },
    'et-EE': { longPressMessage: "Eelvaate avamiseks vajutage pikalt" },
    'fi-FI': { longPressMessage: "Avaa esikatselu painamalla pitkään" },
    'fr-FR': { longPressMessage: "Appuyer longuement pour ouvrir la prévisualisation" },
    'he-IL': { longPressMessage: "לחצו לחיצה ארוכה כדי לפתוח תצוגה מקדימה" },
    'hr-HR': { longPressMessage: "Potreban je duži pritisak za otvaranje pregleda" },
    'hu-HU': { longPressMessage: "Nyomja meg hosszan az előnézet megnyitásához" },
    'it-IT': { longPressMessage: "Tieni premuto per aprire l’anteprima" },
    'ja-JP': { longPressMessage: "長押ししてプレビューを開く" },
    'ko-KR': { longPressMessage: "길게 눌러 미리 보기 열기" },
    'lt-LT': { longPressMessage: "Ilgai paspauskite, kad atvertumėte peržiūrą" },
    'lv-LV': { longPressMessage: "Nospiediet un paturiet, lai skatītu priekšskatījumu" },
    'nb-NO': { longPressMessage: "Langt trykk for å åpne forhåndsvisningen" },
    'nl-NL': { longPressMessage: "Lang indrukken voor voorvertoning" },
    'pl-PL': { longPressMessage: "Naciśnij i przytrzymaj, aby otworzyć podgląd" },
    'pt-BR': { longPressMessage: "Pressione e segure para abrir a visualização" },
    'pt-PT': { longPressMessage: "Prima e mantenha premido para abrir a pré-visualização" },
    'ro-RO': { longPressMessage: "Apăsați lung pentru a deschide previzualizarea" },
    'ru-RU': { longPressMessage: "Нажмите и удерживайте, чтобы открыть предварительный просмотр" },
    'sk-SK': { longPressMessage: "Náhľad otvoríte dlhým stlačením" },
    'sl-SI': { longPressMessage: "Dolg pritisk za odpiranje predogleda" },
    'sr-SP': { longPressMessage: "Dugo pritisnite da biste otvorili pregled" },
    'sv-SE': { longPressMessage: "Håll nedtryckt för att öppna förhandsgranskningen" },
    'tr-TR': { longPressMessage: "Önizlemeyi açmak için uzun süre basılı tutun" },
    'uk-UA': { longPressMessage: "Натисніть і утримуйте, щоб відкрити попередній перегляд" },
    'zh-CN': { longPressMessage: "长按以打开预览" },
    'zh-TW': { longPressMessage: "長按以開啟預覽" },
};

const ENGLISH = PREVIEW_STRINGS['en-US'] as PreviewStrings;

/**
 * The string table for `locale`: exact match, then same language, then English. Follows
 * `dndStringsFor` in dnd.ts (lines 234 to 246), the Keel precedent for localised tables.
 */
export function previewStringsFor(locale: string): PreviewStrings {
    const parts = locale.replace('_', '-').split('-');
    const language = (parts[0] ?? 'en').toLowerCase();
    const rest = parts.slice(1).map((part) => part.toUpperCase());
    const exact = PREVIEW_STRINGS[`${language}-${rest.find((part) => part.length === 2) ?? ''}`];
    if (exact) return exact;
    const alias = language === 'no' || language === 'nn' ? 'nb' : language;
    const key = Object.keys(PREVIEW_STRINGS).find((tag) => tag.toLowerCase().startsWith(`${alias}-`));
    return key ? (PREVIEW_STRINGS[key] as PreviewStrings) : ENGLISH;
}
