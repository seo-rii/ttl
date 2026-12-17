import assert from 'node:assert/strict';
import test from 'node:test';
import {candidateTerms, currentTerm, defaultTerm, koreaDate, nextTerm, parseTermKey, resolveTerms} from '../src/lib/terms.js';

/** @param {string} iso */
const day = iso => {
    const [year, month, date] = iso.split('-').map(Number);
    return {year, month, day: date};
};

test('the term in session follows the KAIST calendar', () => {
    assert.equal(currentTerm(day('2027-01-20')), '2026_4');
    assert.equal(currentTerm(day('2026-03-02')), '2026_1');
    assert.equal(currentTerm(day('2026-07-01')), '2026_2');
    assert.equal(currentTerm(day('2026-09-01')), '2026_3');
    assert.equal(currentTerm(day('2026-12-31')), '2026_3');
});

test('terms roll over into the next year after winter', () => {
    assert.equal(nextTerm('2026_3'), '2026_4');
    assert.equal(nextTerm('2026_4'), '2027_1');
    assert.deepEqual(candidateTerms(day('2026-12-02')), ['2026_3', '2026_4', '2027_1', '2027_2']);
    assert.throws(() => parseTermKey('2026_5'));
});

test('dates are taken in Korean time, not the build machine time zone', () => {
    // 2026-02-28 16:00 UTC is already March 1st in Korea.
    assert.deepEqual(koreaDate(new Date('2026-02-28T16:00:00Z')), {year: 2026, month: 3, day: 1});
});

test('the default matches the semesters that used to be picked by hand', () => {
    // Dates and lists from the history of src/lib/config.ts.
    assert.equal(defaultTerm(['2025_3', '2025_4', '2026_1'], day('2025-11-22')), '2025_3');
    assert.equal(defaultTerm(['2026_2', '2026_3'], day('2026-08-10')), '2026_3');
    assert.equal(defaultTerm(['2025_1', '2025_2', '2025_3'], day('2025-05-18')), '2025_2');
    assert.equal(defaultTerm(['2025_3', '2025_4', '2026_1'], day('2025-08-11')), '2025_3');
});

test('spring becomes the default once its registration approaches, winter never does', () => {
    assert.equal(defaultTerm(['2026_4', '2027_1'], day('2027-01-14')), '2026_4', 'falls back to the first term');
    assert.equal(defaultTerm(['2026_4', '2027_1'], day('2027-01-15')), '2027_1');
    assert.equal(defaultTerm(['2026_3', '2026_4'], day('2026-12-20')), '2026_3');
});

test('only published catalogs are offered', async () => {
    const published = new Set(['2026_3', '2027_1']);
    const manifest = await resolveTerms({date: day('2026-12-02'), isPublished: async key => published.has(key)});
    assert.deepEqual(manifest, {selectable: ['2026_3', '2027_1'], default: '2026_3'});
});

test('nothing published fails the build instead of shipping an empty app', async () => {
    await assert.rejects(resolveTerms({date: day('2026-12-02'), isPublished: async () => false}), /No published catalog/);
});

test('environment overrides pin the list and the default', async () => {
    const isPublished = async () => true;
    assert.deepEqual(
        await resolveTerms({date: day('2026-12-02'), isPublished, overrides: {terms: '2026_2, 2026_3', default: '2026_2'}}),
        {selectable: ['2026_2', '2026_3'], default: '2026_2'},
    );
    await assert.rejects(resolveTerms({date: day('2026-12-02'), isPublished, overrides: {default: '2025_1'}}), /TTL_DEFAULT_TERM/);
    await assert.rejects(resolveTerms({date: day('2026-12-02'), isPublished, overrides: {terms: 'spring'}}), /Invalid term key/);
});
