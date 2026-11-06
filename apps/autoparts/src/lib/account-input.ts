import { parsePhoneNumberFromString } from 'libphonenumber-js';

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

/** Phone-first registration UI. Existing email accounts retain their sign-in route. */
export function registrationPhone(value: string): string | null {
  if (!value.trim() || value.length > 40 || value.includes('@')) return null;
  const parsed = parsePhoneNumberFromString(value.trim(), 'SA');
  return parsed?.isValid() && parsed.country === 'SA' ? parsed.number : null;
}
