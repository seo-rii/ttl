<script lang="ts">
	import { getSettings } from '#lib/settings.svelte.ts';

	const settings = getSettings();
</script>

<svelte:head>
	<title>{settings.messages.GRADUATION} · kaist/TTL</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main><a href="/kaist/plan">{settings.messages.GRADUATION}</a></main>

<style>
	main {
		display: grid;
		place-content: center;
		min-height: 100dvh;
	}
</style>
