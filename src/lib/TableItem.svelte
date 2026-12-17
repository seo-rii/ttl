<script lang="ts">
    import {createEventDispatcher} from "svelte";
    import {Button, Icon, List, OneLine, Paper, Tooltip} from "nunui";
    import {otlUrl, syllabusUrl} from "$lib/links.js";
    import {competitionColor, competitionRatio, formatCompetition} from "$lib/compete.js";
    import {courseColor} from "$lib/palette.js";
    import {DAY_KEYS, DAY_START, formatRange} from "$lib/time.js";
    import {textfit} from 'svelte-textfit';
    import { locale, str } from "$lib";

    let parent;

    export let data, hover, list, mobile, levels, offset, capturing, maxHour, detail, year, term, compete;

    const dispatch = createEventDispatcher();
    $: perc = (h, m) => (h * 60 + m - DAY_START) / (maxHour * 60 - DAY_START) * 100;
    $: syllabus = data.code ? syllabusUrl({year, term, kcode: data.kcode, dept: data.dept, group: data.group}) : null;
    $: otl = otlUrl(data);

    $: color = courseColor(data);
    $: vsRaw = competitionRatio(data);
    $: vs = formatCompetition(data);

    $: l = str[$locale]
</script>

{#each data.time as time, i}
    {@const top = perc(time.sh, time.sm)}
    {@const bot = perc(time.eh, time.em)}
    {@const height = bot - top}
    {@const left = time.date * 20 + 0.4 + levels?.[offset + i]?.[0] * 20 / levels?.[offset + i]?.[1]}
    {@const width = 20 / levels?.[offset + i]?.[1] - 0.8}
    <div style:background="{color}11"
         class:hover style:top="{top + 0.2}%"
         style:height="{height - 0.4}%" style:left="{left}%" style:width="{width}%"
         on:click={() => !mobile && dispatch('remove')}>
        {#key selected}
            <svelte:component this={mobile ? Paper : Tooltip} left xstack bottom {mobile}>
                <div style="width: calc(100% - 16px);height:calc(100% - 16px);padding: 2px 6px 2px 8px;font-size: 0.78em;top: 0;"
                     slot="target" bind:this={parent}>
                    <p use:textfit={{height: 36, update: `${width}-${capturing}`,mode:"multi",max: 16, min: 11}}
                       style="margin-bottom: 4px;margin-top: 0;white-space: normal">
                        {#if data.code}
                            <span style="font-size: max(0.8em, 8px);opacity: 0.6;">{data.code}</span><br>
                        {:else}
                            <div style="margin: 4px 0;position: relative"></div>
                        {/if}
                        {data.title}
                    </p>
                    {#if data.where}
                        <p style="font-size: 0.7em;font-weight: 300;opacity: 0.6;margin-bottom: 2px"
                           use:textfit={{parent, update: `${width}-${capturing}`,mode:"single",max: 11, min: 7}}>
                            {data.where}
                        </p>
                    {/if}
                    <p style="font-size: 0.6em;font-weight: 300;opacity: 0.6;white-space: normal" class="one">
                        {formatRange(time)}
                    </p>
                    {#if compete && !capturing}
                        <p style="font-size: 0.6em;font-weight: 300;opacity: 0.6;white-space: normal;background:{competitionColor(vsRaw, {base: 'var(--surface)', weight: 50})};border-radius: 2px;display:inline-block;padding: 2px">{l['COMPETITIVE']} {vs}</p>
                    {/if}
                </div>
                <main style="padding: 12px">
                    <p style="font-weight: 500;font-size: 1.2em">
                        {data.title}
                        {#if data.code}
                            <span style="font-size: 0.76em;opacity: 0.8;font-weight: 300">{data.code}</span>
                        {/if}
                        {#if data.group}
                            <span style="font-size: 0.66em;opacity: 0.8;font-weight: 300">{data.group}</span>
                        {/if}
                    </p>
                    {#if data.credit || data.au}
                        <p style="font-weight: 300;font-size: 0.8em">
                            <Icon readiness_score/>{data.credit}{l['CREDIT']}
                            {#if data.au}
                                / {data.au} AU
                            {/if}
                        </p>
                    {/if}
                    {#if data.where}
                    <p style="font-weight: 300;font-size: 0.8em">
                        <Icon apartment/>{data.where}</p>
                    {/if}
                    {#if data.prof}
                    <p style="font-weight: 300;font-size: 0.8em">
                        <Icon person/>{data.prof}</p>
                    {/if}
                    <p style="font-weight: 300;font-size: 0.8em">
                        <Icon account_circle/>{data.reg}/{data.cap}{l['N_APPLY']}</p>
                    <p style="font-weight: 300;font-size: 0.8em">
                        <span><Icon timer/>{l['TIME']}</span><br>
                    <ul>
                        {#each data.time as time}
                            <li>
                                {l[DAY_KEYS[time.date]]}
                                {formatRange(time)}
                            </li>
                        {/each}
                    </ul>

                    <hr>
                    {#if mobile}
                        <article style="font-size: 16px;font-weight: 300;margin: 0 -12px">
                            <List>
                                {#if data.code}
                                <OneLine icon="list" title={l['HISTORY']} on:click={() => detail = data}/>
                                <a href={syllabus} target="_blank" on:click|stopPropagation>
                                    <OneLine icon="description" title={l['SYLLABUS']}/>
                                </a>
                                {#if otl}
                                <a href={otl} target="_blank" on:click|stopPropagation>
                                    <OneLine icon="open_in_new" title="OTL"/>
                                </a>
                                {/if}
                                {/if}
                                <OneLine icon="close" title={l['REMOVE']} on:click={() => dispatch('remove')}/>
                            </List>
                        </article>
                    {:else if data.code}
                        <Button small icon="list" on:click={(e) => {
                            e.stopPropagation()
                            detail = data
                        }}>{l['HISTORY']}
                        </Button>
                        <a href={syllabus} target="_blank" on:click|stopPropagation>
                            <Button small icon="description">{l['SYLLABUS']}</Button>
                        </a>
                    {/if}
                    {#if !mobile && otl}
                        <a href={otl} target="_blank" on:click|stopPropagation>
                            <Button small icon="open_in_new">OTL</Button>
                        </a>
                    {/if}
                </main>
            </svelte:component>
        {/key}
        <div style="background:{color}aa;position: absolute;left: 3px;width: 2px;top: 4px;bottom: 4px;border-radius: 4px"></div>
    </div>
{/each}

<style lang="scss">
  div {
    position: absolute;
    border-radius: 4px;
    cursor: pointer;
  }

  .hover {
    opacity: 0.5;
  }

  p {
    margin: 0 0 6px 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  ul {
    font-size: 0.7em;
    margin: 0 0 12px 0;
  }

  a {
    display: block;
    color: var(--on-surface);
    text-decoration: none;
  }

  .two {
    word-break: break-word;
    white-space: initial !important;

    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical
  }
</style>