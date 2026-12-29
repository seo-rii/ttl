import { SCHOOLS } from '#schools';

/** All universities, as those without a planner lead to their timetable. */
export const entries = () => SCHOOLS.map((school) => ({ school }));
