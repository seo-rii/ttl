<script lang="ts">
    import {Button, Card, IconButton, Input, OneLine, Option, Paper, Select, Table, Th, List} from "nunui";
    import Paginator from "$lib/Paginator.svelte";
    import {otlUrl, syllabusUrl} from "$lib/links.js";
    import {COURSE_TYPES, SORT_MODES, filterLectures, sortedDepartments} from "$lib/catalog.js";
    import {competitionColor, competitionRatio, formatCompetition} from "$lib/compete.js";
    import {DAY_KEYS, WEEKDAYS, formatClock, formatRange, parseSlotKey, slotKey} from "$lib/time.js";
    import TableTd from "$lib/TableTd.svelte";
    import Scrolling from "$lib/Scrolling.svelte";
    import Other from "$lib/Other.svelte";
    import {locale, str} from "$lib";
    import {lectureKey, sameLecture, toggleLecture, uniqueLectures} from "$lib/lectures.js";

    export let list = [], favorites = [], deptMap = {}, hover, selected, mobile, year, term, timeSegments, selTime,
        detail, compete;

    $: types = COURSE_TYPES[$locale] ?? COURSE_TYPES.en;
    let page = 1, search = '', dept, deptList = [], type = null;

    $: _list = filterLectures(list, {query: search, dept, type, slot: selTime, deptMap, sortMode: way});

    $: displayedList = uniqueLectures([...favorites, ...selected, ..._list.slice((page - 1) * itemPerPage, page * itemPerPage)]);

    $: maxPage = Math.ceil(_list.length / itemPerPage);
    $: {
        let _ = [search, dept, type, selTime];
        page = 1;
    }
    $: {
        deptList = sortedDepartments(deptMap);
    }

    $: itemPerPage = 20

    $: segment = timeSegments.find(([s]) => s === parseSlotKey(selTime)?.start)
    $: tForm = segment ? `${formatClock(segment[0])} - ${formatClock(segment[1])}` : ''

    let way = 0
    $: if (way >= SORT_MODES.length) way = 0


    $: l = str[$locale]
</script>

<div style="position: sticky;top: 0px;background:var(--surface);z-index: 10;padding-top: 12px">
    <header>
        <div style="flex: 1;min-width: 160px">
            <Input bind:value={search} placeholder={l['SEARCH']} fullWidth/>
        </div>
        <div class="item" style="flex: 1">
            <Select bind:selected={dept} placeholder={l['DEPT']} {mobile} fullWidth>
                <main on:wheel|stopPropagation|passive on:touchmove|stopPropagation|passive
                      on:touchdown|stopPropagation|passive style="max-height: 80vh">
                    <Option title={l['ALL']} data={null}/>
                    {#each deptList as dept}
                        <Option title={deptMap[dept]} data={dept}/>
                    {/each}
                </main>
            </Select>
        </div>
        <div class="item" style="flex: 0.6">
            <Select bind:selected={type} placeholder={l['TYPE']} {mobile} style="max-height: 80vh;min-width: 100px" fullWidth>
                <main on:wheel|stopPropagation|passive>
                    <Option title={l['ALL']} data={null}/>
                    {#each types as type}
                        <Option title={type} data={type}/>
                    {/each}
                </main>
            </Select>
        </div>
        <!--        <div style="flex: 0.6">-->
        <!--            <Paper right xstack bottom>-->
        <!--                <Button icon="add" slot="target" style="min-width: 74px">커스텀</Button>-->
        <!--                sdfsdfdsf-->
        <!--            </Paper>-->
        <!--        </div>-->
    </header>

    <Paginator {maxPage} bind:page maxPageShow={mobile ? 3 : 8}>
        <div style="margin: -8px 0 6px 0;display: flex;align-items: center">
            <Paper left xstack bottom>
                <Button small outlined icon="timer" slot="target"
                        round>{!selTime ? l['ALL'] : l[DAY_KEYS[parseSlotKey(selTime)?.date ?? 0]] + ' ' + tForm}</Button>
                <List>
                    {#each WEEKDAYS as date}
                        {#each timeSegments as [s, e]}
                            {@const key = slotKey(date, s)}
                            <OneLine title="{l[DAY_KEYS[date]]} {formatClock(s)} - {formatClock(e)}"
                                     on:click={() => selTime = (selTime === key ? null : key)}
                                     active={selTime === key}/>
                        {/each}
                    {/each}
                </List>
            </Paper>
            <Button outlined round icon={way %2 ? "arrow_downward" : "arrow_upward"} small style="margin-left: 4px"
                    on:click={() => way++}>{[l['CODE'], l['CODE'], l['COMPETITIVE'], l['COMPETITIVE']][way]}</Button>
        </div>
    </Paginator>
</div>

{#if detail}
    <Other bind:detail/>
{:else}
    <Table minWidth="900">
        <tr>
            <Th width="3.2">{l['DEPT']}</Th>
            <Th width="1.8">{l['CREDIT']}</Th>
            <Th width="3.6">{l['CODE']}</Th>
            <Th width="2.4">{l['PROF']}</Th>
            <Th width="6">{l['NAME']}</Th>
            <Th width="4.4">{l['TIME']}</Th>
                <Th width="4.2">{l['COMPETITIVE']}</Th>
            <Th width="2.7">{l['TYPE']}</Th>
            <Th width="3.8">{l['SYLLABUS']}/OTL</Th>
        </tr>
        {#each displayedList as lect (lectureKey(lect))}
            {@const favorite = favorites.some(item => sameLecture(item, lect))}
            {@const chosen = selected.some(item => sameLecture(item, lect))}
            {@const background = favorite ? 'var(--primary-light6)' : (chosen ? 'var(--secondary-light6)' : '')}
            {@const vs = formatCompetition(lect)}
            {@const color = competitionColor(competitionRatio(lect), {base: 'var(--on-surface)', weight: 20})}
            {@const otl = otlUrl(lect)}
            <tr>
                <TableTd data={lect} bind:hover on:choose {background}>
                    <IconButton favorite size="18" on:click={(e) => {
                    e.stopPropagation();
                    favorites = toggleLecture(favorites, lect)
                }} active={favorite}/>
                    {deptMap[lect.dept]}
                </TableTd>

                <TableTd data={lect} bind:hover on:choose {background}>
                    {lect.credit}
                </TableTd>

                <TableTd data={lect} bind:hover on:choose {background}>
                    <IconButton list size="18" on:click={(e) => {
                    detail = lect;
                    e.stopPropagation();
                }}/>
                    <span style="display: inline-block">{lect.code}</span>
                    {#if lect.group}
                        <span style="font-size: 0.8em;display: inline-block">{lect.group}</span>
                    {/if}
                </TableTd>

                <TableTd data={lect} bind:hover on:choose {background}>
                    {lect.prof}
                </TableTd>

                <TableTd data={lect} bind:hover on:choose {background}>
                    {lect.title}
                </TableTd>

                <TableTd data={lect} bind:hover on:choose {background}>
                    {#each lect.time as time}
                        <p>
                            {l[DAY_KEYS[time.date]]}
                            {formatRange(time)}
                        </p>
                    {/each}
                </TableTd>

                    <TableTd data={lect} bind:hover on:choose {background} oneline>
                        <Scrolling>
                            <div style="color: {color} !important">{vs} ({lect.reg}/{lect.cap})</div>
                        </Scrolling>
                    </TableTd>

                <TableTd data={lect} bind:hover on:choose {background} online>
                    {lect.type || ''}
                </TableTd>

                <TableTd data={lect} bind:hover on:choose {background}>
                    <div style="display: flex">
                        {#if lect.kcode}
                            <a href={syllabusUrl({year, term, kcode: lect.kcode, dept: lect.dept, group: lect.group})}
                               target="_blank" on:click|stopPropagation>
                                <IconButton description size="18" tooltip={l['SYLLABUS']} right xstack bottom/>
                            </a>
                        {/if}
                        {#if otl}
                            <a href={otl} target="_blank" on:click|stopPropagation>
                                <IconButton open_in_new size="18" tooltip="OTL" right xstack bottom/>
                            </a>
                        {/if}
                    </div>
                </TableTd>
            </tr>
        {/each}
    </Table>
{/if}

<style lang="scss">
  tr {
    font-size: 0.92em;

    :global(td) {
      padding: 10px 4px !important;
    }
  }

  tr :global(td span) {
  }

  header {
    display: flex;
    align-items: center;
    flex-wrap: wrap;

    > :global(*) {
      width: 240px;
      margin: 0 12px 4px 0 !important;
    }
  }

  p {
    margin: 0;
  }

  .item {
    min-width: 100px;
    flex: 1;
    margin-top: -16px !important;
    margin-bottom: 4px !important;
  }
</style>
