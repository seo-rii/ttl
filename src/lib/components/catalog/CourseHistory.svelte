<script lang="ts" module>
	type History = [title: string, offerings: [key: number, sections: [group: string, prof: string, extra?: string][]][]];

	const cache = new Map<string, Promise<Record<string, History>>>();

	function load(locale: string) {
		let courses = cache.get(locale);
		if (!courses) {
			courses = fetch(`/${locale}/other.json`).then((r) => r.json());
			cache.set(locale, courses);
			// Try again the next time a history is opened.
			courses.catch(() => cache.delete(locale));
		}
		return courses;
	}
</script>

<script lang="ts">
	import { CircularProgress, Icon } from 'nunui';
	import { getSettings, termName } from '../../settings.svelte.ts';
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
	<div class="history enter">
		<header>
			<button type="button" class="icon-button" aria-label={l.BACK_TO_LIST} title={l.BACK_TO_LIST} onclick={() => (planner.history = null)}>
				<Icon icon="arrow_back" size={22} />
			</button>
			<h2 tabindex="-1" bind:this={heading}>
				<span class="sr-only">{l.HISTORY}: </span>{lecture.title} <span class="code">{lecture.code}</span>
			</h2>
		</header>
		<p>{l.CLICK_TO_OPEN_SYLLABUS}</p>
		{#await history}
			<div class="loading"><CircularProgress indeterminate aria-hidden="true" /><span class="sr-only" role="status">{l.LOADING}</span></div>
		{:then courses}
			<ul>
				{#each courses[lecture.code ?? '']?.[1] ?? [] as [key, sections]}
					{@const term = key % 10}
					{@const year = (key - term) / 10 + 2000}
					<li>
						<h3>{year} {termName(term, l)}</h3>
						<div class="sections">
							{#each sections as [group, prof, extra]}
								<a
									href={syllabusUrl({ year, term, kcode: lecture.kcode, dept: lecture.dept, group })}
									target="_blank"
									rel="noopener noreferrer"
								>
									<span>
										{#if group}<b>{group}</b>{/if}
										{prof || l.NO_PROF}
										{#if extra}<small>{extra}</small>{/if}
									</span>
									<Icon icon="open_in_new" size={15} />
									<span class="sr-only">({l.SYLLABUS}, {l.NEW_TAB})</span>
								</a>
							{/each}
						</div>
					</li>
				{:else}
					<li class="none">{l.NO_HISTORY}</li>
				{/each}
			</ul>
		{:catch}
			<p class="none" role="alert">{l.LOAD_FAILED}</p>
		{/await}
	</div>
{/if}

<style>
	.history {
		padding-top: 8px;
	}

	header {
		display: flex;
		align-items: center;
		gap: 4px;
	}

	button {
		flex: none;
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		padding: 0;
		border-radius: 50%;
	}

	h2 {
		margin: 0;
		font-size: 17px;
		font-weight: 700;
		letter-spacing: -0.03em;
		line-height: 1.25;
		overflow-wrap: anywhere;
		outline-offset: 4px;
		border-radius: 4px;
	}

	.code {
		margin-left: 4px;
		font-size: 14px;
		font-weight: 500;
		letter-spacing: -0.01em;
		color: var(--text-muted);
	}

	p {
		margin: 0;
		padding: 2px 12px 12px;
		font-size: 14px;
		color: var(--text-muted);
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 12px;
		padding: 9px 12px;

		+ li {
			box-shadow: inset 0 1px var(--line);
		}
	}

	h3 {
		flex: none;
		width: 104px;
		margin: 0;
		font-size: 14px;
		font-weight: 500;
		line-height: 34px;
		color: var(--text-muted);
	}

	.sections {
		flex: 1 1 200px;
		min-width: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 5px;
	}

	a {
		box-sizing: border-box;
		display: flex;
		align-items: center;
		gap: 5px;
		min-height: 34px;
		max-width: 100%;
		padding: 5px 9px 5px 12px;
		border-radius: 13px;
		background: var(--fill);
		color: var(--text);
		font-size: 14px;
		line-height: 1.3;
		text-decoration: none;
		overflow-wrap: anywhere;
		transition: background-color var(--fade);

		&:hover {
			background: var(--fill-strong);
		}

		> :global(.notranslate) {
			flex: none;
			color: var(--icon-muted);
		}

		b {
			margin-right: 2px;
			font-weight: 600;
		}

		small {
			display: block;
			font-size: 12.5px;
			color: var(--text-muted);
		}
	}

	.loading {
		display: grid;
		place-items: center;
		padding: 60px 0;
	}

	.none {
		display: block;
		padding: 60px 12px;
		text-align: center;
		font-size: 15px;
		color: var(--text-muted);
	}
</style>
