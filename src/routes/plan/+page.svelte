<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { Icon } from 'nunui';
	import AppHeader from '#lib/components/AppHeader.svelte';
	import Dropdown from '#lib/components/Dropdown.svelte';
	import RollingNumber from '#lib/components/RollingNumber.svelte';
	import Silk from '#lib/components/Silk.svelte';
	import { departments, minorPrograms } from '#lib/graduation/model.ts';
	import { getSettings } from '#lib/settings.svelte.ts';
	import CourseAdder from './CourseAdder.svelte';
	import Notes from './Notes.svelte';
	import Requirements from './Requirements.svelte';
	import Settings from './Settings.svelte';
	import TermPicker from './TermPicker.svelte';
	import Wave from './Wave.svelte';
	import { pathNames } from './paths.ts';
	import { Planner } from './planner.svelte.ts';

	const settings = getSettings();
	const planner = new Planner(settings);
	const wide = new MediaQuery('(min-width: 1100px)', true);
	let compact = $derived(!wide.current);
	let { t, report, profile } = $derived(planner);
	/** Phones show one of the two halves at a time. */
	let adding = $state(false);
	let hideMet = $state(false);
	let adder: CourseAdder;

	let about = $derived.by(() => {
		const { year, term, major, path, secondary, minorProgram } = profile;
		const names = pathNames(profile, t);
		const second = minorProgram ? t(minorPrograms[minorProgram].ko, minorPrograms[minorProgram].en) : t(departments[secondary].name, secondary);
		return [
			t(year + (term === 1 ? ' 봄' : ' 가을') + ' 입학', (term === 1 ? 'Spring ' : 'Fall ') + year + ' entry'),
			t(departments[major].name, major),
			path === 'undecided' ? t('추가전공 ' + names.undecided, year < 2016 ? 'No program' : 'Program undecided')
				: path === 'minor' || path === 'double' ? second + ' ' + t(names[path], names[path].toLowerCase()) : names[path]
		].join(wide.current ? '\u2003\u2002' : ', ');
	});
	let left = $derived(planner.amount(report.remaining));
	let done = $derived(report.remaining === 0);

	onMount(() => planner.load());

	async function select(id: string) {
		planner.show(planner.filter === id && !compact ? '' : id);
		adding = true;
		await tick();
		// On phones the pressed card is gone now, so focus moves to the list it opened.
		adder.open(compact);
	}

	async function listTaken() {
		await tick();
		adder.showTaken();
	}
</script>

<svelte:head>
	<title>{t('졸업 시뮬레이션', 'Graduation planner')} · kaist/TTL</title>
</svelte:head>

<main class="plan" class:adding>
	<div class="backdrop"><Silk height="270px" sand /></div>
	<AppHeader page="planner" />

	<div class="top">
		<section class="summary" aria-label={t('졸업 시뮬레이션', 'Graduation planner')}>
			<div class="light"><Silk sand /></div>
			<h2>
				<span class="sr-only" role="status">
					{done ? t('졸업 학점을 다 채웠어요', 'All credits complete') : t('졸업까지 ' + left + ' 남았어요', left + ' to graduation')}
				</span>
				<span class="sentence" aria-hidden="true">
					{#if done}{t('졸업 학점을 다 채웠어요', 'All credits complete')}
					{:else if Number.isInteger(report.remaining)}
						{t('졸업까지 ', '')}<RollingNumber value={report.remaining} places={3} />{t('학점 남았어요', (report.remaining === 1 ? ' credit' : ' credits') + ' to graduation')}
					{:else}{t('졸업까지 ' + left + ' 남았어요', left + ' to graduation')}{/if}
				</span>
			</h2>
			<p>
				{#if planner.courses.length}
					{t(report.totalTarget + '학점 중 ' + report.total + '학점을 들었고, 요건 ' + planner.rows.length + '개 중 ' + planner.met + '개를 채웠어요',
						report.total + ' of ' + report.totalTarget + ' credits taken, ' + planner.met + ' of ' + planner.rows.length + ' requirements met')}
				{:else}
					{t('들은 과목을 담으면 남은 요건을 계산해요', 'Add the courses you took to see what remains')}
				{/if}
			</p>
			<div class="about">
				<div class="notes">
					<Dropdown look="quiet" end name={t('확인할 점', 'Notes')} label={t('확인할 점', 'Notes') + (report.review.length ? ' ' + report.review.length : '')}>
						<div class="popup"><Notes {planner} /></div>
					</Dropdown>
				</div>
				<Dropdown look="quiet" end={!compact} sheet={compact} name={t('내 정보', 'About me')} label={about}>
					<Settings {planner} sheet={compact} bind:hideMet />
				</Dropdown>
			</div>
			<div class="progress">
				<Wave value={report.total / report.totalTarget} label={t('총학점 이수율', 'Total credit progress')} />
			</div>
		</section>
		<div class="term">
			<TermPicker {planner} sheet={compact} onlist={listTaken} />
			<p>{t('졸업까지', 'To graduation')} <b>{left}</b></p>
		</div>
	</div>
	{#if planner.storage === 'error'}
		<p class="alert" role="alert">{t('저장 공간을 쓸 수 없거나 저장된 데이터가 손상돼서, 바꾼 내용이 저장되지 않아요.', 'Storage is unavailable or damaged. Changes will not be saved.')}</p>
	{/if}

	<div class="panes">
		<div class="adder"><div class="panel"><CourseAdder {planner} {compact} bind:this={adder} /></div></div>
		<section class="requirements" aria-label={t('졸업요건', 'Requirements')}>
			<Requirements {planner} {hideMet} onselect={select} />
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
			<Icon icon="add" size={20} />{t('과목 추가', 'Add courses')}
		</button>
	</nav>
</main>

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

	.top {
		/* No z-index: in a stacking context of its own, the grain could not blend with the page. */
		position: relative;
		flex: none;
		color: var(--ink);
	}

	.summary {
		padding: 0 20px;

		> p {
			display: none;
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
		margin-left: -10px;
		font-size: 14px;
		font-weight: 550;
		color: var(--ink-soft);
		font-variant-numeric: tabular-nums;

		:global(button.quiet) {
			height: 36px;
		}
	}

	.progress {
		padding: 6px 0 20px;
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
			transition: opacity var(--fade), transform var(--move), visibility 0s linear 200ms;
		}

		.plan:not(.adding) .adder {
			transform: translateX(28px);
		}

		.adding .requirements {
			transform: translateX(-28px);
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
			max-width: 1440px;
			height: auto;
			min-height: 100dvh;
			margin: 0 auto;
			padding-bottom: 32px;
			overflow: visible;
		}

		.backdrop,
		.term,
		.aside,
		nav {
			display: none;
		}

		.top {
			margin: 6px 32px 0;
		}

		.summary {
			position: relative;
			display: grid;
			grid-template-columns: minmax(0, 1fr) auto;
			gap: 0 12px;
			padding: 22px 28px 18px;
			border-radius: 28px;
			background: var(--card);
			box-shadow: inset 0 0 0 1px var(--card-rim);
			overflow: hidden;

			> p {
				position: relative;
				display: block;
				grid-column: 1;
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
			grid-area: 1 / 2 / 3;
			align-self: start;
			display: flex;
			margin: -6px -8px 0 0;
			font-size: 14.5px;
			font-weight: 600;
			color: var(--ink);

			:global(button.quiet) {
				height: 44px;
			}
		}

		.notes {
			display: block;
		}

		.progress {
			grid-column: 1 / -1;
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
</style>
