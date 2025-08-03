#!/usr/bin/env node

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

// Colors (similar to PM2's color scheme)
const colors = {
	red: '\x1b[0;31m',
	green: '\x1b[0;32m',
	yellow: '\x1b[1;33m',
	blue: '\x1b[0;34m',
	magenta: '\x1b[0;35m',
	cyan: '\x1b[0;36m',
	white: '\x1b[1;37m',
	black: '\x1b[1;30m',
	bold: '\x1b[1m',
	dim: '\x1b[2m',
	reset: '\x1b[0m',
	// Additional colors for PM2 styling
	gray: '\x1b[90m',
	brightBlue: '\x1b[94m',
	brightCyan: '\x1b[96m',
	brightGreen: '\x1b[92m',
	brightRed: '\x1b[91m',
	brightYellow: '\x1b[93m',
	brightMagenta: '\x1b[95m',
	// Background colors
	bgWhite: '\x1b[47m',
	bgBlack: '\x1b[40m',
	bgRed: '\x1b[41m',
	bgGreen: '\x1b[42m',
	bgDarkGreen: '\x1b[100m',
	bgYellow: '\x1b[43m',
	bgBlue: '\x1b[44m',
	bgMagenta: '\x1b[45m',
	bgCyan: '\x1b[46m',
};

// Property definitions for vertical table layout
const propertyGroups = {
	pm2: [
		{ key: 'id', label: 'ID' },
		{ key: 'name', label: 'Name' },
		{ key: 'status', label: 'Status' },
		{ key: 'port', label: 'Port' },
		{ key: 'namespace', label: 'Namespace' },
		{ key: 'pid', label: 'PID' },
		{ key: 'uptime', label: 'Uptime' },
		{ key: 'cpu', label: 'CPU' },
		{ key: 'mem', label: 'Memory' },
	],
	project: [
		{ key: 'project_name', label: 'Name' },
		{ key: 'project_size', label: 'Size' },
		{ key: 'project_type', label: 'Type' },
		{ key: 'project_categories', label: 'Categories' },
		{ key: 'project_packages', label: 'Packages' },
		{ key: 'env_file', label: 'Files (.env)' },
		{ key: 'package_file', label: 'Files (package.json)' },
		{ key: 'build_dist_dir', label: 'Directory (build/dist)' },
		{ key: 'uploads_dir', label: 'Directory (uploads)' },
		{ key: 'public_dir', label: 'Directory (public)' },
		{ key: 'node_modules_dir', label: 'Directory (node_modules)' },
	],
	directory: [
		{ key: 'cwd', label: 'Path' },
		{ key: 'dir_size', label: 'Size' },
		{ key: 'files', label: 'Files' },
		{ key: 'folders', label: 'Folders' },
		{ key: 'date_created', label: 'Date Created' },
		{ key: 'last_modified', label: 'Last Modified' },
	],
	git: [
		{ key: 'git_repo_title', label: 'Repository Title' },
		{ key: 'git_repo_url', label: 'Repository URL' },
		{ key: 'git_cicd', label: 'Repository CI/CD' },
		{ key: 'git_branch', label: 'Branch' },
		{ key: 'git_commit', label: 'Commit' },
		{ key: 'git_commit_msg', label: 'Commit Message' },
		{ key: 'git_author', label: 'Author' },
		{ key: 'git_date', label: 'Date' },
		{ key: 'git_total_commits', label: 'Total Commits' },
		{ key: 'git_total_branches', label: 'Total Branches' },
		{ key: 'git_branches_list', label: 'List Branches' },
	],
};

// Loading animation function
function showLoadingAnimation() {
	const frames = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
	let i = 0;

	// Hide cursor
	process.stdout.write('\x1B[?25l');
	process.stdout.write(
		`\n${colors.cyan}${frames[i]} Please wait a moment, analyzing project...${colors.reset}`
	);

	const interval = setInterval(() => {
		i = (i + 1) % frames.length;
		process.stdout.write(
			`\r${colors.cyan}${frames[i]} Please wait a moment, analyzing project...${colors.reset}`
		);
	}, 120);

	return () => {
		clearInterval(interval);
		process.stdout.write('\r' + ' '.repeat(60) + '\r'); // Clear the line
		process.stdout.write('\x1B[?25h'); // Show cursor
	};
}

// Function to analyze project information
function analyzeProject(dirPath, fastMode = false) {
	if (!dirPath || dirPath === 'N/A' || !fs.existsSync(dirPath)) {
		return null;
	}

	try {
		// Check if this is a valid project (has package.json or other indicators)
		const packageJsonPath = path.join(dirPath, 'package.json');
		const composerJsonPath = path.join(dirPath, 'composer.json');
		const requirementsPath = path.join(dirPath, 'requirements.txt');

		if (
			!fs.existsSync(packageJsonPath) &&
			!fs.existsSync(composerJsonPath) &&
			!fs.existsSync(requirementsPath)
		) {
			return null; // Not a recognizable project
		}

		let projectInfo = {
			name: 'N/A',
			size: 'N/A',
			type: 'N/A',
			categories: 'N/A',
			packages: 'N/A',
			envFile: 'N/A',
			packageFile: 'N/A',
			buildDistDir: 'N/A',
			uploadsDir: 'N/A',
			publicDir: 'N/A',
			nodeModulesDir: 'N/A',
		};

		// Analyze package.json if exists
		if (fs.existsSync(packageJsonPath)) {
			try {
				const packageJson = JSON.parse(
					fs.readFileSync(packageJsonPath, 'utf8')
				);
				projectInfo.name = packageJson.name || path.basename(dirPath);

				// Detect project type and categories
				const typeInfo = detectProjectType(dirPath, packageJson);
				projectInfo.type = typeInfo.type;
				projectInfo.categories = typeInfo.categories;

				// Get common packages
				projectInfo.packages = getCommonPackages(packageJson);

				// Package.json file info
				const packageStats = fs.statSync(packageJsonPath);
				projectInfo.packageFile = `${formatBytes(
					packageStats.size
				)} - ${packageJsonPath}`;
			} catch (e) {
				// Invalid package.json
			}
		}

		// Analyze project size (excluding node_modules) - skip in fast mode
		if (fastMode) {
			projectInfo.size = 'Fast mode';
		} else {
			projectInfo.size = calculateProjectSize(dirPath);
		}

		// Check .env file
		const envPath = path.join(dirPath, '.env');
		if (fs.existsSync(envPath)) {
			const envStats = fs.statSync(envPath);
			projectInfo.envFile = `${formatBytes(envStats.size)} - ${envPath}`;
		}

		// Skip expensive directory size calculations in fast mode
		if (!fastMode) {
			// Check node_modules directory
			const nodeModulesPath = path.join(dirPath, 'node_modules');
			if (fs.existsSync(nodeModulesPath)) {
				const nodeModulesSize = calculateDirectorySize(nodeModulesPath);
				projectInfo.nodeModulesDir = `${formatBytes(
					nodeModulesSize
				)} - ${nodeModulesPath}`;
			}

			// Check build/dist directory for project section
			const buildDistPath = detectBuildPath(dirPath);
			if (buildDistPath !== 'N/A') {
				const buildDistSize = calculateDirectorySize(buildDistPath);
				projectInfo.buildDistDir = `${formatBytes(
					buildDistSize
				)} - ${buildDistPath}`;
			}

			// Check uploads directory
			const uploadsPath = path.join(dirPath, 'uploads');
			if (fs.existsSync(uploadsPath)) {
				const uploadsSize = calculateDirectorySize(uploadsPath);
				projectInfo.uploadsDir = `${formatBytes(uploadsSize)} - ${uploadsPath}`;
			}

			// Check public directory
			const publicPath = path.join(dirPath, 'public');
			if (fs.existsSync(publicPath)) {
				const publicSize = calculateDirectorySize(publicPath);
				projectInfo.publicDir = `${formatBytes(publicSize)} - ${publicPath}`;
			}
		} else {
			// Fast mode - just check existence without calculating sizes
			const nodeModulesPath = path.join(dirPath, 'node_modules');
			if (fs.existsSync(nodeModulesPath)) {
				projectInfo.nodeModulesDir = `Exists - ${nodeModulesPath}`;
			}

			const buildDistPath = detectBuildPath(dirPath);
			if (buildDistPath !== 'N/A') {
				projectInfo.buildDistDir = `Exists - ${buildDistPath}`;
			}

			const uploadsPath = path.join(dirPath, 'uploads');
			if (fs.existsSync(uploadsPath)) {
				projectInfo.uploadsDir = `Exists - ${uploadsPath}`;
			}

			const publicPath = path.join(dirPath, 'public');
			if (fs.existsSync(publicPath)) {
				projectInfo.publicDir = `Exists - ${publicPath}`;
			}
		}

		return projectInfo;
	} catch (error) {
		return null;
	}
}

// Function to detect CI/CD workflows
function detectCICD(dirPath) {
	if (!dirPath || dirPath === 'N/A' || !fs.existsSync(dirPath)) {
		return 'N/A';
	}

	try {
		const workflowsPath = path.join(dirPath, '.github', 'workflows');

		if (!fs.existsSync(workflowsPath)) {
			return 'N/A';
		}

		const workflowFiles = fs
			.readdirSync(workflowsPath)
			.filter((file) => file.endsWith('.yml') || file.endsWith('.yaml'));

		if (workflowFiles.length === 0) {
			return 'N/A';
		}

		// Count workflows and return summary
		if (workflowFiles.length === 1) {
			return `GitHub Actions (1 workflow: ${workflowFiles[0]})`;
		} else {
			return `GitHub Actions (${workflowFiles.length} workflows: ${workflowFiles
				.slice(0, 3)
				.join(', ')}${workflowFiles.length > 3 ? '...' : ''})`;
		}
	} catch (error) {
		return 'N/A';
	}
}

// Function to detect project type
function detectProjectType(dirPath, packageJson = null) {
	let types = [];
	let categories = [];

	try {
		// JavaScript/Node.js project detection
		if (packageJson) {
			const deps = {
				...packageJson.dependencies,
				...packageJson.devDependencies,
			};

			// Framework detection
			if (deps['@nestjs/core'] || deps['@nestjs/common']) {
				types.push('NestJS');
				categories.push('Backend', 'RESTful APIs');
			}
			if (deps['next'] || deps['next.js']) {
				types.push('Next.js');
				categories.push('Frontend', 'Web Applications');
			}
			if (deps['react'] || deps['react-dom']) {
				types.push('React');
				categories.push('Frontend', 'Web Applications');
			}
			if (deps['vue'] || deps['@vue/core']) {
				types.push('Vue.js');
				categories.push('Frontend', 'Web Applications');
			}
			if (deps['express']) {
				types.push('Express.js');
				categories.push('Backend', 'Web Server');
			}
			if (deps['fastify']) {
				types.push('Fastify');
				categories.push('Backend', 'Web Server');
			}
			if (deps['nuxt']) {
				types.push('Nuxt.js');
				categories.push('Frontend', 'Web Applications');
			}
			if (deps['@angular/core']) {
				types.push('Angular');
				categories.push('Frontend', 'Web Applications');
			}
			if (deps['svelte']) {
				types.push('Svelte');
				categories.push('Frontend', 'Web Applications');
			}
			if (deps['gatsby']) {
				types.push('Gatsby');
				categories.push('Frontend', 'Static Site');
			}

			// Additional categorization
			if (
				deps['mongoose'] ||
				deps['sequelize'] ||
				deps['typeorm'] ||
				deps['prisma']
			) {
				categories.push('Database');
			}
			if (deps['socket.io']) {
				categories.push('Real-time');
			}
			if (deps['graphql'] || deps['apollo-server']) {
				categories.push('GraphQL');
			}
		}

		// File-based detection
		const files = fs.readdirSync(dirPath);

		// PHP detection
		if (files.some((f) => f.endsWith('.php'))) {
			types.push('PHP');
			categories.push('Backend');

			// Laravel detection
			if (
				fs.existsSync(path.join(dirPath, 'artisan')) ||
				fs.existsSync(path.join(dirPath, 'composer.json'))
			) {
				const composerPath = path.join(dirPath, 'composer.json');
				if (fs.existsSync(composerPath)) {
					try {
						const composer = JSON.parse(fs.readFileSync(composerPath, 'utf8'));
						if (composer.require && composer.require['laravel/framework']) {
							types.push('Laravel');
						}
					} catch (e) {}
				}
			}

			// CodeIgniter detection
			if (
				fs.existsSync(path.join(dirPath, 'system')) &&
				fs.existsSync(path.join(dirPath, 'application'))
			) {
				types.push('CodeIgniter');
			}
		}

		// Python detection
		if (
			files.some((f) => f.endsWith('.py')) ||
			fs.existsSync(path.join(dirPath, 'requirements.txt'))
		) {
			types.push('Python');
			categories.push('Backend');

			// Django detection
			if (files.includes('manage.py') || files.includes('settings.py')) {
				types.push('Django');
			}

			// Flask detection
			if (fs.existsSync(path.join(dirPath, 'requirements.txt'))) {
				try {
					const requirements = fs.readFileSync(
						path.join(dirPath, 'requirements.txt'),
						'utf8'
					);
					if (requirements.includes('flask')) {
						types.push('Flask');
					}
				} catch (e) {}
			}
		}

		// Go detection
		if (
			files.some((f) => f.endsWith('.go')) ||
			fs.existsSync(path.join(dirPath, 'go.mod'))
		) {
			types.push('Go');
			categories.push('Backend');
		}

		// Docker detection
		if (files.includes('Dockerfile') || files.includes('docker-compose.yml')) {
			categories.push('Containerized');
		}

		// Default fallback
		if (types.length === 0) {
			types.push('Unknown');
		}
		if (categories.length === 0) {
			categories.push('General');
		}

		return {
			type: types.join(', '),
			categories: [...new Set(categories)].join(', '),
		};
	} catch (error) {
		return {
			type: 'Unknown',
			categories: 'General',
		};
	}
}

// Function to get common packages
function getCommonPackages(packageJson) {
	try {
		const deps = {
			...packageJson.dependencies,
			...packageJson.devDependencies,
		};
		const commonPackages = [];

		// Important packages to highlight
		const importantPackages = [
			'express',
			'fastify',
			'koa',
			'hapi',
			'react',
			'vue',
			'angular',
			'svelte',
			'next',
			'nuxt',
			'gatsby',
			'@nestjs/core',
			'nestjs',
			'mongoose',
			'sequelize',
			'typeorm',
			'prisma',
			'socket.io',
			'ws',
			'graphql',
			'apollo-server',
			'jest',
			'mocha',
			'chai',
			'cypress',
			'webpack',
			'vite',
			'rollup',
			'typescript',
			'@types/node',
			'eslint',
			'prettier',
			'lodash',
			'axios',
			'moment',
		];

		for (const pkg of importantPackages) {
			if (deps[pkg]) {
				commonPackages.push(`${pkg}@${deps[pkg]}`);
			}
		}

		// If too many packages, limit and add count
		if (commonPackages.length > 8) {
			const remaining = commonPackages.length - 6;
			return commonPackages.slice(0, 6).join(', ') + `, +${remaining} more`;
		}

		return commonPackages.join(', ') || 'None detected';
	} catch (error) {
		return 'N/A';
	}
}

// Function to calculate project size excluding node_modules and build artifacts
function calculateProjectSize(dirPath) {
	try {
		let totalSize = 0;

		// Directories to exclude from project size calculation
		const excludeDirs = [
			'node_modules',
			'vendor',
			'public',
			'uploads',
			'.git',
			'.next',
			'dist',
			'build',
			'.nuxt',
			'out',
			'bin',
			'coverage',
			'.nyc_output',
			'tmp',
			'temp',
			'.cache',
			'.parcel-cache',
			'.vscode',
			'.idea',
			'logs',
		];

		function scanDirectory(currentPath) {
			try {
				const items = fs.readdirSync(currentPath);

				for (const item of items) {
					// Skip excluded directories (case-insensitive check)
					if (
						excludeDirs.some(
							(excluded) => item.toLowerCase() === excluded.toLowerCase()
						)
					) {
						continue;
					}

					// Skip hidden files/directories starting with . (except .env files)
					if (
						item.startsWith('.') &&
						!item.endsWith('.env') &&
						!item.endsWith('.json')
					) {
						continue;
					}

					const itemPath = path.join(currentPath, item);
					const stats = fs.statSync(itemPath);

					if (stats.isDirectory()) {
						// Recursively scan subdirectories with depth limit
						const currentDepth =
							currentPath.split(path.sep).length -
							dirPath.split(path.sep).length;
						if (currentDepth < 4) {
							// Reduced depth to avoid deep scanning
							scanDirectory(itemPath);
						}
					} else {
						totalSize += stats.size;
					}
				}
			} catch (error) {
				// Skip directories we can't read
			}
		}

		scanDirectory(dirPath);
		return formatBytes(totalSize);
	} catch (error) {
		return 'N/A';
	}
}

// Function to calculate directory size (optimized)
function calculateDirectorySize(dirPath, maxDepth = 3, maxFiles = 1000) {
	try {
		let totalSize = 0;
		let fileCount = 0;

		function scanDirectory(currentPath, depth = 0) {
			try {
				// Stop if we've gone too deep or scanned too many files
				if (depth > maxDepth || fileCount > maxFiles) {
					return;
				}

				const items = fs.readdirSync(currentPath);

				for (const item of items) {
					if (fileCount > maxFiles) break;

					const itemPath = path.join(currentPath, item);
					const stats = fs.statSync(itemPath);

					if (stats.isDirectory()) {
						scanDirectory(itemPath, depth + 1);
					} else {
						totalSize += stats.size;
						fileCount++;
					}
				}
			} catch (error) {
				// Skip directories we can't read
			}
		}

		scanDirectory(dirPath);
		return totalSize;
	} catch (error) {
		return 0;
	}
}

// Function to get ultra-minimal PM2 data for super fast operations
function getUltraMinimalPM2Data() {
	try {
		const rawData = execSync('pm2 jlist 2>/dev/null', {
			encoding: 'utf8',
			timeout: 5000,
		});
		const data = JSON.parse(rawData);

		if (!data || data.length === 0) {
			return [];
		}

		return data.map((process) => ({
			// Only essential PM2 fields - skip all optional/expensive operations
			id: process.pm_id !== undefined ? process.pm_id.toString() : '0',
			name: process.name || 'Unknown',
			namespace: process.pm2_env?.namespace || 'default',
			version: 'N/A', // Skip version lookup
			mode: 'N/A', // Skip mode lookup
			pid: process.pid === 0 ? '0' : (process.pid || '0').toString(),
			uptime: 'N/A', // Skip ALL uptime calculation
			restart: 0, // Skip restart lookup
			status: process.pm2_env?.status || 'unknown',
			port: 'N/A', // Skip ALL port detection
			cpu: '0%', // Skip CPU monitoring
			mem: '0mb', // Skip memory monitoring
			user: 'N/A', // Skip user lookup
			watching: 'N/A', // Skip watching lookup
			cwd: process.pm2_env?.cwd || 'N/A',
			// All other fields as N/A
			hasProject: false,
			project_name: 'N/A',
			project_size: 'N/A',
			project_type: 'N/A',
			project_categories: 'N/A',
			project_packages: 'N/A',
			env_file: 'N/A',
			package_file: 'N/A',
			build_dist_dir: 'N/A',
			uploads_dir: 'N/A',
			public_dir: 'N/A',
			node_modules_dir: 'N/A',
			dir_size: 'N/A',
			files: 'N/A',
			folders: 'N/A',
			date_created: 'N/A',
			last_modified: 'N/A',
			git_repo_title: 'N/A',
			git_repo_url: 'N/A',
			git_cicd: 'N/A',
			git_branch: 'N/A',
			git_commit: 'N/A',
			git_commit_msg: 'N/A',
			git_author: 'N/A',
			git_date: 'N/A',
			git_total_commits: 'N/A',
			git_total_branches: 'N/A',
			git_branches_list: 'N/A',
		}));
	} catch (error) {
		return [];
	}
}

// Function to get minimal PM2 data for super fast operations
function getMinimalPM2Data() {
	try {
		const rawData = execSync('pm2 jlist 2>/dev/null', { encoding: 'utf8' });
		const data = JSON.parse(rawData);

		if (!data || data.length === 0) {
			return [];
		}

		return data.map((process) => ({
			id: process.pm_id !== undefined ? process.pm_id.toString() : '0',
			name: process.name || 'Unknown',
			namespace: process.pm2_env.namespace || 'default',
			version: process.pm2_env.version || 'N/A',
			mode: process.pm2_env.exec_mode || 'N/A',
			pid: process.pid === 0 ? '0' : (process.pid || '0').toString(),
			uptime: formatUptime(process.pm2_env.pm_uptime),
			restart: process.pm2_env.restart_time || 0,
			status: process.pm2_env.status || 'unknown',
			port: getPortForPM2Process(process),
			cpu: `${process.monit.cpu || 0}%`,
			mem: `${Math.floor((process.monit.memory || 0) / 1024 / 1024)}mb`,
			user: process.pm2_env.username || 'N/A',
			watching: process.pm2_env.watch ? 'enabled' : 'disabled',
			cwd: process.pm2_env.cwd || 'N/A',
			// Minimal placeholders for other fields
			hasProject: false,
			project_name: 'N/A',
			project_size: 'N/A',
			project_type: 'N/A',
			project_categories: 'N/A',
			project_packages: 'N/A',
			env_file: 'N/A',
			package_file: 'N/A',
			build_dist_dir: 'N/A',
			uploads_dir: 'N/A',
			public_dir: 'N/A',
			node_modules_dir: 'N/A',
			dir_size: 'N/A',
			files: 'N/A',
			folders: 'N/A',
			date_created: 'N/A',
			last_modified: 'N/A',
			git_repo_title: 'N/A',
			git_repo_url: 'N/A',
			git_cicd: 'N/A',
			git_branch: 'N/A',
			git_commit: 'N/A',
			git_commit_msg: 'N/A',
			git_author: 'N/A',
			git_date: 'N/A',
			git_total_commits: 'N/A',
			git_total_branches: 'N/A',
			git_branches_list: 'N/A',
		}));
	} catch (error) {
		return [];
	}
}

// Ultra-minimal functions for fast section access
function getMinimalDirectoryInfo(cwdPath) {
	if (!cwdPath || cwdPath === 'N/A' || !fs.existsSync(cwdPath)) {
		return {
			size: 'N/A',
			files: 'N/A',
			folders: 'N/A',
			dateCreated: 'N/A',
			lastModified: 'N/A',
		};
	}

	try {
		// Get REAL directory stats but with limits for performance
		const stats = fs.statSync(cwdPath);

		// Fast directory scanning with limits (real but optimized)
		let fileCount = 0;
		let folderCount = 0;
		let totalSize = 0;
		const maxItems = 100; // Limit for speed

		try {
			const items = fs.readdirSync(cwdPath);
			let scannedItems = 0;

			for (const item of items) {
				if (scannedItems >= maxItems) break;
				if (item.startsWith('.') || item === 'node_modules') continue; // Skip hidden and node_modules

				const itemPath = path.join(cwdPath, item);
				try {
					const itemStats = fs.statSync(itemPath);
					if (itemStats.isDirectory()) {
						folderCount++;
					} else {
						fileCount++;
						totalSize += itemStats.size;
					}
					scannedItems++;
				} catch (e) {
					// Skip items we can't read
				}
			}
		} catch (e) {
			// If we can't read directory, fall back to 'N/A'
		}

		return {
			size:
				totalSize > 0
					? `${formatBytes(totalSize)} (partial)`
					: 'Optimized mode',
			files: fileCount > 0 ? `${fileCount}+` : 'Optimized mode',
			folders: folderCount > 0 ? `${folderCount}+` : 'Optimized mode',
			dateCreated: stats.birthtime ? formatDate(stats.birthtime) : 'N/A',
			lastModified: stats.mtime ? formatDate(stats.mtime) : 'N/A',
		};
	} catch (error) {
		return {
			size: 'N/A',
			files: 'N/A',
			folders: 'N/A',
			dateCreated: 'N/A',
			lastModified: 'N/A',
		};
	}
}

function getMinimalProjectInfo(cwdPath) {
	if (!cwdPath || cwdPath === 'N/A' || !fs.existsSync(cwdPath)) {
		return null;
	}

	try {
		const packageJsonPath = path.join(cwdPath, 'package.json');
		if (!fs.existsSync(packageJsonPath)) {
			return null;
		}

		// Read package.json and do REAL but fast analysis
		const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
		const projectName = packageJson.name || path.basename(cwdPath);

		// REAL project type detection (fast)
		const typeInfo = detectProjectType(cwdPath, packageJson);

		// Get REAL file sizes and paths
		const envPath = path.join(cwdPath, '.env');
		const envFile = fs.existsSync(envPath)
			? `${formatBytes(fs.statSync(envPath).size)} - ${envPath}`
			: 'N/A';

		const packageStats = fs.statSync(packageJsonPath);
		const packageFile = `${formatBytes(
			packageStats.size
		)} - ${packageJsonPath}`;

		// Check real directories with sizes (but skip expensive calculations)
		const nodeModulesPath = path.join(cwdPath, 'node_modules');
		const nodeModulesDir = fs.existsSync(nodeModulesPath)
			? `Exists - ${nodeModulesPath}`
			: 'N/A'; // Skip expensive size calc but show real path

		// Detect build directory
		const buildDistPath = detectBuildPath(cwdPath);
		const buildDistDir =
			buildDistPath !== 'N/A' ? `Exists - ${buildDistPath}` : 'N/A';

		// Check other directories
		const uploadsPath = path.join(cwdPath, 'uploads');
		const uploadsDir = fs.existsSync(uploadsPath)
			? `Exists - ${uploadsPath}`
			: 'N/A';

		const publicPath = path.join(cwdPath, 'public');
		const publicDir = fs.existsSync(publicPath)
			? `Exists - ${publicPath}`
			: 'N/A';

		return {
			name: projectName,
			size: 'Optimized mode', // Skip only the expensive size calculation
			type: typeInfo.type, // REAL type detection
			categories: typeInfo.categories, // REAL categories
			packages: getCommonPackages(packageJson), // REAL packages but optimized
			envFile, // REAL file with size
			packageFile, // REAL file with size
			buildDistDir, // REAL path detection
			uploadsDir, // REAL path detection
			publicDir, // REAL path detection
			nodeModulesDir, // REAL path detection
		};
	} catch (error) {
		return null;
	}
}

function getMinimalGitInfo(cwdPath) {
	if (!cwdPath || cwdPath === 'N/A' || !fs.existsSync(cwdPath)) {
		return {
			repoTitle: 'N/A',
			repoUrl: 'N/A',
			cicd: 'N/A',
			branch: 'N/A',
			commit: 'N/A',
			commitMessage: 'N/A',
			author: 'N/A',
			date: 'N/A',
			totalCommits: 'N/A',
			totalBranches: 'N/A',
			branchesList: 'N/A',
		};
	}

	const gitDir = path.join(cwdPath, '.git');
	if (!fs.existsSync(gitDir)) {
		return {
			repoTitle: 'N/A',
			repoUrl: 'N/A',
			cicd: 'N/A',
			branch: 'N/A',
			commit: 'N/A',
			commitMessage: 'N/A',
			author: 'N/A',
			date: 'N/A',
			totalCommits: 'N/A',
			totalBranches: 'N/A',
			branchesList: 'N/A',
		};
	}

	// Get REAL git info but with timeouts for performance
	try {
		const oldCwd = process.cwd();
		process.chdir(cwdPath);

		try {
			// Get REAL repository info (fast operations)
			let repoTitle = path.basename(cwdPath);
			let repoUrl = 'N/A';
			try {
				repoUrl = execSync('git remote get-url origin 2>/dev/null', {
					encoding: 'utf8',
					timeout: 1000,
				}).trim();
				repoTitle = repoUrl.split('/').pop().replace('.git', '') || repoTitle;
			} catch (e) {}

			// Get REAL current branch (fast)
			let branch = 'N/A';
			try {
				branch = execSync('git rev-parse --abbrev-ref HEAD 2>/dev/null', {
					encoding: 'utf8',
					timeout: 1000,
				}).trim();
			} catch (e) {}

			// Get REAL commit info (fast operations only)
			let commit = 'N/A';
			let commitMessage = 'N/A';
			let author = 'N/A';
			let date = 'N/A';
			try {
				commit = execSync('git rev-parse --short HEAD 2>/dev/null', {
					encoding: 'utf8',
					timeout: 1000,
				}).trim();

				author = execSync('git log -1 --pretty=format:"%an" 2>/dev/null', {
					encoding: 'utf8',
					timeout: 1000,
				}).trim();

				const commitDate = execSync(
					'git log -1 --pretty=format:"%ar" 2>/dev/null',
					{
						encoding: 'utf8',
						timeout: 1000,
					}
				).trim();
				date = commitDate;

				const fullCommitMsg = execSync(
					'git log -1 --pretty=format:"%s" 2>/dev/null',
					{
						encoding: 'utf8',
						timeout: 1000,
					}
				).trim();
				commitMessage =
					fullCommitMsg.length > 50
						? fullCommitMsg.substring(0, 47) + '...'
						: fullCommitMsg;
			} catch (e) {}

			// Skip expensive operations (commit counting, branch listing) but indicate it's optimized
			const cicd = detectCICD(cwdPath);

			return {
				repoTitle,
				repoUrl,
				cicd,
				branch,
				commit,
				commitMessage,
				author,
				date,
				totalCommits: 'Optimized mode', // Skip expensive counting
				totalBranches: 'Optimized mode', // Skip expensive counting
				branchesList: 'Optimized mode', // Skip expensive branch listing
			};
		} finally {
			process.chdir(oldCwd);
		}
	} catch (error) {
		return {
			repoTitle: path.basename(cwdPath),
			repoUrl: 'N/A',
			cicd: 'N/A',
			branch: 'N/A',
			commit: 'N/A',
			commitMessage: 'N/A',
			author: 'N/A',
			date: 'N/A',
			totalCommits: 'N/A',
			totalBranches: 'N/A',
			branchesList: 'N/A',
		};
	}
}

// Function to get section-optimized PM2 data (ultra-fast, minimal processing)
function getSectionOptimizedPM2Data(section) {
	try {
		const rawData = execSync('pm2 jlist 2>/dev/null', {
			encoding: 'utf8',
			timeout: 5000,
		});
		const data = JSON.parse(rawData);

		if (!data || data.length === 0) {
			return [];
		}

		return data.map((process) => {
			const cwdPath = process.pm2_env.cwd || 'N/A';

			// Real PM2 data but skip only the most expensive operations
			const baseData = {
				id: process.pm_id !== undefined ? process.pm_id.toString() : '0',
				name: process.name || 'Unknown',
				namespace: process.pm2_env.namespace || 'default',
				version: process.pm2_env.version || 'N/A',
				mode: process.pm2_env.exec_mode || 'N/A',
				pid: process.pid === 0 ? '0' : (process.pid || '0').toString(),
				uptime: formatUptime(process.pm2_env.pm_uptime), // REAL uptime (fast calculation)
				restart: process.pm2_env.restart_time || 0,
				status: process.pm2_env.status || 'unknown',
				port: 'Optimized mode', // Skip only the expensive port detection
				cpu: `${process.monit.cpu || 0}%`,
				mem: `${Math.floor((process.monit.memory || 0) / 1024 / 1024)}mb`,
				user: process.pm2_env.username || 'N/A',
				watching: process.pm2_env.watch ? 'enabled' : 'disabled',
				cwd: cwdPath,
			};

			// Only process the requested section with minimal functions
			let dirInfo = null,
				gitInfo = null,
				projectInfo = null;

			if (section === 'directory') {
				dirInfo = getMinimalDirectoryInfo(cwdPath);
			} else if (section === 'git') {
				gitInfo = getMinimalGitInfo(cwdPath);
			} else if (section === 'project') {
				projectInfo = getMinimalProjectInfo(cwdPath);
			}

			return {
				...baseData,
				// Project info
				hasProject: projectInfo !== null,
				project_name: projectInfo?.name || 'N/A',
				project_size: projectInfo?.size || 'N/A',
				project_type: projectInfo?.type || 'N/A',
				project_categories: projectInfo?.categories || 'N/A',
				project_packages: projectInfo?.packages || 'N/A',
				env_file: projectInfo?.envFile || 'N/A',
				package_file: projectInfo?.packageFile || 'N/A',
				build_dist_dir: projectInfo?.buildDistDir || 'N/A',
				uploads_dir: projectInfo?.uploadsDir || 'N/A',
				public_dir: projectInfo?.publicDir || 'N/A',
				node_modules_dir: projectInfo?.nodeModulesDir || 'N/A',
				// Directory info
				dir_size: dirInfo?.size || 'N/A',
				files: dirInfo?.files || 'N/A',
				folders: dirInfo?.folders || 'N/A',
				date_created: dirInfo?.dateCreated || 'N/A',
				last_modified: dirInfo?.lastModified || 'N/A',
				// Git info
				git_repo_title: gitInfo?.repoTitle || 'N/A',
				git_repo_url: gitInfo?.repoUrl || 'N/A',
				git_cicd: gitInfo?.cicd || 'N/A',
				git_branch: gitInfo?.branch || 'N/A',
				git_commit: gitInfo?.commit || 'N/A',
				git_commit_msg: gitInfo?.commitMessage || 'N/A',
				git_author: gitInfo?.author || 'N/A',
				git_date: gitInfo?.date || 'N/A',
				git_total_commits: gitInfo?.totalCommits || 'N/A',
				git_total_branches: gitInfo?.totalBranches || 'N/A',
				git_branches_list: gitInfo?.branchesList || 'N/A',
			};
		});
	} catch (error) {
		return [];
	}
}

// Function to get PM2 data
function getPM2Data(fastMode = false) {
	try {
		const rawData = execSync('pm2 jlist 2>/dev/null', { encoding: 'utf8' });
		const data = JSON.parse(rawData);

		// Check if data is empty
		if (!data || data.length === 0) {
			return [];
		}

		return data.map((process) => {
			const cwdPath = process.pm2_env.cwd || 'N/A';

			// In fast mode, skip all expensive analysis
			let dirInfo, gitInfo, projectInfo;
			if (fastMode) {
				dirInfo = {
					size: 'Fast mode',
					files: 'Fast mode',
					folders: 'Fast mode',
					dateCreated: 'Fast mode',
					lastModified: 'Fast mode',
				};
				gitInfo = {
					repoTitle: 'Fast mode',
					repoUrl: 'Fast mode',
					cicd: 'Fast mode',
					branch: 'Fast mode',
					commit: 'Fast mode',
					commitMessage: 'Fast mode',
					author: 'Fast mode',
					date: 'Fast mode',
					totalCommits: 'Fast mode',
					totalBranches: 'Fast mode',
					branchesList: 'Fast mode',
				};
				projectInfo = null; // Skip project analysis entirely
			} else {
				dirInfo = getDirInfo(cwdPath, fastMode);
				gitInfo = getGitInfo(cwdPath, fastMode);
				projectInfo = analyzeProject(cwdPath, fastMode);
			}

			return {
				id: process.pm_id !== undefined ? process.pm_id.toString() : '0',
				name: process.name || 'Unknown',
				namespace: process.pm2_env.namespace || 'default',
				version: process.pm2_env.version || 'N/A',
				mode: process.pm2_env.exec_mode || 'N/A',
				pid: process.pid === 0 ? '0' : (process.pid || '0').toString(),
				uptime: formatUptime(process.pm2_env.pm_uptime),
				restart: process.pm2_env.restart_time || 0,
				status: process.pm2_env.status || 'unknown',
				port: getPortForPM2Process(process),
				cpu: `${process.monit.cpu || 0}%`,
				mem: `${Math.floor((process.monit.memory || 0) / 1024 / 1024)}mb`,
				user: process.pm2_env.username || 'N/A',
				watching: process.pm2_env.watch ? 'enabled' : 'disabled',
				cwd: cwdPath,
				// Project info (new)
				hasProject: projectInfo !== null,
				project_name: fastMode ? 'Fast mode' : projectInfo?.name || 'N/A',
				project_size: fastMode ? 'Fast mode' : projectInfo?.size || 'N/A',
				project_type: fastMode ? 'Fast mode' : projectInfo?.type || 'N/A',
				project_categories: fastMode
					? 'Fast mode'
					: projectInfo?.categories || 'N/A',
				project_packages: fastMode
					? 'Fast mode'
					: projectInfo?.packages || 'N/A',
				env_file: fastMode ? 'Fast mode' : projectInfo?.envFile || 'N/A',
				package_file: fastMode
					? 'Fast mode'
					: projectInfo?.packageFile || 'N/A',
				build_dist_dir: fastMode
					? 'Fast mode'
					: projectInfo?.buildDistDir || 'N/A',
				uploads_dir: fastMode ? 'Fast mode' : projectInfo?.uploadsDir || 'N/A',
				public_dir: fastMode ? 'Fast mode' : projectInfo?.publicDir || 'N/A',
				node_modules_dir: fastMode
					? 'Fast mode'
					: projectInfo?.nodeModulesDir || 'N/A',
				// Directory info (enhanced)
				dir_size: dirInfo.size,
				files: dirInfo.files,
				folders: dirInfo.folders,
				date_created: dirInfo.dateCreated,
				last_modified: dirInfo.lastModified,
				// Git info (enhanced)
				git_repo_title: gitInfo.repoTitle,
				git_repo_url: gitInfo.repoUrl,
				git_cicd: gitInfo.cicd,
				git_branch: gitInfo.branch,
				git_commit: gitInfo.commit,
				git_commit_msg: gitInfo.commitMessage,
				git_author: gitInfo.author,
				git_date: gitInfo.date,
				git_total_commits: gitInfo.totalCommits,
				git_total_branches: gitInfo.totalBranches,
				git_branches_list: gitInfo.branchesList,
			};
		});
	} catch (error) {
		console.error(
			`${colors.red}Error getting PM2 data: ${error.message}${colors.reset}`
		);
		console.error(
			`${colors.yellow}Hint: Make sure PM2 is installed and running. Try: ${colors.cyan}pm2 list${colors.reset}`
		);
		return [];
	}
}

// Function to get port for PM2 process (simplified version from pm2-status.js)
function getPortForPM2Process(process) {
	try {
		// Strategy 1: Check PM2 environment variables
		const envVars = process.pm2_env?.env || {};
		const envPort = envVars.PORT || envVars.port;

		if (envPort) {
			return envPort.toString();
		}

		// Strategy 2: Check actual listening ports for the PM2 PID
		const pid = process.pid;
		if (pid && pid !== 0) {
			const portFromPID = getPortFromPID(pid);
			if (portFromPID) {
				return portFromPID;
			}
		}

		// Strategy 3: Scan .env file in PM2 process CWD
		const pm2Cwd = process.pm2_env?.cwd;
		if (pm2Cwd) {
			const envFilePath = path.join(pm2Cwd, '.env');
			const envPort = scanEnvFileForPort(envFilePath);
			if (envPort) {
				return envPort;
			}
		}

		return 'N/A';
	} catch (error) {
		return 'N/A';
	}
}

// Function to get port from PID
function getPortFromPID(pid) {
	try {
		if (process.platform === 'win32') {
			const result = execSync(`netstat -ano 2>/dev/null | findstr ${pid}`, {
				encoding: 'utf8',
				timeout: 2000, // 2 second timeout
			});
			const lines = result.split('\n');
			for (const line of lines) {
				if (line.includes('LISTENING') || line.includes('ESTABLISHED')) {
					const match = line.match(/:(\d+)\s/);
					if (match) return match[1];
				}
			}
		} else {
			const result = execSync(`lsof -Pan -p ${pid} -i 2>/dev/null`, {
				encoding: 'utf8',
				timeout: 2000, // 2 second timeout
			});
			const lines = result.split('\n');
			for (const line of lines) {
				const match = line.match(/\*:(\d+) \(LISTEN\)/);
				if (match) return match[1];
			}
		}
		return null;
	} catch (error) {
		return null;
	}
}

// Function to scan .env file for port
function scanEnvFileForPort(envFilePath) {
	try {
		if (!fs.existsSync(envFilePath)) return null;

		const envContent = fs.readFileSync(envFilePath, 'utf8');
		const lines = envContent.split('\n');

		for (const line of lines) {
			const trimmed = line.trim();
			if (trimmed.startsWith('PORT=') || trimmed.startsWith('port=')) {
				const port = trimmed.split('=')[1]?.trim();
				if (port && /^\d+$/.test(port)) {
					return port;
				}
			}
		}
		return null;
	} catch (error) {
		return null;
	}
}

// Function to format uptime
function formatUptime(timestamp) {
	if (!timestamp) return 'N/A';

	const now = Date.now();
	const uptimeMs = now - timestamp;
	const uptimeSec = Math.floor(uptimeMs / 1000);

	const days = Math.floor(uptimeSec / 86400);
	const hours = Math.floor((uptimeSec % 86400) / 3600);
	const minutes = Math.floor((uptimeSec % 3600) / 60);
	const seconds = uptimeSec % 60;

	if (days > 0) return `${days}d`;
	if (hours > 0) return `${hours}h`;
	if (minutes > 0) return `${minutes}m`;
	return `${seconds}s`;
}

// Function to detect build directory
function detectBuildPath(dirPath) {
	if (!dirPath || dirPath === 'N/A' || !fs.existsSync(dirPath)) {
		return 'N/A';
	}

	const buildDirNames = ['dist', 'build', '.next', 'bin', 'public', 'out'];

	for (const buildDir of buildDirNames) {
		const buildPath = path.join(dirPath, buildDir);
		if (fs.existsSync(buildPath)) {
			const stats = fs.statSync(buildPath);
			if (stats.isDirectory()) {
				return buildPath;
			}
		}
	}

	return 'N/A';
}

// Function to get directory information
function getDirInfo(dirPath, fastMode = false) {
	if (!dirPath || dirPath === 'N/A' || !fs.existsSync(dirPath)) {
		return {
			size: 'N/A',
			files: 'N/A',
			folders: 'N/A',
			dateCreated: 'N/A',
			lastModified: 'N/A',
		};
	}

	try {
		if (fastMode) {
			// Fast mode - just get basic info without scanning
			const stats = fs.statSync(dirPath);
			const dateCreated = stats.birthtime ? formatDate(stats.birthtime) : 'N/A';
			const lastModified = stats.mtime ? formatDate(stats.mtime) : 'N/A';

			return {
				size: 'Fast mode',
				files: 'Fast mode',
				folders: 'Fast mode',
				dateCreated: dateCreated,
				lastModified: lastModified,
			};
		}

		let totalSize = 0;
		let fileCount = 0;
		let folderCount = 0;
		let scannedItems = 0;
		const maxItems = 500; // Limit for performance

		function scanDirectory(currentPath) {
			try {
				if (scannedItems > maxItems) return; // Performance limit

				const items = fs.readdirSync(currentPath);

				for (const item of items) {
					if (scannedItems > maxItems) break;

					// Skip hidden files and node_modules for performance
					if (item.startsWith('.') || item === 'node_modules') continue;

					const itemPath = path.join(currentPath, item);
					const stats = fs.statSync(itemPath);
					scannedItems++;

					if (stats.isDirectory()) {
						folderCount++;
						// Recursively scan subdirectories (with depth limit)
						if (
							currentPath.split(path.sep).length -
								dirPath.split(path.sep).length <
							2
						) {
							scanDirectory(itemPath);
						}
					} else {
						fileCount++;
						totalSize += stats.size;
					}
				}
			} catch (error) {
				// Skip directories we can't read
			}
		}

		scanDirectory(dirPath);

		// Get directory dates
		const stats = fs.statSync(dirPath);
		const dateCreated = stats.birthtime ? formatDate(stats.birthtime) : 'N/A';
		const lastModified = stats.mtime ? formatDate(stats.mtime) : 'N/A';

		return {
			size: formatBytes(totalSize),
			files: fileCount.toString(),
			folders: folderCount.toString(),
			dateCreated: dateCreated,
			lastModified: lastModified,
		};
	} catch (error) {
		return {
			size: 'N/A',
			files: 'N/A',
			folders: 'N/A',
			dateCreated: 'N/A',
			lastModified: 'N/A',
		};
	}
}

// Function to format bytes
function formatBytes(bytes) {
	if (bytes === 0) return '0 B';
	const k = 1024;
	const sizes = ['B', 'KB', 'MB', 'GB'];
	const i = Math.floor(Math.log(bytes) / Math.log(k));
	return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
}

// Function to format date
function formatDate(date) {
	try {
		const now = new Date();
		const diffMs = now - date;
		const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

		if (diffDays === 0) return 'Today';
		if (diffDays === 1) return 'Yesterday';
		if (diffDays < 7) return `${diffDays} days ago`;
		if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
		if (diffDays < 365) return `${Math.floor(diffDays / 30)} months ago`;
		return `${Math.floor(diffDays / 365)} years ago`;
	} catch (error) {
		return 'N/A';
	}
}

// Function to get Git information
function getGitInfo(dirPath, fastMode = false) {
	const defaultReturn = {
		repoTitle: 'N/A',
		repoUrl: 'N/A',
		cicd: 'N/A',
		branch: 'N/A',
		commit: 'N/A',
		commitMessage: 'N/A',
		author: 'N/A',
		date: 'N/A',
		totalCommits: 'N/A',
		totalBranches: 'N/A',
		branchesList: 'N/A',
	};

	if (!dirPath || dirPath === 'N/A' || !fs.existsSync(dirPath)) {
		return defaultReturn;
	}

	try {
		// Check if it's a git repository
		const gitDir = path.join(dirPath, '.git');
		if (!fs.existsSync(gitDir)) {
			return defaultReturn;
		}

		const oldCwd = process.cwd();
		process.chdir(dirPath);

		try {
			// Get repository title and URL
			let repoTitle = 'N/A';
			let repoUrl = 'N/A';
			try {
				const remoteUrl = execSync('git remote get-url origin 2>/dev/null', {
					encoding: 'utf8',
					timeout: 3000,
				}).trim();
				repoUrl = remoteUrl;
				repoTitle =
					remoteUrl.split('/').pop().replace('.git', '') ||
					path.basename(dirPath);
			} catch (e) {
				repoTitle = path.basename(dirPath);
			}

			// Get current branch
			let branch = 'N/A';
			try {
				branch = execSync('git rev-parse --abbrev-ref HEAD 2>/dev/null', {
					encoding: 'utf8',
					timeout: 2000,
				}).trim();
			} catch (e) {}

			if (fastMode) {
				// Fast mode - skip expensive operations
				return {
					repoTitle,
					repoUrl,
					cicd: 'Fast mode',
					branch,
					commit: 'Fast mode',
					commitMessage: 'Fast mode',
					author: 'Fast mode',
					date: 'Fast mode',
					totalCommits: 'Fast mode',
					totalBranches: 'Fast mode',
					branchesList: 'Fast mode',
				};
			}

			// Get latest commit info
			let commit = 'N/A';
			let commitMessage = 'N/A';
			let author = 'N/A';
			let date = 'N/A';
			try {
				commit = execSync('git rev-parse --short HEAD 2>/dev/null', {
					encoding: 'utf8',
					timeout: 2000,
				}).trim();
				author = execSync('git log -1 --pretty=format:"%an" 2>/dev/null', {
					encoding: 'utf8',
					timeout: 2000,
				}).trim();
				const commitDate = execSync(
					'git log -1 --pretty=format:"%ar" 2>/dev/null',
					{ encoding: 'utf8', timeout: 2000 }
				).trim();
				date = commitDate;

				// Get commit message (truncated to one line)
				const fullCommitMsg = execSync(
					'git log -1 --pretty=format:"%s" 2>/dev/null',
					{ encoding: 'utf8', timeout: 2000 }
				).trim();
				commitMessage =
					fullCommitMsg.length > 50
						? fullCommitMsg.substring(0, 47) + '...'
						: fullCommitMsg;
			} catch (e) {}

			// Get total commits count
			let totalCommits = 'N/A';
			try {
				const commitCount = execSync('git rev-list --count HEAD 2>/dev/null', {
					encoding: 'utf8',
					timeout: 3000,
				}).trim();
				totalCommits = commitCount;
			} catch (e) {}

			// Get total branches count and list
			let totalBranches = 'N/A';
			let branchesList = 'N/A';
			try {
				const branchesOutput = execSync(
					'git branch -r --format="%(refname:short)" 2>/dev/null',
					{ encoding: 'utf8', timeout: 3000 }
				).trim();
				const branches = branchesOutput
					.split('\n')
					.map((b) => b.trim().replace('origin/', ''))
					.filter((b) => b && b !== 'HEAD')
					.slice(0, 5); // Limit to 5 branches

				totalBranches = branches.length.toString();
				if (branches.length > 0) {
					branchesList = branches.join(', ');
					// Truncate if too long
					if (branchesList.length > 50) {
						branchesList = branchesList.substring(0, 47) + '...';
					}
				}
			} catch (e) {
				// Fallback to local branches
				try {
					const localBranches = execSync(
						'git branch --format="%(refname:short)" 2>/dev/null',
						{ encoding: 'utf8', timeout: 2000 }
					).trim();
					const branches = localBranches
						.split('\n')
						.map((b) => b.trim())
						.filter((b) => b)
						.slice(0, 5);

					totalBranches = branches.length.toString();
					if (branches.length > 0) {
						branchesList = branches.join(', ');
						if (branchesList.length > 50) {
							branchesList = branchesList.substring(0, 47) + '...';
						}
					}
				} catch (e2) {}
			}

			// Detect CI/CD workflows (skip in fast mode as it's already handled above)
			const cicd = detectCICD(dirPath);

			return {
				repoTitle,
				repoUrl,
				cicd,
				branch,
				commit,
				commitMessage,
				author,
				date,
				totalCommits,
				totalBranches,
				branchesList,
			};
		} finally {
			process.chdir(oldCwd);
		}
	} catch (error) {
		return defaultReturn;
	}
}

// Function to find PM2 processes by different criteria
function findProcesses(
	searchTerm,
	fastMode = false,
	useMinimal = false,
	useUltraMinimal = false,
	sectionOptimized = null
) {
	let allData;
	if (useUltraMinimal) {
		allData = getUltraMinimalPM2Data();
	} else if (sectionOptimized) {
		allData = getSectionOptimizedPM2Data(sectionOptimized);
	} else if (useMinimal) {
		allData = getMinimalPM2Data();
	} else {
		allData = getPM2Data(fastMode);
	}

	if (!searchTerm) {
		return allData;
	}

	// Check if it's a number (PM2 ID)
	if (/^\d+$/.test(searchTerm)) {
		const id = searchTerm; // Keep as string since proc.id is stored as string
		return allData.filter((proc) => proc.id === id);
	}

	// Check if it's a namespace filter
	if (searchTerm.startsWith('--namespace')) {
		const namespace = searchTerm.split(' ')[1] || 'default';
		return allData.filter((proc) => proc.namespace === namespace);
	}

	// Check if it's a path search
	if (searchTerm.includes('/') || searchTerm.includes('\\')) {
		const searchPath = searchTerm.replace(/\\/g, '/').toLowerCase();

		// Score and filter processes by path similarity
		const pathMatches = allData.map((proc) => {
			if (proc.cwd === 'N/A') return { proc, score: 0 };

			const procPath = proc.cwd.replace(/\\/g, '/').toLowerCase();
			let score = 0;

			// Exact match gets highest score
			if (procPath === searchPath) {
				score = 1000;
			}
			// Exact match with trailing slash differences
			else if (procPath.replace(/\/$/, '') === searchPath.replace(/\/$/, '')) {
				score = 999;
			}
			// Process path starts with search path (more specific process path)
			else if (
				procPath.startsWith(searchPath + '/') ||
				procPath.startsWith(searchPath)
			) {
				score = 800 + searchPath.length; // Longer search paths get higher score
			}
			// Search path starts with process path (search is more specific)
			else if (
				searchPath.startsWith(procPath + '/') ||
				searchPath.startsWith(procPath)
			) {
				score = 700 + procPath.length; // Longer process paths get higher score
			}
			// Same directory name but different parent path (lower priority)
			else if (path.basename(procPath) === path.basename(searchPath)) {
				score = 100;
			}

			return { proc, score };
		});

		// Filter out non-matches (score = 0) and sort by score
		const validMatches = pathMatches
			.filter((match) => match.score > 0)
			.sort((a, b) => b.score - a.score);

		// If we have high-confidence matches (score >= 700), only return those
		// This prevents loose matches when we have good ones
		const highConfidenceMatches = validMatches.filter(
			(match) => match.score >= 700
		);
		if (highConfidenceMatches.length > 0) {
			return highConfidenceMatches.map((match) => match.proc);
		}

		// Otherwise return all valid matches
		return validMatches.map((match) => match.proc);
	}

	// Otherwise treat as name search
	return allData.filter((proc) =>
		proc.name.toLowerCase().includes(searchTerm.toLowerCase())
	);
}

// Function to get visible text length (without ANSI codes)
function getVisibleTextLength(text) {
	// Remove ANSI escape codes
	return text.replace(/\x1b\[[0-9;]*m/g, '').length;
}

// Function to truncate text
function truncateText(text, maxWidth) {
	const visibleLength = getVisibleTextLength(text);
	if (visibleLength <= maxWidth) {
		return text;
	}

	// For text with ANSI codes, we need to be more careful
	if (text.includes('\x1b[')) {
		// Simple truncation for colored text - could be improved
		return text.substring(0, maxWidth) + '…';
	}

	return text.substring(0, maxWidth - 1) + '…';
}

// Function to wrap text for multiline display in table
function wrapText(text, maxWidth) {
	if (!text || text === 'N/A') {
		return [text];
	}

	const visibleLength = getVisibleTextLength(text);
	if (visibleLength <= maxWidth) {
		return [text];
	}

	// Split long text into multiple lines
	const words = text.split(' ');
	const lines = [];
	let currentLine = '';

	for (const word of words) {
		const testLine = currentLine ? `${currentLine} ${word}` : word;
		if (getVisibleTextLength(testLine) <= maxWidth) {
			currentLine = testLine;
		} else {
			if (currentLine) {
				lines.push(currentLine);
				currentLine = word;
			} else {
				// Word is too long, truncate it
				lines.push(truncateText(word, maxWidth));
			}
		}
	}

	if (currentLine) {
		lines.push(currentLine);
	}

	return lines;
}

// Function to calculate optimal column widths for vertical table
function calculateVerticalTableWidths(data) {
	let maxLabelWidth = 0;
	let maxValueWidth = 0;

	// Get all possible labels and values
	Object.values(propertyGroups).forEach((group) => {
		group.forEach((prop) => {
			maxLabelWidth = Math.max(maxLabelWidth, prop.label.length);
		});
	});

	// Find max value width from all data
	data.forEach((row) => {
		Object.values(propertyGroups).forEach((group) => {
			group.forEach((prop) => {
				const value = String(row[prop.key] || 'N/A');
				// Handle potential long paths by limiting to reasonable width
				const visibleLength = Math.min(getVisibleTextLength(value), 60);
				maxValueWidth = Math.max(maxValueWidth, visibleLength);
			});
		});
	});

	return {
		label: Math.max(maxLabelWidth + 2, 12), // minimum 12 chars for labels
		value: Math.max(maxValueWidth + 2, 20), // minimum 20 chars for values
	};
}

// Function to get cell color
function getCellColor(columnName, value) {
	switch (columnName) {
		case 'status':
			if (value === 'online') return colors.green;
			if (value === 'stopped') return colors.red;
			if (value === 'stopping') return colors.yellow;
			if (value === 'launching') return colors.blue;
			return colors.gray;
		case 'id':
			return colors.brightBlue;
		case 'port':
			return value === 'N/A' ? colors.gray : colors.cyan;
		case 'namespace':
			return colors.magenta;
		case 'git_branch':
			return colors.green;
		case 'git_commit':
			return colors.yellow;
		case 'git_repo_title':
			return colors.brightCyan;
		case 'git_repo_url':
			return colors.blue;
		case 'git_commit_msg':
			return colors.yellow;
		case 'git_total_commits':
		case 'git_total_branches':
			return colors.brightGreen;
		case 'git_branches_list':
			return colors.cyan;
		case 'date_created':
		case 'last_modified':
			return colors.dim;
		case 'cwd':
			return colors.brightCyan;
		// Project section colors
		case 'project_name':
			return colors.brightCyan;
		case 'project_type':
			return colors.brightMagenta;
		case 'project_categories':
			return colors.brightYellow;
		case 'project_packages':
			return colors.green;
		case 'project_size':
			return colors.cyan;
		case 'env_file':
		case 'package_file':
		case 'build_dist_dir':
		case 'uploads_dir':
		case 'public_dir':
		case 'node_modules_dir':
			return value === 'N/A' ? colors.gray : colors.blue;
		case 'git_cicd':
			return value === 'N/A' ? colors.gray : colors.brightGreen;
		default:
			return colors.white;
	}
}

// Function to create vertical tables for each process
function createTable(data) {
	if (data.length === 0) {
		return `${colors.yellow}No PM2 processes found.${colors.reset}\n`;
	}

	const columnWidths = calculateVerticalTableWidths(data);
	let output = '';

	data.forEach((process, processIndex) => {
		if (processIndex > 0) {
			output += '\n'; // Add spacing between processes
		}

		// Process header with background color
		const processTitle = process.name;
		output += `${colors.bgGreen}${colors.black}${colors.bold} ${processTitle} ${colors.reset}\n`;

		// Create individual table for this process
		output += createVerticalTable(process, columnWidths);
	});

	return output;
}

// Function to create a vertical table for a single process
function createVerticalTable(process, columnWidths) {
	let tableString = '';
	const totalWidth = columnWidths.label + columnWidths.value + 1; // +1 for separator

	// Filter sections based on process data
	const sectionsToShow = Object.entries(propertyGroups).filter(
		([sectionName, properties]) => {
			// Only show project section if the process has project info
			if (sectionName === 'project') {
				return process.hasProject;
			}
			return true;
		}
	);

	// Create each section
	sectionsToShow.forEach(([sectionName, properties], sectionIndex) => {
		if (sectionIndex > 0) {
			// Section separator
			tableString += `${colors.gray}├`;
			tableString += '─'.repeat(columnWidths.label);
			tableString += '┼';
			tableString += '─'.repeat(columnWidths.value);
			tableString += `┤${colors.reset}\n`;
		} else {
			// Top border for first section
			tableString += `${colors.gray}┌`;
			tableString += '─'.repeat(columnWidths.label);
			tableString += '┬';
			tableString += '─'.repeat(columnWidths.value);
			tableString += `┐${colors.reset}\n`;
		}

		// Section header
		let sectionTitle =
			sectionName.charAt(0).toUpperCase() + sectionName.slice(1);
		if (sectionName === 'pm2') sectionTitle = 'PM2'; // Fix casing for PM2

		tableString += `${colors.gray}│${colors.reset}`;
		tableString += ` ${colors.brightYellow}${colors.bold}${sectionTitle}${colors.reset}`;
		tableString += ' '.repeat(columnWidths.label - sectionTitle.length - 1);
		tableString += `${colors.gray}│${colors.reset}`;
		tableString += ' '.repeat(columnWidths.value);
		tableString += `${colors.gray}│${colors.reset}\n`;

		// Section separator
		tableString += `${colors.gray}├`;
		tableString += '─'.repeat(columnWidths.label);
		tableString += '┼';
		tableString += '─'.repeat(columnWidths.value);
		tableString += `┤${colors.reset}\n`;

		// Property rows
		properties.forEach((prop) => {
			const value = String(process[prop.key] || 'N/A');
			const valueColor = getCellColor(prop.key, value);

			// Check if this field should be wrapped (packages field)
			const shouldWrap =
				prop.key === 'project_packages' && value !== 'N/A' && value.length > 50;

			if (shouldWrap) {
				// Handle multiline packages field
				const maxValueWidth = columnWidths.value - 2;
				const wrappedLines = wrapText(value, maxValueWidth);

				wrappedLines.forEach((line, lineIndex) => {
					tableString += `${colors.gray}│${colors.reset}`;

					if (lineIndex === 0) {
						// First line shows the label
						tableString += ` ${colors.brightCyan}${prop.label}${colors.reset}`;
						const labelPadding = columnWidths.label - prop.label.length - 1;
						tableString += ' '.repeat(labelPadding);
					} else {
						// Subsequent lines have empty label space
						tableString += ' '.repeat(columnWidths.label);
					}

					tableString += `${colors.gray}│${colors.reset}`;

					// Value content
					tableString += ` ${valueColor}${line}${colors.reset}`;
					const valuePadding =
						columnWidths.value - getVisibleTextLength(line) - 1;
					tableString += ' '.repeat(valuePadding);

					tableString += `${colors.gray}│${colors.reset}\n`;
				});
			} else {
				// Normal single-line handling
				tableString += `${colors.gray}│${colors.reset}`;

				// Property label (left-aligned in its column)
				tableString += ` ${colors.brightCyan}${prop.label}${colors.reset}`;
				const labelPadding = columnWidths.label - prop.label.length - 1;
				tableString += ' '.repeat(labelPadding);

				tableString += `${colors.gray}│${colors.reset}`;

				// Property value (left-aligned in its column)
				const maxValueWidth = columnWidths.value - 2;
				const truncatedValue = truncateText(value, maxValueWidth);
				tableString += ` ${valueColor}${truncatedValue}${colors.reset}`;
				const valuePadding =
					columnWidths.value - getVisibleTextLength(truncatedValue) - 1;
				tableString += ' '.repeat(valuePadding);

				tableString += `${colors.gray}│${colors.reset}\n`;
			}
		});
	});

	// Bottom border
	tableString += `${colors.gray}└`;
	tableString += '─'.repeat(columnWidths.label);
	tableString += '┴';
	tableString += '─'.repeat(columnWidths.value);
	tableString += `┘${colors.reset}\n`;

	return tableString;
}

// Function to show help
function showHelp() {
	console.log(`
${colors.brightCyan}PM2 Which - Detailed PM2 Process Information${colors.reset}

${colors.yellow}Usage:${colors.reset}
  pm2-which.js [search_term] [options]

${colors.yellow}Search Options:${colors.reset}
  ${colors.cyan}<id>${colors.reset}                   Direct PM2 ID (e.g., 0, 1, 2)
  ${colors.cyan}<path>${colors.reset}                 Path search with fuzzy matching 
                         (e.g., /var/www/projectA, /var/www/dev/projectA)
  ${colors.cyan}<name>${colors.reset}                 PM2 process name search
  ${colors.cyan}--namespace <ns>${colors.reset}       Filter by namespace (e.g., --namespace dev)

${colors.yellow}Output Options:${colors.reset}
  ${colors.cyan}--json${colors.reset}                 Output data in JSON format instead of table
  ${colors.cyan}--extract <path>${colors.reset}       Extract specific data using dot notation (requires --json)
  ${colors.cyan}--fast${colors.reset}                 Skip expensive operations for faster execution

${colors.yellow}Examples:${colors.reset}
  ${colors.dim}pm2-which.js 0${colors.reset}                              Show full details for PM2 process ID 0
  ${colors.dim}pm2-which.js 0 --json${colors.reset}                      Output full detailed JSON (no fast mode)
  ${colors.dim}pm2-which.js 0 --json --fast${colors.reset}               Output JSON with fast mode optimizations
  ${colors.dim}pm2-which.js 0 --json --extract "pm2"${colors.reset}      Extract PM2 section (< 1.5s)
  ${colors.dim}pm2-which.js 0 --json --extract "directory"${colors.reset} Extract directory section (< 1.5s)
  ${colors.dim}pm2-which.js 0 --json --extract "project"${colors.reset}  Extract project section (< 1.5s)
  ${colors.dim}pm2-which.js 0 --json --extract "git"${colors.reset}      Extract git section (< 1.5s)
  ${colors.dim}pm2-which.js 0 --json --extract "directory.path"${colors.reset} Extract directory path (< 1s)
  ${colors.dim}pm2-which.js 0 --json --extract "project.name"${colors.reset} Extract project name (< 1s)
  ${colors.dim}pm2-which.js 0 --json --extract "project.files[0].name"${colors.reset} Deep field access (< 1s)
  ${colors.dim}pm2-which.js 0 --json --extract "pm2.id"${colors.reset}   Extract PM2 ID (< 500ms)
  ${colors.dim}pm2-which.js 0 --json --extract "pm2.name"${colors.reset} Extract PM2 name (< 500ms)
  ${colors.dim}pm2-which.js /var/www/projectA${colors.reset}             Find processes in projectA directory
  ${colors.dim}pm2-which.js myapp${colors.reset}                        Find processes named 'myapp'
  ${colors.dim}pm2-which.js --namespace dev${colors.reset}              Show all processes in 'dev' namespace

${colors.yellow}Performance Modes:${colors.reset}
  ${colors.green}Full Detail${colors.reset}        Normal execution with complete data analysis (3-6s)
  ${colors.cyan}Section Optimized${colors.reset}  Ultra-fast section processing (< 1s for fields, < 1.5s for sections)
  ${colors.brightCyan}Ultra-Fast${colors.reset}        Sub-second execution for PM2 field extractions (< 500ms)
  ${colors.yellow}Fast Mode${colors.reset}         Explicitly enabled with --fast flag (2-3s)

${colors.yellow}Output Format:${colors.reset}
  Each PM2 process is displayed in its own vertical table with:
  
  ${colors.brightYellow}PM2 Section:${colors.reset}       ID, name, status, port, namespace, PID, uptime, CPU, memory
  ${colors.brightYellow}Project Section:${colors.reset}   Smart project analysis, type detection, dependencies, files
  ${colors.brightYellow}Directory Section:${colors.reset} Path, build directory, size, files/folders count, dates  
  ${colors.brightYellow}Git Section:${colors.reset}       Repository info, branch details, commit info, statistics
  
  ${colors.dim}Note: Project section only appears for recognized projects (package.json, etc.)${colors.reset}
`);
}

// Function to extract value from object using dot notation
function extractFromObject(obj, path) {
	if (!path) return obj;

	try {
		const keys = path.split('.');
		let current = obj;

		for (const key of keys) {
			// Handle array access like files[0]
			if (key.includes('[') && key.includes(']')) {
				const arrayMatch = key.match(/^(.+)\[(\d+)\]$/);
				if (arrayMatch) {
					const [, arrayKey, index] = arrayMatch;
					current = current[arrayKey];
					if (Array.isArray(current)) {
						current = current[parseInt(index)];
					} else {
						return undefined;
					}
				} else {
					current = current[key];
				}
			} else {
				current = current[key];
			}

			if (current === undefined || current === null) {
				return undefined;
			}
		}

		return current;
	} catch (error) {
		return undefined;
	}
}

// Function to convert process data to structured JSON
function convertToJSON(processData) {
	return processData.map((process) => ({
		pm2: {
			id: process.id,
			name: process.name,
			status: process.status,
			port: process.port,
			namespace: process.namespace,
			pid: process.pid,
			uptime: process.uptime,
			cpu: process.cpu,
			memory: process.mem,
			user: process.user,
			watching: process.watching,
			restart_count: process.restart,
			mode: process.mode,
			version: process.version,
		},
		project: process.hasProject
			? {
					name: process.project_name,
					size: process.project_size,
					type: process.project_type,
					categories: process.project_categories
						.split(', ')
						.filter((c) => c !== 'N/A'),
					packages:
						process.project_packages === 'N/A'
							? []
							: process.project_packages.split(', ').map((pkg) => {
									const [name, version] = pkg.split('@');
									return { name, version: version || 'latest' };
							  }),
					files: [
						process.env_file !== 'N/A'
							? {
									name: '.env',
									size: process.env_file.split(' - ')[0],
									path: process.env_file.split(' - ')[1],
							  }
							: null,
						process.package_file !== 'N/A'
							? {
									name: 'package.json',
									size: process.package_file.split(' - ')[0],
									path: process.package_file.split(' - ')[1],
							  }
							: null,
					].filter(Boolean),
					directories: {
						build_dist:
							process.build_dist_dir !== 'N/A'
								? {
										size: process.build_dist_dir.split(' - ')[0],
										path: process.build_dist_dir.split(' - ')[1],
								  }
								: null,
						uploads:
							process.uploads_dir !== 'N/A'
								? {
										size: process.uploads_dir.split(' - ')[0],
										path: process.uploads_dir.split(' - ')[1],
								  }
								: null,
						public:
							process.public_dir !== 'N/A'
								? {
										size: process.public_dir.split(' - ')[0],
										path: process.public_dir.split(' - ')[1],
								  }
								: null,
						node_modules:
							process.node_modules_dir !== 'N/A'
								? {
										size: process.node_modules_dir.split(' - ')[0],
										path: process.node_modules_dir.split(' - ')[1],
								  }
								: null,
					},
			  }
			: null,
		directory: {
			path: process.cwd,
			size: process.dir_size,
			files: parseInt(process.files) || 0,
			folders: parseInt(process.folders) || 0,
			date_created: process.date_created,
			last_modified: process.last_modified,
		},
		git: {
			repository: {
				title: process.git_repo_title,
				url: process.git_repo_url,
				cicd: process.git_cicd,
			},
			branch: {
				current: process.git_branch,
				list:
					process.git_branches_list === 'N/A'
						? []
						: process.git_branches_list.split(', '),
				total: parseInt(process.git_total_branches) || 0,
			},
			commit: {
				hash: process.git_commit,
				message: process.git_commit_msg,
				author: process.git_author,
				date: process.git_date,
				total: parseInt(process.git_total_commits) || 0,
			},
		},
	}));
}

// Main function
function main() {
	const args = process.argv.slice(2);

	// Show help if requested
	if (args.includes('--help') || args.includes('-h')) {
		showHelp();
		return;
	}

	// Parse arguments
	let searchTerm = '';
	let outputJSON = false;
	let extractPath = '';
	let fastMode = false;

	// Parse arguments in any order
	for (let i = 0; i < args.length; i++) {
		const arg = args[i];

		if (arg === '--json') {
			outputJSON = true;
		} else if (arg === '--fast') {
			fastMode = true;
		} else if (arg === '--extract' && i + 1 < args.length) {
			extractPath = args[i + 1];
			i++; // Skip next argument as it's the extract path
		} else if (arg === '--namespace' && i + 1 < args.length) {
			searchTerm = `--namespace ${args[i + 1]}`;
			i++; // Skip next argument
		} else if (!arg.startsWith('--') && !searchTerm) {
			// First non-flag argument is the search term
			searchTerm = arg;
		}
	}

	// Fast mode is ONLY enabled when explicitly requested with --fast flag
	// No automatic fast mode for JSON output

	// Use ultra-minimal mode for specific PM2 field extractions
	const useUltraMinimal =
		outputJSON &&
		extractPath &&
		(extractPath === 'pm2.name' ||
			extractPath === 'pm2.id' ||
			extractPath === 'pm2.status' ||
			extractPath === 'pm2.namespace' ||
			extractPath === 'pm2.pid');

	// Detect which section is being extracted (including deeper paths)
	let targetSection = null;
	if (outputJSON && extractPath && !useUltraMinimal) {
		if (extractPath.startsWith('pm2')) {
			targetSection = 'pm2';
		} else if (extractPath.startsWith('directory')) {
			targetSection = 'directory';
		} else if (extractPath.startsWith('project')) {
			targetSection = 'project';
		} else if (extractPath.startsWith('git')) {
			targetSection = 'git';
		}
	}

	// Use section-optimized mode for ANY section-related extraction
	const useSectionOptimized = targetSection !== null;

	// No minimal mode - always get real data unless explicitly using --fast

	// Debug output (removed for production)
	// if (outputJSON && extractPath) {
	//     if (useUltraMinimal) {
	//         console.error(`[DEBUG] Using ULTRA-MINIMAL mode for: ${extractPath}`);
	//     } else if (useMinimal) {
	//         console.error(`[DEBUG] Using minimal mode for: ${extractPath}`);
	//     }
	// }

	// Show loading animation for specific searches (but not for JSON output)
	let stopLoading = null;
	if (searchTerm && !outputJSON) {
		stopLoading = showLoadingAnimation();
	}

	// Find and display processes
	try {
		// First check if we can get any PM2 data at all
		let allData;
		if (useUltraMinimal) {
			allData = getUltraMinimalPM2Data();
		} else if (useSectionOptimized) {
			// Use the detected target section
			allData = getSectionOptimizedPM2Data(targetSection);
		} else {
			allData = getPM2Data(fastMode);
		}

		// Stop loading animation
		if (stopLoading) {
			stopLoading();
		}

		if (allData.length === 0) {
			if (outputJSON) {
				console.log(JSON.stringify([], null, 2));
				return;
			}
			console.log(`\n${colors.yellow}No PM2 processes found.${colors.reset}`);
			console.log(`${colors.dim}This could mean:${colors.reset}`);
			console.log(`${colors.dim}• PM2 daemon is not running${colors.reset}`);
			console.log(
				`${colors.dim}• No applications are managed by PM2${colors.reset}`
			);
			console.log(`${colors.dim}• PM2 is not installed${colors.reset}\n`);
			console.log(
				`${colors.cyan}Try running: ${colors.white}pm2 list${colors.reset} to check PM2 status`
			);
			return;
		}

		const processes = findProcesses(
			searchTerm,
			fastMode,
			false, // useMinimal (disabled)
			useUltraMinimal,
			useSectionOptimized ? targetSection : null
		);

		// If searching by ID and no results, show available IDs
		if (searchTerm && /^\d+$/.test(searchTerm) && processes.length === 0) {
			if (outputJSON) {
				console.log(JSON.stringify([], null, 2));
				return;
			}
			const availableIds = allData.map((p) => p.id).join(', ');
			console.log(
				`\n${colors.yellow}No process found with ID: ${searchTerm}${colors.reset}`
			);
			console.log(
				`${colors.dim}Available PM2 IDs: ${availableIds}${colors.reset}\n`
			);
			return;
		}

		// Handle JSON output
		if (outputJSON) {
			const jsonData = convertToJSON(processes);

			if (extractPath) {
				// Extract specific data from JSON
				if (processes.length === 1) {
					// Single process - extract from first (and only) object
					const extracted = extractFromObject(jsonData[0], extractPath);

					if (extracted === undefined) {
						console.error(`Error: Path "${extractPath}" not found`);
						process.exit(1);
					}

					// If it's a primitive value, output just the value
					if (
						typeof extracted === 'string' ||
						typeof extracted === 'number' ||
						typeof extracted === 'boolean'
					) {
						console.log(extracted);
					} else {
						// If it's an object/array, output as JSON
						console.log(JSON.stringify(extracted, null, 2));
					}
				} else {
					// Multiple processes - extract from each
					const extracted = jsonData.map((proc) =>
						extractFromObject(proc, extractPath)
					);
					console.log(JSON.stringify(extracted, null, 2));
				}
			} else {
				// Output full JSON
				console.log(JSON.stringify(jsonData, null, 2));
			}
			return;
		}

		// Show results without search details for cleaner output
		if (!searchTerm) {
			console.log(
				`\n${colors.dim}Showing all PM2 processes (${processes.length} total)${colors.reset}\n`
			);
		} else {
			console.log(''); // Just add spacing
		}

		const table = createTable(processes);
		console.log(table);

		if (processes.length > 0) {
			console.log(
				`${colors.dim}Use --help for usage information${colors.reset}`
			);
		}
	} catch (error) {
		// Stop loading animation on error
		if (stopLoading) {
			stopLoading();
		}
		console.error(`\n${colors.red}Error: ${error.message}${colors.reset}`);
		process.exit(1);
	}
}

// Run the script
if (require.main === module) {
	main();
}

module.exports = {
	findProcesses,
	getPM2Data,
	getDirInfo,
	getGitInfo,
};
