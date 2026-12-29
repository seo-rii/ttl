import { defineParams } from '@sveltejs/kit/params';
import { isSchool } from '#schools';

export const params = defineParams({
	school: (param) => (isSchool(param) ? param : undefined)
});
