import { translate, type Preferences } from "./domain";
export function language(code: string, locale: Preferences["locale"]) {
  const tr = translate(locale);
  const special: Record<string, string> = {
    "uz-Latin-Russian": tr(
      "Узбекский (латиница + русский)",
      "Uzbek (Latin + Russian)",
    ),
    "ar-Levantine": tr("Арабский (левантийский)", "Arabic (Levantine)"),
    "ar-Gulf": tr("Арабский (Персидский залив)", "Arabic (Gulf)"),
    "no-Bokmål": tr("Норвежский (букмол)", "Norwegian (Bokmål)"),
    "no-Nynorsk": tr("Норвежский (нюнорск)", "Norwegian (Nynorsk)"),
  };
  if (special[code]) return special[code];
  const [base, ...detail] = code.split(/[-_]/);
  const names = new Intl.DisplayNames([locale], { type: "language" });
  let name = names.of(base) || base;
  if (detail.length) {
    try {
      name = names.of(code.replace("_", "-")) ?? name;
      if (!name.includes("(")) name += " · " + detail.join(" ");
    } catch {
      name += " · " + detail.join(" ");
    }
  }
  return name[0].toUpperCase() + name.slice(1);
}
