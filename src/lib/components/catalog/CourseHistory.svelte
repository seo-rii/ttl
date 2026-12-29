<script lang="ts" module>
	type Section = [group: string, prof: string | string[], title?: string];
	type History = [title: string, terms: [key: number, sections: Section[]][]];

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

	/** The mathematics department's own list repeats sections that the ERP has by now. The ERP's come first. */
	function withoutRepeats(sections: Section[], code?: string) {
		if (!code?.startsWith('MAS.')) return sections;
		return sections.filter(([group], i) => sections.findIndex(([other]) => other === group) === i);
	}

	/** What sets this title apart from the heading: "별의 진화" in "천문학특강<별의 진화>", or a former title. */
	function topicOf(title: string, heading: string) {
		const [, name, topic] = /^(.*?)\s*<+(.*?)>*\s*$/s.exec(title) ?? ['', title.trim(), ''];
		// Some catalogs have an empty topic such as <->.
		if (/\p{L}/u.test(topic)) return topic;
		return heading.startsWith(name) ? '' : name;
	}
</script>

<script lang="ts">
	import { CircularProgress, Icon } from 'nunui';
	import { getSchool } from '../../school.ts';
	import { getSettings, termName } from '../../settings.svelte.ts';
	import { isAddedByHand, namedProfessors } from '../../core/lectures.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { fill } from '../../string/fill.ts';

	const school = getSchool();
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
			<div>
				<h2 tabindex="-1" bind:this={heading}>
					<span class="sr-only">{l.HISTORY}: </span>{lecture.title} <span class="code">{lecture.code}</span>
				</h2>
				<p>{l.SYLLABUS_BY_SECTION}</p>
			</div>
		</header>
		{#await history}
			<div class="loading"><CircularProgress indeterminate aria-hidden="true" /><span class="sr-only" role="status">{l.LOADING}</span></div>
		{:then courses}
			{@const [usual, terms] = courses[lecture.code ?? ''] ?? ['', []]}
			{@const lettered = terms.some(([, sections]) => sections.some(([group]) => group))}
			<ul>
				{#each terms as [key, saved]}
					{@const term = key % 10}
					{@const year = (key - term) / 10 + 2000}
					{@const sections = withoutRepeats(saved, lecture.code).map(([group, prof, title = usual]) => ({ group, prof: [prof].flat(), title }))}
					{@const titled = sections.some(({ title }) => title !== lecture.title && topicOf(title, lecture.title))}
					{@const wide = titled || sections.some(({ prof }) => prof.join(', ').length > 26)}
					{@const inErp = !(isAddedByHand(lecture, school) && year === planner.year && term === planner.term)}
					<li class:below={sections.length > (wide ? 1 : 2)}>
						<div class="term">
							<h3>{year} {termName(term, l)}</h3>
							{#if sections.length > 1}<span class="count">{fill(l.SECTION_COUNT, { n: sections.length })}</span>{/if}
						</div>
						<div class="sections" class:wide>
							{#each sections as { group, prof, title }}
								{@const name = namedProfessors(prof).join(', ')}
								{@const topic = titled && topicOf(title, lecture.title)}
								{@const href = inErp ? school.syllabus?.({ code: lecture.code, group, prof }, sections, { year, term, locale: settings.locale }) : undefined}
								<a {href} target="_blank" rel="noopener noreferrer">
									{#if lettered}<span class="group">{group}</span>{/if}
									<span class="prof" class:unknown={!name}>{name || l.NO_PROF}</span>
									{#if topic}<span class="topic">{topic}</span>{/if}
									{#if href}
										<Icon icon="open_in_new" size={15} />
										<span class="sr-only">({l.SYLLABUS}, {l.NEW_TAB})</span>
									{/if}
								</a>
							{/each}
						</div>
					</li>
				{:else}
					<li class="none">{l.NO_HISTORY}</li>
				{/each}
			</ul>
		{:catch}
			<p class="none" role="alert">{l.HISTORY_FAILED}</p>
		{/await}
	</div>
{/if}

<style>
	.history {
		padding-top: 8px;
	}

	header {
		display: flex;
		gap: 2px;
		padding-bottom: 12px;
	}

	header div {
		min-width: 0;
		padding-top: 11px;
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
		margin: 2px 0 0;
		font-size: 13.5px;
		color: var(--text-muted);
	}

	/* A white card like the list's. */
	ul {
		--cell: 100px;
		--letter: 19px;
		--prof: 132px;
		margin: 0;
		padding: 0;
		list-style: none;
		overflow: hidden;
		border-radius: 22px;
		background: var(--card-solid);

		&:lang(en) {
			--cell: 150px;
			--prof: 158px;
		}
	}

	li {
		display: flex;
		padding: 4px 8px;

		&:nth-child(even) {
			background: var(--stripe);
		}
	}

	.term {
		flex: none;
		box-sizing: border-box;
		width: 108px;
		padding: 10px 0 6px 8px;
	}

	h3 {
		margin: 0;
		font-size: 14.5px;
		font-weight: var(--title-weight);
		letter-spacing: -0.02em;
		line-height: 1.35;
	}

	.count {
		display: block;
		font-size: 12.5px;
		line-height: 1.2;
		color: var(--text-muted);
	}

	.sections {
		flex: 1;
		min-width: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(var(--cell), 100%), 1fr));
	}

	.wide {
		grid-template-columns: minmax(0, 1fr);
	}

	a {
		position: relative;
		box-sizing: border-box;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		align-content: start;
		min-height: 40px;
		padding: 11px 20px 11px 8px;
		border-radius: 10px;
		color: var(--text);
		font-size: 14px;
		line-height: 18px;
		text-decoration: none;
		overflow-wrap: anywhere;
		word-break: keep-all;
		transition: background-color var(--fade);

		> :global(.notranslate) {
			position: absolute;
			inset: 0 5px 0 auto;
			display: grid;
			align-content: center;
			color: var(--text-muted);
			opacity: 0;
		}

		&[href]:is(:hover, :focus-visible) {
			background: var(--fill-strong);

			> :global(.notranslate) {
				opacity: 1;
			}
		}

		&:focus-visible {
			outline-offset: -2px;
		}
	}

	.group {
		flex: none;
		width: var(--letter);
		font-size: 12.5px;
		line-height: 1;
		color: var(--text-muted);
	}

	.prof {
		flex: 1;
		min-width: 0;
	}

	.unknown,
	.topic {
		color: var(--text-muted);
	}

	.topic {
		flex: 0 0 100%;
		box-sizing: border-box;
		font-size: 13px;

		.group ~ & {
			padding-left: var(--letter);
		}
	}

	.loading {
		display: grid;
		place-items: center;
		padding: 60px 0;
	}

	.none {
		display: block;
		margin: 0;
		padding: 60px 12px;
		text-align: center;
		font-size: 15px;
		color: var(--text-muted);
	}

	/* Nothing to press. */
	.history:has(.none) header p {
		display: none;
	}

	/* On a phone, sections that do not fit next to their term go below it. They stand close together
	   and leave no room for a sign, which would only show while one is pressed. */
	@media (max-width: 1099.98px) {
		ul:not(:lang(en)) {
			--cell: 82px;
		}

		a {
			padding-right: 4px;

			> :global(.notranslate) {
				display: none;
			}
		}

		.below {
			display: block;

			.term {
				display: flex;
				align-items: baseline;
				justify-content: space-between;
				width: auto;
				padding: 8px 8px 1px;
			}

			.wide > a {
				align-content: center;
				padding-block: 5px;
			}
		}
	}

	@media (min-width: 1100px) {
		ul {
			border-radius: 0;
			background: none;
		}

		li {
			padding: 6px 0;
			border-radius: 12px;
		}

		.term {
			padding-block: 6px 2px;
		}

		a {
			min-height: 32px;
			padding-block: 7px;
		}

		.prof:has(+ .topic) {
			flex: 0 1 auto;
			min-width: var(--prof);
			max-width: 50%;
			box-sizing: border-box;
			padding-right: 12px;
		}

		.topic,
		.group ~ .topic {
			flex: 1;
			padding-left: 0;
		}
	}
</style>
