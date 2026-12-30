<script lang="ts">
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import { prefersReducedMotion } from 'svelte/motion';
	import { fade } from 'svelte/transition';
	import { shortPlace } from '../../core/places.ts';
	import { courseStyle } from '../../core/palette.ts';
	import { formatRange } from '../../core/time.ts';
	import type { Lecture, TimeSlot } from '../../core/types.ts';
	import { getSchool } from '../../school.ts';
	import { getSettings } from '../../settings.svelte.ts';

	interface Props extends Omit<HTMLButtonAttributes, 'slot'> {
		lecture: Lecture;
		slot: TimeSlot;
		hue: number;
		/** The position in the grid, as CSS. */
		area: string;
		/** An exam may take place in a different room than the class. */
		exam?: boolean;
		/** A course that is only being pointed at in the list. */
		preview?: boolean;
		/** Said right below the title. The people make room for it. */
		note?: string;
		/** Others stand out, and this one steps back. */
		aside?: boolean;
	}

	let { lecture, slot, hue, area, exam = false, preview = false, note, aside = false, ...rest }: Props = $props();

	const school = getSchool();
	const settings = getSettings();
	let [start, end] = $derived(formatRange(slot).split('–'));
	let place = $derived(slot.room || shortPlace(lecture.where, school) || (lecture.custom ? '' : settings.messages.NO_PLACE));
</script>

<button
	type="button"
	class="course course-block"
	class:preview
	class:aside
	style="{courseStyle(hue)};{area}"
	inert={preview || undefined}
	out:fade={{ duration: prefersReducedMotion.current ? 0 : 200 }}
	{...rest}
>
	<span class="block-stipple" aria-hidden="true"></span>
	<span class="block-grain" aria-hidden="true"></span>
	<span class="text">
		<span class="title">{lecture.title}</span>
		{#if note}<span class="place note">{note}</span>{/if}
		{#if exam}
			<span class="place">{start}–<wbr />{end}</span>
			{#if slot.room}<span class="place">{slot.room}</span>{/if}
		{:else}
			{#if place}<span class="place">{place}</span>{/if}
			{#if !note && lecture.prof?.length}<span class="prof">{lecture.prof.join(', ')}</span>{/if}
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
		transition: left var(--move), top var(--move), width var(--move), height var(--move), opacity var(--fade), --veil var(--fade), color var(--fade);
		animation: appear var(--move);
	}

	/* What does not fit below the title wraps into a second column, which is out of sight. */
	.text {
		position: absolute;
		inset: 0;
		display: flex;
		flex-flow: column wrap;
		align-content: flex-start;
		column-gap: 24px;
		overflow: clip;
		padding: 8px 5px 7px 10px;

		> * {
			flex: none;
			box-sizing: border-box;
			width: 100%;
		}
	}

	.title {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		overflow: hidden;
		font-size: 14px;
		font-weight: 700;
		line-height: 1.18;
		letter-spacing: -0.035em;
		word-break: keep-all;
		overflow-wrap: anywhere;
		hyphens: auto;
	}

	.place {
		margin-top: 4px;
		font-size: 12px;
		font-weight: 600;
		letter-spacing: -0.02em;
		word-break: keep-all;
		color: var(--course-text-2);
	}

	.prof,
	.time {
		overflow: hidden;
		font-size: 12px;
		font-weight: 450;
		white-space: nowrap;
		text-overflow: ellipsis;
		color: var(--course-text-3);
	}

	.prof {
		margin-top: 1px;
	}

	.note {
		animation: fade-in 200ms;

		+ .place {
			margin-top: 1px;
			font-weight: 450;
		}
	}

	.time {
		margin-top: auto;
		padding-top: 5px;
		font-size: 11px;
		letter-spacing: -0.02em;
		font-variant-numeric: tabular-nums;
	}

	/* Narrow blocks, like on a phone. */
	@container (width < 94px) {
		.text {
			padding: 7px 1px 6px 7px;
		}

		.title {
			font-size: 12.3px;
			line-height: 1.2;
			letter-spacing: -0.055em;

			&:lang(en) {
				font-size: 11.4px;
			}
		}

		.place {
			margin-top: 3px;
			font-size: 11px;
			font-weight: 550;
			letter-spacing: -0.035em;
		}

		.prof {
			font-size: 11px;
		}

		.time {
			font-size: 10.5px;
			letter-spacing: -0.045em;
		}
	}

	@container (width < 94px) and (height > 100px) {
		.title {
			-webkit-line-clamp: 4;
			line-clamp: 4;
		}
	}

	@container (width < 94px) and (height > 126px) {
		.title {
			-webkit-line-clamp: 5;
			line-clamp: 5;
		}
	}

	@container (width < 70px) {
		.time {
			display: none;
		}
	}

	@container (width < 62px) {
		.text {
			padding: 6px 0 4px 5px;
		}

		.title {
			line-height: 1.16;
		}

		.place,
		.prof {
			font-size: 10.8px;
			letter-spacing: -0.05em;
		}
	}

	@container (width < 48px) {
		.title {
			font-size: 11.5px;
			letter-spacing: -0.06em;
			word-break: break-all;
		}

		.place,
		.prof {
			display: none;
		}
	}

	@container (height < 74px) {
		.title {
			-webkit-line-clamp: 2;
			line-clamp: 2;
		}
	}

	@container (height < 60px) {
		.text {
			padding-block: 5px 1px;
		}

		.title {
			line-height: 1.15;
		}

		.place {
			margin-top: 2px;
		}
	}

	@container (height < 46px) {
		.text {
			padding-block: 4px;
		}

		.place {
			margin-top: 0;
		}
	}

	@container (height < 37px) {
		.title {
			-webkit-line-clamp: 1;
			line-clamp: 1;
		}
	}

	@keyframes appear {
		from {
			opacity: 0;
			transform: scale(0.86);
		}
	}
</style>
