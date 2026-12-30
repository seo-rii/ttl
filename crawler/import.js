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
	const [schools, terms, cache = 'node_modules/.cache'] = args;
	if (!schools || !terms || args.length > 3) throw new Error('Usage: node crawler/import.js <schools> <terms> [cache-root]');
	const keys = [...new Set(terms.split(','))].sort();
	keys.forEach(parseTermKey);
	return [...new Set(schools.split(','))].map((id) => {
		if (!isSchool(id)) throw new Error('Unknown school: ' + id);
		if (id === 'kaist') throw new Error('For KAIST use TTL_TERMS with node crawler_new.js');
		if (id === 'inha') throw new Error('Inha picks its own terms. Run node crawler/inha.ts');
		return { id, args: [`crawler/${id}.ts`, keys.join(','), join(cache, id)] };
	});
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const jobs = importsFor(process.argv.slice(2));
	// The schools run in parallel. Their own crawlers set the pace at each site.
	await Promise.all(jobs.map(async ({ id, args }) => {
		const child = spawn(process.execPath, args, { stdio: 'inherit' });
		const [code, signal] = await once(child, 'close');
		if (code !== 0) {
			console.error(`${id}: import failed (${signal ?? code})`);
			process.exitCode = 1;
		}
	}));
}
