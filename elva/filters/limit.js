// return a limit on a collection
// {% set collection = collections._posts | limit(3) %}
export function limit(collections, limit = 3) {
	return collections.slice(0, limit);
}
