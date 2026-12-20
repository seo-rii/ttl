<script lang="ts">
	import { Icon } from 'nunui';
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

<section>
	<div class="heading">
		<h3>{t('졸업요건', 'Requirements')}</h3>
		<label><input type="checkbox" bind:checked={missingOnly} />{t('충족 항목 숨기기', 'Hide completed')}</label>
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
			<details class:done>
				<summary>
					<span class="name">{row.label}</span>
					<span class="score">{row.earned} / {row.target ?? '–'}{unit}</span>
					<span class="status" class:warn={review && !outstanding(row)}>
						{#if left}{left}{unit} {t('부족', 'left')}
						{:else if row.needs.length}{t('과목 미충족', 'Courses left')}
						{:else if review}{t('확인 필요', 'Review')}
						{:else}{row.target ? t('충족', 'Met') : t('의무 없음', 'Waived')}{/if}
					</span>
					<span class="arrow"><Icon icon="expand_more" size={18} /></span>
					{#if row.target}
						<span class="track"><span style:width={Math.min(100, row.earned / row.target * 100) + '%'}></span></span>
					{/if}
				</summary>
				<div class="body">
					{#if row.needs.length}
						<h4>{t('필요한 과목', 'Missing courses')}</h4>
						{#each row.needs as need}
							{#if need.options?.length}
								<button class="need" onclick={() => suggest(need)}>
									<span>{needTitle(need)}
										<small>{need.options.slice(0, 4).join(' / ')}{need.options.length > 4 ? ' +' + (need.options.length - 4) : ''}</small>
									</span>
									<Icon icon="search" size={19} />
								</button>
							{:else}
								<p>{need.label}</p>
							{/if}
						{/each}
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
				</div>
			</details>
		{:else}
			<p>{t('현재 표시할 미충족 항목이 없습니다.', 'No outstanding categories to display.')}</p>
		{/each}
	</div>
	{#if report.unassigned.length}
		<details class="other">
			<summary>{t('총학점에만 반영', 'Only in total')} · {credits(report.unassigned)}{t('학점', ' cr')}
				<span class="arrow"><Icon icon="expand_more" size={18} /></span>
			</summary>
			{@render used(report.unassigned)}
		</details>
	{/if}
	<div class="checks">
		<h4>{t('별도 확인 사항', 'Check separately')}</h4>
		<ul>{#each report.checks as check}<li>{check}</li>{/each}</ul>
	</div>
	<p class="hint">{t('선택한 과목을 모두 취득한 것으로 계산한 예상 결과입니다. 실제 졸업사정은 학과와 학사시스템에서 확인하세요.',
		'Assumes all selections earned credit. Verify official results with your department.')}</p>
	<div class="links">
		<a href={common.catalogs[2026].url} target="_blank" rel="noreferrer">{t('공통요건', 'General rules')} ↗</a>
		<a href={report.source} target="_blank" rel="noreferrer">{t('주전공 요람', 'Major bulletin')} ↗</a>
		{#if additionalSource}
			<a href={additionalSource} target="_blank" rel="noreferrer">{t('추가전공 요람', 'Program bulletin')} ↗</a>
		{/if}
		<a href={common.sources.bulletin} target="_blank" rel="noreferrer">{t('연도별 요람', 'All bulletins')} ↗</a>
	</div>
</section>

<style>
	section { padding: 18px 22px 20px; }
	.heading, .other summary { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
	h3, h4 { font-weight: 650; margin: 0; }
	h3 { font-size: 1.16rem; }
	h4 { font-size: .91rem; }
	label { display: flex; align-items: center; gap: 4px; font-size: .84rem; cursor: pointer; color: var(--muted); }
	input { accent-color: var(--primary); width: 15px; height: 15px; }
	p { margin: 6px 0; font-size: .88rem; }
	.hint { color: var(--muted); font-size: .86rem; }
	.notice { padding: 9px 12px; background: var(--tint); border-radius: 8px; color: var(--primary); font-weight: 550; }
	.rows { margin-top: 13px; }
	details { border-top: 1px solid var(--line); }
	summary { display: grid; grid-template-columns: minmax(0, 1fr) auto auto 18px; align-items: center; cursor: pointer; list-style: none; gap: 9px 12px; padding: 14px 0; }
	summary::-webkit-details-marker { display: none; }
	summary:hover { color: var(--secondary); }
	.name { font-weight: 600; }
	.score { font-size: .9rem; color: var(--muted); font-variant-numeric: tabular-nums; }
	.status { text-align: right; font-size: .87rem; color: var(--secondary); font-weight: 600; min-width: 76px; }
	.arrow { display: flex; color: var(--muted); }
	details[open] .arrow { transform: rotate(180deg); }
	.track { grid-column: 1/-1; height: 5px; background: var(--line); border-radius: 5px; overflow: hidden; }
	.track span { display: block; height: 100%; background: var(--secondary); transition: width .2s; }
	.done .status { color: var(--success); }
	.done .track span { background: var(--success); }
	.warning, .warn { color: var(--warn); }
	.body { padding: 0 0 12px; }
	.body h4 { margin: 8px 0 4px; color: var(--muted); font-size: .8rem; }
	.body button.need { display: flex; justify-content: space-between; width: 100%; text-align: left; padding: 9px 10px; color: var(--primary); border-radius: 8px; font-weight: 550; }
	.need span { flex: 1; }
	.need small { display: block; color: var(--muted); font-weight: 400; margin-top: 2px; }
	.used { list-style: none; margin: 0; padding: 0; }
	.used li { display: flex; justify-content: space-between; gap: 10px; padding: 5px 0; font-size: .86rem; }
	.used b { white-space: nowrap; font-weight: 500; }
	.checks { background: var(--tint); padding: 14px 16px; margin: 12px 0; border-radius: 12px; }
	.checks ul { margin: 4px 0 0; padding-left: 16px; font-size: .86rem; }
	.checks li + li { margin-top: 4px; }
	.links { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: .84rem; }
	a { text-decoration: none; color: var(--secondary); font-weight: 550; }
	a:hover { text-decoration: underline; }
	@media (max-width: 500px) {
		section { padding: 14px; }
		summary { gap: 8px; grid-template-columns: 1fr auto 18px; }
		.score { grid-column: 1; grid-row: 2; }
		.status { grid-row: 1/3; grid-column: 2; }
		.arrow { grid-row: 1/3; grid-column: 3; }
	}
</style>
