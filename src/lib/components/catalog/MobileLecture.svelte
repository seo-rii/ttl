<script lang="ts">
	import { prefersReducedMotion } from 'svelte/motion';
	import { slide } from 'svelte/transition';
	import { Button, Icon, Ripple } from 'nunui';
	import { getSettings } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { competitionColor, competitionRatio, formatCompetition } from '../../core/compete.ts';
	import { otlUrl, syllabusUrl } from '../../core/links.ts';
	import { DAY_KEYS, formatRange } from '../../core/time.ts';
	import type { Lecture } from '../../core/types.ts';

	let { lecture, deptMap }: { lecture: Lecture; deptMap: Record<string, string> } = $props();
	const planner = getPlanner();
	const detailsId = $props.id();
	let row: HTMLDivElement;
	const settings = getSettings();
	let l = $derived(settings.messages);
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

	function revealDetails() {
		if (expanded) row.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion.current ? 'instant' : 'smooth' });
	}
</script>

{#snippet competition()}
	<span class="ratio" style:background={competitionColor(competitionRatio(lecture), { base: 'var(--surface)', weight: settings.dark ? 68 : 50 })}>
		{formatCompetition(lecture)}
	</span>
{/snippet}

<div class="lecture" class:chosen bind:this={row}>
	<div class="row">
		<button
			type="button"
			class="summary"
			aria-expanded={expanded}
			aria-controls={expanded ? detailsId : undefined}
			onclick={() => (expanded = !expanded)}
		>
			<span class="copy">
				<span class="meta">
					{#if lecture.custom}
						{l.ADD_CUSTOM}
					{:else}
						<span>{lecture.code} {lecture.group} · {lecture.credit} {l.CREDIT}{lecture.au ? ` / ${lecture.au} AU` : ''}</span>
						{#if !expanded}
							<span class="competition">{l.COMPETITION_SHORT} {@render competition()}</span>
						{/if}
					{/if}
				</span>
				<span class="title">{lecture.title}</span>
				{#if summary}<span class="subtitle">{summary}</span>{/if}
			</span>
			<span class="chevron" class:expanded><Icon icon="expand_more" size={22} /></span>
			<Ripple primary />
		</button>
		{#if !lecture.custom}
			<button
				type="button"
				class="favorite"
				aria-label="{l.FAVORITE}: {lecture.title}"
				aria-pressed={favorite}
				onclick={() => planner.toggleFavorite(lecture)}
			>
				<Icon icon="favorite" size={21} outlined={!favorite} />
				<Ripple />
			</button>
		{/if}
		<button
			type="button"
			class="select"
			aria-label="{chosen ? l.UNSCHEDULE : l.SCHEDULE}: {lecture.title}"
			aria-pressed={chosen}
			onclick={() => planner.toggle(lecture)}
		>
			<Icon icon={chosen ? 'check' : 'add'} size={22} />
			<Ripple />
		</button>
	</div>
	{#if expanded}
		<div id={detailsId} transition:slide={{ duration: prefersReducedMotion.current ? 0 : 220 }} onintroend={revealDetails}>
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
						{@render competition()}
						({lecture.reg ?? 0}/{lecture.cap ?? 0})
					</dd>
				{/if}
			</dl>
			{#if lecture.code}
				<div class="links">
					<Button small transparent icon="history" onclick={() => (planner.history = lecture)}>{l.HISTORY}</Button>
					{#if syllabus}
						<a href={syllabus} target="_blank" rel="noopener noreferrer">
							{l.SYLLABUS}<Icon icon="open_in_new" size={16} /><span class="sr-only">({l.NEW_TAB})</span>
							<Ripple primary />
						</a>
					{/if}
					{#if otl}
						<a href={otl} target="_blank" rel="noopener noreferrer">
							OTL<Icon icon="open_in_new" size={16} /><span class="sr-only">({l.NEW_TAB})</span>
							<Ripple primary />
						</a>
					{/if}
				</div>
			{/if}
		</div>
	{/if}
</div>

<style>
	.lecture {
		border-bottom: 1px solid var(--primary-light3);
		padding-inline: 4px;
		overflow-wrap: anywhere;
		scroll-margin-top: 60px;
	}

	.row {
		position: relative;
		display: flex;
		align-items: center;
	}

	.row::before {
		content: '';
		position: absolute;
		left: -3px;
		width: 3px;
		height: min(58%, 52px);
		border-radius: 3px;
		background: var(--primary);
		transform: scaleY(0);
		transition: transform 200ms cubic-bezier(0.2, 0.8, 0.2, 1);
	}

	.chosen .row::before {
		transform: scaleY(1);
	}

	.row button {
		display: grid;
		place-items: center;
		padding: 0;
		border: 0;
		border-radius: 12px;
		background: transparent;
		color: var(--primary);
		cursor: pointer;
		--ripple-color: currentColor;
		--opacity: 0.12;
	}

	.row .summary {
		flex: 1;
		min-width: 0;
		grid-template-columns: minmax(0, 1fr) 30px;
		padding: 12px 0;
		text-align: start;
		color: var(--on-surface);
		line-height: 1.2;
	}

	.copy {
		justify-self: stretch;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		padding-inline: 4px;
		gap: 4px;
	}

	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 3px 4px;
		font-size: 0.75rem;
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
		color: var(--primary);
		transition: transform 0.2s;
	}

	.chevron.expanded {
		transform: rotate(180deg);
	}

	.favorite, .select {
		flex: none;
		width: 40px;
		height: 40px;
		transition: background-color 180ms, color 180ms;
	}

	.favorite[aria-pressed='true'] {
		color: light-dark(#b32552, #ff96b0);
	}

	.row .select {
		background: var(--primary-light2);
	}

	.select[aria-pressed='true'] {
		background: var(--primary);
		color: var(--on-primary);
	}

	.row button[aria-pressed='true'] :global(.notranslate) {
		animation: pop 260ms ease-out;
	}

	@keyframes pop {
		0% { transform: scale(0.82); }
		55% { transform: scale(1.16); }
		100% { transform: scale(1); }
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

	@media (max-height: 620px) {
		.row .summary {
			padding-block: 8px;
		}

		.title {
			line-height: 1.2;
		}

		dl {
			line-height: 1.3;
			padding: 8px 10px;
			gap: 4px 10px;
			margin: 0;
		}
	}

	.competition {
		white-space: nowrap;
	}

	.ratio {
		color: var(--on-surface);
		font-variant-numeric: tabular-nums;
		padding: 1px 4px;
		border-radius: 4px;
	}

	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 4px;
		padding-block: 4px;
	}

	.links :global(button), .links a {
		display: inline-flex;
		align-items: center;
		min-height: 40px;
		padding-inline: 6px;
		font-size: 0.85rem;
		font-weight: 500;
	}

	.links a {
		gap: 4px;
		border-radius: 12px;
		color: var(--primary);
		text-decoration: none;
	}
</style>
