<script lang="ts">
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import { prefersReducedMotion } from 'svelte/motion';
	import { fade } from 'svelte/transition';
	import { shortPlace } from '../../core/places.ts';
	import { courseStyle } from '../../core/palette.ts';
	import { formatRange } from '../../core/time.ts';
	import type { Lecture, TimeSlot } from '../../core/types.ts';
	import { getSettings } from '../../settings.svelte.ts';

	interface Props extends Omit<HTMLButtonAttributes, 'slot'> {
		lecture: Lecture;
		slot: TimeSlot;
		hue: number;
		/** The position in the grid, as CSS. */
		area: string;
		/** This is the course's exam, whose room and people are not known. */
		exam?: boolean;
		/** A course that is only being pointed at in the list. */
		preview?: boolean;
	}

	let { lecture, slot, hue, area, exam = false, preview = false, ...rest }: Props = $props();

	const settings = getSettings();
	let [start, end] = $derived(formatRange(slot).split('–'));
	let place = $derived(shortPlace(lecture.where) || (lecture.custom ? '' : settings.messages.NO_PLACE));
</script>

<button
	type="button"
	class="course course-block"
	class:preview
	style="{courseStyle(hue)};{area}"
	inert={preview || undefined}
	out:fade={{ duration: prefersReducedMotion.current ? 0 : 200 }}
	{...rest}
>
	<span class="block-stipple" aria-hidden="true"></span>
	<span class="block-grain" aria-hidden="true"></span>
	<span class="text">
		<span class="title">{lecture.title}</span>
		{#if exam}
			<span class="place">{start}–<wbr />{end}</span>
		{:else}
			{#if place}<span class="place">{place}</span>{/if}
			{#if lecture.prof?.length}<span class="prof">{lecture.prof.join(', ')}</span>{/if}
			<span class="time">{formatRange(slot)}</span>
		{/if}
	</span>
</button>

<style>
	button {
		position: absolute;
		container-type: size;
		padding: 0;
		text-align: start;
		line-height: 1.2;
		cursor: pointer;
		transition: left var(--move), top var(--move), width var(--move), height var(--move), opacity var(--fade);
		animation: appear var(--move);
	}

	.text {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		gap: 3px;
		padding: 9px 5px 8px 10px;

		> * {
			flex: none;
		}
	}

	.title {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		overflow: hidden;
		font-size: 14.5px;
		font-weight: 700;
		letter-spacing: -0.035em;
		word-break: keep-all;
		overflow-wrap: anywhere;
		hyphens: auto;
	}

	.place {
		margin-top: 2px;
		font-size: 12.5px;
		font-weight: 600;
		letter-spacing: -0.02em;
		word-break: keep-all;
		color: var(--course-text-2);
	}

	.prof,
	.time {
		overflow: hidden;
		font-size: 12.5px;
		font-weight: 450;
		white-space: nowrap;
		text-overflow: ellipsis;
		color: var(--course-text-3);
	}

	.time {
		margin-top: auto;
		font-size: 11.5px;
		letter-spacing: -0.02em;
		font-variant-numeric: tabular-nums;
	}

	/* Short classes keep the title and the room; narrow blocks tighten up like on a phone. */
	@container (height < 118px) {
		.title {
			-webkit-line-clamp: 2;
			line-clamp: 2;
		}
	}

	@container (height < 88px) {
		.prof {
			display: none;
		}
	}

	@container (height < 66px) {
		.time {
			display: none;
		}
	}

	@container (width < 94px) {
		.prof {
			display: none;
		}

		.time {
			letter-spacing: -0.045em;
		}

		.title:lang(en) {
			font-size: 13.4px;
		}
	}

	@container (width < 94px) and (height > 104px) {
		.title {
			-webkit-line-clamp: 3;
			line-clamp: 3;
		}
	}

	@container (width < 84px) {
		.text {
			gap: 2px;
			padding: 7px 1px 6px 6px;
		}

		.title {
			-webkit-line-clamp: 3;
			line-clamp: 3;
			font-size: 12.3px;
			letter-spacing: -0.055em;

			&:lang(en) {
				font-size: 11.4px;
			}
		}

		.place {
			margin-top: 1px;
			font-size: 11.2px;
			font-weight: 550;
			letter-spacing: -0.03em;
		}

		.time {
			display: none;
		}
	}

	@container (width < 84px) and (height > 100px) {
		.title {
			-webkit-line-clamp: 4;
			line-clamp: 4;
		}
	}

	@container (width < 84px) and (height > 126px) {
		.title {
			-webkit-line-clamp: 5;
			line-clamp: 5;
		}
	}

	@container (width < 84px) and (height < 66px) {
		.title {
			-webkit-line-clamp: 2;
			line-clamp: 2;
		}
	}

	@container (width < 48px) {
		.text {
			padding-left: 5px;
		}

		.title {
			font-size: 11.5px;
			letter-spacing: -0.06em;
			word-break: break-all;
		}

		.place {
			display: none;
		}
	}

	@container (height < 46px) {
		.text {
			padding-block: 4px;
		}

		.title {
			-webkit-line-clamp: 1;
			line-clamp: 1;
		}

		.place {
			margin-top: 0;
		}
	}

	@container (height < 34px) {
		.place {
			display: none;
		}
	}

	@keyframes appear {
		from {
			opacity: 0;
			transform: scale(0.86);
		}
	}
</style>
