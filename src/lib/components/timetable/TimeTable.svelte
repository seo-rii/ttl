<script lang="ts">
	import { tick } from 'svelte';
	import { CircularProgress, Icon, Ripple } from 'nunui';
	import Card from '../Card.svelte';
	import LectureBlock from './LectureBlock.svelte';
	import TableMenu from './TableMenu.svelte';
	import { downloadImage, qrCode, wait } from './share.ts';
	import { getSettings, termName } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { shareUrl } from '../../core/links.ts';
	import { DAY_KEYS, formatClock, hasOverlap, layoutBlocks, slotKey, tableDays, tableStartHour, tableEndHour } from '../../core/time.ts';
	import type { Lecture } from '../../core/types.ts';

	interface Props {
		/** The courses to show: the planner's selection, or a shared timetable. */
		lectures: Lecture[];
		/** A shared timetable is read-only and can be copied over the user's own. */
		shared?: boolean;
		mobile?: boolean;
		onapply?: () => void;
	}

	let { lectures, shared = false, mobile = false, onapply }: Props = $props();

	const planner = getPlanner();

	let container = $state<HTMLElement>();
	/** While capturing, the table renders as a fixed-size poster without interactive parts. */
	let capturing = $state(false);
	let name = $state('');
	let watermarkQr = $state('');

	const settings = getSettings();
	let l = $derived(settings.messages);
	let preview = $derived(!shared && planner.preview && !planner.isSelected(planner.preview) ? planner.preview : null);
	let segments = $derived(shared ? [] : planner.segments);
	let visible = $derived(preview ? [...lectures, preview] : lectures);
	let layout = $derived(layoutBlocks(visible));
	let days = $derived(tableDays(visible));
	let overlapExist = $derived(hasOverlap(lectures));
	let minHour = $derived(tableStartHour(visible));
	let maxHour = $derived(tableEndHour(visible));
	let hours = $derived(Array.from({ length: maxHour - minHour + 1 }, (_, i) => i + minHour));
	let credit = $derived(lectures.reduce((sum, lecture) => sum + (lecture.credit || 0), 0));
	let au = $derived(lectures.reduce((sum, lecture) => sum + (lecture.au || 0), 0));
	let courses = $derived(lectures.filter((lecture) => !lecture.custom).length);

	function perc(minutes: number) {
		return ((minutes - minHour * 60) / ((maxHour - minHour) * 60)) * 100;
	}

	async function capture(title: string) {
		name = title;
		capturing = true;
		try {
			watermarkQr = await qrCode(shareUrl(lectures, planner.semester), settings.dark);
			await tick();
			// Let the fixed-size layout and the text fitting settle before drawing.
			await wait(400);
			await downloadImage(container!, 'TTL.png');
		} finally {
			name = '';
			capturing = false;
		}
	}
</script>

<div class="table" class:capturing bind:this={container}
	style:--days={days.length} style:--hours={maxHour - minHour}>
	<!-- Kept mounted so the warning is announced when it appears. -->
	<div role="status">
		{#if overlapExist && !capturing}
			<Card tone="secondary" class="warning">
				<Icon icon="error" />
				<span>{l.DUPLICATE_WARN}</span>
			</Card>
		{/if}
	</div>
	<div class="heading">
		<div class="description">
			<h2 class="title">
				<Icon icon={shared ? 'share' : 'table'} />
				{name ? name + l.OF : ''}
				{shared && !name ? l.SHARED_TABLE : l.TABLE}
			</h2>
			<span class="term">{planner.year} {termName(planner.term, l)}</span>
		</div>
		<span class="summary">
			<span class="count">{credit}</span>{l.CREDIT} /
			{#if au}
				<span class="count">{au}</span>AU /
			{/if}
			<span class="count">{courses}</span>{l.COURSE}
			{#if !capturing}
				<TableMenu {lectures} {shared} {mobile} oncapture={capture} {onapply} />
			{/if}
		</span>
	</div>
	<div class="days" aria-hidden="true">
		{#each days as date}
			<div>{l[DAY_KEYS[date]]}</div>
		{/each}
	</div>
	<div class="grid">
		<div class="hours" aria-hidden="true">
			{#each hours as h}
				<span>{h}</span>
			{/each}
		</div>
		<div class="week" class:desktop={!mobile}>
			{#if !capturing}
				{#each days as date}
					{#each segments as [s, e]}
						{@const key = slotKey(date, s)}
						{#if s >= minHour * 60 && e <= maxHour * 60}
							<!-- A mouse shortcut for the time filter in the lecture list, which is keyboard accessible. -->
							<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
							<div
								class="slot"
								class:active={planner.slot === key}
								title="{l[DAY_KEYS[date]]} {formatClock(s)} – {formatClock(e)}"
								aria-hidden="true"
								onclick={() => planner.toggleSlot(key)}
								style:top="{perc(s)}%"
								style:height="{perc(e) - perc(s)}%"
								style:left="{date * 100 / days.length + 0.4}%"
							>
								{#if mobile}<Ripple active={planner.slot === key} />{/if}
							</div>
						{/if}
					{/each}
				{/each}
			{/if}

			{#each lectures as lecture, i (lecture)}
				<LectureBlock
					{lecture}
					placements={layout[i]}
					{minHour}
					dayCount={days.length}
					{maxHour}
					{mobile}
					{capturing}
					onremove={shared ? undefined : () => planner.remove(lecture)}
				/>
			{/each}
			{#if preview && !capturing}
				<LectureBlock lecture={preview} placements={layout[lectures.length]} {minHour} {maxHour} dayCount={days.length} preview />
			{/if}
		</div>
	</div>
	{#if capturing}
		<div class="watermark">
			{#if watermarkQr}<img src={watermarkQr} alt={l.QR_ALT} />{/if}
			<div>kaist/TTL</div>
		</div>
	{/if}
</div>
{#if capturing}
	<div class="full" role="status" aria-busy="true">
		<p>{l.CAPTURING}</p>
		<CircularProgress indeterminate aria-hidden="true" />
	</div>
{/if}

<style>
	.table {
		container-type: inline-size;
		width: 100%;
		height: 100%;
		background: var(--surface);
		border-radius: 12px;
		position: relative;
		display: flex;
		flex-direction: column;
		font-size: 1.2em;
		font-weight: 500;
		min-height: var(--table-min-height, calc(96px + var(--hours) * 58px));

		:global(.warning) {
			margin: 12px;
			display: flex;
			align-items: center;
			gap: 6px;
		}
	}

	.heading {
		padding: 12px;
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 4px;
	}

	.description {
		display: flex;
		align-items: baseline;
		flex-wrap: wrap;
		column-gap: 6px;
	}

	.title {
		margin: 0;
		font-size: 1.6em;
		font-weight: 300;
		word-break: keep-all;
		overflow-wrap: anywhere;
	}

	.term {
		opacity: 0.7;
		font-size: 0.7em;
		font-weight: 300;
	}

	.summary {
		white-space: nowrap;
		margin-left: auto;
		display: flex;
		align-items: center;
		gap: 2px;
		font-size: 0.8em;
		font-weight: 300;
	}

	.count {
		font-size: 1.4em;
		font-weight: 500;
	}

	.days {
		padding: 12px 6px 12px var(--hour-width);
		display: grid;
		grid-template-columns: repeat(var(--days), 1fr);
		text-align: center;
		position: sticky;
		top: 0;
		background: var(--surface);
		z-index: 1;
		border-radius: 12px;
	}

	.grid {
		flex: 1;
		display: flex;
		align-items: center;
		padding: 12px 6px 24px 0;
	}

	.hours {
		width: var(--hour-width);
		height: calc(100% + 9px);
		margin: -3px 0 -6px 0;
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-direction: column;
		font-weight: 300;
		font-size: 0.6em;
	}

	.week {
		display: flex;
		position: relative;
		flex: 1;
		height: 100%;
		background: linear-gradient(to bottom, var(--primary-light2) 1px, transparent 1px) 0 0 / 100% calc(100% / var(--hours));
	}

	.days,
	.grid {
		--hour-width: 60px;
	}

	@container (max-width: 500px) {
		.description {
			flex-direction: column;
		}

		.title {
			font-size: 1.1em;
		}

		.summary {
			font-size: 0.7em;
		}

		.days,
		.grid {
			--hour-width: 34px;
		}

		.days {
			font-size: 0.85em;
		}
	}

	.slot {
		position: absolute;
		width: calc(100% / var(--days) - 0.8%);
		background: transparent;
		border-radius: 12px;
		transition: background-color 140ms, box-shadow 140ms;
		overflow: hidden;
		cursor: pointer;

		&.active {
			background-color: var(--primary-light4);
			box-shadow: inset 0 0 0 1px var(--primary);
		}
	}

	@media (hover: hover) {
		.desktop .slot:hover:not(.active) {
			background-color: var(--primary-light2);
		}
	}

	.watermark {
		display: flex;
		flex-direction: column;
		align-items: end;
		margin: 4px 12px 12px 12px;
		font-weight: 300;
		position: relative;

		img {
			width: 80px;
			height: 80px;
			margin-right: -6px;
			position: absolute;
			top: -80px;
		}

		div {
			opacity: 0.6;
		}
	}

	.capturing {
		--table-min-height: 900px;
		position: fixed;
		width: 540px !important;
		height: 960px !important;
		left: 0 !important;
		top: 0 !important;
		border-radius: 0 !important;

		/* Allow for small differences in font metrics when the table is cloned into an SVG. */
		.title {
			white-space: nowrap;
			padding-inline-end: 5px;
			overflow: hidden;
			text-overflow: ellipsis;
		}
	}

	.full {
		position: fixed;
		z-index: 999;
		inset: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		background: var(--surface);
	}
</style>
