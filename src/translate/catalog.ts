export type TranslateLang = {
  code: string;
  name: string;
};

export const TT_REMOTE = "https://dkaraush.github.io/tinytranslate/models/";

export const TT_LANGS: TranslateLang[] = [
  { code: "en", name: "English" },
  { code: "ru", name: "Русский (Russian)" },
  { code: "zh", name: "中文 (Chinese)" },
  { code: "uk", name: "Українська (Ukrainian)" },
  { code: "uz", name: "Oʼzbekcha (Uzbek)" },
  { code: "es", name: "Español (Spanish)" },
  { code: "ar", name: "العربية (Arabic)" },
  { code: "fa", name: "فارسی (Persian)" },
  { code: "tr", name: "Türkçe (Turkish)" },
  { code: "de", name: "Deutsch (German)" },
  { code: "fr", name: "Français (French)" },
  { code: "vi", name: "Tiếng Việt (Vietnamese)" },
  { code: "id", name: "Bahasa Indonesia" },
  { code: "ko", name: "한국어 (Korean)" },
  { code: "pt", name: "Português (Portuguese)" },
  { code: "it", name: "Italiano (Italian)" },
  { code: "pl", name: "Polski (Polish)" },
  { code: "he", name: "עברית (Hebrew)" },
  { code: "ja", name: "日本語 (Japanese)" },
  { code: "sr", name: "Српски (Serbian)" },
  { code: "my", name: "မြန်မာ (Burmese)" },
  { code: "ro", name: "Română (Romanian)" },
  { code: "nl", name: "Nederlands (Dutch)" },
  { code: "cs", name: "Čeština (Czech)" },
  { code: "th", name: "ไทย (Thai)" },
  { code: "el", name: "Ελληνικά (Greek)" },
  { code: "sk", name: "Slovenčina (Slovak)" },
  { code: "bg", name: "Български (Bulgarian)" },
  { code: "be", name: "Беларуская (Belarusian)" },
  { code: "hu", name: "Magyar (Hungarian)" },
  { code: "bn", name: "বাংলা (Bengali)" },
  { code: "km", name: "ខ្មែរ (Khmer)" },
  { code: "ms", name: "Bahasa Melayu (Malay)" },
  { code: "hi", name: "हिन्दी (Hindi)" },
  { code: "kk", name: "Қазақша (Kazakh)" },
  { code: "hr", name: "Hrvatski (Croatian)" },
  { code: "az", name: "Azərbaycan (Azerbaijani)" },
  { code: "tg", name: "Тоҷикӣ (Tajik)" },
  { code: "am", name: "አማርኛ (Amharic)" },
  { code: "no", name: "Norsk (Norwegian)" },
  { code: "sv", name: "Svenska (Swedish)" },
  { code: "fi", name: "Suomi (Finnish)" },
  { code: "da", name: "Dansk (Danish)" },
  { code: "ky", name: "Кыргызча (Kyrgyz)" },
  { code: "hy", name: "Հայերեն (Armenian)" },
  { code: "ca", name: "Català (Catalan)" },
  { code: "bs", name: "Bosanski (Bosnian)" },
  { code: "lt", name: "Lietuvių (Lithuanian)" },
  { code: "ur", name: "اردو (Urdu)" },
  { code: "mt", name: "Malti (Maltese)" },
  { code: "ka", name: "ქართული (Georgian)" },
  { code: "sl", name: "Slovenščina (Slovenian)" },
  { code: "mn", name: "Монгол (Mongolian)" },
  { code: "lv", name: "Latviešu (Latvian)" },
  { code: "mk", name: "Македонски (Macedonian)" },
  { code: "af", name: "Afrikaans" },
  { code: "et", name: "Eesti (Estonian)" },
  { code: "sq", name: "Shqip (Albanian)" },
  { code: "ku", name: "Kurdî (Kurdish)" },
  { code: "mr", name: "मराठी (Marathi)" },
  { code: "ta", name: "தமிழ் (Tamil)" },
  { code: "te", name: "తెలుగు (Telugu)" },
  { code: "ml", name: "മലയാളം (Malayalam)" },
  { code: "si", name: "සිංහල (Sinhala)" },
  { code: "tk", name: "Türkmençe (Turkmen)" },
  { code: "kn", name: "ಕನ್ನಡ (Kannada)" },
  { code: "pa", name: "ਪੰਜਾਬੀ (Punjabi)" },
  { code: "gu", name: "ગુજરાતી (Gujarati)" },
  { code: "or", name: "ଓଡ଼ିଆ (Odia)" },
  { code: "as", name: "অসমীয়া (Assamese)" },
  { code: "lo", name: "ລາວ (Lao)" },
  { code: "is", name: "Íslenska (Icelandic)" },
  { code: "tt", name: "Татарча (Tatar)" },
  { code: "ba", name: "Башҡортса (Bashkir)" },
  { code: "yue", name: "粵語 (Cantonese)" },
  { code: "tl", name: "Tagalog (Filipino)" },
  { code: "gl", name: "Galego (Galician)" },
  { code: "so", name: "Soomaali (Somali)" },
  { code: "cy", name: "Cymraeg (Welsh)" },
  { code: "jv", name: "Basa Jawa (Javanese)" },
  { code: "ps", name: "پښتو (Pashto)" },
  { code: "ne", name: "नेपाली (Nepali)" },
];

// Canonical regional / script variant IDs (bits 7..9 -> 0..7; 0 = primary default)
export const TT_VARIANTS: Record<string, [number, string][]> = {
  pt: [
    [0, "Brazil (Default)"],
    [1, "Portugal"],
  ],
  sr: [
    [0, "Cyrillic (Default)"],
    [1, "Latin"],
  ],
  uz: [
    [0, "2026 Latin (Default)"],
    [1, "Cyrillic (Ўзбекча)"],
  ],
  ar: [
    [0, "MSA (Default)"],
    [1, "Egyptian (مصري)"],
    [2, "Levantine (شامي)"],
    [3, "Gulf (خليجي)"],
  ],
  zh: [
    [0, "Simplified (简体)"],
    [1, "Traditional TW (繁體台灣)"],
    [2, "Traditional HK (繁體香港)"],
  ],
  es: [
    [0, "Latin America (Default)"],
    [1, "Spain (España)"],
    [2, "Argentina (Voseo)"],
  ],
  en: [
    [0, "US English (Default)"],
    [1, "UK English"],
    [2, "Australian"],
    [3, "Canadian"],
  ],
  de: [
    [0, "Germany (Default)"],
    [1, "Austria"],
    [2, "Switzerland (ss)"],
  ],
  fr: [
    [0, "France (Default)"],
    [1, "Canada (Québec)"],
  ],
};

export function langName(code: string) {
  return TT_LANGS.find((l) => l.code === code)?.name ?? code;
}

export function requiredPacks(src: string, tgt: string) {
  return [
    { key: "core", file: "core.ttpack", kind: "core" as const, lang: "", estMb: 25.4 },
    {
      key: "lang:" + src,
      file: `${src}.ttpack`,
      kind: "lang" as const,
      lang: src,
      estMb: 3.4,
    },
    {
      key: "in:" + src,
      file: `${src}_in.ttpack`,
      kind: "in" as const,
      lang: src,
      estMb: 7.1,
    },
    {
      key: "lang:" + tgt,
      file: `${tgt}.ttpack`,
      kind: "lang" as const,
      lang: tgt,
      estMb: 3.4,
    },
    {
      key: "out:" + tgt,
      file: `${tgt}_out.ttpack`,
      kind: "out" as const,
      lang: tgt,
      estMb: 7.5,
    },
  ];
}
