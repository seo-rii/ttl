<script lang="ts">
	import { Icon } from 'nunui';
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import { courseStyle } from '../core/palette.ts';

	interface Props extends Omit<HTMLButtonAttributes, 'title'> {
		title: string;
		hue: number;
		/** Pressing the chip removes the course: show an ×. Pass an aria-label that says so. */
		removable?: boolean;
		/** The course is only being pointed at, not chosen. */
		preview?: boolean;
		/** For a line of text. */
		small?: boolean;
		/** Follows the title, and is never cut. */
		note?: string;
		/** The course is set aside: no colour. */
		aside?: boolean;
	}

	let { title, hue, removable = false, preview = false, small = false, note, aside = false, class: className = '', ...rest }: Props = $props();
</script>

<button type="button" class={['course', 'chip', className]} class:removable class:preview class:small class:aside style={courseStyle(hue)} {...rest}>
	<span class="noise" aria-hidden="true"></span>
	<span class="title">{title}</span>
	{#if note}<span class="note">{note}</span>{/if}
	{#if removable}<Icon icon="close" size={16} />{/if}
</button>

<style>
	.chip {
		position: relative;
		isolation: isolate;
		box-sizing: border-box;
		max-width: 100%;
		display: inline-flex;
		align-items: center;
		gap: 4px;
		height: 38px;
		padding: 0 12px;
		border: 1px solid transparent;
		border-radius: 19px;
		background: var(--course-chip) padding-box, var(--course-chip-rim) border-box;
		color: var(--course-text);
		font-size: 14.5px;
		font-weight: 600;
		letter-spacing: -0.03em;
		white-space: nowrap;
		cursor: pointer;
		transition: transform var(--move-fast), filter var(--fade);

		&:hover {
			filter: brightness(1.04) saturate(1.12);
		}

		&:active {
			transform: scale(0.96);
		}
	}

	.preview {
		outline: 1.5px dashed var(--course-line);
		outline-offset: -1.5px;
	}

	.removable {
		padding-right: 7px;
		animation: arrive var(--move);

		:global(.notranslate) {
			opacity: 0.62;
		}

		&:hover :global(.notranslate) {
			opacity: 1;
		}
	}

	.aside {
		background: var(--fill);
		color: var(--text-muted);

		.noise {
			display: none;
		}
	}

	.title {
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.note {
		font-weight: 450;
	}

	.noise {
		position: absolute;
		inset: -1px;
		z-index: -1;
		border-radius: inherit;
		pointer-events: none;
		background: var(--course-noise);
		opacity: var(--chip-noise-opacity);
		mask: var(--texture-sand) 0 0 / 320px, linear-gradient(105deg, #0006 0%, #000 78%);
		mask-composite: intersect;
	}

	@keyframes arrive {
		from {
			opacity: 0;
			transform: scale(0.7);
		}
	}

	@media (min-width: 1100px) {
		.chip {
			height: 32px;
			padding: 0 10px;
			font-size: 14px;
		}

		.removable {
			padding: 0 7px 0 11px;
		}
	}

	.chip.small {
		height: 26px;
		padding: 0 9px;
		font-size: 13px;
		font-weight: 550;
	}
</style>
