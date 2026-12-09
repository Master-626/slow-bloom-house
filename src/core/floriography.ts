import data from '../data/floriography.json';
import type { Arrangement, ComposeInput, Culture, Flower, Locale, Occasion, SpecificCulture } from '../types';
import { LIMITS } from '../types';
import { seededRandom } from './random';
import { clipText, codePointLength } from './text';

/** Original, MIT-licensed definitions. Historical and editorial provenance live in the JSON. */
export const flowers: Flower[] = data as Flower[];
const byId = new Map(flowers.map((flower) => [flower.id, flower]));

export function flowerById(id: string): Flower | undefined {
  return byId.get(id);
}

const cultureLabels: Record<Locale, Record<SpecificCulture, string>> = {
  en: { chinese: 'Chinese', japanese: 'Japanese', western: 'Western' },
  'zh-Hans': { chinese: '中国', japanese: '日本', western: '西方' },
  'zh-Hant': { chinese: '中國', japanese: '日本', western: '西方' },
  ja: { chinese: '中国', japanese: '日本', western: '西洋' },
};

/** Mixed mode exposes each tradition instead of inventing a single universal meaning. */
export function meaningFor(flower: Flower, culture: Culture, locale: Locale): string {
  if (culture !== 'mixed') return flower.meanings[culture].text[locale];
  const traditions: SpecificCulture[] = ['chinese', 'japanese', 'western'];
  return traditions
    .map((tradition) => `${cultureLabels[locale][tradition]}: ${flower.meanings[tradition].text[locale]}`)
    .join(' · ');
}

/** Apply all relevant restrictions; an empty allow-list blocks a flower for every occasion. */
export function isFlowerAllowed(flower: Flower, culture: Culture, occasion: Occasion): boolean {
  return flower.cautions.every((caution) => {
    const applies = culture === 'mixed' || caution.cultures.includes(culture) || caution.cultures.includes('mixed');
    return !applies || caution.avoidUnless.includes(occasion);
  });
}

export function allowedFlowers(culture: Culture, occasion: Occasion): Flower[] {
  return flowers.filter((flower) => isFlowerAllowed(flower, culture, occasion));
}

function normalize(value: string): string {
  return value.normalize('NFKC').toLowerCase();
}

function matchesTerm(message: string, term: string): boolean {
  const normalized = normalize(term);
  if (!normalized) return false;
  // Latin words need boundaries: “glove” must not be interpreted as a declaration of love.
  if (/^[a-z\s'-]+$/.test(normalized)) {
    const escaped = normalized.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}($|[^\\p{L}\\p{N}])`, 'u').test(message);
  }
  return message.includes(normalized);
}

const opening: Record<Locale, Record<Occasion, string>> = {
  en: {
    gratitude: 'A little garden for a very real thank-you.',
    thinking: 'A little garden to keep you company until we meet.',
    apology: 'A small beginning, with room for listening and care.',
    anniversary: 'For the days we have shared, and those still unfolding.',
    celebration: 'May this new chapter open in its own good time.',
    encouragement: 'One small leaf at a time. I am cheering for you.',
    memorial: 'A quiet place for the love and memories that remain.',
  },
  'zh-Hans': {
    gratitude: '把真心的感谢，种进这座小小花房。',
    thinking: '在相见之前，让这片小花园替我陪着你。',
    apology: '愿这小小的开始，留出倾听与关心的空间。',
    anniversary: '献给已经携手的日子，也献给慢慢展开的未来。',
    celebration: '愿新的篇章，在适合你的时节温柔盛开。',
    encouragement: '一片叶子，一点成长。我一直为你加油。',
    memorial: '为依然留在心里的爱与回忆，留一处安静的花园。',
  },
  'zh-Hant': {
    gratitude: '把真心的感謝，種進這座小小花房。',
    thinking: '在相見之前，讓這片小花園替我陪著你。',
    apology: '願這小小的開始，留出傾聽與關心的空間。',
    anniversary: '獻給已經攜手的日子，也獻給慢慢展開的未來。',
    celebration: '願新的篇章，在適合你的時節溫柔盛開。',
    encouragement: '一片葉子，一點成長。我一直為你加油。',
    memorial: '為依然留在心裡的愛與回憶，留一處安靜的花園。',
  },
  ja: {
    gratitude: '心からのありがとうを、小さな庭に託して。',
    thinking: 'また会える日まで、この小さな庭がそばにいますように。',
    apology: '小さな始まりから、話を聴き、気にかける余白を。',
    anniversary: 'ともに過ごした日々と、これからの日々へ。',
    celebration: '新しい一章が、あなたの歩幅で花開きますように。',
    encouragement: '葉っぱ一枚ずつの歩みを、いつも応援しています。',
    memorial: '心に残る愛と思い出のために、静かな庭を。',
  },
};

/** Visible truncation uses the same Unicode code-point budget as user inputs. */
function shorten(value: string, maximum: number): string {
  if (codePointLength(value) <= maximum) return value;
  return `${clipText(value, maximum - 1).trimEnd()}…`;
}

function writeNote(input: ComposeInput): string {
  const sentence = opening[input.locale][input.occasion];
  const message = input.message.trim().replace(/\s+/gu, ' ');
  // Names are separate fields in the gift. The note keeps the sender’s actual words visible.
  if (!message) return sentence;
  const excerpt = shorten(message, LIMITS.note - codePointLength(sentence) - 4);
  return `${sentence}\n\n“${excerpt}”`;
}

/** A deterministic lexicon matcher: occasion + multilingual emotion keywords + seeded tie breaks. */
export function matchFlowers(input: ComposeInput, seed: number): Arrangement {
  const message = normalize(clipText(input.message, LIMITS.message));
  const random = seededRandom(seed);
  // Three or five also avoids making four the default gift count in East Asian traditions.
  const count = random() < 0.5 ? 3 : 5;
  const ranked = allowedFlowers(input.culture, input.occasion).map((flower) => {
    const occasionScore = flower.occasions.includes(input.occasion) ? 8 : 0;
    const keywordScore = Math.min(10, flower.tags.filter((tag) => matchesTerm(message, tag)).length * 2.5);
    const named = Object.values(flower.names).some((name) => matchesTerm(message, name)) || matchesTerm(message, flower.id);
    return { flower, score: occasionScore + keywordScore + (named ? 18 : 0) + random() * 3 };
  }).sort((a, b) => b.score - a.score || a.flower.id.localeCompare(b.flower.id));
  const selected = ranked.slice(0, count).map(({ flower }) => flower);
  return {
    flowers: selected.map((flower) => flower.id),
    note: writeNote(input),
    reasons: selected.map((flower) => meaningFor(flower, input.culture, input.locale)),
    source: 'offline',
  };
}
