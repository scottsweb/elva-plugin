import fs from 'node:fs';
import path from 'node:path';

export default (eleventyConfig, settings) => {
	const cdnify =
		(eleventyConfig.globalData.settings.isProduction || eleventyConfig.globalData.settings.isStaging) && settings.cdn;
	let outputdir = { outputDir: path.join(eleventyConfig.directories.output, '/assets/img/') };

	// cache images for faster builds
	if (process.env.ELEVENTY_RUN_MODE === 'build' && !cdnify) {
		outputdir.outputDir = '.cache/@11ty/img/';

		const copyCache = () => {
			const src = '.cache/@11ty/img/';
			const dest = path.join(eleventyConfig.directories.output, '/assets/img/');
			if (!fs.existsSync(src)) return;
			try {
				fs.cpSync(src, dest, { recursive: true });
			} catch (err) {
				eleventyConfig.logger.error(`Image cache copy failed: ${err.message}`);
			}
		};

		eleventyConfig.on('eleventy.after', copyCache);
	}

	return {
		...outputdir,
		extensions: 'html',
		formats: cdnify ? ['auto'] : (settings.images?.formats || ['avif', 'webp', 'svg', 'auto']),
		widths: settings.images?.widths || [300, 600, 1200, 2400, 'auto'],
		svgShortCircuit: true,
		urlPath: '/assets/img/',

		// when the CDN is on, nothing is written to disk and the CDN does the
		// resizing, so skip sharp encoding entirely and only read image metadata
		statsOnly: cdnify,

		// generate CDN urls when turned on
		urlFormat: cdnify
			? function ({ src, width }) {
					const quality = src.endsWith('.gif') ? '100' : '85';
					return `https://i0.wp.com/${eleventyConfig.globalData.settings.url.replace(/^https?:\/\//, '')}/${src.replace('content/', '')}?w=${width}&quality=${quality}&strip=info`;
				}
			: undefined,

		// sharp options: https://www.11ty.dev/docs/plugins/image/#advanced-control-of-sharp-image-processor
		sharpOptions: {
			animated: true
		},
		sharpWebpOptions: {
			quality: 85
		},

		// optional, attributes assigned on <img> override these values
		defaultAttributes: {
			loading: 'lazy',
			decoding: 'async'
		}
	};
};
