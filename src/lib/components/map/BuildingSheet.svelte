<script lang="ts">
	import { Paper } from 'nunui';
	import { getSettings } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { meetingSummary } from '../../string/schedule.ts';
	import { courseStyle } from '../../core/palette.ts';
	import type { Visit } from '../../campus/places.ts';
	import type { Lecture } from '../../core/types.ts';

	interface Props {
		code: string;
		name: string;
		courses: Visit<Lecture>[];
		/** The tag that opened this. It gets the focus back. */
		anchor?: HTMLElement;
		onclose: () => void;
		ondetails: (lecture: Lecture, anchor: HTMLElement) => void;
	}

	let { code, name, courses, anchor, onclose, ondetails }: Props = $props();

	const planner = getPlanner();
	const settings = getSettings();
	let l = $derived(settings.messages);
	let open = $state(true);
	let body = $state<HTMLDivElement>();

	$effect(() => {
		if (open) return;
		// After the closing animation.
		const timer = setTimeout(onclose, 200);
		return () => clearTimeout(timer);
	});

	$effect(() => {
		if (!body) return;
		const content = body;
		content.focus({ preventScroll: true });
		return () => {
			const focused = document.activeElement;
			if (focused === document.body || content.contains(focused)) anchor?.focus({ preventScroll: true });
		};
	});

	function handleKey(event: KeyboardEvent) {
		if (event.key === 'Escape') open = false;
		else if (event.key === 'Tab') {
			const stops = [...(body?.querySelectorAll('button') ?? [])];
			const last = stops.length - 1;
			const at = stops.indexOf(document.activeElement as HTMLButtonElement);
			if (event.shiftKey ? at > 0 : at < last) return;
			stops[event.shiftKey ? last : 0]?.focus();
		} else return;
		event.preventDefault();
	}
</script>

<!-- Paper moves what it shows to the end of the body, so nothing but an empty box is ever inert here. -->
<div inert>
	<Paper remap block dense mobile bind:show={open} role="dialog" aria-modal="true" aria-label={`${code} ${name}`.trim()}>
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div class="sheet" tabindex="-1" bind:this={body} onkeydown={handleKey}>
			<h2>{code}</h2>
			{#if name}<p>{name}</p>{/if}
			<ul>
				{#each courses as { lecture, room } (lecture)}
					<li>
						<button
							type="button"
							class="course"
							style={courseStyle(planner.hueOf(lecture))}
							onclick={() => {
								open = false;
								ondetails(lecture, anchor ?? document.body);
							}}
						>
							<strong>{lecture.title}</strong>
							<span>{[meetingSummary(l, lecture), room].filter(Boolean).join(' · ')}</span>
						</button>
					</li>
				{/each}
			</ul>
		</div>
	</Paper>
</div>

<style>
	.sheet {
		box-sizing: border-box;
		max-width: 560px;
		margin-inline: auto;
		padding: 4px 14px 22px;
		letter-spacing: -0.03em;
		outline: 0;
	}

	h2 {
		margin: 0 8px 3px;
		font-size: 22px;
		font-weight: 700;
		line-height: 1.2;
		letter-spacing: -0.035em;
	}

	p {
		margin: 0 8px;
		font-size: 15px;
		color: var(--text-muted);
	}

	ul {
		display: grid;
		gap: 8px;
		margin: 12px 0 0;
		padding: 0;
		list-style: none;
	}

	button {
		position: relative;
		isolation: isolate;
		display: grid;
		gap: 3px;
		width: 100%;
		padding: 12px 16px 13px;
		border: 1px solid transparent;
		border-radius: 20px;
		background: var(--course-chip) padding-box, var(--course-chip-rim) border-box;
		color: var(--course-text);
		text-align: start;
		letter-spacing: inherit;
		cursor: pointer;

		/* The same coloured sand as on the course chips. */
		&::before {
			content: '';
			position: absolute;
			inset: -1px;
			z-index: -1;
			border-radius: inherit;
			background: var(--course-noise);
			opacity: var(--chip-noise-opacity);
			mask: var(--texture-sand) 0 0 / 320px, linear-gradient(105deg, #0006 0%, #000 78%);
			mask-composite: intersect;
		}
	}

	strong {
		font-size: 16.5px;
		font-weight: 650;
	}

	span {
		font-size: 14px;
		font-weight: 500;
		opacity: 0.88;
		font-variant-numeric: tabular-nums;
	}
</style>
