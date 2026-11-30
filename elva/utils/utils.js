import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

// reads a JSON file from the project's content/_data directory.
// returns an empty object if the file doesn't exist.
export async function loadDataFile(filename) {
	const filepath = join(process.cwd(), 'content', '_data', filename);
	if (!fs.existsSync(filepath)) return {};
	return JSON.parse(fs.readFileSync(filepath, 'utf-8'));
}

// resolves a template by checking the project's elva/templates first,
// then falling back to the plugin's bundled templates.
export function resolveTemplate(name) {
	const projectPath = join(process.cwd(), 'elva', 'templates', name);
	const pluginPath = join(__dirname, '..', 'templates', name);
	if (fs.existsSync(projectPath)) {
		return fs.readFileSync(projectPath, 'utf-8');
	}
	return fs.readFileSync(pluginPath, 'utf-8');
}

// cached wrapper around resolveTemplate — reads each file only once.
export function getTemplate(name) {
	if (!getTemplate.cache[name]) {
		getTemplate.cache[name] = resolveTemplate(name);
	}
	return getTemplate.cache[name];
}
getTemplate.cache = {};
