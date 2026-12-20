<script lang="ts">
	import type { Snippet } from 'svelte';
	import { slide } from 'svelte/transition';
	import { prefersReducedMotion } from 'svelte/motion';
	import { Button, Checkbox, Icon, LinearProgress, List, Ripple, TwoLine } from 'nunui';
	import { canonical, common, credits, departments, minorPrograms, type Course, type Need, type Profile, type Translate } from '#lib/graduation/model.ts';
	import type { CourseIndex, Offering } from '#lib/graduation/catalog.ts';
	import { outstanding, type simulate } from '#lib/graduation/simulator.ts';

	let { report, t, index, suggest, profile }: {
		report: ReturnType<typeof simulate>;
		t: Translate;
		index?: CourseIndex;
		suggest: (need: Need) => void;
		profile: Profile;
	} = $props();
	let titles = $derived.by(() => {
		const map = new Map<string, Offering>();
		for (const course of index?.offerings ?? []) {
			if (!map.has(course.code)) map.set(course.code, course);
		}
		return map;
	});
	let additionalSource = $derived.by(() => {
		if (profile.path === 'double' || (profile.path === 'minor' && !profile.minorProgram)) {
			return departments[profile.secondary].requirements.url;
		}
		const special = { ai: '72059391740150187', semiconductor: '72059391740150577' };
		const id = profile.minorProgram ? minorPrograms[profile.minorProgram].id
			: profile.path === 'ai' || profile.path === 'semiconductor' ? special[profile.path] : null;
		return id && 'https://pdfviewer.kaist.ac.kr/streamdocs/view/sd;streamdocsId=' + id;
	});
	const id = $props.id();
	let expanded = $state<Record<string, boolean>>({});
	let missingOnly = $state(false);
	let rows = $derived(report.rows.filter(row => !missingOnly || outstanding(row) || row.target === null || row.review?.length));

	function needTitle(need: Need) {
		const first = need.options?.[0];
		if (first && canonical(need.label) === first) {
			const entry = titles.get(first);
			if (entry) return t(entry.title, entry.english || entry.title);
		}
		return need.label;
	}
</script>

{#snippet used(courses: Course[])}
	<ul class="used">
		{#each courses as course}
			<li><span>{course.code} · {t(course.title, course.english || course.title)}</span>
				<b>{course.au ? course.au + ' AU' : course.credit + t('학점', ' cr')}</b>
			</li>
		{/each}
	</ul>
{/snippet}

{#snippet disclosure(key: string, summary: Snippet, body: Snippet, progress?: Snippet)}
	{@const open = !!expanded[key]}
	{@const panel = id + '-' + key}
	<div class="requirement">
		<Button transparent full aria-controls={panel} aria-expanded={open} onclick={() => expanded[key] = !open}>
			<span class="summary">
				{@render summary()}
				<Icon icon={open ? 'expand_less' : 'expand_more'} size={19} />
			</span>
		</Button>
		{@render progress?.()}
		<div id={panel} inert={!open}>
			{#if open}
				<div class="body" transition:slide={{ duration: prefersReducedMotion.current ? 0 : 180 }}>
					{@render body()}
				</div>
			{/if}
		</div>
	</div>
{/snippet}

{#snippet source(url: string, label: string)}
	<a href={url} target="_blank" rel="noopener noreferrer" aria-label={label + t(' (새 탭에서 열림)', ' (opens in a new tab)')}>
		{label}<Icon icon="open_in_new" size={15} /><Ripple secondary />
	</a>
{/snippet}

<section>
	<div class="heading">
		<h3>{t('졸업요건', 'Requirements')}</h3>
		<Checkbox id={id + '-filter'} bind:checked={missingOnly} label={t('충족 항목 숨기기', 'Hide completed')} />
	</div>
	<p class="hint">{t('각 항목을 열어 필요한 과목과 반영 내역을 확인하세요.', 'Expand a row to see missing and counted courses.')}</p>
	{#if report.baseTarget !== report.totalTarget}
		<p class="hint">{t('체육 4AU 대신 졸업 기준이 ' + report.baseTarget + '학점에서 ' + report.totalTarget + '학점으로 늘어납니다.',
			'Replacing 4 PE AUs raises the target from ' + report.baseTarget + ' to ' + report.totalTarget + ' credits.')}
			{#if report.convertedCredits}{t('기이수 체육 2AU를 2학점으로 반영했습니다.', '2 PE AUs count as 2 credits.')}{/if}
		</p>
	{/if}
	{#each report.review as note}<p class="notice">{note}</p>{/each}

	<div class="rows">
		{#each rows as row (row.id)}
			{@const left = row.target === null ? null : Math.max(0, row.target - row.earned)}
			{@const unit = row.unit === 'AU' ? ' AU' : row.unit === 'courses' ? t('과목', ' courses') : t('학점', ' cr')}
			{@const review = !!row.review?.length || left === null}
			{@const done = !outstanding(row) && !review}
			{#snippet summary()}
				<span class="name">{row.label}</span>
				<span class="score">{row.earned} / {row.target ?? '–'}{unit}</span>
				<span class="status" class:done class:warn={review && !outstanding(row)}>
					{#if left}{left}{unit} {t('부족', 'left')}
					{:else if row.needs.length}{t('과목 미충족', 'Courses left')}
					{:else if review}{t('확인 필요', 'Review')}
					{:else}{row.target ? t('충족', 'Met') : t('의무 없음', 'Waived')}{/if}
				</span>
			{/snippet}
			{#snippet progress()}
				{#if row.target}
					<LinearProgress secondary aria-label={row.label} progress={row.earned / row.target}
						color={done ? 'var(--success)' : undefined} />
				{/if}
			{/snippet}
			{#snippet body()}
				{#if row.needs.length}
					<h4>{t('필요한 과목', 'Missing courses')}</h4>
					<List>
						{#each row.needs as need}
							{#if need.options?.length}
								<TwoLine title={needTitle(need)}
									subtitle={need.options.slice(0, 4).join(' / ') + (need.options.length > 4 ? ' +' + (need.options.length - 4) : '')}
									trailingIcon="search" onclick={() => suggest(need)} />
							{:else}
								<p>{need.label}</p>
							{/if}
						{/each}
					</List>
				{:else if left}
					<p>{t(row.label + '에서 ' + left + unit + ' 추가 이수가 필요합니다.', 'Earn ' + left + unit + ' more in this category.')}</p>
				{/if}
				{#each row.review ?? [] as note}<p class="warning">{note}</p>{/each}
				{#if row.used.length}
					<h4>{t('반영한 과목', 'Counted courses')}</h4>
					{@render used(row.used)}
				{:else if done}
					<p>{t('이수할 과목이 없습니다.', 'No further courses required.')}</p>
				{/if}
			{/snippet}
			{@render disclosure(row.id, summary, body, progress)}
		{:else}
			<p>{t('현재 표시할 미충족 항목이 없습니다.', 'No outstanding categories to display.')}</p>
		{/each}
	</div>
	{#if report.unassigned.length}
		{#snippet summary()}
			<span class="name">{t('총학점에만 반영', 'Only in total')}</span>
			<span class="score">{credits(report.unassigned)}{t('학점', ' cr')}</span>
		{/snippet}
		{#snippet body()}{@render used(report.unassigned)}{/snippet}
		{@render disclosure('unassigned', summary, body)}
	{/if}
	<div class="checks">
		<h4>{t('별도 확인 사항', 'Check separately')}</h4>
		<ul>{#each report.checks as check}<li>{check}</li>{/each}</ul>
	</div>
	<p class="hint">{t('선택한 과목을 모두 취득한 것으로 계산한 예상 결과입니다. 실제 졸업사정은 학과와 학사시스템에서 확인하세요.',
		'Assumes all selections earned credit. Verify official results with your department.')}</p>
	<div class="links">
		{@render source(common.catalogs[2026].url, t('공통요건', 'General rules'))}
		{@render source(report.source, t('주전공 요람', 'Major bulletin'))}
		{#if additionalSource}
			{@render source(additionalSource, t('추가전공 요람', 'Program bulletin'))}
		{/if}
		{@render source(common.sources.bulletin, t('연도별 요람', 'All bulletins'))}
	</div>
</section>

<style>
	section { padding: 18px 22px 20px; }
	.heading { display: flex; align-items: center; justify-content: space-between; gap: 6px; font-size: .9rem; }
	h3, h4 { font-weight: 650; margin: 0; }
	h3 { font-size: 1.16rem; }
	h4 { font-size: .91rem; }
	p { margin: 6px 0; font-size: .88rem; }
	.hint { color: var(--muted); font-size: .86rem; }
	.notice { padding: 9px 12px; background: var(--tint); border-radius: 8px; color: var(--primary); font-weight: 550; }
	.rows { margin-top: 13px; }
	.requirement { border-top: 1px solid var(--line); padding: 4px 0 10px; }
	.requirement > :global(button) { padding-inline: 4px; }
	.summary { display: flex; align-items: center; gap: 8px 12px; text-align: left; line-height: 1.35; }
	.name { flex: 1; color: var(--on-surface); font-weight: 600; }
	.score { font-size: .9rem; color: var(--muted); font-variant-numeric: tabular-nums; }
	.status { text-align: right; font-size: .87rem; color: var(--secondary); font-weight: 600; min-width: 76px; }
	.done { color: var(--success); }
	.warning, .warn { color: var(--warn); }
	.body { padding: 4px; }
	.body h4 { margin: 8px 0 4px; color: var(--muted); font-size: .8rem; }
	.body :global([role=button]) { color: var(--primary); border-radius: 8px; cursor: pointer; }
	.body :global(.title), .body :global(.subtitle) { white-space: normal; }
	.body :global(.subtitle) { color: var(--muted); }
	.used { list-style: none; margin: 0; padding: 0; }
	.used li { display: flex; justify-content: space-between; gap: 10px; padding: 5px 0; font-size: .86rem; }
	.used b { white-space: nowrap; font-weight: 500; }
	.checks { background: var(--tint); padding: 14px 16px; margin: 12px 0; border-radius: 12px; }
	.checks ul { margin: 4px 0 0; padding-left: 16px; font-size: .86rem; }
	.checks li + li { margin-top: 4px; }
	.links { display: flex; flex-wrap: wrap; font-size: .84rem; }
	a { display: inline-flex; gap: 4px; align-items: center; padding: 8px; border-radius: 12px; text-decoration: none; color: var(--secondary); font-weight: 550; }
	a:hover { text-decoration: underline; }
	@media (max-width: 500px) {
		section { padding: 14px; }
		.summary { display: grid; gap: 4px 8px; grid-template-columns: 1fr auto 19px; }
		.name, .score { grid-column: 1; }
		.status { grid-area: 1 / 2 / 3; }
		.summary :global(.notranslate) { grid-area: 1 / 3 / 3; }
	}
</style>
