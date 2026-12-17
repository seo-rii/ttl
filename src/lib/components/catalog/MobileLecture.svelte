<script lang="ts">
	import { tick } from 'svelte';
	import { Icon } from 'nunui';
	import { messages } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { competitionColor, competitionRatio, formatCompetition } from '../../core/compete.ts';
	import { otlUrl, syllabusUrl } from '../../core/links.ts';
	import { DAY_KEYS, formatRange } from '../../core/time.ts';
	import type { Lecture } from '../../core/types.ts';

	let { lecture, deptMap }: { lecture: Lecture; deptMap: Record<string, string> } = $props();
	const planner = getPlanner();
	const detailsId = $props.id();
	let row: HTMLLIElement;
	let l = $derived(messages());
	let expanded = $state(false);
	let chosen = $derived(planner.isSelected(lecture));
	let favorite = $derived(planner.isFavorite(lecture));
	let prof = $derived(lecture.prof?.join(', '));
	let summary = $derived.by(() => {
		const [first, ...other] = lecture.time;
		if (!first) return prof || lecture.where;
		const range = formatRange(first);
		const days = [first, ...other.filter((time) => formatRange(time) === range)];
		const extra = lecture.time.length - days.length;
		const times = days.map((time) => l[DAY_KEYS[time.date]]).join('·') + ' ' + range;
		return [extra ? `${times} +${extra}` : times, prof].filter(Boolean).join(' · ');
	});
	let otl = $derived(otlUrl(lecture));
	let syllabus = $derived(lecture.kcode ? syllabusUrl({
		year: planner.year, term: planner.term, kcode: lecture.kcode, dept: lecture.dept, group: lecture.group
	}) : null);

	async function toggleDetails() {
		expanded = !expanded;
		if (expanded) {
			await tick();
			row.scrollIntoView({ block: 'nearest' });
		}
	}
</script>

<li class:chosen bind:this={row}>
	<div class="row">
		<button class="summary" aria-expanded={expanded} aria-controls={detailsId} onclick={toggleDetails}>
			<span class="meta">
				{#if lecture.custom}
					{l.ADD_CUSTOM}
				{:else}
					{lecture.code} {lecture.group} · {lecture.credit} {l.CREDIT}{lecture.au ? ` / ${lecture.au} AU` : ''}
				{/if}
			</span>
			<span class="title">{lecture.title}</span>
			{#if summary}<span class="subtitle">{summary}</span>{/if}
			<span class="chevron"><Icon icon={expanded ? 'expand_less' : 'expand_more'} size={19} /></span>
		</button>
		{#if !lecture.custom}
			<button class="favorite" aria-label="{l.FAVORITE}: {lecture.title}" aria-pressed={favorite}
				onclick={() => planner.toggleFavorite(lecture)}>
				<Icon icon="favorite" size={21} outlined={!favorite} />
			</button>
		{/if}
		<button class="select" aria-label="{chosen ? l.UNSCHEDULE : l.SCHEDULE}: {lecture.title}" aria-pressed={chosen}
			onclick={() => planner.toggle(lecture)}>
			<Icon icon={chosen ? 'check' : 'add'} size={22} />
		</button>
	</div>
	<div id={detailsId} hidden={!expanded}>
		{#if expanded}
			<dl>
				{#if lecture.dept !== undefined && deptMap[lecture.dept]}
					<dt>{l.DEPT}</dt><dd>{deptMap[lecture.dept]}</dd>
				{/if}
				{#if lecture.type}<dt>{l.TYPE}</dt><dd>{lecture.type}</dd>{/if}
				{#if prof}<dt>{l.PROF}</dt><dd>{prof}</dd>{/if}
				<dt>{l.TIME}</dt>
				<dd>
					{#each lecture.time as slot}
						<div>{l[DAY_KEYS[slot.date]]} {formatRange(slot)}</div>
					{:else}—{/each}
				</dd>
				{#if lecture.where}<dt>{l.CUSTOM_PLACE}</dt><dd>{lecture.where}</dd>{/if}
				{#if lecture.exam?.length}
					<dt>{l.EXAM}</dt>
					<dd>{#each lecture.exam as slot}<div>{l[DAY_KEYS[slot.date]]} {formatRange(slot)}</div>{/each}</dd>
				{/if}
				{#if !lecture.custom}
					<dt>{l.COMPETITIVE}</dt>
					<dd>
						<span class="ratio" style:background={competitionColor(competitionRatio(lecture), { base: 'var(--surface)', weight: 50 })}>
							{formatCompetition(lecture)}
						</span>
						({lecture.reg ?? 0}/{lecture.cap ?? 0})
					</dd>
				{/if}
			</dl>
			{#if lecture.code}
				<div class="links">
					<button onclick={() => (planner.history = lecture)}><Icon icon="history" size={17} />{l.HISTORY}</button>
					{#if syllabus}
						<a href={syllabus} target="_blank" rel="noopener noreferrer">
							{l.SYLLABUS}<Icon icon="open_in_new" size={16} /><span class="sr-only">({l.NEW_TAB})</span>
						</a>
					{/if}
					{#if otl}
						<a href={otl} target="_blank" rel="noopener noreferrer">
							OTL<Icon icon="open_in_new" size={16} /><span class="sr-only">({l.NEW_TAB})</span>
						</a>
					{/if}
				</div>
			{/if}
		{/if}
	</div>
</li>

<style>
	li {
		border-bottom: 1px solid var(--primary-light3);
		padding-inline: 8px;
		overflow-wrap: anywhere;
		scroll-margin-top: 60px;
	}

	li.chosen {
		background: var(--secondary-light2);
		box-shadow: inset 3px 0 var(--secondary);
		border-radius: 8px;
	}

	.row, button, a {
		display: flex;
		align-items: center;
	}

	button, a {
		border: 0;
		background: transparent;
		color: inherit;
		justify-content: center;
		padding: 0;
		text-align: start;
		border-radius: 10px;
		cursor: pointer;
	}

	.summary {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		flex: 1;
		min-width: 0;
		padding: 12px 0;
		gap: 4px;
	}

	.meta {
		font-size: 0.78rem;
		font-weight: 500;
		color: var(--primary);
	}

	.title {
		font-size: 1rem;
		line-height: 1.3;
		font-weight: 600;
	}

	.summary[aria-expanded='false'] .title {
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}

	.subtitle {
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
		font-size: 0.82rem;
		font-weight: 400;
		opacity: 0.77;
	}

	.chevron {
		grid-column: 2;
		grid-row: 1 / 4;
		opacity: 0.65;
	}

	.select, .favorite {
		flex: none;
		width: 40px;
		height: 40px;
		color: var(--primary);
	}

	.favorite[aria-pressed='true'] {
		color: light-dark(#b32552, #ff96b0);
	}

	.select {
		background: var(--primary-light2);
	}

	.select[aria-pressed='true'] {
		background: var(--primary);
		color: var(--on-primary);
	}

	dl {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: 6px 14px;
		margin: 0 0 6px;
		padding: 12px;
		font-size: 0.875rem;
		line-height: 1.4;
		font-weight: 400;
		background: var(--primary-light1);
		border-radius: 10px;
	}

	dt {
		color: var(--primary);
	}

	dd {
		margin: 0;
	}

	.ratio {
		padding: 1px 4px;
		border-radius: 4px;
	}

	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 4px;
		padding-block: 4px;
	}

	.links > * {
		gap: 4px;
		padding-inline: 6px;
		min-height: 40px;
		color: var(--primary);
		font-size: 0.85rem;
		font-weight: 500;
		text-decoration: none;
	}
</style>
