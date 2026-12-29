// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
import type { Preferences } from '#lib/core/preferences.ts';
import type { SchoolEntry } from '#lib/server/schools.ts';
import type { School } from '#schools/school.ts';

declare global {
	namespace App {
		// interface Error {}
		interface Locals {
			preferences: Preferences;
		}
		interface PageData {
			/** The university of the page, below `/[school]`. */
			school?: School;
			/** All of them, for choosing another one. */
			schools: SchoolEntry[];
		}
		// interface PageState {}
		// interface Platform {}
	}

	interface Window {
		_GA_?: string;
		gtag?: (...args: unknown[]) => void;
	}

	/** True for the Cloudflare Pages build, where every page is prerendered (see vite.config.ts). */
	const __PRERENDER__: boolean;
}

export {};
