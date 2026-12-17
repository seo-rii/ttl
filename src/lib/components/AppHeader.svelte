<script lang="ts">
	import { IconButton } from 'nunui';
	import { getSettings } from '../settings.svelte.ts';

	/** `version` is the catalog's crawl time. */
	let { version, compact = false }: { version: number; compact?: boolean } = $props();

	const settings = getSettings();
	let l = $derived(settings.messages);
	// Same output on the server and in the browser, whatever their own locale and time zone.
	let crawled = $derived(
		new Intl.DateTimeFormat(settings.locale === 'ko' ? 'ko-KR' : 'en-US', {
			dateStyle: 'medium',
			timeStyle: 'short',
			timeZone: 'Asia/Seoul'
		}).format(version)
	);
</script>

<header>
	<div class="brand">
		<h1><span class="prefix">kaist/</span>TTL</h1>
		{#if !compact}
			<span class="version">{l.DB_VER} : {crawled}</span>
		{/if}
	</div>
	<div class="credits">
		<span class="byline">made by</span>
		<a href="https://seorii.page">@seo-rii</a>
		<IconButton
			icon={settings.dark ? 'dark_mode' : 'light_mode'}
			aria-label={l.DARK_MODE}
			aria-pressed={settings.dark}
			onclick={() => settings.toggleDark()}
		/>
		<IconButton
			icon="translate"
			aria-label={l.SWITCH_LANGUAGE}
			lang={settings.locale === 'ko' ? 'en' : 'ko'}
			onclick={() => settings.setLocale(settings.locale === 'ko' ? 'en' : 'ko')}
		/>
	</div>
</header>

<style>
	header {
		box-sizing: border-box;
		width: var(--content-width);
		padding: 0 var(--gutter);
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex: none;
		min-height: 48px;

		a {
			color: var(--on-surface);
		}
	}

	.brand {
		display: flex;
		align-items: baseline;
		gap: 8px;
	}

	h1 {
		margin: 0;
		font-size: 1.65rem;
		font-weight: 350;
		letter-spacing: -0.04em;
	}

	.prefix {
		font-size: 0.7em;
	}

	.version {
		font-size: 0.83rem;
		opacity: 0.8;
	}

	.credits {
		display: flex;
		align-items: center;
		gap: 4px;
		font-size: 0.85rem;
		white-space: nowrap;
	}

	.credits :global(button) {
		display: grid;
		place-items: center;
		width: 40px;
		height: 44px;
		font-size: 1rem;
	}

	@media (max-width: 420px) {
		.byline {
			display: none;
		}
	}
</style>
