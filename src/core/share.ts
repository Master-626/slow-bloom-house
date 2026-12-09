import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate';
import { flowerById, isFlowerAllowed } from './floriography';
import { CULTURES, LIMITS, LOCALES, OCCASIONS, POTS, type Gift } from '../types';
import { codePointLength } from './text';

const PREFIX = 'bloom1.';
const MAX_BYTES = 12000;
const FIELDS = ['v', 'flowers', 'pot', 'seed', 'sentAt', 'note', 'locale', 'culture', 'occasion', 'recipient', 'sender'];

export class GiftLinkError extends Error {
  constructor() { super('This plant link is incomplete or unsupported.'); this.name = 'GiftLinkError'; }
}

export function validateGift(value: unknown, allowLegacyCautions = false): Gift {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new GiftLinkError();
  const item = value as Record<string, unknown>;
  if (Object.keys(item).length !== FIELDS.length || FIELDS.some((field) => !(field in item))) throw new GiftLinkError();
  const text = (key: string, max: number) => typeof item[key] === 'string' && codePointLength(item[key] as string) <= max;
  const member = (key: string, values: readonly string[]) => typeof item[key] === 'string' && values.includes(item[key] as string);
  if (item.v !== 1 || !member('pot', POTS) || !member('locale', LOCALES) || !member('culture', CULTURES) || !member('occasion', OCCASIONS)) throw new GiftLinkError();
  if (!Number.isSafeInteger(item.seed) || (item.seed as number) < 0 || (item.seed as number) > 4294967295) throw new GiftLinkError();
  if (!Number.isSafeInteger(item.sentAt) || (item.sentAt as number) < 1577836800000 || (item.sentAt as number) > 4133980800000) throw new GiftLinkError();
  if (!text('note', LIMITS.note) || !(item.note as string).trim() || !text('recipient', LIMITS.name) || !text('sender', LIMITS.name)) throw new GiftLinkError();
  if (!Array.isArray(item.flowers) || item.flowers.length < 3 || item.flowers.length > 5 || new Set(item.flowers).size !== item.flowers.length) throw new GiftLinkError();
  const gift = item as unknown as Gift;
  if (gift.flowers.some((id) => {
    const flower = typeof id === 'string' ? flowerById(id) : undefined;
    if (!flower) return true;
    // v1 allowed this one editorial association. Existing gifts stay readable;
    // encoding new gifts and all selection paths use the current caution rules.
    const legacy = allowLegacyCautions && id === 'lavender' && gift.occasion === 'encouragement'
      && (gift.culture === 'mixed' || gift.culture === 'western');
    return !legacy && !isFlowerAllowed(flower, gift.culture, gift.occasion);
  })) throw new GiftLinkError();
  return { ...gift, flowers: [...gift.flowers] };
}

export function encodeGift(gift: Gift): string {
  const valid = validateGift(gift);
  const compact = FIELDS.map((field) => valid[field as keyof Gift]);
  const compressed = deflateSync(strToU8(JSON.stringify(compact)), { level: 9 });
  const encoded = btoa(String.fromCharCode(...compressed)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const hash = `${PREFIX}${encoded}`;
  if (hash.length > LIMITS.hash) throw new GiftLinkError();
  return hash;
}

export function decodeGift(hash: string): Gift {
  try {
    const content = hash.startsWith('#') ? hash.slice(1) : hash;
    if (content.length > LIMITS.hash || !content.startsWith(PREFIX)) throw new GiftLinkError();
    const encoded = content.slice(PREFIX.length);
    if (!encoded || !/^[A-Za-z0-9_-]+$/.test(encoded)) throw new GiftLinkError();
    const binary = atob(encoded.replace(/-/g, '+').replace(/_/g, '/'));
    const compressed = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    // A fixed output buffer bounds memory even for hostile compressed fragments.
    const bytes = inflateSync(compressed, { out: new Uint8Array(MAX_BYTES + 1) });
    if (bytes.length > MAX_BYTES) throw new GiftLinkError();
    const compact: unknown = JSON.parse(strFromU8(bytes));
    if (!Array.isArray(compact) || compact.length !== FIELDS.length) throw new GiftLinkError();
    return validateGift(Object.fromEntries(FIELDS.map((field, index) => [field, compact[index]])), true);
  } catch { throw new GiftLinkError(); }
}

export function giftUrl(gift: Gift, pageUrl: string = location.href): string {
  const url = new URL(pageUrl);
  url.search = '';
  url.hash = encodeGift(gift);
  return url.href;
}
