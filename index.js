// Imports --------------------------------------------

import fs from 'node:fs';
import { resolve } from 'node:path';
import EleventyFetch from '@11ty/eleventy-fetch';
import { I18nPlugin, HtmlBasePlugin, RenderPlugin, IdAttributePlugin } from '@11ty/eleventy';
import { eleventyImageTransformPlugin } from '@11ty/eleventy-img';
import eleventyNavigationPlugin from '@11ty/eleventy-navigation';
import markdownIt from 'markdown-it';
import markdownItAnchor from 'markdown-it-anchor';
import markdownItAttrs from 'markdown-it-attrs';
import markdownItImageFigures from 'markdown-it-image-figures';
import markdownItIns from 'markdown-it-ins';
import markdownItMark from 'markdown-it-mark';
import markdownItSub from 'markdown-it-sub';
import markdownItSup from 'markdown-it-sup';
import markdownItToc from 'markdown-it-table-of-contents';
import pluginEmbedEverything from 'eleventy-plugin-embed-everything';
import pluginRSS from '@11ty/eleventy-plugin-rss';
import pluginSyntaxHighlight from '@11ty/eleventy-plugin-syntaxhighlight';
import slugify from '@sindresorhus/slugify';

// Local -----------------------------------------------

import { autoImportFilters, autoImportPlugins, autoImportTransforms, autoImportShortcodes } from './elva/utils/autoimport.js';
import pluginEmbedEverythingConfig from './elva/config/embeds.js';
import pluginImageTransformConfig from './elva/config/images.js';
import { loadDataFile, getTemplate } from './elva/utils/utils.js';

export default async function elva(eleventyConfig) {

	// Merged Settings ------------------------------

	const settings = await loadDataFile('settings.json');

	if (!settings || Object.keys(settings).length === 0) {
		throw new Error('[elva] content/_data/settings.json not found or empty. Add a settings.json file.');
	}

	const projectSettings = eleventyConfig.globalData?.settings || {};

	if (!projectSettings) {
		throw new Error('[elva] globalData.settings not found. Add eleventyConfig.addGlobalData("settings", {...}) to your .eleventy.js');
	}

	// merge file settings with project-provided env values, allow theme to be overwritten by environment variable
	const mergedSettings = {
		...settings,
		...projectSettings,
		year: new Date().getFullYear(),
		theme: process.env.ELVA_THEME || projectSettings.theme || settings.theme || 'default'
	};

	// a url without a protocol silently produces broken links, fail instead
	if (!/^https?:\/\//.test(mergedSettings.url)) {
		throw new Error(
			`[elva] settings.url must be a full url including the protocol (e.g. https://example.com). Received: ${JSON.stringify(mergedSettings.url)}. Check the URL environment variable.`
		);
	}

	eleventyConfig.addGlobalData('settings', mergedSettings);

	// Fetch BadBots Data -----------------------------

	eleventyConfig.addGlobalData('badbots', async () => {
		if (eleventyConfig.globalData?.settings?.norobots === false) {
			return '';
		}
		try {
			let url = 'https://raw.githubusercontent.com/ai-robots-txt/ai.robots.txt/refs/heads/main/robots.txt';

			return EleventyFetch(url, {
				duration: '1w',
				type: 'text'
			});
		} catch (error) {
			eleventyConfig.logger.warn(`[elva] Failed to fetch bad bots: ${error.message}`);
			return '';
		}
	});

	// Watch Targets ----------------------------------

	eleventyConfig.setUseGitIgnore(false);
	eleventyConfig.addWatchTarget(`./themes/${settings.theme}/_layouts/opengraph-preview.njk`, { resetConfig: true });

	// Virtual Templates ------------------------------

	// development only open graph template
	if (process.env.ELEVENTY_RUN_MODE && process.env.ELEVENTY_RUN_MODE !== 'build') {
		const ogPreviewPath = resolve(`themes/${settings.theme}/_layouts/`, 'opengraph-preview.njk');
		if (fs.existsSync(ogPreviewPath)) {
			const ogPreviewTemplate = fs.readFileSync(ogPreviewPath, 'utf-8');
			eleventyConfig.addTemplate('opengraph-preview.njk', ogPreviewTemplate, {
				theme: settings.theme
			});
		}
	}

	const locales = await loadDataFile('locales.json');
	if (Object.keys(locales).length === 0) {
		throw new Error('[elva] content/_data/locales.json not found or empty. Add a locales.json file with at least one locale.');
	}
	const collections = await loadDataFile('types.json');
	const defaultLanguage = Object.keys(locales).find((key) => locales[key].default);
	if (!defaultLanguage) {
		throw new Error('[elva] No default locale found in content/_data/locales.json. Set "default": true on one locale.');
	}
	const enabledTemplates = settings.templates || ['robots', 'sitemap', 'manifest', 'blogroll', 'search', 'feed'];
	const enabledPlugins = settings.plugins || ['rss', 'render', 'anchors', 'syntaxhighlight', 'embeds', 'markdown-ins', 'markdown-mark', 'markdown-sub', 'markdown-sup', 'markdown-anchor', 'markdown-attrs', 'markdown-figures', 'markdown-toc'];

	const hasGlobalFeed = '_rss' in eleventyConfig.collections;

	const isTemplateEnabled = (name) => enabledTemplates.includes(name);
	const isPluginEnabled = (name) => enabledPlugins.includes(name);

	if (isTemplateEnabled('robots')) {
		eleventyConfig.addTemplate('robots.njk', getTemplate('robots.njk'));
	}

	if (isTemplateEnabled('sitemap') && Object.keys(locales).length > 1) {
		eleventyConfig.addTemplate('sitemap-index.njk', getTemplate('sitemap-index.njk'));
	}

	for (let [key] of Object.entries(locales)) {
		if (isTemplateEnabled('sitemap')) {
			eleventyConfig.addTemplate(key + '-sitemap.njk', getTemplate('sitemap.njk'), { lang: key });
		}
		if (isTemplateEnabled('manifest')) {
			eleventyConfig.addTemplate(key + '-manifest.njk', getTemplate('manifest.njk'), { lang: key });
		}
		if (isTemplateEnabled('blogroll')) {
			eleventyConfig.addTemplate(key + '-blogroll.xml.njk', getTemplate('blogroll.xml.njk'), { lang: key });
		}
		if (isTemplateEnabled('search')) {
			eleventyConfig.addTemplate(key + '-search-api.json.njk', getTemplate('search.json.njk'), { lang: key, collection: '_search' });
		}
		if (isTemplateEnabled('feed')) {
			eleventyConfig.addTemplate(key + '-feed.xsl.njk', getTemplate('feed.xsl.njk'), { lang: key });
		}

		if (isTemplateEnabled('feed')) {
			for (let [collectionName, config] of Object.entries(collections)) {
				if (!config.feed) continue;

				const feedSlug = hasGlobalFeed ? collectionName : (collectionName === 'posts' ? 'feed' : collectionName);

				eleventyConfig.addTemplate(key + '-' + collectionName + '-feed.xml.njk', getTemplate('feed.xml.njk'), {
					lang: key,
					collectionName,
					collectionTag: `_${collectionName}`,
					label: config.label,
					feedSlug
				});
				eleventyConfig.addTemplate(key + '-' + collectionName + '-feed.json.njk', getTemplate('feed.json.njk'), {
					lang: key,
					collectionName,
					collectionTag: `_${collectionName}`,
					label: config.label,
					feedSlug
				});
			}

			if (hasGlobalFeed) {
				eleventyConfig.addTemplate(key + 'feed.xml.njk', getTemplate('feed.xml.njk'), {
					lang: key,
					collectionName: 'rss',
					collectionTag: '_rss',
					feedSlug: 'feed'
				});
				eleventyConfig.addTemplate(key + 'feed.json.njk', getTemplate('feed.json.njk'), {
					lang: key,
					collectionName: 'rss',
					collectionTag: '_rss',
					feedSlug: 'feed'
				});
			}
		}
	}

	// Plugins ----------------------------------------

	// core plugins
	eleventyConfig.addPlugin(HtmlBasePlugin);
	eleventyConfig.addPlugin(I18nPlugin, { defaultLanguage, errorMode: 'never' });
	eleventyConfig.addPlugin(eleventyImageTransformPlugin, pluginImageTransformConfig(eleventyConfig, settings));
	eleventyConfig.addPlugin(eleventyNavigationPlugin);

	// optional plugins (configurable via settings.plugins)
	await autoImportPlugins(eleventyConfig);
	if (isPluginEnabled('rss')) await eleventyConfig.addPlugin(pluginRSS);
	if (isPluginEnabled('render')) eleventyConfig.addPlugin(RenderPlugin);
	if (isPluginEnabled('anchors')) eleventyConfig.addPlugin(IdAttributePlugin);
	if (isPluginEnabled('syntaxhighlight')) eleventyConfig.addPlugin(pluginSyntaxHighlight);
	if (isPluginEnabled('embeds')) eleventyConfig.addPlugin(pluginEmbedEverything, pluginEmbedEverythingConfig(settings));

	// Transforms -------------------------------------

	await autoImportTransforms(eleventyConfig);

	// Shortcodes -------------------------------------

	await autoImportShortcodes(eleventyConfig);
	eleventyConfig.addShortcode('version', () => `${+new Date()}`);
	eleventyConfig.addShortcode('year', () => `${eleventyConfig.globalData.settings.year}`);
	eleventyConfig.addShortcode('build', () => `${new Date().toISOString().split('T')[0]}`);

	// Filters ----------------------------------------

	await autoImportFilters(eleventyConfig);

	// Markdown ----------------------------------------

	eleventyConfig.setLibrary(
		'md',
		markdownIt({
			html: true,
			linkify: true,
			typographer: true
		})
	);

	eleventyConfig.amendLibrary('md', (mdLib) => {
		if (isPluginEnabled('markdown-ins')) mdLib.use(markdownItIns);
		if (isPluginEnabled('markdown-mark')) mdLib.use(markdownItMark);
		if (isPluginEnabled('markdown-sub')) mdLib.use(markdownItSub);
		if (isPluginEnabled('markdown-sup')) mdLib.use(markdownItSup);
		if (isPluginEnabled('markdown-anchor')) mdLib.use(markdownItAnchor, { slugify });
		if (isPluginEnabled('markdown-attrs')) mdLib.use(markdownItAttrs);
		if (isPluginEnabled('markdown-figures')) mdLib.use(markdownItImageFigures, { figcaption: true });
		if (isPluginEnabled('markdown-toc')) mdLib.use(markdownItToc, {
			slugify,
			includeLevel: settings.toc || [2, 3]
		});
	});

	// Log ----------------------------------------

	eleventyConfig.logger.message(`Theme: ${settings.theme}`);
}
