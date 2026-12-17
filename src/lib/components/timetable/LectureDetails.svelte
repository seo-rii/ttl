<script lang="ts">
	import { Button, Icon, List, OneLine, Ripple } from 'nunui';
	import { getSettings } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { otlUrl, syllabusUrl } from '../../core/links.ts';
	import { DAY_KEYS, formatRange } from '../../core/time.ts';
	import type { Lecture } from '../../core/types.ts';

	interface Props {
		lecture: Lecture;
		/** Mobile shows the actions as a list in a bottom sheet. */
		mobile?: boolean;
		/** Absent for read-only (shared) timetables. */
		onremove?: () => void;
	}

	let { lecture, mobile = false, onremove }: Props = $props();

	const planner = getPlanner();
	const settings = getSettings();
	let l = $derived(settings.messages);
	let syllabus = $derived(
		lecture.code
			? syllabusUrl({ year: planner.year, term: planner.term, kcode: lecture.kcode, dept: lecture.dept, group: lecture.group })
			: undefined
	);
	let otl = $derived(otlUrl(lecture));

	function showHistory() {
		planner.history = lecture;
	}
</script>

<!-- Clicks inside the details must not bubble up to the block, which removes the lecture. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="details" onclick={(e) => e.stopPropagation()}>
	<p class="heading">
		{lecture.title}
		{#if lecture.code}<span class="code">{lecture.code}</span>{/if}
		{#if lecture.group}<span class="group">{lecture.group}</span>{/if}
	</p>
	{#if lecture.credit || lecture.au}
		<p class="info">
			<Icon icon="readiness_score" />{lecture.credit}{l.CREDIT}
			{#if lecture.au}/ {lecture.au} AU{/if}
		</p>
	{/if}
	{#if lecture.where}
		<p class="info"><Icon icon="apartment" />{lecture.where}</p>
	{/if}
	{#if lecture.prof?.length}
		<p class="info"><Icon icon="person" />{lecture.prof.join(', ')}</p>
	{/if}
	{#if !lecture.custom}
		<p class="info"><Icon icon="account_circle" />{lecture.reg}/{lecture.cap}{l.N_APPLY}</p>
	{/if}
	<p class="info"><Icon icon="timer" />{l.TIME}</p>
	<ul>
		{#each lecture.time as slot}
			<li>{l[DAY_KEYS[slot.date]]} {formatRange(slot)}</li>
		{/each}
	</ul>

	<hr />
	{#if mobile}
		<List>
			{#if lecture.code}
				<OneLine icon="list" title={l.HISTORY} onclick={showHistory} />
				<a href={syllabus} target="_blank" rel="noopener noreferrer" aria-label="{l.SYLLABUS} ({l.NEW_TAB})">
					<OneLine icon="description" title={l.SYLLABUS} />
				</a>
				{#if otl}
					<a href={otl} target="_blank" rel="noopener noreferrer" aria-label="OTL ({l.NEW_TAB})">
						<OneLine icon="open_in_new" title="OTL" />
					</a>
				{/if}
			{/if}
			{#if onremove}
				<OneLine icon="close" title={l.REMOVE} onclick={onremove} />
			{/if}
		</List>
	{:else}
		<div class="actions">
			{#if lecture.code}
				<Button small icon="list" onclick={showHistory}>{l.HISTORY}</Button>
				<a class="link" href={syllabus} target="_blank" rel="noopener noreferrer" aria-label="{l.SYLLABUS} ({l.NEW_TAB})">
					<Icon icon="description" size={16} />{l.SYLLABUS}
					<Ripple primary />
				</a>
				{#if otl}
					<a class="link" href={otl} target="_blank" rel="noopener noreferrer" aria-label="OTL ({l.NEW_TAB})">
						<Icon icon="open_in_new" size={16} />OTL
						<Ripple primary />
					</a>
				{/if}
			{/if}
			{#if onremove}
				<Button small outlined icon="close" onclick={onremove}>{l.REMOVE}</Button>
			{/if}
		</div>
	{/if}
</div>

<style>
	.details {
		padding: 12px;
		max-width: 360px;
		font-size: 1rem;
		cursor: auto;
	}

	p {
		margin: 0 0 6px 0;
	}

	.heading {
		font-weight: 500;
		font-size: 1.2em;

		.code {
			font-size: 0.76em;
			opacity: 0.8;
			font-weight: 300;
		}

		.group {
			font-size: 0.66em;
			opacity: 0.8;
			font-weight: 300;
		}
	}

	.info {
		font-weight: 300;
		font-size: 0.8em;
	}

	ul {
		font-size: 0.7em;
		margin: 0 0 12px 0;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 4px;
	}

	a {
		display: block;
		color: var(--on-surface);
		text-decoration: none;
	}

	.link {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 2px 10px;
		border-radius: 16px;
		font-size: 0.85em;
		background: var(--primary-light2);
	}
</style>
