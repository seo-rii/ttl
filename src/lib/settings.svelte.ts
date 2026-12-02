import { browser } from '$app/env';
import ko from './string/ko.ts';
import en from './string/en.ts';

export const strings = { ko, en };
export type Locale = keyof typeof strings;
export type Messages = typeof ko;
export type MessageKey = keyof Messages;

function initialLocale(): Locale {
	if (!browser) return 'ko';
	return navigator.language.includes('ko') ? 'ko' : 'en';
}

function prefersDark() {
	return browser && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches;
}

/** App-wide preferences shared by every page. */
export const settings = $state({
	dark: prefersDark(),
	locale: initialLocale()
});

/** Strings for the current locale. Read it inside a reactive context, e.g. `$derived(messages())`. */
export function messages(): Messages {
	return strings[settings.locale];
}

/** Localised name of a term number (1 = spring … 4 = winter). */
export function termName(term: number, l: Messages = messages()) {
	return [l.SPRING, l.SUMMER, l.FALL, l.WINTER][term - 1] ?? '';
}
