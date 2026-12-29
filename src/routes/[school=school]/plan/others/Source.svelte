<script lang="ts">
	import { Icon } from 'nunui';
	import type { Cited, Graduation } from '#lib/graduation/school/format.ts';
	import type { Planner } from '../planner.svelte.ts';

	/** Where something is written: the title of the document as a link, and the page. */
	let { planner, cited, dated = false }: { planner: Planner; cited: Cited; dated?: boolean } = $props();

	let { t } = $derived(planner);
	let source = $derived((planner.rules as unknown as { graduation: Graduation }).graduation.sources[cited.source]);
	/** The files come from elsewhere, so an address is only followed if it is one of a page. */
	let url = $derived(/^https?:\/\//.test(source?.url ?? '') ? source.url : undefined);
	let place = $derived(/^[\d,\s~-]+$/.test(cited.page ?? '') ? t(`${cited.page}쪽`, `p. ${cited.page}`) : cited.page);
</script>

{#if source}
	<span class="source">
		{#if url}
			<a href={url} target="_blank" rel="noopener noreferrer" aria-label={source.title + t(' (새 탭에서 열림)', ' (opens in a new tab)')}>{source.title}<Icon icon="open_in_new" size={13} /></a>
		{:else}{source.title}{/if}
		{#if cited.page}<span>{place}</span>{/if}
		{#if dated && source.date}<span>{source.date}</span>{/if}
	</span>
{/if}

<style>
	.source {
		overflow-wrap: anywhere;
	}

	a {
		color: inherit;
		text-decoration: none;

		&:hover {
			color: var(--primary);
		}

		> :global(.notranslate) {
			margin-left: 2px;
			vertical-align: -2px;
		}
	}

	span > span::before {
		content: '· ';
	}
</style>
