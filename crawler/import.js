/** Import one or more public timetables, e.g. node crawler/import.js ewha,postech 2026_3,2026_4 */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseTermKey } from '../src/lib/core/terms.ts';
import { isSchool } from '../src/schools/index.ts';

/** Validate the whole command before starting a download. Only one writer per school.
 * @param {string[]} args */
export function importsFor(args) {
	const scan = args.at(-1) === '--syllabi';
	const positional = scan ? args.slice(0, -1) : args;
	const [schools, terms, cache = 'node_modules/.cache'] = positional;
	if (!schools || !terms || positional.length > 3 || cache.startsWith('--')) {
		throw new Error('Usage: node crawler/import.js <schools> <terms> [cache-root] [--syllabi]');
	}
	const keys = [...new Set(terms.split(','))].sort();
	keys.forEach(parseTermKey);
	return [...new Set(schools.split(','))].map((id) => {
		if (!isSchool(id)) throw new Error('Unknown school: ' + id);
		if (id === 'kaist') throw new Error('For KAIST use TTL_TERMS with node crawler_new.js');
		if (id === 'inha') throw new Error('Inha picks its own terms. Run node crawler/inha.ts');
		const folder = join(cache, id);
		const job = { id, args: [`crawler/${id}.ts`, keys.join(','), folder] };
		const regular = keys.filter((term) => /_[13]$/.test(term));
		if (!scan || !regular.length || (id !== 'konkuk' && id !== 'postech')) return job;
		return { ...job, syllabi: ['crawler/syllabus-exams.ts', id, regular.join(','), join(folder, 'syllabi')] };
	});
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const jobs = importsFor(process.argv.slice(2));
	// The schools run in parallel. Their own crawlers set the pace at each site.
	await Promise.all(jobs.map(async (job) => {
		for (const args of 'syllabi' in job ? [job.args, job.syllabi] : [job.args]) {
			const child = spawn(process.execPath, args, { stdio: 'inherit' });
			const [code, signal] = await once(child, 'close');
			if (code !== 0) {
				console.error(`${job.id}: ${args[0]} failed (${signal ?? code})`);
				process.exitCode = 1;
				break;
			}
		}
	}));
}
