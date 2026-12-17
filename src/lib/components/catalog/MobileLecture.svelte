<script lang="ts">
	import { tick } from 'svelte';
	import { Button, Icon, IconButton, Ripple } from 'nunui';
	import { getSettings } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { competitionColor, competitionRatio, formatCompetition } from '../../core/compete.ts';
	import { otlUrl, syllabusUrl } from '../../core/links.ts';
	import { DAY_KEYS, formatRange } from '../../core/time.ts';
	import type { Lecture } from '../../core/types.ts';

	let { lecture, deptMap }: { lecture: Lecture; deptMap: Record<string, string> } = $props();
	const planner = getPlanner();
	const detailsId = $props.id();
	let row: HTMLLIElement;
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
		<Button transparent class="summary" aria-expanded={expanded} aria-controls={detailsId} onclick={toggleDetails}>
			<span class="copy">
				<span class="meta">
					{#if lecture.custom}
						{l.ADD_CUSTOM}
					{:else}
						{lecture.code} {lecture.group} · {lecture.credit} {l.CREDIT}{lecture.au ? ` / ${lecture.au} AU` : ''}
					{/if}
				</span>
				<span class="title">{lecture.title}</span>
				{#if summary}<span class="subtitle">{summary}</span>{/if}
			</span>
			<span class="chevron" class:expanded><Icon icon="expand_more" size={22} /></span>
		</Button>
		<div class="actions">
			{#if !lecture.custom}
				<IconButton
					class="favorite"
					icon="favorite"
					size={31}
					aria-label="{l.FAVORITE}: {lecture.title}"
					aria-pressed={favorite}
					outlined={!favorite}
					onclick={() => planner.toggleFavorite(lecture)}
				/>
			{/if}
			<IconButton
				class="select"
				icon={chosen ? 'check' : 'add'}
				size={32}
				aria-label="{chosen ? l.UNSCHEDULE : l.SCHEDULE}: {lecture.title}"
				aria-pressed={chosen}
				onclick={() => planner.toggle(lecture)}
			/>
		</div>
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
		{/if}
	</div>
</li>

<style>
	li {
		border-bottom: 1px solid var(--primary-light3);
		padding-inline: 4px;
		overflow-wrap: anywhere;
		scroll-margin-top: 60px;
	}

	li.chosen {
		background: var(--secondary-light2);
		box-shadow: inset 3px 0 var(--secondary);
		border-radius: 8px;
	}

	/* A single disclosure button spans the title and arrow. The two independent
	   actions occupy the middle track without nesting buttons. */
	.row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto 40px;
		align-items: center;
	}

	.row :global(button.summary) {
		--opacity: 0.12;
		display: grid;
		grid-column: 1 / -1;
		grid-row: 1;
		grid-template-columns: subgrid;
		align-items: center;
		padding: 12px 0;
		text-align: start;
		color: var(--on-surface);
		line-height: 1.2;
	}

	.copy {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		padding-inline: 4px;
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

	:global(.summary[aria-expanded='false']) .title {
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
		grid-column: 3;
		justify-self: center;
		color: var(--primary);
		transition: transform 0.2s;
	}

	.chevron.expanded {
		transform: rotate(180deg);
	}

	.actions {
		display: flex;
		position: relative;
		grid-column: 2;
		grid-row: 1;
	}

	.actions :global(button) {
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		border-radius: 12px;
		color: var(--primary);
		cursor: pointer;
		--ripple-color: currentColor;
	}

	.actions :global(.favorite[aria-pressed='true']) {
		color: light-dark(#b32552, #ff96b0);
	}

	.actions :global(.select) {
		background: var(--primary-light2);
	}

	.actions :global(.select[aria-pressed='true']) {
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
