export const LOCALES = ['en', 'zh-Hans', 'zh-Hant', 'ja'] as const;
export type Locale = (typeof LOCALES)[number];
export const CULTURES = ['chinese', 'japanese', 'western', 'mixed'] as const;
export type Culture = (typeof CULTURES)[number];
export type SpecificCulture = Exclude<Culture, 'mixed'>;
export const OCCASIONS = ['gratitude', 'thinking', 'apology', 'anniversary', 'celebration', 'encouragement', 'memorial'] as const;
export type Occasion = (typeof OCCASIONS)[number];
export const POTS = ['terracotta', 'celadon', 'chalk'] as const;
export type PotStyle = (typeof POTS)[number];
export type Localized = Record<Locale, string>;
export interface FlowerMeaning {
  text: Localized;
  sourceIds: string[];
  basis?: 'documented-association' | 'contemporary-editorial';
}
export interface FlowerCaution {
  cultures: Culture[];
  avoidUnless: Occasion[];
  reason: Localized;
  sourceIds?: string[];
}
export type FlowerForm = 'rose' | 'daisy' | 'cup' | 'bell' | 'star' | 'spike';
export interface Flower {
  id: string;
  scientific: string;
  names: Localized;
  meanings: Record<SpecificCulture, FlowerMeaning>;
  tags: string[];
  occasions: Occasion[];
  cautions: FlowerCaution[];
  color: string;
  form: FlowerForm;
}
export interface ComposeInput {
  message: string;
  recipient: string;
  sender: string;
  culture: Culture;
  occasion: Occasion;
  locale: Locale;
}
export interface Arrangement {
  flowers: string[];
  note: string;
  reasons: string[];
  source: 'offline' | 'ai';
}
export interface Gift {
  v: 1;
  flowers: string[];
  pot: PotStyle;
  seed: number;
  sentAt: number;
  note: string;
  locale: Locale;
  culture: Culture;
  occasion: Occasion;
  recipient: string;
  sender: string;
}
export const LIMITS = { message: 1800, note: 360, name: 40, hash: 10000 } as const;
