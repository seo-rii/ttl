<script lang="ts">
	import { Icon, Paper } from 'nunui';
	import MiniWeek from './MiniWeek.svelte';
	import { getSettings } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { fill } from '../../string/fill.ts';
	import { meetingLines } from '../../string/schedule.ts';
	import { compete } from '../../config.ts';
	import { formatCompetition, isCrowded } from '../../core/compete.ts';
	import { otlUrl, syllabusUrl } from '../../core/links.ts';
	import { fullPlace } from '../../core/places.ts';
	import { conflictsWith } from '../../core/time.ts';
	import type { Lecture } from '../../core/types.ts';

	interface Props {
		lecture: Lecture;
		/** The button that opened this. A popover sits next to it, and it gets the focus back. */
		anchor: HTMLElement;
		/** Show a bottom sheet instead of a popover. */
		mobile?: boolean;
		onclose: () => void;
	}

	let { lecture, anchor, mobile = false, onclose }: Props = $props();

	const planner = getPlanner();
	const settings = getSettings();
	let l = $derived(settings.messages);

	let open = $state(true);
	let body = $state<HTMLDivElement>();
	// The popover belongs to a place on the page, which stays right while the page scrolls.
	// svelte-ignore state_referenced_locally
	const box = anchor.getBoundingClientRect();
	const place = `left:${box.left + scrollX}px;top:${box.top + scrollY}px;width:${box.width}px;height:${box.height}px`;

	let chosen = $derived(planner.isSelected(lecture));
	let favorite = $derived(planner.isFavorite(lecture));
	let times = $derived(meetingLines(l, lecture));
	let where = $derived(fullPlace(lecture.where) || (lecture.custom ? '' : l.NO_PLACE));
	let prof = $derived(lecture.prof?.join(', ') || (lecture.custom ? '' : l.NO_PROF));
	let credit = $derived(`${lecture.type ?? ''} ${lecture.credit}${settings.locale === 'ko' ? '' : ' '}${l.CREDIT}`.trim() + (lecture.au ? ` / ${lecture.au} AU` : ''));
	let dept = $derived(lecture.dept === undefined ? undefined : planner.catalog?.deptMap[lecture.dept]);
	let code = $derived([lecture.code, lecture.group].filter(Boolean).join(' '));
	let conflicts = $derived(conflictsWith(lecture, planner.selected));
	let syllabus = $derived(
		lecture.kcode
			? syllabusUrl({ year: planner.year, term: planner.term, kcode: lecture.kcode, dept: lecture.dept, group: lecture.group })
			: undefined
	);
	let otl = $derived(otlUrl(lecture));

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
			if (focused !== document.body && !content.contains(focused)) return;
			const opener = anchor;
			opener.focus({ preventScroll: true });
			// The row is gone from the list once its course is on the timetable, and a course that was
			// taken off leaves the map together with its details.
			setTimeout(() => {
				if (!opener.isConnected) document.getElementById('all-courses')?.focus({ preventScroll: true });
			});
		};
	});

	function handleKey(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			event.preventDefault();
			open = false;
		} else if (event.key === 'Tab') {
			const stops = [...(body?.querySelectorAll<HTMLElement>('a, button') ?? [])];
			const last = stops.length - 1;
			const at = stops.indexOf(document.activeElement as HTMLElement);
			if (event.shiftKey ? at > 0 : at < last) return;
			event.preventDefault();
			stops[event.shiftKey ? last : 0]?.focus();
		}
	}

	function choose() {
		planner.toggle(lecture);
		open = false;
	}

	function showHistory() {
		open = false;
		planner.history = lecture;
	}
</script>

{#snippet link(href: string, icon: string, title: string)}
	<a {href} class="action" target="_blank" rel="noopener noreferrer">
		<Icon {icon} size={20} />{title}<span class="sr-only"> ({l.NEW_TAB})</span>
	</a>
{/snippet}

{#snippet heart()}
	<button
		type="button"
		class={mobile ? 'icon-button heart' : 'action'}
		class:favorite
		aria-label={mobile ? l.FAVORITE : undefined}
		aria-pressed={mobile ? favorite : undefined}
		onclick={() => planner.toggleFavorite(lecture)}
	>
		<Icon icon="favorite" size={mobile ? 25 : 20} style={favorite ? '--fill:1' : ''} />
		{#if !mobile}{favorite ? l.UNFAVORITE : l.FAVORITE}{/if}
	</button>
{/snippet}

<!-- Paper opens next to its parent. It moves what it shows to the end of the body, so nothing but
     an empty box is ever inert here. -->
<div class="anchor" style={place} inert>
	<Paper
		bl
		remap
		block
		dense
		{mobile}
		bind:show={open}
		automove={{ threshold: { vertical: 400, horizontal: 290 }, ratio: 1 }}
		role="dialog"
		aria-modal={mobile}
		aria-label={fill(l.COURSE_INFO, { title: lecture.title })}
		class={mobile ? 'course-sheet' : undefined}
	>
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div class="details" class:sheet={mobile} tabindex="-1" bind:this={body} onkeydown={handleKey}>
			<div class="heading">
				<div>
					<h2>{lecture.title}</h2>
					{#each times as line}<p class="time">{line}</p>{:else}<p class="time">{l.NO_TIME}</p>{/each}
					{#if where}<p>{where}</p>{/if}
					{#if lecture.exam?.length}<p>{l.EXAM} {meetingLines(l, { time: lecture.exam }).join(', ')}</p>{/if}
					{#if !lecture.custom}
						<p>{credit} · {prof}</p>
						<p>{[dept, code].filter(Boolean).join(' · ')}</p>
					{/if}
				</div>
				{#if mobile && !lecture.custom}{@render heart()}{/if}
			</div>
			{#if compete && !lecture.custom}
				<dl>
					<div class:hot={isCrowded(lecture)}><dt>{l.COMPETITIVE}</dt><dd>{formatCompetition(lecture)}</dd></div>
					<div><dt>{l.APPLIED}</dt><dd>{fill(l.PEOPLE, { n: lecture.reg ?? 0 })}</dd></div>
					<div><dt>{l.SEATS}</dt><dd>{fill(l.PEOPLE, { n: lecture.cap ?? 0 })}</dd></div>
				</dl>
			{/if}
			{#if mobile}<MiniWeek preview={chosen ? null : lecture} />{/if}
			{#if conflicts.length}
				<p class="conflict">{fill(l.CONFLICTS, { titles: conflicts.map(({ title }) => title).join(', ') })}</p>
			{/if}
			<div class="actions">
				{#if syllabus}{@render link(syllabus, 'description', l.SYLLABUS)}{/if}
				{#if lecture.code}
					<button type="button" class="action" onclick={showHistory}><Icon icon="history" size={20} />{l.HISTORY}</button>
				{/if}
				{#if otl}{@render link(otl, 'open_in_new', 'OTL')}{/if}
				{#if !mobile && !lecture.custom}{@render heart()}{/if}
				{#if !mobile}
					<button type="button" class="action choose" class:chosen onclick={choose}>
						<Icon icon={chosen ? 'close' : 'add'} size={20} />{chosen ? l.UNSCHEDULE : l.SCHEDULE}
					</button>
				{/if}
			</div>
			{#if mobile}
				<button type="button" class="press main" class:chosen onclick={choose}>{chosen ? l.UNSCHEDULE : l.SCHEDULE}</button>
			{/if}
		</div>
	</Paper>
</div>

<style>
	.anchor {
		position: absolute;
		pointer-events: none;
	}

	/* The page behind an open sheet stays where it is. */
	:global(html:has(> body > .course-sheet:not(.hide))) {
		overflow: hidden;
	}

	.details {
		--hot: var(--hot-on-glass);
		width: 288px;
		max-width: 100%;
		font-size: 14px;
		line-height: 1.35;
		letter-spacing: -0.02em;
		outline: 0;
	}

	.heading {
		padding: 16px 16px 13px;

		> div {
			display: grid;
			gap: 3px;
			min-width: 0;
		}
	}

	h2 {
		margin: 0 0 2px;
		font-size: 17px;
		font-weight: 700;
		letter-spacing: -0.03em;
		overflow-wrap: anywhere;
	}

	p {
		margin: 0;
		color: var(--text-muted);
		overflow-wrap: anywhere;
	}

	.time {
		font-weight: 550;
		color: var(--text);
		font-variant-numeric: tabular-nums;
	}

	dl {
		position: relative;
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 2px 8px;
		margin: 0 16px;
		padding: 12px 0 13px;
		border-block: 1px solid var(--separator);
	}

	dt {
		font-size: 12.5px;
		font-weight: 550;
		color: var(--text-muted);
	}

	dd {
		margin: 1px 0 0;
		font-size: 17px;
		font-weight: 650;
		font-variant-numeric: tabular-nums;

		.hot > & {
			color: var(--hot);
		}
	}

	.conflict {
		padding: 11px 16px 0;
		font-size: 13.5px;
		font-weight: 600;
		color: var(--hot);
	}

	.actions {
		padding: 5px 4px 4px;
	}

	.action {
		box-sizing: border-box;
		display: flex;
		align-items: center;
		gap: 10px;
		width: 100%;
		min-height: 40px;
		padding: 0 14px 0 12px;
		border: 0;
		border-radius: 16px;
		background: transparent;
		color: inherit;
		font-size: 15px;
		font-weight: 550;
		text-align: start;
		text-decoration: none;
		cursor: pointer;
		transition: background-color var(--fade);

		&:hover {
			background: var(--fill-strong);
		}

		:global(.notranslate) {
			color: var(--text-muted);
		}

		&.favorite :global(.notranslate) {
			color: var(--hot);
		}
	}

	.choose {
		font-weight: 600;
		color: var(--primary);

		&.chosen {
			color: var(--hot);
		}

		:global(.notranslate.notranslate) {
			color: inherit;
		}
	}

	.sheet {
		--hot: light-dark(#c93a4c, #ff8b97);
		box-sizing: border-box;
		width: 100%;
		max-width: 560px;
		margin-inline: auto;
		padding: 4px 20px 22px;
		font-size: 14.5px;

		.heading {
			display: flex;
			align-items: flex-start;
			justify-content: space-between;
			gap: 8px;
			padding: 0 0 14px;
		}

		h2 {
			margin-bottom: 3px;
			font-size: 22px;
			line-height: 1.2;
			letter-spacing: -0.035em;
		}

		.time {
			font-size: 15.5px;
			font-weight: 600;
		}

		dl {
			margin: 2px 0 0;
			padding: 13px 0 14px;
			border-bottom: 0;
		}

		dt {
			font-size: 13px;
			font-weight: 500;
		}

		dd {
			font-size: 19px;
		}

		.conflict {
			padding: 10px 2px 0;
			font-size: 14px;
		}

		.actions {
			display: flex;
			gap: 8px;
			padding: 14px 0 0;

			&:empty {
				display: none;
			}
		}

		.action {
			flex: 1 1 auto;
			justify-content: center;
			width: auto;
			min-height: 46px;
			gap: 7px;
			padding: 0 10px;
			background: var(--fill);
			font-weight: 600;
			white-space: nowrap;
		}
	}

	.heart {
		flex: none;
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		margin: -8px -10px 0 0;
		padding: 0;
		border-radius: 50%;
		color: var(--icon-muted);

		&.favorite {
			color: var(--hot);
		}
	}

	.main {
		width: 100%;
		height: 54px;
		margin-top: 8px;
		border-radius: 27px;
		background: var(--primary);
		color: var(--on-primary);
		font-size: 17px;
		font-weight: 650;

		&.chosen {
			background: var(--fill);
			color: var(--hot);
		}
	}
</style>
