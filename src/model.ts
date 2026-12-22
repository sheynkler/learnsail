export const languages = ["en", "de", "ru"] as const,
  tabs = ["theory", "video", "practice", "test"] as const;
export type Lang = (typeof languages)[number];
export type Tab = (typeof tabs)[number];
export type Material = {
  src: string;
  version: string;
  testId?: string;
  testVersion?: string;
  poster?: string;
  captions?: { language: Lang; label: string; src: string }[];
};
export type Entry = {
  id: string;
  type: string;
  order: number;
  titles: Record<Lang, string>;
  hours?: number;
  materials: Partial<Record<Lang, Partial<Record<Tab, Material>>>>;
};
export function language(list: readonly string[]) {
  return (
    (list
      .map((x) => x.toLowerCase().split("-")[0])
      .find((x) => languages.includes(x as Lang)) as Lang) || "en"
  );
}
