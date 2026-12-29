import { createContext } from 'svelte';
import { on } from 'svelte/events';
import school from '#school';
import ko from './string/ko.ts';
import en from './string/en.ts';
import { COOKIES, preferenceCookie, readCookie, resolvePreferences, type Locale, type Preferences, type Theme } from './core/preferences.ts';

export type Messages = typeof ko;
export type MessageKey = keyof Messages;
export type { Locale };

export const strings: Record<Locale, Messages> = { ko: { ...ko, ...school.messages?.ko }, en: { ...en, ...school.messages?.en } };

/**
 * Locale and theme for one visitor. It is created per request (never shared at module
 * level, which would leak between requests on the server) and provided via context.
 */
export class Settings {
	locale: Locale = $state('ko');
	theme: Theme = $state('system');
	/** Whether the OS prefers dark. Only known in the browser, after hydration. */
	#systemDark = $state(false);

	dark = $derived(this.theme === 'dark' || (this.theme === 'system' && this.#systemDark));
	messages = $derived(strings[this.locale]);

	/**
	 * @param initial what the server rendered with
	 * @param detected false when the page was prerendered without seeing the visitor; the saved
	 *   or browser preferences are then applied after hydration
	 */
	constructor(initial: Preferences, detected: boolean) {
		this.locale = initial.locale;
		this.theme = initial.theme;

		$effect(() => {
			const query = window.matchMedia('(prefers-color-scheme: dark)');
			this.#systemDark = query.matches;
			return on(query, 'change', () => (this.#systemDark = query.matches));
		});

		if (!detected) {
			// Runs once, in the browser only.
			$effect(() => {
				const preferences = resolvePreferences({
					locale: readCookie(document.cookie, COOKIES.locale),
					theme: readCookie(document.cookie, COOKIES.theme),
					languages: navigator.languages.join(',')
				});
				this.locale = preferences.locale;
				this.theme = preferences.theme;
			});
		}

		$effect(() => {
			const root = document.documentElement;
			root.lang = this.locale;
			if (this.theme === 'system') delete root.dataset.theme;
			else root.dataset.theme = this.theme;
		});
	}

	setLocale(locale: Locale) {
		this.locale = locale;
		document.cookie = preferenceCookie(COOKIES.locale, locale);
	}

	toggleDark() {
		this.theme = this.dark ? 'light' : 'dark';
		document.cookie = preferenceCookie(COOKIES.theme, this.theme);
	}
}

export const [getSettings, setSettings] = createContext<Settings>();

/** Localised name of a term number (1 = spring … 4 = winter). */
export function termName(term: number, l: Messages) {
	return [l.SPRING, l.SUMMER, l.FALL, l.WINTER][term - 1] ?? '';
}
