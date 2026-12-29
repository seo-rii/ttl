<script lang="ts">
	import type { Snippet } from 'svelte';
	import { ThemeProvider } from 'nunui';
	import { page } from '$app/state';
	import { ripple } from '#lib/ripple.ts';
	import { Settings, setSettings } from '#lib/settings.svelte.ts';
	import type { LayoutProps } from './$types';
	import GA from './GA.svelte';
	import '#lib/styles/theme.css';
	import '#lib/styles/effects.css';

	let { data, children }: LayoutProps & { children: Snippet } = $props();

	// One instance per request/visitor, seeded with what the server rendered.
	// svelte-ignore state_referenced_locally
	setSettings(new Settings(data.preferences, data.detected, () => page.data.school));
</script>

<svelte:head>
	<!-- render.ts puts this font into images, so it has to be one file, in a style sheet that scripts may read. -->
	<link rel="stylesheet" crossorigin="anonymous" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable.min.css" />
</svelte:head>

<svelte:document onpointerdowncapture={ripple} />

<GA />
<!-- The palette is in theme.css. ThemeProvider brings the snackbars, dialogs and ripples. -->
<ThemeProvider>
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

	/* The page background is drawn behind the body; see theme.css. */
	:global(html > body) {
		background: transparent;
	}

	:global(button, input, select, textarea) {
		font: inherit;
	}

	:global(html, body, body > div, body > div > main) {
		height: 100%;
		margin: 0;
		padding: 0;
		font: normal 400 16px 'Pretendard Variable', Pretendard, -apple-system, BlinkMacSystemFont, system-ui, Roboto, 'Helvetica Neue', 'Segoe UI', 'Apple SD Gothic Neo', 'Noto Sans KR', 'Malgun Gothic', 'Apple Color Emoji', 'Segoe UI Emoji', 'Segoe UI Symbol', sans-serif;
		letter-spacing: -0.015em;
		scroll-behavior: smooth;
		color: var(--on-surface);
		transition: background-color 0.3s ease, color 0.3s ease;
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
</style>
