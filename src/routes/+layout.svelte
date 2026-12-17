<script lang="ts">
	import type { Snippet } from 'svelte';
	import { ThemeProvider } from 'nunui';
	import { Settings, setSettings } from '#lib/settings.svelte.ts';
	import type { LayoutProps } from './$types';
	import GA from './GA.svelte';

	let { data, children }: LayoutProps & { children: Snippet } = $props();

	// One instance per request/visitor, seeded with what the server rendered.
	// svelte-ignore state_referenced_locally
	setSettings(new Settings(data.preferences, data.detected));

	// ThemeProvider gets the light palette; the dark palette overrides it in CSS below, so the
	// server-rendered page is already in the right theme, including "follow the system".
	const light = { primary: '#4e4f78', secondary: '#386d92', surface: '#eff2f6', onSurface: '#13131f', onPrimary: '#eff2f6', onSecondary: '#13131f' };
</script>

<svelte:head>
	<title>TTL</title>
	<!-- html-to-image embeds every font face at export time. Use one readable stylesheet and font file. -->
	<link rel="stylesheet" crossorigin="anonymous" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable.min.css" />
</svelte:head>

<GA />
<ThemeProvider {...light}>
	{@render children()}
</ThemeProvider>

<style>
	:global(*) {
		-webkit-tap-highlight-color: transparent;
	}

	:global(*)::selection {
		background: var(--primary) !important;
		color: var(--on-primary) !important;
	}

	:global(html) {
		color-scheme: light;
		background: lab(89.301 0.3207 -4.443);
		--weight: 300;
	}

	/* Keep nunui's surface colour on the cards and expose the page background. */
	:global(html > body) {
		background: transparent;
	}

	/* The prerendered ThemeProvider style stays light on initial hydration. */
	:global(html[data-theme='dark']) {
		--theme: #bfc1ea;
		--primary: #bfc1ea;
		--secondary: #9dc5e6;
		--surface: #1e202a;
		--on-primary: #13131f;
		--on-theme: #13131f;
		--on-secondary: #fff;
		--on-surface: #fff;
		color-scheme: dark;
		background: lab(19.037 1.6185 -8.435);
	}

	@media (prefers-color-scheme: dark) {
		:global(:root:not([data-theme])) {
			--theme: #bfc1ea;
			--primary: #bfc1ea;
			--secondary: #9dc5e6;
			--surface: #1e202a;
			--on-primary: #13131f;
			--on-theme: #13131f;
			--on-secondary: #fff;
			--on-surface: #fff;
			color-scheme: dark;
			background: lab(19.037 1.6185 -8.435);
		}
	}

	:global(button, input, select, textarea) {
		font: inherit;
	}

	:global(html, body, body > div, body > div > main) {
		height: 100%;
		margin: 0;
		padding: 0;
		font: normal 250 16px 'Pretendard Variable', Pretendard, -apple-system, BlinkMacSystemFont, system-ui, Roboto, 'Helvetica Neue', 'Segoe UI', 'Apple SD Gothic Neo', 'Noto Sans KR', 'Malgun Gothic', 'Apple Color Emoji', 'Segoe UI Emoji', 'Segoe UI Symbol', sans-serif;
		scroll-behavior: smooth;
		color: var(--on-surface);
		--nav: 64px;

		transition: background-color 0.3s ease, color 0.3s ease;
		--hl-linear: linear-gradient(120deg, var(--secondary-light2) 20%, var(--secondary-light3) 140%);
	}

	:global(:focus-visible) {
		outline: 2px solid var(--primary);
		outline-offset: 2px;
	}

	/* Visually hidden, still announced by assistive technology. */
	:global(.sr-only) {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}

	@media (prefers-reduced-motion: reduce) {
		:global(*),
		:global(*::before),
		:global(*::after) {
			animation-duration: 0.01ms !important;
			animation-iteration-count: 1 !important;
			transition-duration: 0.01ms !important;
			scroll-behavior: auto !important;
		}
	}
</style>
