<script lang="ts">
	import { Button, Icon, IconButton, Ripple } from 'nunui';
	import Scrolling from './Scrolling.svelte';
	import { getSettings } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { otlUrl, syllabusUrl } from '../../core/links.ts';
	import { competitionColor, competitionRatio, formatCompetition } from '../../core/compete.ts';
	import { DAY_KEYS, formatRange } from '../../core/time.ts';
	import type { Lecture } from '../../core/types.ts';

	let { lecture, deptMap, favorite, chosen }: {
		lecture: Lecture;
		deptMap: Record<string, string>;
		favorite: boolean;
		chosen: boolean;
	} = $props();

	const planner = getPlanner();

	const settings = getSettings();
	let l = $derived(settings.messages);
	let ratio = $derived(competitionRatio(lecture));
	let badge = $derived(ratio ? competitionColor(ratio, { base: 'var(--surface)', weight: 50 }) : undefined);
	let syllabus = $derived(
		lecture.kcode
			? syllabusUrl({ year: planner.year, term: planner.term, kcode: lecture.kcode, dept: lecture.dept, group: lecture.group })
			: undefined
	);
	let otl = $derived(otlUrl(lecture));

	/** Runs a cell control's own action without also toggling the row. */
	function only(action: () => void) {
		return (e: Event) => {
			e.stopPropagation();
			action();
		};
	}
</script>

<td>
	<IconButton
		icon="favorite"
		size="18"
		aria-label="{l.FAVORITE}: {lecture.title}"
		aria-pressed={favorite}
		active={favorite}
		onclick={only(() => planner.toggleFavorite(lecture))}
	/>
	{lecture.dept !== undefined ? deptMap[lecture.dept] : ''}
</td>
<td>{lecture.credit}</td>
<td>
	<IconButton icon="list" size="18" aria-label="{l.HISTORY}: {lecture.title}" onclick={only(() => (planner.history = lecture))} />
	<span class="inline">{lecture.code}</span>
	{#if lecture.group}
		<span class="inline group">{lecture.group}</span>
	{/if}
</td>
<td>{lecture.prof?.join(', ')}</td>
<td class="title-cell">
	<!-- No handler of its own: the click bubbles to the row. -->
	<Button transparent class="choose" aria-pressed={chosen}>{lecture.title}</Button>
</td>
<td>
	{#each lecture.time as time}
		<p>{l[DAY_KEYS[time.date]]} {formatRange(time)}</p>
	{/each}
</td>
<td>
	<Scrolling>
		<span class="badge" style:background={badge}>{formatCompetition(lecture)}</span>
		({lecture.reg}/{lecture.cap})
	</Scrolling>
</td>
<td>{lecture.type || ''}</td>
<td>
	<div class="links">
		{#if syllabus}
			<a
				class="icon-link"
				href={syllabus}
				target="_blank"
				rel="noopener noreferrer"
				title={l.SYLLABUS}
				aria-label="{l.SYLLABUS}: {lecture.title} ({l.NEW_TAB})"
				onclick={(e) => e.stopPropagation()}
			>
				<Icon icon="description" size={18} />
				<Ripple center primary />
			</a>
		{/if}
		{#if otl}
			<a
				class="icon-link"
				href={otl}
				target="_blank"
				rel="noopener noreferrer"
				title="OTL"
				aria-label="OTL: {lecture.title} ({l.NEW_TAB})"
				onclick={(e) => e.stopPropagation()}
			>
				<Icon icon="open_in_new" size={18} />
				<Ripple center primary />
			</a>
		{/if}
	</div>
</td>

<style>
	td {
		padding: 10px 4px !important;
		overflow: hidden;

		&,
		& :global(*) {
			color: var(--on-surface) !important;
		}
	}

	p {
		margin: 0;
	}

	.inline {
		display: inline-block;
	}

	.group {
		font-size: 0.8em;
	}

	.links {
		display: flex;
		gap: 4px;
	}

	.icon-link {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 32px;
		height: 32px;
		border-radius: 50%;
	}

	.title-cell :global(button.choose) {
		/* The whole row already responds to hover and selection. */
		--opacity: 0;
		display: block;
		padding: 0;
		text-align: start;
		font: inherit;
		overflow-wrap: anywhere;
		border-radius: 4px;

		&:focus-visible {
			outline: 2px solid var(--primary);
			outline-offset: 2px;
		}
	}

	.badge {
		display: inline-block;
		padding: 0 4px;
		border-radius: 4px;
		font-weight: 500;
	}
</style>
