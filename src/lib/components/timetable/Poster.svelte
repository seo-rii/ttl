<script lang="ts">
	import { tick } from 'svelte';
	import { addSnackbar, CircularProgress } from 'nunui';
	import Silk from '../Silk.svelte';
	import WeekGrid from './WeekGrid.svelte';
	import { downloadImage, qrCode, wait } from './share.ts';
	import { getSettings, termName } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { shareUrl } from '../../core/links.ts';
	import type { Exam } from '../../core/exams.ts';
	import type { Lecture } from '../../core/types.ts';

	interface Props {
		lectures: Lecture[];
		/** The exam to draw instead of the classes, and what to say about it. */
		exam?: Exam | null;
		summary?: { count: string; when: string; busy: string } | null;
		hueOf: (lecture: Lecture) => number;
		/** Whose timetable it is. May be empty. */
		name: string;
		credit: number;
		types: [type: string, credit: number][];
		onfinish: () => void;
	}

	let { lectures, exam = null, summary = null, hueOf, name, credit, types, onfinish }: Props = $props();

	const planner = getPlanner();
	const settings = getSettings();
	let l = $derived(settings.messages);
	let title = $derived(exam === 'midterm' ? l.MIDTERM_TABLE : exam === 'final' ? l.FINAL_TABLE : l.TABLE);
	let qr = $state('');
	let poster: HTMLDivElement;

	// Mounted for one image: draw it, download it, go away.
	$effect(() => {
		draw().catch((error) => {
			console.error(error);
			addSnackbar({ text: l.SAVE_FAILED });
		}).finally(onfinish);
	});

	async function draw() {
		qr = await qrCode(shareUrl(lectures, planner.semester));
		await tick();
		await document.fonts.ready;
		// Let the textures load before they are copied into the image.
		await wait(300);
		await downloadImage(poster, 'TTL.png');
	}
</script>

<div class="poster" aria-hidden="true" inert bind:this={poster}>
	<Silk height="260px" fade />
	<header>
		<div>
			<p class="term">{planner.year} {termName(planner.term, l)}</p>
			<h2>{name ? `${name}${l.OF} ${title}` : title}</h2>
			<p class="types">
				{#if summary}
					<span><b>{summary.count}</b></span> <span>{summary.when}</span> <b>{summary.busy}</b>
				{:else}
					<span><b>{credit}</b> {l.CREDIT}</span>
					{#each types as [type, sum] (type)}<span>{type} <b>{sum}</b></span>{/each}
				{/if}
			</p>
		</div>
		{#if qr}<img src={qr} alt="" />{/if}
	</header>
	<div class="grid"><WeekGrid {lectures} {exam} {hueOf} still /></div>
	<footer>kaist/TTL</footer>
</div>
<div class="cover" role="status">
	<CircularProgress indeterminate aria-hidden="true" />
	<p>{l.CAPTURING}</p>
</div>

<style>
	.poster {
		position: fixed;
		left: 0;
		top: 0;
		z-index: 1000000000;
		box-sizing: border-box;
		width: 540px;
		height: 960px;
		overflow: clip;
		display: flex;
		flex-direction: column;
		background: var(--card-solid);
		color: var(--text);
		/* The same letter widths at every scale, so lines break in the image as they do here. */
		text-rendering: geometricPrecision;
	}

	header {
		position: relative;
		display: flex;
		justify-content: space-between;
		gap: 16px;
		padding: 26px 24px 6px;
		color: var(--ink);

		> div {
			min-width: 0;
		}
	}

	p,
	h2 {
		margin: 0;
	}

	.term {
		font-size: 15.5px;
		font-weight: 650;
	}

	h2 {
		padding: 3px 0 7px;
		overflow: hidden;
		font-size: 31px;
		font-weight: 750;
		line-height: 1.25;
		letter-spacing: -0.045em;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.types {
		display: flex;
		flex-wrap: wrap;
		gap: 0 10px;
		font-size: 14px;
		font-weight: 550;
		color: var(--ink-soft);

		b {
			font-weight: 750;
			color: var(--ink);
		}
	}

	img {
		flex: none;
		width: 110px;
		height: 110px;
		margin: -8px -8px -8px 0;
		border-radius: 12px;
	}

	.grid {
		position: relative;
		flex: 1;
		min-height: 0;
		padding: 6px 14px 0 8px;
		/* The hours share what the header, the day names and the footer leave. */
		--hours-height: 732px;
	}

	footer {
		position: relative;
		padding: 0 24px 18px;
		text-align: right;
		font-size: 15px;
		font-weight: 350;
		letter-spacing: -0.03em;
		color: var(--text-muted);
	}

	.cover {
		position: fixed;
		inset: 0;
		z-index: 1000000001;
		display: grid;
		place-content: center;
		justify-items: center;
		gap: 14px;
		background: var(--card-solid);
		color: var(--text-soft);
	}
</style>
