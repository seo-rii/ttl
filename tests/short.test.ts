import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import type {Catalog} from '../src/lib/core/types.ts';
import {shortDept, shortType} from '../src/schools/kaist/short.ts';

const folder = new URL('../static/ko/', import.meta.url);
const catalogs = readdirSync(folder)
    .filter((file) => file.startsWith('result_'))
    .map((file) => ({file, catalog: JSON.parse(readFileSync(new URL(file, folder), 'utf8')) as Catalog}));

test('course types are written the way students say them', () => {
    assert.equal(shortType('전공필수'), '전필');
    assert.equal(shortType('선택(석/박사)'), '선택');
    assert.equal(shortType('인문사회선택(인문-핵심)'), '인선');
    assert.equal(shortType('인턴십'), '인턴십');
    assert.equal(shortType('새 구분(신설)'), '새 구분(신설)');
    assert.equal(shortType('Major Required'), 'Major Required');
});

test('every course type of every catalog has at most four letters', () => {
    const types = new Set(catalogs.flatMap(({catalog}) => catalog.data.map(({type}) => type ?? '')));
    assert.deepEqual([...types].filter((type) => shortType(type).length > 4), []);
});

test('a department without a short name keeps its full one', () => {
    assert.equal(shortDept('전산학부'), '전산');
    assert.equal(shortDept('새로운학과'), '새로운학과');
});

test('every department of every catalog has a short name that no other of the same term has', () => {
    assert.ok(catalogs.length);
    for (const {file, catalog} of catalogs) {
        const names = [...new Set(Object.values(catalog.deptMap))];
        const short = names.map(shortDept);
        // A full name of up to four letters is as short as it gets.
        assert.deepEqual(names.filter((name, i) => short[i].length < 2 || short[i].length > 4), [], file);
        assert.deepEqual(short.filter((name, i) => short.indexOf(name) !== i), [], file);
    }
});
