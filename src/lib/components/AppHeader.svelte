<script lang="ts">
	import { IconButton } from 'nunui';
	import { messages, settings } from '../settings.svelte.ts';

	/** `version` is the catalog's crawl time. */
	let { version, compact = false }: { version: number; compact?: boolean } = $props();

	let l = $derived(messages());
</script>

<header>
	<div class="brand">
		<h1><span class="prefix">kaist/</span>TTL</h1>
		{#if !compact}
			<span class="version">{l.DB_VER} : {new Date(version).toLocaleString()}</span>
		{/if}
	</div>
	<div class="credits">
		made by <a href="https://seorii.page">@seo-rii</a>
		<IconButton
			icon={settings.dark ? 'dark_mode' : 'light_mode'}
			aria-label={l.DARK_MODE}
			aria-pressed={settings.dark}
			onclick={() => (settings.dark = !settings.dark)}
		/>
		<IconButton
			icon="translate"
			aria-label={l.SWITCH_LANGUAGE}
			lang={settings.locale === 'ko' ? 'en' : 'ko'}
			onclick={() => (settings.locale = settings.locale === 'ko' ? 'en' : 'ko')}
		/>
	</div>
</header>

<style>
	header {
		width: 90%;
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		padding: 12px 0;
		height: 46px;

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
		font-size: 2.4em;
		font-weight: inherit;
	}

	.prefix {
		font-size: 0.7em;
	}

	.version {
		font-size: 1rem;
	}

	.credits {
		display: flex;
		align-items: center;
		gap: 4px;
	}

	@media (max-width: 420px) {
		h1 {
			font-size: 1.8em;
		}

		.credits {
			font-size: 0.85rem;
		}
	}
</style>
