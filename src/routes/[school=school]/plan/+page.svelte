<script lang="ts">
	import { onDestroy, onMount, tick } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { MediaQuery } from 'svelte/reactivity';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { addSnackbar, CircularProgress, Icon } from 'nunui';
	import AppHeader from '#lib/components/AppHeader.svelte';
	import Dropdown from '#lib/components/Dropdown.svelte';
	import RollingNumber from '#lib/components/RollingNumber.svelte';
	import { Capture } from '#lib/components/timetable/capture.svelte.ts';
	import { getSchool } from '#lib/school.ts';
	import { getSettings } from '#lib/settings.svelte.ts';
	import Cap from './Cap.svelte';
	import CourseAdder from './CourseAdder.svelte';
	import Light from './Light.svelte';
	import Poster from './Poster.svelte';
	import Requirements from './Requirements.svelte';
	import SharedCourses from './SharedCourses.svelte';
	import ShareMenu from './ShareMenu.svelte';
	import TermPicker from './TermPicker.svelte';
	import Wave from './Wave.svelte';
	import { Planner } from './planner.svelte.ts';

	let { data } = $props();
	const settings = getSettings();
	const school = getSchool();
	// The rules belong to the university, and that stays the same for as long as this page is there.
	// svelte-ignore state_referenced_locally
	const { rules } = data;
	const { Settings, Notes, Conditions } = rules.parts;
	/** The visitor's own plan, and the one from a share link. Only the first is ever saved. */
	const own = new Planner(settings, school, rules);
	const guest = new Planner(settings, school, rules);
	const wide = new MediaQuery('(min-width: 1100px)', true);
	let compact = $derived(!wide.current);
	/** The share link's hash. It never reaches the server, so it is read after hydration. */
	let hash = $state('');
	let opened = $state(false);
	/** Courses of the shared plan that the catalog does not have. */
	let missing = $state<string[]>([]);
	let shared = $derived(hash !== '');
	let planner = $derived(shared ? guest : own);
	let { t, report, progress } = $derived(planner);
	let { headline } = $derived(progress);
	/** Phones show one of the two halves at a time. */
	let adding = $state(false);
	let hideMet = $state(false);
	let adder = $state<CourseAdder>();
	let list = $state<SharedCourses>();
	let header = $state<HTMLElement>();
	const capture = new Capture();
	const leaving = new AbortController();

	let about = $derived(planner.counter.about.join(wide.current ? '\u2003\u2002' : ', '));

	onMount(() => own.load());
	onDestroy(() => leaving.abort());

	// Confetti for the change that completes the visitor's own plan, not for a plan that comes in complete.
	let before = { complete: false, openings: 0 };
	$effect(() => {
		const { openings, progress: { complete } } = own;
		const completed = complete && !before.complete && openings === before.openings;
		before = { complete, openings };
		if (!completed || prefersReducedMotion.current) return;
		const hues = own.rows.map((row) => own.hue(row.id));
		import('./confetti.ts').then(({ celebrate }) => header && celebrate(header.getBoundingClientRect(), hues, leaving.signal), () => {});
	});

	// Also after going back or forward to a link, or away from it.
	$effect(() => {
		({ hash } = page.shallow?.url ?? page.url);
	});

	$effect(() => {
		const { index } = own;
		opened = false;
		if (!hash || !index) return;
		let current = true;
		rules.open(hash, index.offerings).then((plan) => {
			if (!current) return;
			if (!plan) {
				hash = '';
				addSnackbar({ text: t('잘못되었거나 일부가 빠진 공유 링크', 'Damaged or incomplete share link') });
				return;
			}
			({ missing } = plan);
			guest.index = index;
			guest.show('');
			guest.open(plan);
			adding = false;
			opened = true;
		});
		return () => (current = false);
	});

	function close() {
		adding = false;
		const url = new URL(location.href);
		url.hash = '';
		goto(url, { shallow: true, reset: false });
	}

	async function select(id: string) {
		planner.show(planner.filter === id && !compact ? '' : id);
		adding = true;
		await tick();
		// On phones the pressed card is gone now, so focus moves to the list it opened.
		(adder ?? list)?.open(compact);
	}

	async function listTaken() {
		await tick();
		adder?.showTaken();
	}
</script>

<svelte:head>
	<title>{t('졸업 시뮬레이션', 'Graduation planner')} · {school.name[settings.locale]}</title>
</svelte:head>

<main class="plan" class:adding>
	<div class="backdrop"><Light complete={progress.complete} /></div>
	<AppHeader page="planner" />

	{#if shared}
		<div class="shared">
			<h2>{t('공유받은 졸업 계획', 'Shared graduation plan')}<span>{t('내 계획에는 영향 없음', 'Your own plan is untouched')}</span></h2>
			{#if opened}
				<button type="button" class="press" onclick={() => own.replace(guest.plan, close)}>{t('내 계획으로 가져오기', 'Copy to my plan')}</button>
			{/if}
			<button type="button" class="quiet-button" aria-label={settings.messages.CLOSE} title={settings.messages.CLOSE} onclick={close}>
				<Icon icon="close" size={23} />
			</button>
		</div>
	{/if}
	{#if shared && !opened}
		<div class="opening" role={own.failed ? 'alert' : 'status'}>
			{#if own.failed}
				<p>{settings.messages.LOAD_FAILED}</p>
				<button type="button" class="press" onclick={() => own.loadIndex()}>{settings.messages.RETRY}</button>
			{:else}
				<CircularProgress indeterminate aria-hidden="true" />
				<p>{t('공유받은 계획 여는 중', 'Opening the shared plan')}</p>
			{/if}
		</div>
	{:else}
		<div class="top" bind:this={header}>
			<section class="summary" aria-label={t('졸업 시뮬레이션', 'Graduation planner')}>
				<div class="light"><Light complete={progress.complete} /></div>
				<h2>
					<span class="sr-only" role="status">{progress.sentence}</span>
					<span class="sentence" aria-hidden="true">
						{headline.before}{#if Number.isInteger(headline.count)}<RollingNumber value={headline.count!} places={3} />{:else}{headline.count}{/if}{headline.after}{#if progress.complete}<Cap />{/if}
					</span>
				</h2>
				<p>
					{#if planner.courses.length}
						{progress.detail}
					{:else}
						{t('들은 과목을 담으면 남은 요건 표시', 'Add the courses you took to see what remains')}
					{/if}
				</p>
				<div class="about">
					<div class="notes">
						<Dropdown look="quiet" end name={t('확인할 점', 'Notes')} label={t('확인할 점', 'Notes') + (report.review.length ? ' ' + report.review.length : '')}>
							<div class="popup"><Notes {planner} /></div>
						</Dropdown>
					</div>
					{#if shared}
						<p>{about}</p>
					{:else}
						<Dropdown look="quiet" end={!compact} sheet={compact} name={t('내 정보', 'About me')} label={about}>
							<Settings {planner} sheet={compact} bind:hideMet />
						</Dropdown>
					{/if}
				</div>
				<div class="share"><ShareMenu {planner} {shared} sheet={compact} oncapture={(options, copy) => capture.start(options, copy, settings.messages)} /></div>
				<div class="progress">
					<Wave value={progress.value} label={t('졸업 진행률', 'Graduation progress')} />
				</div>
			</section>
			<div class="term">
				{#if shared}
					<h2>{planner.credits(planner.courses)}</h2>
				{:else}
					<TermPicker {planner} sheet={compact} onlist={listTaken} />
				{/if}
				<p>{progress.brief[0]} <b>{progress.brief[1]}</b></p>
			</div>
		</div>
		{#if shared && missing.length}
			<p class="alert" role="alert">{t('현재 강의 목록에 없어 제외된 과목', 'Left out, not in the course list')}: {missing.join(', ')}</p>
		{/if}
		{#if own.storage === 'error'}
			<p class="alert" role="alert">{t('변경 내용 저장 불가: 저장 공간을 쓸 수 없거나 저장된 데이터가 손상됨', 'Changes are not saved: storage is unavailable or damaged')}</p>
		{/if}

		<div class="panes">
			<div class="adder">
				<div class="panel">
					{#if shared}<SharedCourses {planner} bind:this={list} />{:else}<CourseAdder {planner} {compact} bind:this={adder} />{/if}
				</div>
			</div>
			<section class="requirements" aria-label={t('졸업요건', 'Requirements')}>
				{#if progress.caveat}<p class="caveat">{progress.caveat}</p>{/if}
				<Requirements {planner} hideMet={hideMet && !shared} onselect={select} />
				{#if Conditions}<Conditions {planner} />{/if}
				<div class="aside">
					<h2>{t('확인할 점', 'Notes')}</h2>
					<Notes {planner} />
				</div>
			</section>
		</div>

		<nav class="glass" aria-label={settings.messages.VIEWS}>
			<span class="indicator" aria-hidden="true"></span>
			<button type="button" aria-pressed={!adding} onclick={() => (adding = false)}>
				<Icon icon="check" size={20} />{t('남은 요건', 'Requirements')}
			</button>
			<button type="button" aria-pressed={adding} onclick={() => (adding = true)}>
				{#if shared}<Icon icon="format_list_bulleted" size={20} />{t('들은 과목', 'Courses')}
				{:else}<Icon icon="add" size={20} />{t('과목 추가', 'Add courses')}{/if}
			</button>
		</nav>
	{/if}
</main>

{#if capture.drawing}
	<Poster {planner} {...capture.drawing} />
{/if}

<style>
	/* On phones the page is one screen: the silk header on top, then a sheet that scrolls inside. */
	.plan {
		position: relative;
		display: flex;
		flex-direction: column;
		height: 100dvh;
		overflow: hidden;
		font-size: 15px;
		line-height: 1.35;
	}

	.light,
	.notes {
		display: none;
	}

	/* Fades out where the sheet starts lower than usual, below an alert, or not at all while a shared plan opens. */
	.backdrop {
		position: absolute;
		inset: 0 0 auto;
		height: 270px;
		--ground: var(--page);
		background: var(--ground);
		mask-image: linear-gradient(#000 60%, transparent);
	}

	.top {
		/* No z-index: in a stacking context of its own, the grain could not blend with the page. */
		position: relative;
		flex: none;
		color: var(--ink);
	}

	/* Whose plan this is, above everything that is about it. */
	.shared {
		position: relative;
		flex: none;
		display: flex;
		align-items: center;
		padding: 0 6px 4px 20px;
		color: var(--ink);

		h2 {
			flex: 1;
			padding: 0;
			font-size: 14.5px;
			font-weight: 650;
			letter-spacing: -0.03em;

			span {
				display: none;
				margin-left: 9px;
				font-size: 14.5px;
				font-weight: 500;
				letter-spacing: -0.015em;
				color: var(--text-muted);
			}
		}

		.press {
			flex: none;
			height: 36px;
			padding: 0 14px;
			border-radius: 18px;
			--ripple: currentColor;
			background: var(--primary);
			color: var(--on-primary);
			font-size: 14px;
			font-weight: 600;
			letter-spacing: -0.03em;
		}

		.quiet-button {
			flex: none;
			display: grid;
			place-items: center;
			width: 44px;
			height: 44px;
			padding: 0;
			border-radius: 50%;
		}
	}

	.opening {
		position: relative;
		flex: 1;
		display: grid;
		place-content: center;
		justify-items: center;
		gap: 14px;
		color: var(--text-muted);

		p {
			margin: 0;
		}

		button {
			height: 40px;
			padding: 0 16px;
			border-radius: 20px;
			background: var(--primary-soft);
			color: var(--primary);
			font-weight: 600;
		}
	}

	.summary {
		display: grid;
		grid-template: 'sentence sentence' 'about about' 'progress share' / minmax(0, 1fr) auto;
		padding: 0 6px 0 20px;

		> p {
			display: none;
		}

		> h2 {
			grid-area: sentence;
		}
	}

	h2 {
		margin: 0;
		padding-top: 2px;
		font-size: 27px;
		font-weight: 700;
		line-height: 1.2;
		letter-spacing: -0.045em;
	}

	.sentence {
		display: inline-flex;
		align-items: baseline;
		white-space: pre;
	}

	.about {
		grid-area: about;
		min-width: 0;
		margin: 0 10px 0 -10px;
		font-size: 14px;
		font-weight: 550;
		color: var(--ink-soft);
		font-variant-numeric: tabular-nums;
		word-break: keep-all;

		/* A minor's long name takes a second line rather than leaving the header. */
		:global(button.quiet) {
			height: auto;
			min-height: 36px;
			padding-block: 4px;
			text-align: left;
			white-space: normal;
		}

		p {
			margin: 0;
			padding: 8px 10px;
		}
	}

	.progress {
		grid-area: progress;
		padding: 6px 8px 20px 0;
	}

	.share {
		grid-area: share;
		margin: -2px 0 0;
	}

	.term {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		padding: 0 20px 0 10px;
		font-size: 17px;
		font-weight: 700;
		letter-spacing: -0.035em;
		font-variant-numeric: tabular-nums;

		h2 {
			padding: 0 10px;
			font: inherit;
			line-height: 44px;
			letter-spacing: inherit;
		}

		p {
			flex: none;
			margin: 0;
			font-size: 14px;
			font-weight: 550;
			letter-spacing: -0.015em;
			color: var(--ink-soft);
		}

		b {
			margin-left: 3px;
			font-size: 17px;
			font-weight: 700;
			letter-spacing: -0.03em;
			color: var(--ink);
		}
	}

	.alert {
		position: relative;
		margin: 0 12px 10px;
		padding: 10px 14px;
		border-radius: 16px;
		background: var(--card-solid);
		color: var(--hot);
		font-size: 14px;
		font-weight: 500;
		word-break: keep-all;
	}

	.panes {
		position: relative;
		flex: 1;
		min-height: 0;
		overflow: hidden;
		border-radius: 26px 26px 0 0;
		background: var(--list-page);
	}

	.adder,
	.requirements {
		position: absolute;
		inset: 0;
	}

	.requirements {
		padding: 12px 12px calc(100px + env(safe-area-inset-bottom));
		overflow-y: auto;
		scrollbar-width: none;
	}

	.caveat {
		margin: 0;
		padding: 2px 16px 12px;
		font-size: 13.5px;
		font-weight: 500;
		letter-spacing: -0.02em;
		text-align: center;
		color: var(--text-muted);
	}

	.aside {
		margin-top: 12px;
		padding: 14px 16px 10px;
		border-radius: 22px;
		background: var(--card-solid);

		h2 {
			margin-bottom: 8px;
			padding: 0;
			font-size: 17px;
			letter-spacing: -0.03em;
		}
	}

	nav {
		position: absolute;
		z-index: 2;
		left: 50%;
		bottom: calc(16px + env(safe-area-inset-bottom));
		transform: translateX(-50%);
		box-sizing: border-box;
		display: grid;
		grid-template-columns: 1fr 1fr;
		min-width: 252px;
		height: 58px;
		padding: 4px;
		border-radius: 29px;

		button {
			position: relative;
			display: flex;
			align-items: center;
			justify-content: center;
			gap: 6px;
			padding: 0 16px;
			border: 0;
			border-radius: 25px;
			background: transparent;
			color: var(--text-soft);
			font-size: 14.5px;
			font-weight: 650;
			letter-spacing: -0.02em;
			white-space: nowrap;
			cursor: pointer;
			transition: color var(--fade);

			&[aria-pressed='true'] {
				color: var(--primary);
			}
		}
	}

	.indicator {
		position: absolute;
		left: 4px;
		top: 4px;
		bottom: 4px;
		width: calc(50% - 4px);
		border-radius: 25px;
		background: var(--primary-soft);
		transition: transform var(--move);

		.adding & {
			transform: translateX(100%);
		}
	}

	.popup {
		width: 380px;
		max-height: min(70dvh, 560px);
		padding: 14px;
		overflow-y: auto;
		scrollbar-width: thin;
	}

	@media (max-width: 1099px) {
		/* Notices sit above the navigation. */
		:global(html:root:has(.plan)) {
			--snackbar-offset: calc(84px + env(safe-area-inset-bottom));
		}

		/* Folds between the summary and the term while the sheet below moves along. */
		.top {
			display: grid;
			grid-template-rows: 1fr 0fr;
			transition: grid-template-rows var(--move);

			> * {
				min-height: 0;
				transition: opacity var(--fade), transform var(--move), visibility 0s;
			}
		}

		.adding .top {
			grid-template-rows: 0fr 1fr;
		}

		.plan:not(.adding) .term,
		.adding .summary {
			visibility: hidden;
			opacity: 0;
			overflow: hidden;
			transition: opacity var(--fade), transform var(--move), visibility 0s linear 200ms;
		}

		.plan:not(.adding) .term {
			transform: translateY(10px);
		}

		.adding .summary {
			transform: translateY(-10px);
		}

		/* Only opacity and position change, so both halves keep their scroll position. */
		.adder,
		.requirements {
			transition: opacity var(--fade), transform var(--move), visibility 0s;
		}

		.plan:not(.adding) .adder,
		.adding .requirements {
			visibility: hidden;
			opacity: 0;
			transition: opacity var(--fade), transform var(--move), visibility 0s linear 200ms, translate 0s linear 200ms;
		}

		.plan:not(.adding) .adder {
			transform: translateX(28px);
		}

		/* Once it has faded, right out of view, so that the bars in it rest. */
		.adding .requirements {
			transform: translateX(-28px);
			translate: -100%;
		}

		/* Too low for a header, a list and a navigation: let the whole page scroll instead. */
		@media (max-height: 520px) {
			.plan {
				height: auto;
				min-height: 100dvh;
			}

			.panes {
				flex: none;
				height: 100dvh;
			}

			nav {
				position: fixed;
			}
		}
	}

	@media (min-width: 1100px) {
		.plan {
			box-sizing: border-box;
			width: 100%;
			max-width: var(--page-width);
			height: auto;
			min-height: 100dvh;
			margin: 0 auto;
			padding-bottom: 32px;
			overflow: visible;
		}

		.backdrop,
		.term,
		.caveat,
		.aside,
		nav {
			display: none;
		}

		.shared {
			margin: 0 32px;
			padding: 0 8px 4px 28px;
			color: var(--text);

			h2 {
				font-size: 16px;

				span {
					display: inline;
				}
			}
		}

		.top {
			margin: 6px 32px 0;
		}

		.summary {
			position: relative;
			grid-template: 'sentence about share' 'counts about share' 'progress progress progress' / minmax(min-content, 1fr) minmax(0, auto) auto;
			gap: 0 12px;
			padding: 22px 28px 18px;
			border-radius: 28px;
			background: var(--card);
			box-shadow: inset 0 0 0 1px var(--card-rim);
			overflow: hidden;

			> p {
				position: relative;
				display: block;
				grid-area: counts;
				margin: 6px 0 0;
				font-size: 15px;
				font-weight: 500;
				color: var(--ink-soft);
				font-variant-numeric: tabular-nums;
			}
		}

		.light {
			position: absolute;
			inset: 0;
			display: block;
			border-radius: inherit;
			overflow: hidden;
		}

		.summary h2 {
			position: relative;
			padding: 0;
			font-size: 32px;
			letter-spacing: -0.04em;
		}

		.about {
			position: relative;
			align-self: start;
			display: flex;
			margin: -6px 0 0;
			font-size: 14.5px;
			font-weight: 600;
			color: var(--ink);

			:global(button.quiet) {
				min-height: 44px;
			}

			p {
				padding-block: 12px;
			}
		}

		.share {
			position: relative;
			align-self: start;
			margin: -6px -14px 0 -10px;
		}

		.notes {
			flex: none;
			display: block;
		}

		.progress {
			padding: 12px 0 0;
		}

		.alert {
			margin: 14px 32px 0;
		}

		.panes {
			flex: 1;
			display: grid;
			grid-template-columns: minmax(0, 1.24fr) minmax(0, 1fr);
			gap: 14px;
			margin: 14px 32px 0;
			overflow: visible;
			border-radius: 0;
			background: none;
		}

		.adder,
		.requirements {
			position: relative;
			padding: 0;
			overflow: visible;
		}

		/* The cards decide the height. The course list fills it, but never more than the window,
		   and stays in view while longer requirements scroll. */
		.adder {
			contain: size;
			min-height: 520px;
		}

		.panel {
			position: sticky;
			top: 14px;
			height: 100%;
			max-height: calc(100dvh - 28px);
			border-radius: 28px;
			background: var(--card);
			box-shadow: inset 0 0 0 1px var(--card-rim);
			overflow: hidden;
		}
	}

	/* Room for three requirements in a row, which leaves a place for the notes below them. */
	@media (min-width: 1720px) {
		.panes {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr);
		}

		.requirements {
			display: flex;
			flex-direction: column;
			gap: 10px;
		}

		.notes {
			display: none;
		}

		.aside {
			flex: 1 0 auto;
			display: block;
			margin: 0;
			padding: 14px 18px 10px;
			background: var(--card);
			box-shadow: inset 0 0 0 1px var(--card-rim);
		}
	}
</style>
