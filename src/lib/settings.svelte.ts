import { createContext } from 'svelte';
import { on } from 'svelte/events';
import ko from './string/ko.ts';
import en from './string/en.ts';
import type { School } from '../schools/school.ts';
import { COOKIES, preferenceCookie, readCookie, resolvePreferences, type Locale, type Preferences, type Theme } from './core/preferences.ts';

export type Messages = typeof ko;
export type MessageKey = keyof Messages;
export type { Locale };

const STRINGS: Record<Locale, Messages> = { ko, en };

/**
 * Locale and theme for one visitor. It is created per request (never shared at module
 * level, which would leak between requests on the server) and provided via context.
 */
export class Settings {
	locale: Locale = $state('ko');
	theme: Theme = $state('system');
	/** Whether the OS prefers dark. Only known in the browser, after hydration. */
	#systemDark = $state(false);
	/** The university of the open page, which has its own words for some things. */
	#school: () => School | undefined;

	dark = $derived(this.theme === 'dark' || (this.theme === 'system' && this.#systemDark));
	messages = $derived.by<Messages>(() => ({ ...STRINGS[this.locale], ...this.#school()?.messages?.[this.locale] }));

	/**
	 * @param initial what the server rendered with
	 * @param detected false when the page was prerendered without seeing the visitor; the saved
	 *   or browser preferences are then applied after hydration
	 */
	constructor(initial: Preferences, detected: boolean, school: () => School | undefined) {
		this.#school = school;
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

/** "봄" for "봄학기" and "동계" for "동계 계절학기", but not a mere number for "1학기". */
export function shortTermName(term: number, l: Messages) {
	return termName(term, l).replace(/(?<!\d)\s*(?:계절)?(?:학기|수업)$/, '');
}
