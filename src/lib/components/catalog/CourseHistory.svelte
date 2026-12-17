<script lang="ts" module>
	type History = [title: string, offerings: [key: number, sections: [group: string, prof: string, extra?: string][]][]];

	const cache = new Map<string, Promise<Record<string, History>>>();

	function load(locale: string) {
		if (!cache.has(locale)) cache.set(locale, fetch(`/${locale}/other.json`).then((r) => r.json()));
		return cache.get(locale)!;
	}
</script>

<script lang="ts">
	import { Icon, IconButton, Ripple } from 'nunui';
	import Card from '../Card.svelte';
	import { getSettings } from '../../settings.svelte.ts';
	import { syllabusUrl } from '../../core/links.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';

	const planner = getPlanner();

	const settings = getSettings();
	let l = $derived(settings.messages);
	let history = $derived(load(settings.locale));
	let heading = $state<HTMLElement>();

	// Opening the history replaces the list, so move focus to it.
	$effect(() => {
		if (planner.history) heading?.focus();
	});
</script>

{#if planner.history}
	{@const lecture = planner.history}
	<Card tone="primary">
		<div class="title">
			<h2 tabindex="-1" bind:this={heading}>{lecture.code} {lecture.title}</h2>
			<IconButton icon="close" aria-label={l.CLOSE} onclick={() => (planner.history = null)} />
		</div>
		<p>{l.CLICK_TO_OPEN_SYLLABUS}</p>
		{#await history then other}
			{#each other[lecture.code ?? '']?.[1] ?? [] as [key, sections]}
				{@const term = key % 10}
				{@const year = (key - term) / 10 + 2000}
				<div class="row">
					<h3>{year}-{term}</h3>
					<div class="sections">
						{#each sections as [group, prof, extra]}
							<a
								href={syllabusUrl({ year, term, kcode: lecture.kcode, dept: lecture.dept, group })}
								target="_blank"
								rel="noopener noreferrer"
							>
								<Card>
									{#if group}{group} -{/if}
									{prof}
									{#if extra}<br />{extra}{/if}
									<Icon icon="open_in_new" />
									<span class="sr-only">({l.SYLLABUS}, {l.NEW_TAB})</span>
									<Ripple primary />
								</Card>
							</a>
						{/each}
					</div>
				</div>
			{/each}
		{/await}
	</Card>
{/if}

<style>
	.title {
		display: flex;
		justify-content: space-between;
		align-items: center;
		overflow-wrap: anywhere;
		margin-bottom: 12px;

		h2 {
			margin: 0;
			font-size: 1.2em;
			font-weight: 400;
		}
	}

	.row {
		display: flex;
		align-items: center;
	}

	.sections {
		min-width: 0;
		overflow-wrap: anywhere;
		display: flex;
		flex-wrap: wrap;
		flex: 1;
		gap: 4px;
	}

	h3 {
		margin: 4px 8px 4px 0;
		font-weight: 300;
	}

	p {
		margin: 0;
	}

	a {
		text-decoration: none;
		color: var(--on-surface);
	}
</style>
