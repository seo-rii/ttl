<script lang="ts">
	import { Icon } from 'nunui';
	import CoursePopover from './CoursePopover.svelte';
	import { validPeriod, type Exam } from '../../core/exams.ts';
	import { getSettings } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { getSchool } from '../../school.ts';
	import { periodLink } from '../../../schools/courseLinks.ts';
	import { periodText } from '../../string/exams.ts';

	let { exam, label, mobile }: { exam: Exam; label: string; mobile: boolean } = $props();
	const settings = getSettings();
	const planner = getPlanner();
	const school = getSchool();
	let source = $derived(periodLink(school, planner.semester, exam));
	let l = $derived(settings.messages);
	let anchor = $state<HTMLButtonElement>();
	let start = $state('');
	let end = $state('');
	let valid = $derived(validPeriod([start, end]));
	let official = $derived(periodText(l, settings.locale, exam, planner.announced?.[exam]));

	function open(button: HTMLButtonElement) {
		[start, end] = planner.periodsOfExams[exam] ?? ['', ''];
		// Let the opening click finish before Paper starts listening for outside clicks.
		setTimeout(() => {
			if (button.isConnected) anchor = button;
		});
	}
</script>

<button type="button" class="period" aria-haspopup="dialog" title={l.SET_EXAM_PERIOD} onclick={({ currentTarget }) => open(currentTarget)}>
	<Icon icon="edit_calendar" size={16} />{label || l.SET_EXAM_PERIOD}
</button>

{#if anchor}
	<CoursePopover label={l.SET_EXAM_PERIOD} {anchor} {mobile} next={() => document.getElementById('timetable')} onclose={() => anchor = undefined}>
		{#snippet children(close)}
			<form onsubmit={(event) => {
				event.preventDefault();
				if (valid) {
					planner.changePeriod(exam, [start, end]);
					close();
				}
			}}>
				<h2>{exam === 'midterm' ? l.MIDTERM : l.FINAL} · {l.SET_EXAM_PERIOD}</h2>
				{#if source}
					<a href={source.href} target="_blank" rel="noopener noreferrer">
						{official || l[source.label]} <Icon icon="open_in_new" size={15} />
					</a>
				{/if}
				<label>{l.START_DATE}<input required type="date" bind:value={start} /></label>
				<label>{l.END_DATE}<input required type="date" min={start} bind:value={end} /></label>
				{#if start && end && !valid}<p role="alert">{l.INVALID_PERIOD}</p>{/if}
				<div>
					{#if planner.ownPeriod(exam)}
						<button type="button" onclick={() => { planner.changePeriod(exam); close(); }}>{l.RESET_PERIOD}</button>
					{/if}
					<button type="button" onclick={close}>{l.CLOSE}</button>
					<button type="submit" class="save" disabled={!valid}>{l.SAVE}</button>
				</div>
			</form>
		{/snippet}
	</CoursePopover>
{/if}

<style>
	button {
		border: 0;
		font: inherit;
		color: inherit;
		background: none;
		cursor: pointer;
	}

	.period, a {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 0;
		color: inherit;
		text-decoration: none;
		font-weight: 600;

		&:hover { text-decoration: underline; text-underline-offset: 3px; }
	}

	form {
		display: grid;
		box-sizing: border-box;
		width: 310px;
		max-width: 100%;
		margin: auto;
		padding: 18px;
		gap: 12px;
		font-size: 14px;
		color: var(--text);
	}

	h2, p { margin: 0; }
	h2 { font-size: 17px; letter-spacing: -0.025em; }
	a { color: var(--primary); }
	p { color: var(--hot); }

	label, div {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 6px;
	}

	input, div button {
		padding: 9px 12px;
		border: none;
		border-radius: 12px;
		font: inherit;
		background: var(--fill);
		color: inherit;
	}

	input { min-width: 0; font-size: 16px; }
	div { justify-content: flex-end; margin-top: 4px; }
	.save { background: var(--primary); color: var(--on-primary); }
	button:disabled { opacity: 0.48; cursor: default; }
</style>
