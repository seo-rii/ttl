<script lang="ts">
	import { Paper } from 'nunui';
	import { textfit } from 'svelte-textfit';
	import LectureDetails from './LectureDetails.svelte';
	import { getSettings } from '../../settings.svelte.ts';
	import { compete } from '../../config.ts';
	import { competitionColor, competitionRatio, formatCompetition } from '../../core/compete.ts';
	import { courseColor } from '../../core/palette.ts';
	import { DAY_START, formatRange, toMinutes, type Placement } from '../../core/time.ts';
	import type { Lecture } from '../../core/types.ts';

	interface Props {
		lecture: Lecture;
		/** Where each meeting of the lecture sits in the grid, from `layoutBlocks()`. */
		placements: Placement[];
		/** Last hour row of the grid, used to turn times into percentages. */
		maxHour: number;
		/** A translucent, non-interactive preview of a hovered course. */
		preview?: boolean;
		mobile?: boolean;
		/** Rendering for the saved image: no interactive extras. */
		capturing?: boolean;
		/** Absent for read-only (shared) timetables. */
		onremove?: () => void;
	}

	let { lecture, placements, maxHour, preview = false, mobile = false, capturing = false, onremove }: Props = $props();

	let parent = $state<HTMLElement>();

	const settings = getSettings();
	let l = $derived(settings.messages);
	let color = $derived(courseColor(lecture));
	let badge = $derived(competitionColor(competitionRatio(lecture), { base: 'var(--surface)', weight: 50 }));

	function perc(hour: number, minute: number) {
		return ((toMinutes(hour, minute) - DAY_START) / (maxHour * 60 - DAY_START)) * 100;
	}
</script>

{#each placements as { slot, column, columns }}
	{@const top = perc(slot.sh, slot.sm)}
	{@const height = perc(slot.eh, slot.em) - top}
	{@const left = slot.date * 20 + 0.4 + (column * 20) / columns}
	{@const width = 20 / columns - 0.8}

	{#snippet summary()}
		<div class="summary" bind:this={parent}>
			<p use:textfit={{ height: 36, update: `${width}-${capturing}`, mode: 'multi', max: 16, min: 11 }} class="title">
				{#if lecture.code}
					<span class="code">{lecture.code}</span><br />
				{:else}
					<span class="spacer"></span>
				{/if}
				{lecture.title}
			</p>
			{#if lecture.where}
				<p class="where" use:textfit={{ parent, update: `${width}-${capturing}`, mode: 'single', max: 11, min: 7 }}>
					{lecture.where}
				</p>
			{/if}
			<p class="small">{formatRange(slot)}</p>
			{#if compete && !capturing}
				<p class="small badge" style:background={badge}>{l.COMPETITIVE} {formatCompetition(lecture)}</p>
			{/if}
		</div>
	{/snippet}

	<!-- On desktop a click removes the course; the details panel has a Remove button for keyboards. -->
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div
		class="block"
		class:preview
		style:background="{color}11"
		style:top="{top + 0.2}%"
		style:height="{height - 0.4}%"
		style:left="{left}%"
		style:width="{width}%"
		aria-hidden={preview || undefined}
		inert={preview || undefined}
		onclick={() => !mobile && onremove?.()}
	>
		<Paper hover={!mobile} {mobile} bl remap block target={summary}>
			<LectureDetails {lecture} {mobile} {onremove} />
		</Paper>
		<div class="bar" style:background="{color}aa"></div>
	</div>
{/each}

<style>
	.block {
		position: absolute;
		border-radius: 4px;
		cursor: pointer;

		:global(.trigger) {
			width: 100%;
			height: 100%;
		}
	}

	.preview {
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
</style>
