<script lang="ts">
	import { Paper, Ripple } from 'nunui';
	import { textfit } from 'svelte-textfit';
	import LectureDetails from './LectureDetails.svelte';
	import { getSettings } from '../../settings.svelte.ts';
	import { compete } from '../../config.ts';
	import { competitionColor, competitionRatio, formatCompetition } from '../../core/compete.ts';
	import { courseColor } from '../../core/palette.ts';
	import { formatRange, toMinutes, type Placement } from '../../core/time.ts';
	import type { Lecture } from '../../core/types.ts';

	interface Props {
		lecture: Lecture;
		/** Where each meeting of the lecture sits in the grid, from `layoutBlocks()`. */
		placements: Placement[];
		minHour: number;
		dayCount: number;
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

	let { lecture, placements, minHour, maxHour, dayCount, preview = false, mobile = false, capturing = false, onremove }: Props = $props();

	const settings = getSettings();
	let l = $derived(settings.messages);
	let color = $derived(courseColor(lecture));
	let badge = $derived(competitionColor(competitionRatio(lecture), { base: 'var(--surface)', weight: 50 }));

	function perc(hour: number, minute: number) {
		return ((toMinutes(hour, minute) - minHour * 60) / ((maxHour - minHour) * 60)) * 100;
	}
</script>

{#each placements as { slot, column, columns }}
	{@const top = perc(slot.sh, slot.sm)}
	{@const height = perc(slot.eh, slot.em) - top}
	{@const left = (slot.date + column / columns) * 100 / dayCount + 0.4}
	{@const width = 100 / dayCount / columns - 0.8}

	{#snippet summary()}
		<div class="summary">
			<p use:textfit={{ height: 36, update: `${width}-${capturing}`, mode: 'multi', max: 16, min: 11 }} class="title">
				{#if lecture.code}
					<span class="code">{lecture.code}</span><br />
				{:else}
					<span class="spacer"></span>
				{/if}
				{lecture.title}
			</p>
			{#if lecture.where}
				<p class="where">{lecture.where}</p>
			{/if}
			<p class="small">{formatRange(slot)}</p>
			{#if compete && !capturing}
				<p class="small badge" style:background={badge}>{l.COMPETITIVE} {formatCompetition(lecture)}</p>
			{/if}
			{#if mobile && !preview && !capturing}<Ripple primary />{/if}
		</div>
	{/snippet}

	<!-- On desktop a click removes the course; the details panel has a Remove button for keyboards. -->
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div
		class="block"
		class:preview
		class:desktop={!mobile && !capturing}
		style:background="{color}11"
		style:top="{top + 0.2}%"
		style:height="{height - 0.4}%"
		style:left="{left}%"
		style:width="{width}%"
		aria-hidden={preview || undefined}
		inert={preview || undefined}
		onclick={() => !mobile && onremove?.()}
	>
		<Paper hover={!mobile} {mobile} bl remap block automove={{ threshold: { vertical: 280 } }} target={summary}>
			<LectureDetails {lecture} {mobile} {onremove} />
		</Paper>
		<div class="bar" style:background="{color}aa"></div>
	</div>
{/each}

<style>
	.block {
		position: absolute;
		container-type: size;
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

	.desktop:not(.preview) {
		animation: appear 180ms ease-out;

		.summary {
			transition: background-color 140ms;
		}

		&:hover .summary {
			background-color: color-mix(in srgb, var(--primary) 8%, transparent);
		}
	}

	@keyframes appear {
		from { opacity: 0.5; transform: scale(.96); }
	}

	.summary {
		box-sizing: border-box;
		height: 100%;
		overflow: hidden;
		padding: 3px 4px 3px 8px;
		font-size: 0.78em;
		line-height: 1.1;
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
		margin: 0 0 2px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.title {
		white-space: normal;
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 3;
		line-clamp: 3;
	}

	.code {
		font-size: clamp(8px, 11cqw, 0.8em);
		opacity: 0.6;
	}

	.spacer {
		display: block;
		margin: 4px 0;
	}

	.where {
		font-size: clamp(8px, 9cqw, 11px);
		font-weight: 300;
		opacity: 0.6;
	}

	.small {
		font-size: 0.6em;
		font-weight: 300;
		opacity: 0.6;
	}

	.badge {
		border-radius: 2px;
		display: inline-block;
		max-width: 100%;
		box-sizing: border-box;
		padding: 2px;
	}

	@container (height < 88px) {
		p {
			margin: 0;
		}

		.badge {
			padding-block: 0;
		}
	}

	@container (height < 76px) {
		.badge {
			display: none;
		}
	}

	@container (height < 66px) {
		.where,
		.small {
			display: none;
		}
	}

	@container (width < 80px) {
		.summary {
			padding-right: 2px;
		}

		.small {
			font-size: 0.55em;
		}
	}
</style>
