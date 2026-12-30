export type Project = {
  id: string;
  title: string;
  text: string;
  date: number;
  duration?: number;
  audio?: boolean;
  mime?: string;
  ext?: string;
  sample?: boolean;
  lang?: string;
};
export type Preferences = {
  locale: "ru" | "en";
  selected: number;
  spoken: string;
  tone: string;
};
export const palette = [
  "#e778b9",
  "#ff967e",
  "#e9bb5d",
  "#77cfac",
  "#7eb8fa",
  "#b198f1",
];
export const defaults: Preferences = {
  locale: "ru",
  selected: 0,
  spoken: "ru",
  tone: palette[0],
};
export const blank = (title: string): Project => ({
  title,
  id: crypto.randomUUID(),
  date: Date.now(),
  text: "",
});
export const clock = (n: number) =>
  Math.floor(n / 60) + ":" + String(Math.floor(n % 60)).padStart(2, "0");
export const translate =
  (locale: Preferences["locale"]) => (ru: string, en: string) =>
    locale === "ru" ? ru : en;
export const mobile = matchMedia("(max-width:900px)");
declare global {
  interface Window {
    resources?: Record<string, string>;
  }
}
