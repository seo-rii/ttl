<script lang="ts">
	import { getSettings } from '#lib/settings.svelte.ts';
	import { lightStyle, pageColour, type Colours } from '#schools/colours.ts';

	interface Props {
		/** The colours that the page, everything on it and the browser's bars are to have. */
		colours: Colours;
		icon?: string;
	}

	let { colours, icon = '/favicon.ico' }: Props = $props();

	const settings = getSettings();
</script>

<svelte:head>
	<link rel="icon" href={icon} />
	{@html `<style>html:root:root{${lightStyle(colours)}}</style>`}
	{#if settings.theme === 'system'}
		<meta name="theme-color" media="(prefers-color-scheme: light)" content={pageColour(colours, false)} />
		<meta name="theme-color" media="(prefers-color-scheme: dark)" content={pageColour(colours, true)} />
	{:else}
		<meta name="theme-color" content={pageColour(colours, settings.theme === 'dark')} />
	{/if}
</svelte:head>
