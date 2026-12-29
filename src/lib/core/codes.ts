import { chooseNumber, powers, type Choose } from './pack.ts';

/*
 * How course codes and terms are packed into links. These tables are part of the format, so they stay as
 * they are when the catalogs change: whatever is missing here only takes more room in a link.
 */

/** The weight of each department as a power of two, its code, and its courses among the 100 that most students took from 2021 to 2026. */
const DEPARTMENTS = `
9 HSS 10195 10099 10089 10001 10074 10073 10090 10010 10011 10072 20159 10022 39921 39903 10024 10023 10079 10076 10025 10078 10051 39907 20117 39944 10175
8 CS 10001 20006 20004 49900 30000 30200 20300 30706 30600 30101 30300 40700 20200 30401 30701 49901 93100 30408 40804 30500 40701
8 EE 20002 20001 49901 30003 20011 93200 20009 49904 20004 30005 93100 30004 20010 30062 40005 50009 40032 40003 40063 30081 30021 20015
7 MAS 10002 10009 10001 20001 20050 20012 20041 30011
7 PH 10041 10042 10051
7 CH 10001 10002 93200
6 ME 93100 49901 10006 20031
6 BS 10020 49903
6 MS 20011 49900
6 BAF 50001 50002
5 BIZ 50000
5 CBE 93100
5 IE 20041
5 BiS
5 AI 50400 93200 93100
5 BTM
5 AE
5 ID
4 CE
4 MSE 10001
4 NQE
4 MSB
4 BCS
3 GFS
3 BIT
3 BME
3 MIP
3 GCT
3 ITM
3 IP 40007
2 BIM
2 DS
2 SJ
2 MO
2 CoE
2 SS
2 STP
2 FS
2 TS
2 CTP
2 IS
1 GGS
1 EB
1 BGM
1 MBI
1 KEI
1 KTP
1 GDI
1 MV
0 CD
0 ST
0 QU
0 SEP
0 ITP
0 ECN
0 AS
0 GT
0 RE
0 BCE
0 KSE
0 PD
0 SR
0 DHS
0 SPE
0 SST
0 STE
0 FSM
0 FX
0 SSE
0 AIF
0 AX
0 AIC
0 AIS
`.trim().split('\n').map((line) => line.split(' '));
/** The options after the departments: any other one, and the end of a list. */
const OTHER_OR_END = [1, 256];
/** The weight that a department gains each time it is chosen. */
const AGAIN = 300;

/** How common each digit is at each place of a course number, after each digit at the place before. */
const NUMBERS = [
	['0544443112'],
	['0000000000', '5000000000', '5000000000', '5000000003', '5000000004', '5000000001', '5100000002', '5000000004', '1000000005', '0005300000'],
	['5100000000', '5330202231', '5010000000', '4550000000', '0015000000', '5000000000', '0000000000', '5000000000', '5000000000', '0000000005'],
	['5432332322', '5331230104', '5000000000', '5000002000', '5000000000', '5000000000', '5000000000', '5000000000', '5000000000', '5210100000'],
	['5543322223', '5543332322', '5544433222', '4543244333', '3553221220', '3532121012', '4543332322', '2444543223', '3432223315', '4212050005']
].map((place) => place.map(powers));

/** Letters and digits, after nothing for the end of a word. */
const SIGNS = ['', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789abcdefghijklmnopqrstuvwxyz'];
const FIRST_SIGN = powers('977655444443333333222222222'.padEnd(SIGNS.length, '0'));
const NEXT_SIGN = powers('9'.padEnd(SIGNS.length, '0'));

/** From 2000 to 2099, most of all from 2018 to 2033. */
const YEARS = Array.from({ length: 100 }, (_, year) => (year >= 18 && year < 34 ? 16 : 1));
const TERMS = [4, 1, 4, 1];

/** A term key such as `2026_3`. */
export function chooseTerm(choose: Choose, term = ''): string {
	const year = choose(YEARS, Number(term.slice(0, 4)) - 2000);
	return `${2000 + year}_${choose(TERMS, Number(term.slice(5)) - 1) + 1}`;
}

/** The letters and digits of a section, which are few or none, and seldom late in the alphabet. */
export function chooseWord(choose: Choose, word = ''): string {
	let chosen = '';
	for (;;) {
		const sign = SIGNS[choose(chosen ? NEXT_SIGN : FIRST_SIGN, SIGNS.indexOf(word[chosen.length] ?? ''))];
		if (!sign) return chosen;
		chosen += sign;
	}
}

/** The course codes of one link. The departments that were chosen before are likelier to come again. */
export class Codes {
	#choose: Choose;
	#names = DEPARTMENTS.map(([, name]) => name);
	#weights = [...DEPARTMENTS.map(([power]) => 2 ** Number(power)), ...OTHER_OR_END];

	constructor(choose: Choose) {
		this.#choose = choose;
	}

	/** The place of a department in the order that sorted codes have. */
	place(name: string) {
		const place = this.#names.indexOf(name);
		return place < 0 ? this.#names.length : place;
	}

	/** The order in which codes with `before` have to come. Those of a new department are together at the end. */
	sort<T extends { code: string }>(courses: T[]) {
		const place = ({ code }: T) => this.place(code.split('.')[0]);
		return courses.sort((a, b) => place(a) - place(b) || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0));
	}

	/** A department at `from` or later, or an empty string at the end of a list. */
	department(name = '', from = 0): string {
		const place = this.#choose(this.#weights, name ? this.place(name) : this.#names.length + 1, from);
		if (place > this.#names.length) return '';
		if (place === this.#names.length) {
			this.#names.push(chooseWord(this.#choose, name));
			this.#weights.splice(place, 0, 0);
		}
		this.#weights[place] += AGAIN;
		return this.#names[place];
	}

	/** A code such as `CS.20004`, or an empty string at the end. In a sorted list, it comes after the code `before`. */
	next(code = '', before = ''): string {
		const [name, number = ''] = code.split('.');
		const [nameBefore, numberBefore] = before.split('.');
		const chosen = this.department(name, before ? this.place(nameBefore) : 0);
		if (!chosen) return '';
		const popular = DEPARTMENTS[this.place(chosen)]?.slice(2) ?? [];
		let digits = '';
		for (const place of NUMBERS) {
			const weights = [...place[Number(digits.at(-1) ?? 0)]];
			popular.forEach((other, rank) => {
				if (other.startsWith(digits)) weights[Number(other[digits.length])] += Math.round(1000 / (rank + 5));
			});
			const from = chosen === nameBefore && numberBefore.startsWith(digits) ? Number(numberBefore[digits.length]) : 0;
			digits += this.#choose(weights, Number(number[digits.length]), from);
		}
		return chosen + '.' + digits;
	}
}

/** What codes and sections are made of in other universities, after nothing for the end of one. */
const ANY_SIGNS = ['', ...'0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ.-_/ abcdefghijklmnopqrstuvwxyz'];
/** The last option is any other letter, which follows as its number. */
const ANY_WEIGHTS = [6, ...Array(10).fill(8), ...Array(26).fill(2), 6, 6, ...Array(29).fill(1), 1];
/** The weight that a sign gains if the word before has it at the same place. */
const AS_BEFORE = 160;

/** Codes or sections of any form, such as `M1522.000900` and `001`. Each is likely to be like the one before. */
export class Words {
	#choose: Choose;
	#before: string[] = [];

	constructor(choose: Choose) {
		this.#choose = choose;
	}

	next(word = ''): string {
		const letters = [...word], chosen: string[] = [];
		for (;;) {
			const at = chosen.length;
			const weights = [...ANY_WEIGHTS];
			if (at <= this.#before.length) {
				const same = ANY_SIGNS.indexOf(this.#before[at] ?? '');
				if (same >= 0 && (same || at)) weights[same] += AS_BEFORE;
			}
			const known = ANY_SIGNS.indexOf(letters[at] ?? '');
			const sign = this.#choose(weights, known < 0 ? ANY_SIGNS.length : known);
			if (!sign) break;
			chosen.push(sign < ANY_SIGNS.length ? ANY_SIGNS[sign] : String.fromCodePoint(chooseNumber(this.#choose, letters[at]?.codePointAt(0))));
		}
		this.#before = chosen;
		return chosen.join('');
	}
}
