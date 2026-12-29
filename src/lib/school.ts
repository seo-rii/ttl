import { createContext } from 'svelte';
import type { School } from '../schools/school.ts';

/** The university whose page this is. It comes from the address, so it is the same for as long as the page is there. */
export const [getSchool, setSchool] = createContext<School>();
