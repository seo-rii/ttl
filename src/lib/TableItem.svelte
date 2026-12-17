<script lang="ts">
	import { Button, Icon, List, OneLine, Paper } from 'nunui';
	import { textfit } from 'svelte-textfit';
	import { messages } from './settings.svelte.ts';
	import { compete } from './config.ts';
	import { getPlanner } from './state/planner.svelte.ts';
	import { otlUrl, syllabusUrl } from './core/links.ts';
	import { competitionColor, competitionRatio, formatCompetition } from './core/compete.ts';
	import { courseColor } from './core/palette.ts';
	import { DAY_KEYS, DAY_START, formatRange, toMinutes } from './core/time.ts';
	import type { Lecture } from './core/types.ts';

	interface Props {
		data: Lecture;
		hover?: boolean;
		mobile?: boolean;
		levels: [number, number][];
		offset: number;
		capturing?: boolean;
		maxHour: number;
		/** Purely visual preview (e.g. the hovered course); hidden from assistive technology. */
		'aria-hidden'?: boolean;
		onremove?: () => void;
	}

	let {
		data,
		hover = false,
		mobile = false,
		levels,
		offset,
		capturing = false,
		maxHour,
		'aria-hidden': ariaHidden = false,
		onremove
	}: Props = $props();

	const planner = getPlanner();
	let parent = $state<HTMLElement>();

	let l = $derived(messages());
	let color = $derived(courseColor(data));
	let ratio = $derived(competitionRatio(data));
	let syllabus = $derived(data.code ? syllabusUrl({ year: planner.year, term: planner.term, kcode: data.kcode, dept: data.dept, group: data.group }) : null);
	let otl = $derived(otlUrl(data));

	function perc(hour: number, minute: number) {
		return ((toMinutes(hour, minute) - DAY_START) / (maxHour * 60 - DAY_START)) * 100;
	}

	function showHistory(e: Event) {
		e.stopPropagation();
		planner.history = data;
	}
</script>

{#each data.time as time, i}
	{@const top = perc(time.sh, time.sm)}
	{@const height = perc(time.eh, time.em) - top}
	{@const [column, columns] = levels[offset + i] ?? [0, 1]}
	{@const left = time.date * 20 + 0.4 + (column * 20) / columns}
	{@const width = 20 / columns - 0.8}

	{#snippet summary()}
		<div class="summary" bind:this={parent}>
			<p use:textfit={{ height: 36, update: `${width}-${capturing}`, mode: 'multi', max: 16, min: 11 }} class="title">
				{#if data.code}
					<span class="code">{data.code}</span><br />
				{:else}
					<span class="spacer"></span>
				{/if}
				{data.title}
			</p>
			{#if data.where}
				<p class="where" use:textfit={{ parent, update: `${width}-${capturing}`, mode: 'single', max: 11, min: 7 }}>
					{data.where}
				</p>
			{/if}
			<p class="small">{formatRange(time)}</p>
			{#if compete && !capturing}
				<p class="small badge" style:background={competitionColor(ratio, { base: 'var(--surface)', weight: 50 })}>
					{l.COMPETITIVE}
					{formatCompetition(data)}
				</p>
			{/if}
		</div>
	{/snippet}

	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div
		class="item"
		class:hover
		style:background="{color}11"
		style:top="{top + 0.2}%"
		style:height="{height - 0.4}%"
		style:left="{left}%"
		style:width="{width}%"
		aria-hidden={ariaHidden || undefined}
		inert={ariaHidden || undefined}
		onclick={() => !mobile && onremove?.()}
	>
		<Paper hover={!mobile} {mobile} bl remap block target={summary}>
			<!-- Clicks inside the details must not bubble up and remove the lecture. -->
			<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
			<div class="details" onclick={(e) => e.stopPropagation()}>
				<p class="heading">
					{data.title}
					{#if data.code}<span class="code">{data.code}</span>{/if}
					{#if data.group}<span class="group">{data.group}</span>{/if}
				</p>
				{#if data.credit || data.au}
					<p class="info">
						<Icon icon="readiness_score" />{data.credit}{l.CREDIT}
						{#if data.au}/ {data.au} AU{/if}
					</p>
				{/if}
				{#if data.where}
					<p class="info"><Icon icon="apartment" />{data.where}</p>
				{/if}
				{#if data.prof?.length}
					<p class="info"><Icon icon="person" />{data.prof.join(', ')}</p>
				{/if}
				{#if !data.custom}
					<p class="info"><Icon icon="account_circle" />{data.reg}/{data.cap}{l.N_APPLY}</p>
				{/if}
				<p class="info"><Icon icon="timer" />{l.TIME}</p>
				<ul>
					{#each data.time as slot}
						<li>{l[DAY_KEYS[slot.date]]} {formatRange(slot)}</li>
					{/each}
				</ul>

				<hr />
				{#if mobile}
					<List>
						{#if data.code}
							<OneLine icon="list" title={l.HISTORY} onclick={() => (planner.history = data)} />
							<a href={syllabus} target="_blank" rel="noopener noreferrer" aria-label="{l.SYLLABUS} ({l.NEW_TAB})">
								<OneLine icon="description" title={l.SYLLABUS} />
							</a>
							{#if otl}
								<a href={otl} target="_blank" rel="noopener noreferrer" aria-label="OTL ({l.NEW_TAB})">
									<OneLine icon="open_in_new" title="OTL" />
								</a>
							{/if}
						{/if}
						<OneLine icon="close" title={l.REMOVE} onclick={() => onremove?.()} />
					</List>
				{:else}
					<div class="actions">
						{#if data.code}
							<Button small icon="list" onclick={showHistory}>{l.HISTORY}</Button>
							<a class="link" href={syllabus} target="_blank" rel="noopener noreferrer" aria-label="{l.SYLLABUS} ({l.NEW_TAB})">
								<Icon icon="description" size={16} />{l.SYLLABUS}
							</a>
							{#if otl}
								<a class="link" href={otl} target="_blank" rel="noopener noreferrer" aria-label="OTL ({l.NEW_TAB})">
									<Icon icon="open_in_new" size={16} />OTL
								</a>
							{/if}
						{/if}
						{#if onremove}
							<Button small outlined icon="close" onclick={() => onremove?.()}>{l.REMOVE}</Button>
						{/if}
					</div>
				{/if}
			</div>
		</Paper>
		<div class="bar" style:background="{color}aa"></div>
	</div>
{/each}

<style>
	.item {
		position: absolute;
		border-radius: 4px;
		cursor: pointer;

		:global(.trigger) {
			width: 100%;
			height: 100%;
		}
	}

	.hover {
		opacity: 0.5;
	}

	.summary {
		width: calc(100% - 16px);
		height: calc(100% - 16px);
		padding: 2px 6px 2px 8px;
		font-size: 0.78em;
	}

	.bar {
		position: absolute;
		left: 3px;
		width: 2px;
		top: 4px;
		bottom: 4px;
		border-radius: 4px;
	}

	p {
		margin: 0 0 6px 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.title {
		margin: 0 0 4px 0;
		white-space: normal;
	}

	.code {
		font-size: max(0.8em, 8px);
		opacity: 0.6;
	}

	.spacer {
		display: block;
		margin: 4px 0;
	}

	.where {
		font-size: 0.7em;
		font-weight: 300;
		opacity: 0.6;
		margin-bottom: 2px;
	}

	.small {
		font-size: 0.6em;
		font-weight: 300;
		opacity: 0.6;
		white-space: normal;
	}

	.badge {
		border-radius: 2px;
		display: inline-block;
		padding: 2px;
	}

	.details {
		padding: 12px;
		max-width: 360px;
		font-size: 1rem;
		cursor: auto;

		p {
			white-space: normal;
		}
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

		&:hover {
			background: var(--primary-light4);
		}
	}
</style>
