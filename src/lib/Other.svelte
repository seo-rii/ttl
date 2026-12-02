<script lang="ts" module>
	type History = [title: string, offerings: [key: number, sections: [group: string, prof: string, extra?: string][]][]];

	const cache = new Map<string, Promise<Record<string, History>>>();

	function load(locale: string) {
		if (!cache.has(locale)) cache.set(locale, fetch(`/${locale}/other.json`).then((r) => r.json()));
		return cache.get(locale)!;
	}
</script>

<script lang="ts">
	import { Icon, IconButton } from 'nunui';
	import Card from './Card.svelte';
	import { messages, settings } from './settings.svelte.ts';
	import { syllabusUrl } from './links.js';
	import type { Lecture } from './types.ts';

	let { detail = $bindable() }: { detail: Lecture | null } = $props();

	let l = $derived(messages());
	let history = $derived(load(settings.locale));
</script>

{#if detail}
	{@const lecture = detail}
	<Card tone="primary">
		<div class="title">
			<span>{lecture.code} {lecture.title}</span>
			<IconButton icon="close" onclick={() => (detail = null)} />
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
							<a href={syllabusUrl({ year, term, kcode: lecture.kcode, dept: lecture.dept, group })} target="_blank">
								<Card>
									{#if group}{group} -{/if}
									{prof}
									{#if extra}<br />{extra}{/if}
									<Icon icon="open_in_new" />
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
		margin-bottom: 12px;
		font-size: 1.2em;
	}

	.row {
		display: flex;
		align-items: center;
	}

	.sections {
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
