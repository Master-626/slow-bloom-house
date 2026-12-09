import { CULTURES, LIMITS, LOCALES, OCCASIONS, type ComposeInput } from '../types';
import { codePointLength } from './text';

export function validateCompose(input: ComposeInput): ComposeInput {
  if (!input.message.trim() || codePointLength(input.message) > LIMITS.message) throw new Error('message');
  if (codePointLength(input.recipient) > LIMITS.name || codePointLength(input.sender) > LIMITS.name) throw new Error('name');
  if (!CULTURES.includes(input.culture) || !OCCASIONS.includes(input.occasion) || !LOCALES.includes(input.locale)) throw new Error('choice');
  return { ...input, message: input.message.trim(), recipient: input.recipient.trim(), sender: input.sender.trim() };
}
