export type Locale = 'ko' | 'en';
/** `system` follows the operating system's colour scheme. */
export type Theme = 'light' | 'dark' | 'system';

export interface Preferences {
	locale: Locale;
	theme: Theme;
}

export const COOKIES = { locale: 'ttl-locale', theme: 'ttl-theme' } as const;

export const DEFAULT_PREFERENCES: Preferences = { locale: 'ko', theme: 'system' };

export function parseLocale(value: string | null | undefined): Locale | null {
	return value === 'ko' || value === 'en' ? value : null;
}

export function parseTheme(value: string | null | undefined): Theme | null {
	return value === 'light' || value === 'dark' || value === 'system' ? value : null;
}

/** Korean if the most preferred language is Korean, otherwise English. No header means Korean. */
export function localeFromLanguages(header: string | null | undefined): Locale {
	const languages = (header || '')
		.split(',')
		.map((part, index) => {
			const [tag, ...params] = part.trim().split(';');
			const q = params.map((p) => /^\s*q=([\d.]+)\s*$/.exec(p)?.[1]).find(Boolean);
			return { tag: tag.toLowerCase(), q: q === undefined ? 1 : Number(q), index };
		})
		.filter(({ tag, q }) => tag && q > 0)
		.sort((a, b) => b.q - a.q || a.index - b.index);
	if (!languages.length) return DEFAULT_PREFERENCES.locale;
	return languages[0].tag.startsWith('ko') ? 'ko' : 'en';
}

/** Saved choices win; otherwise the locale follows the browser languages and the theme the system. */
export function resolvePreferences({
	locale,
	theme,
	languages
}: {
	locale?: string | null;
	theme?: string | null;
	languages?: string | null;
}): Preferences {
	return {
		locale: parseLocale(locale) ?? localeFromLanguages(languages),
		theme: parseTheme(theme) ?? DEFAULT_PREFERENCES.theme
	};
}

/** A `document.cookie` assignment that remembers a choice for a year. */
export function preferenceCookie(name: string, value: string) {
	return `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=31536000; SameSite=Lax`;
}

/** Reads one cookie from a `document.cookie` string. */
export function readCookie(cookies: string, name: string) {
	for (const part of cookies.split(';')) {
		const [key, ...value] = part.trim().split('=');
		if (key !== name) continue;
		try {
			return decodeURIComponent(value.join('='));
		} catch {
			// Malformed percent escapes should fall back to the browser's preferences.
			return null;
		}
	}
	return null;
}
