#!/usr/bin/env node

const { execSync, spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

// Colors (reusing from pm2-status.js)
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
	gray: '\x1b[90m',
	brightBlue: '\x1b[94m',
	brightCyan: '\x1b[96m',
	brightGreen: '\x1b[92m',
	brightRed: '\x1b[91m',
	brightYellow: '\x1b[93m',
	brightMagenta: '\x1b[95m',
	orange: '\x1b[38;5;208m',
	bgWhite: '\x1b[47m',
	bgBlack: '\x1b[40m',
	bgRed: '\x1b[41m',
	bgGreen: '\x1b[42m',
	bgYellow: '\x1b[43m',
	bgBlue: '\x1b[44m',
	bgMagenta: '\x1b[45m',
	bgCyan: '\x1b[46m',
};

// Global state
let selectedConfig = null;
let ecosystemData = null;
let pm2Data = null;
let comparisonResults = null;

// Parse command line arguments
const args = process.argv.slice(2);

// Check for help arguments
if (args.includes('--help') || args.includes('-h')) {
	showUsage();
	process.exit(0);
}

// Check for sync flag
const autoSync = args.includes('--sync');

// Filter out help and sync arguments to get config path
const configArgs = args.filter(
	(arg) =>
		!arg.startsWith('--help') && !arg.startsWith('-h') && arg !== '--sync'
);
const providedConfigPath = configArgs[0]; // First non-flag argument should be ecosystem config path

// Note: --sync can be used with or without a config file
// If no config file provided, it will go through config selection then auto-sync

// Available shell modes configuration
const availableShells = {
	'pm2-status': {
		name: 'PM2 Status',
		description: 'Advanced PM2 process management with file operations',
		script: 'pm2-status.js',
		args: ['--interactive'], // Force interactive mode
		current: false,
	},
	'pm2-reload': {
		name: 'PM2 Reload',
		description: 'Ecosystem configuration management and sync',
		script: 'pm2-reload.js',
		args: [], // No special args needed
		current: true,
	},
};

// Function to get available shells (excluding current one)
function getAvailableShells() {
	return Object.entries(availableShells)
		.filter(([key, shell]) => !shell.current)
		.map(([key, shell]) => ({ key, ...shell }));
}

// Function to show shell selection menu
function showShellMenu() {
	const shells = getAvailableShells();

	if (shells.length === 0) {
		console.log(
			`${colors.yellow}No other shell modes available.${colors.reset}`
		);
		return;
	}

	console.log(
		`${colors.bold}${colors.brightCyan}🔄 Available Shell Modes:${colors.reset}`
	);
	console.log('');

	shells.forEach((shell, index) => {
		console.log(
			`  ${colors.brightCyan}${index + 1}.${colors.reset} ${colors.bold}${
				shell.name
			}${colors.reset}`
		);
		console.log(`     ${colors.dim}${shell.description}${colors.reset}`);
		if (shell.args && shell.args.length > 0) {
			console.log(
				`     ${colors.gray}Args: ${shell.args.join(' ')}${colors.reset}`
			);
		}
		console.log('');
	});

	return shells;
}

// Function to switch to a specific shell
function switchToShell(shellKey, rl) {
	const shell = availableShells[shellKey];
	if (!shell) {
		console.log(`${colors.red}Shell not found: ${shellKey}${colors.reset}`);
		return;
	}

	console.log(
		`${colors.dim}Switching to ${shell.name} interactive mode...${colors.reset}`
	);
	try {
		const shellPath = path.join(__dirname, shell.script);
		if (fs.existsSync(shellPath)) {
			rl.close();

			// Prepare command arguments: [script, ...shell.args]
			const shellArgs = [shellPath, ...(shell.args || [])];
			const shellProcess = spawn('node', shellArgs, {
				stdio: 'inherit',
				cwd: process.cwd(),
			});

			shellProcess.on('close', () => {
				// Exit this process when target shell closes
				process.exit(0);
			});

			return true; // Don't continue with current process
		} else {
			console.log(
				`${colors.red}${shell.script} not found in script directory${colors.reset}`
			);
			return false;
		}
	} catch (error) {
		console.log(
			`${colors.red}Error switching to ${shell.name}: ${error.message}${colors.reset}`
		);
		return false;
	}
}

// Function to show usage information
function showUsage() {
	console.log(
		`${colors.bold}${colors.brightCyan}🚀 PM2 Reload Helper${colors.reset}`
	);
	console.log('');
	console.log(`${colors.bold}Usage:${colors.reset}`);
	console.log(
		`  ${colors.brightCyan}pm2-reload${colors.reset}                   - Interactive mode with config selection`
	);
	console.log(
		`  ${colors.brightCyan}pm2-reload${colors.reset} ${colors.yellow}<config-file>${colors.reset}     - Use specific ecosystem config file`
	);
	console.log(
		`  ${colors.brightCyan}pm2-reload${colors.reset} ${colors.gray}--sync${colors.reset}            - Interactive config selection + auto-sync`
	);
	console.log(
		`  ${colors.brightCyan}pm2-reload${colors.reset} ${colors.yellow}<config-file>${colors.reset} ${colors.gray}--sync${colors.reset} - Use config file and auto-sync new apps`
	);
	console.log(
		`  ${colors.brightCyan}pm2-reload${colors.reset} ${colors.gray}--sync${colors.reset} ${colors.yellow}<config-file>${colors.reset} - Use config file and auto-sync new apps`
	);
	console.log(
		`  ${colors.brightCyan}pm2-reload${colors.reset} ${colors.gray}--help | -h${colors.reset}       - Show this help message`
	);
	console.log('');
	console.log(`${colors.bold}Examples:${colors.reset}`);
	console.log(
		`  ${colors.dim}pm2-reload ecosystem.config.js          # Use config from current directory${colors.reset}`
	);
	console.log(
		`  ${colors.dim}pm2-reload --sync                       # Interactive config selection + auto-sync${colors.reset}`
	);
	console.log(
		`  ${colors.dim}pm2-reload ecosystem.config.js --sync   # Use config and auto-sync new apps${colors.reset}`
	);
	console.log(
		`  ${colors.dim}pm2-reload --sync ecosystem.config.js   # Same as above, different order${colors.reset}`
	);
	console.log(
		`  ${colors.dim}pm2-reload /var/www/ecosystem.config.js # Use config from absolute path${colors.reset}`
	);
	console.log(
		`  ${colors.dim}pm2-reload ../ecosystem.config.js       # Use config from relative path${colors.reset}`
	);
	console.log('');
	console.log(`${colors.bold}Description:${colors.reset}`);
	console.log(
		`  ${colors.dim}PM2 Reload Helper compares your ecosystem.config.js with running PM2 processes,${colors.reset}`
	);
	console.log(
		`  ${colors.dim}identifies offline/errored instances and new applications, then provides${colors.reset}`
	);
	console.log(
		`  ${colors.dim}interactive commands to manage your PM2 ecosystem.${colors.reset}`
	);
	console.log('');
}

// Function to run pm2-status.js first
function showPM2Status() {
	console.log(
		`${colors.bold}${colors.brightCyan}🚀 PM2 Reload Helper${colors.reset}`
	);
	try {
		const pm2StatusPath = path.join(__dirname, 'pm2-status.js');
		if (fs.existsSync(pm2StatusPath)) {
			// Run pm2-status.js with --hide-suggest flag to avoid suggestion messages
			const statusOutput = execSync(`node "${pm2StatusPath}" --hide-suggest`, {
				encoding: 'utf8',
				cwd: process.cwd(),
			});
			console.log(statusOutput.trim());
		} else {
			// Fallback to direct pm2 list if pm2-status.js doesn't exist
			console.log(
				`${colors.yellow}pm2-status.js not found, using fallback pm2 list${colors.reset}`
			);
			const pm2Output = execSync('pm2 list', { encoding: 'utf8' });
			console.log(pm2Output.trim());
		}
	} catch (error) {
		console.log(
			`${colors.red}Error running PM2 status: ${error.message}${colors.reset}`
		);
		console.log(
			`${colors.yellow}Continuing with reload helper...${colors.reset}`
		);
	}

	console.log('');
	console.log(
		`${colors.dim}Now let's proceed with ecosystem configuration analysis...${colors.reset}`
	);
	console.log('');
}

// Function to scan for ecosystem.config.js files
function scanEcosystemConfigs() {
	const possiblePaths = [
		'/var/www/ecosystem.config.js',
		path.join(__dirname, 'ecosystem.config.js'),
		path.join(process.cwd(), 'ecosystem.config.js'),
		path.join(
			process.env.HOME || process.env.USERPROFILE || '/',
			'ecosystem.config.js'
		),
	];

	// Remove duplicates
	const uniquePaths = [...new Set(possiblePaths)];

	const foundConfigs = [];
	uniquePaths.forEach((configPath, index) => {
		const exists = fs.existsSync(configPath);
		foundConfigs.push({
			index: index + 1,
			path: configPath,
			exists,
			label: exists ? '✅' : '❌',
		});
	});

	return foundConfigs;
}

// Function to load ecosystem config
function loadEcosystemConfig(configPath) {
	if (!fs.existsSync(configPath)) {
		return null;
	}

	try {
		// Clear require cache to get fresh copy
		delete require.cache[require.resolve(configPath)];
		const config = require(configPath);
		return config;
	} catch (error) {
		console.log(
			`${colors.red}Error loading config: ${error.message}${colors.reset}`
		);
		return null;
	}
}

// Function to get current PM2 data
function getCurrentPM2Data() {
	try {
		const rawData = execSync('pm2 jlist', { encoding: 'utf8' });
		return JSON.parse(rawData);
	} catch (error) {
		console.log(
			`${colors.red}Error getting PM2 data: ${error.message}${colors.reset}`
		);
		return [];
	}
}

// Function to compare ecosystem config with current PM2 instances
function compareConfigWithPM2(ecosystemConfig, pm2List) {
	const results = {
		offline: [], // Ecosystem apps that are not running or errored in PM2
		newApps: [], // Ecosystem apps that don't exist in PM2 at all
		running: [], // Ecosystem apps that are running in PM2
		errors: [], // PM2 instances that are errored
	};

	if (!ecosystemConfig || !ecosystemConfig.apps) {
		return results;
	}

	// Check each app in ecosystem config
	ecosystemConfig.apps.forEach((ecoApp) => {
		// Try to find matching PM2 process by name or cwd
		const pm2Match = pm2List.find((pm2Proc) => {
			// Match by name (exact match)
			if (pm2Proc.name === ecoApp.name) {
				return true;
			}
			// Match by cwd if both exist
			if (ecoApp.cwd && pm2Proc.pm2_env && pm2Proc.pm2_env.cwd) {
				return path.resolve(ecoApp.cwd) === path.resolve(pm2Proc.pm2_env.cwd);
			}
			return false;
		});

		// Debug: Show matching attempt
		if (process.env.PM2_RELOAD_DEBUG) {
			console.log(
				`${colors.dim}Debug: Checking ecosystem app "${
					ecoApp.name
				}" -> PM2 match: ${
					pm2Match ? pm2Match.name + ' (found)' : 'not found'
				}${colors.reset}`
			);
		}

		if (!pm2Match) {
			// No matching PM2 process found - this is a new app
			results.newApps.push({
				type: 'ecosystem',
				name: ecoApp.name,
				script: ecoApp.script,
				cwd: ecoApp.cwd,
				namespace: ecoApp.namespace || 'default',
				port: ecoApp.env?.PORT || 'N/A',
			});
		} else {
			// Found matching PM2 process - check its status
			const status = pm2Match.pm2_env?.status || 'unknown';
			if (status === 'online') {
				results.running.push({
					type: 'running',
					id: pm2Match.pm_id,
					name: pm2Match.name,
					status: status,
					cwd: pm2Match.pm2_env?.cwd || 'N/A',
					namespace: pm2Match.pm2_env?.namespace || 'default',
				});
			} else {
				// Offline or errored
				results.offline.push({
					type: 'offline',
					id: pm2Match.pm_id,
					name: pm2Match.name,
					status: status,
					cwd: pm2Match.pm2_env?.cwd || 'N/A',
					namespace: pm2Match.pm2_env?.namespace || 'default',
				});
			}
		}
	});

	// Check for errored or stopped PM2 processes that are NOT in ecosystem config
	pm2List.forEach((pm2Proc) => {
		const status = pm2Proc.pm2_env?.status || 'unknown';
		if (status === 'errored' || status === 'stopped') {
			// Check if this process is from our ecosystem config
			const isFromEcosystem = ecosystemConfig.apps.some(
				(ecoApp) =>
					ecoApp.name === pm2Proc.name ||
					(ecoApp.cwd &&
						pm2Proc.pm2_env?.cwd &&
						path.resolve(ecoApp.cwd) === path.resolve(pm2Proc.pm2_env.cwd))
			);

			// Only add to errors if it's NOT from ecosystem config
			// (ecosystem config processes are already handled in the offline section)
			if (!isFromEcosystem) {
				results.errors.push({
					type: 'error',
					id: pm2Proc.pm_id,
					name: pm2Proc.name,
					status: status,
					cwd: pm2Proc.pm2_env?.cwd || 'N/A',
					namespace: pm2Proc.pm2_env?.namespace || 'default',
					fromEcosystem: false,
				});
			}
		}
	});

	return results;
}

// Function to display comparison results
function displayComparisonResults(results) {
	console.log('');
	console.log(
		`${colors.bold}${colors.brightYellow}📊 Configuration vs PM2 Status Analysis${colors.reset}`
	);

	// Only show issues that need attention - skip running apps
	const hasIssues =
		results.offline.length > 0 ||
		results.newApps.length > 0 ||
		results.errors.length > 0;

	if (!hasIssues) {
		console.log(
			`${colors.brightGreen}All applications are running properly!${colors.reset}`
		);
		console.log(
			`${colors.dim}${results.running.length} applications are currently online.${colors.reset}`
		);
		console.log('');
		createSummaryTable(results);
		return;
	}

	// Display offline/errored apps
	if (results.offline.length > 0) {
		console.log(
			`${colors.brightRed}Offline/Errored Applications (${results.offline.length}):${colors.reset}`
		);
		results.offline.forEach((app) => {
			console.log(
				`  ${colors.red}${app.id}${colors.reset}: ${colors.brightCyan}${app.name}${colors.reset} ${colors.dim}(${app.status}) (${app.namespace})${colors.reset}`
			);
		});
		console.log('');
	}

	// Display new apps (not in PM2)
	if (results.newApps.length > 0) {
		console.log(
			`${colors.brightBlue}New Applications (Not in PM2) (${results.newApps.length}):${colors.reset}`
		);
		results.newApps.forEach((app) => {
			console.log(
				`  ${colors.blue}NEW${colors.reset}: ${colors.brightCyan}${app.name}${colors.reset} ${colors.dim}(${app.namespace}) → ${app.cwd}${colors.reset}`
			);
		});
		console.log('');
	}

	// Display additional errors (processes not in ecosystem config)
	if (results.errors.length > 0) {
		console.log(
			`${colors.orange}Other Errored Processes (${results.errors.length}):${colors.reset}`
		);
		results.errors.forEach((app) => {
			console.log(
				`  ${colors.orange}${app.id}${colors.reset}: ${colors.brightCyan}${app.name}${colors.reset} ${colors.dim}(${app.status}) (${app.namespace})${colors.reset}`
			);
		});
		console.log('');
	}

	// Summary Table
	createSummaryTable(results);

	// Show specific suggestion for new apps
	if (results.newApps.length > 0) {
		console.log(
			`${colors.dim}💡 New app${
				results.newApps.length > 1 ? 's' : ''
			} detected! Run command '${colors.brightCyan}sync${colors.reset}${
				colors.dim
			}' to add them to PM2${colors.reset}`
		);
	}
}

// Function to show suggestions (like pm2-status.js)
function showSuggestions() {
	console.log(
		`${colors.dim}Type 'help' to see available commands, 'ss' to change shell mode${colors.reset}`
	);
	console.log(
		`${colors.dim}Use 'status' to refresh comparison, 'status --full' for detailed view${colors.reset}`
	);
	console.log(
		`${colors.dim}Use 'sync' to add new apps, 'save' to save PM2 list, 'config' to edit ecosystem.config.js${colors.reset}`
	);
	console.log('');
}

// Function to get visible text length (without color codes) - from pm2-status.js
function getVisibleTextLength(text) {
	// Remove ANSI color codes and OSC 8 hyperlink codes for length calculation
	return text
		.replace(/\x1b\[[0-9;]*m/g, '') // Remove ANSI color codes
		.replace(/\x1b\]8;;.*?\x07/g, '') // Remove OSC 8 start codes
		.replace(/\x1b\]8;;\x07/g, '').length; // Remove OSC 8 end codes
}

// Function to create summary table
function createSummaryTable(results) {
	const tableData = {
		online: results.running.length,
		offline: results.offline.length,
		error: results.errors.length,
		new: results.newApps.length,
	};

	// Table formatting
	const headers = ['Online', 'Offline', 'Error', 'New'];
	const values = [
		tableData.online,
		tableData.offline,
		tableData.error,
		tableData.new,
	];
	const colors_map = [colors.green, colors.red, colors.orange, colors.blue];

	// Calculate column widths - ensure each column is wide enough for header + padding
	const columnWidths = headers.map((header) => Math.max(header.length + 2, 8)); // Minimum 8, or header length + 2 for padding

	// Build table string
	let tableString = '';

	// Top border (gray color)
	tableString += `${colors.gray}┌`;
	columnWidths.forEach((width, index) => {
		tableString += '─'.repeat(width);
		if (index < columnWidths.length - 1) {
			tableString += '┬';
		}
	});
	tableString += `┐${colors.reset}\n`;

	// Header row (cyan color)
	tableString += `${colors.gray}│${colors.reset}`;
	headers.forEach((header, index) => {
		const headerText = `${colors.brightCyan}${header}${colors.reset}`;
		const headerVisibleLength = getVisibleTextLength(headerText);
		const cellWidth = columnWidths[index];
		const totalPadding = cellWidth - headerVisibleLength;
		const leftPadding = Math.floor(totalPadding / 2);
		const rightPadding = totalPadding - leftPadding;

		tableString += ' '.repeat(leftPadding);
		tableString += headerText;
		tableString += ' '.repeat(rightPadding);

		if (index < columnWidths.length - 1) {
			tableString += `${colors.gray}│${colors.reset}`;
		}
	});
	tableString += `${colors.gray}│${colors.reset}\n`;

	// Header separator (gray color)
	tableString += `${colors.gray}├`;
	columnWidths.forEach((width, index) => {
		tableString += '─'.repeat(width);
		if (index < columnWidths.length - 1) {
			tableString += '┼';
		}
	});
	tableString += `┤${colors.reset}\n`;

	// Data row
	tableString += `${colors.gray}│${colors.reset}`;
	values.forEach((value, index) => {
		const coloredValue = `${colors_map[index]}${value}${colors.reset}`;
		const valueVisibleLength = getVisibleTextLength(coloredValue);
		const cellWidth = columnWidths[index];
		const totalPadding = cellWidth - valueVisibleLength;
		const leftPadding = Math.floor(totalPadding / 2);
		const rightPadding = totalPadding - leftPadding;

		tableString += ' '.repeat(leftPadding);
		tableString += coloredValue;
		tableString += ' '.repeat(rightPadding);

		if (index < columnWidths.length - 1) {
			tableString += `${colors.gray}│${colors.reset}`;
		}
	});
	tableString += `${colors.gray}│${colors.reset}\n`;

	// Bottom border (gray color)
	tableString += `${colors.gray}└`;
	columnWidths.forEach((width, index) => {
		tableString += '─'.repeat(width);
		if (index < columnWidths.length - 1) {
			tableString += '┴';
		}
	});
	tableString += `┘${colors.reset}\n`;

	console.log(tableString);
}

// Function to show help
function showHelp() {
	console.log('');
	console.log(
		`${colors.bold}${colors.brightCyan}📋 PM2 Reload Helper Commands${colors.reset}`
	);
	console.log(`${colors.brightGreen}Available Commands:${colors.reset}`);
	console.log(
		`  ${colors.brightCyan}(s)tart <id>${colors.reset}     - Start PM2 process by ID`
	);
	console.log(
		`  ${colors.brightCyan}(st)op <id>${colors.reset}      - Stop PM2 process by ID`
	);
	console.log(
		`  ${colors.brightCyan}(r)eload <id|all>${colors.reset} - Reload PM2 process by ID or all processes`
	);
	console.log(
		`  ${colors.brightCyan}(sy)nc${colors.reset}           - Add new apps from ecosystem.config.js to PM2`
	);
	console.log(
		`  ${colors.brightCyan}save${colors.reset}             - Save current PM2 process list`
	);
	console.log(
		`  ${colors.brightCyan}(c)onfig${colors.reset}         - Open ecosystem config editor (pm2-config.js)`
	);
	console.log(
		`  ${colors.brightCyan}(stat)us [--full]${colors.reset}  - Refresh and show current comparison status`
	);
	console.log(
		`  ${colors.brightCyan}(w)hich <id|path>${colors.reset} - Show detailed PM2 process information`
	);
	console.log(
		`  ${colors.brightCyan}switch-shell/ss${colors.reset}  - Interactive shell mode selection menu`
	);
	console.log(
		`  ${colors.brightCyan}help${colors.reset}             - Show this help menu`
	);
	console.log(
		`  ${colors.brightCyan}cls/clear${colors.reset}        - Clear screen`
	);
	console.log(
		`  ${colors.brightCyan}(q)uit/${colors.reset}(e)xit    - Exit PM2 reload helper`
	);
}

// Function to validate app configuration before starting
function validateAppConfig(app) {
	const errors = [];

	// Check if cwd directory exists
	if (app.cwd) {
		if (!fs.existsSync(app.cwd)) {
			errors.push(`Working directory does not exist: ${app.cwd}`);
		} else if (!fs.statSync(app.cwd).isDirectory()) {
			errors.push(`Working directory is not a directory: ${app.cwd}`);
		}
	} else {
		errors.push('No working directory (cwd) specified');
	}

	// Check if script file exists (relative to cwd)
	if (app.script && app.cwd) {
		const scriptPath = path.resolve(app.cwd, app.script);
		if (!fs.existsSync(scriptPath)) {
			errors.push(
				`Script file does not exist: ${app.script} (resolved to: ${scriptPath})`
			);
		} else if (!fs.statSync(scriptPath).isFile()) {
			errors.push(`Script path is not a file: ${scriptPath}`);
		}
	} else if (!app.script) {
		errors.push('No script path specified');
	}

	return errors;
}

// Function to build PM2 start command manually from app config
// Supports ALL PM2 ecosystem configuration fields as per official documentation
function buildPM2StartCommand(appConfig) {
	const cmd = ['pm2', 'start'];

	// ===== GENERAL FIELDS =====

	// Add script path (required)
	if (!appConfig.script) {
		throw new Error('No script specified in app config');
	}
	cmd.push(`"${appConfig.script}"`);

	// Add name (required for identification)
	if (appConfig.name) {
		cmd.push('--name', `"${appConfig.name}"`);
	}

	// Add working directory
	if (appConfig.cwd) {
		cmd.push('--cwd', `"${appConfig.cwd}"`);
	}

	// Add script arguments
	if (appConfig.args) {
		if (Array.isArray(appConfig.args)) {
			cmd.push('--', ...appConfig.args);
		} else if (typeof appConfig.args === 'string') {
			// Handle space-separated arguments
			const argsList = appConfig.args
				.split(' ')
				.filter((arg) => arg.length > 0);
			if (argsList.length > 0) {
				cmd.push('--', ...argsList);
			}
		}
	}

	// Add interpreter (custom interpreter like python, etc.)
	if (appConfig.interpreter) {
		cmd.push('--interpreter', `"${appConfig.interpreter}"`);
	}

	// Add interpreter arguments (alias: node_args)
	if (appConfig.interpreter_args || appConfig.node_args) {
		const interpreterArgs = appConfig.interpreter_args || appConfig.node_args;
		if (Array.isArray(interpreterArgs)) {
			cmd.push('--node-args', `"${interpreterArgs.join(' ')}"`);
		} else if (typeof interpreterArgs === 'string') {
			cmd.push('--node-args', `"${interpreterArgs}"`);
		}
	}

	// ===== ADVANCED FEATURES =====

	// Add instances
	if (appConfig.instances !== undefined) {
		cmd.push('--instances', appConfig.instances.toString());
	}

	// Add exec mode
	if (appConfig.exec_mode) {
		cmd.push('--exec-mode', appConfig.exec_mode);
	}

	// Add watch flag
	if (appConfig.watch === true) {
		cmd.push('--watch');
	} else if (Array.isArray(appConfig.watch)) {
		// PM2 also supports array of paths to watch
		cmd.push('--watch');
		appConfig.watch.forEach((path) => {
			cmd.push('--watch', `"${path}"`);
		});
	}

	// Add ignore watch patterns
	if (appConfig.ignore_watch) {
		if (Array.isArray(appConfig.ignore_watch)) {
			appConfig.ignore_watch.forEach((pattern) => {
				cmd.push('--ignore-watch', `"${pattern}"`);
			});
		} else if (typeof appConfig.ignore_watch === 'string') {
			cmd.push('--ignore-watch', `"${appConfig.ignore_watch}"`);
		}
	}

	// Add memory restart limit
	if (appConfig.max_memory_restart) {
		cmd.push('--max-memory-restart', appConfig.max_memory_restart);
	}

	// Add environment variables
	if (appConfig.env && typeof appConfig.env === 'object') {
		Object.keys(appConfig.env).forEach((key) => {
			const value = appConfig.env[key];
			cmd.push('--env', `${key}=${value}`);
		});
	}

	// Handle env_ (production/development specific environments)
	// Note: These would be used with --env flag when starting
	// For now, we'll use the default 'env' object

	// Add appendEnvToName
	if (appConfig.appendEnvToName === true) {
		// This is handled internally by PM2, no specific flag needed
		console.log(`${colors.dim}    appendEnvToName: enabled${colors.reset}`);
	}

	// Add source map support
	if (appConfig.source_map_support === false) {
		cmd.push('--disable-source-map-support');
	}

	// Add instance variable
	if (appConfig.instance_var) {
		cmd.push('--instance-var', appConfig.instance_var);
	}

	// Add filter env
	if (appConfig.filter_env && Array.isArray(appConfig.filter_env)) {
		appConfig.filter_env.forEach((envFilter) => {
			cmd.push('--filter-env', envFilter);
		});
	}

	// ===== LOG FILES =====

	// Add log date format
	if (appConfig.log_date_format) {
		cmd.push('--log-date-format', `"${appConfig.log_date_format}"`);
	}

	// Add error file
	if (appConfig.error_file) {
		cmd.push('--error', `"${appConfig.error_file}"`);
	}

	// Add output file
	if (appConfig.out_file) {
		cmd.push('--output', `"${appConfig.out_file}"`);
	}

	// Add combined log file
	if (appConfig.log_file) {
		cmd.push('--log', `"${appConfig.log_file}"`);
	}

	// Add combine logs
	if (appConfig.combine_logs === true || appConfig.merge_logs === true) {
		cmd.push('--merge-logs');
	}

	// Add time prefix for logs
	if (appConfig.time === true) {
		cmd.push('--time');
	}

	// Add PID file
	if (appConfig.pid_file) {
		cmd.push('--pid', `"${appConfig.pid_file}"`);
	}

	// ===== CONTROL FLOW =====

	// Add minimum uptime
	if (appConfig.min_uptime !== undefined) {
		cmd.push('--min-uptime', appConfig.min_uptime.toString());
	}

	// Add listen timeout
	if (appConfig.listen_timeout !== undefined) {
		cmd.push('--listen-timeout', appConfig.listen_timeout.toString());
	}

	// Add kill timeout
	if (appConfig.kill_timeout !== undefined) {
		cmd.push('--kill-timeout', appConfig.kill_timeout.toString());
	}

	// Add shutdown with message
	if (appConfig.shutdown_with_message === true) {
		cmd.push('--shutdown-with-message');
	}

	// Add wait ready
	if (appConfig.wait_ready === true) {
		cmd.push('--wait-ready');
	}

	// Add max restarts
	if (appConfig.max_restarts !== undefined) {
		cmd.push('--max-restarts', appConfig.max_restarts.toString());
	}

	// Add restart delay
	if (appConfig.restart_delay !== undefined) {
		cmd.push('--restart-delay', appConfig.restart_delay.toString());
	}

	// Add autorestart flag
	if (appConfig.autorestart === false) {
		cmd.push('--no-autorestart');
	}

	// Add cron restart
	if (appConfig.cron_restart) {
		cmd.push('--cron', `"${appConfig.cron_restart}"`);
	}

	// Add vizion
	if (appConfig.vizion === false) {
		cmd.push('--no-vizion');
	}

	// Add post update commands
	if (appConfig.post_update && Array.isArray(appConfig.post_update)) {
		// Note: post_update is typically handled by PM2 ecosystem file, not command line
		console.log(
			`${colors.dim}    post_update commands: ${appConfig.post_update.length} defined${colors.reset}`
		);
	}

	// Add force flag
	if (appConfig.force === true) {
		cmd.push('--force');
	}

	// Join command parts
	const finalCmd = cmd.join(' ');

	// Enhanced debugging output
	console.log(
		`${colors.dim}Built PM2 command from configuration:${colors.reset}`
	);
	console.log(
		`${colors.dim}  App: ${appConfig.name || 'unnamed'}${colors.reset}`
	);
	console.log(`${colors.dim}  Script: ${appConfig.script}${colors.reset}`);
	console.log(
		`${colors.dim}  CWD: ${appConfig.cwd || 'not specified'}${colors.reset}`
	);
	console.log(
		`${colors.dim}  Instances: ${appConfig.instances || 1}${colors.reset}`
	);
	console.log(
		`${colors.dim}  Exec Mode: ${appConfig.exec_mode || 'fork'}${colors.reset}`
	);
	console.log(
		`${colors.dim}  Namespace: ${appConfig.namespace || 'default'}${
			colors.reset
		}`
	);
	console.log(
		`${colors.dim}  Env vars: ${
			appConfig.env ? Object.keys(appConfig.env).length : 0
		}${colors.reset}`
	);
	console.log(
		`${colors.dim}  Watch: ${appConfig.watch ? 'enabled' : 'disabled'}${
			colors.reset
		}`
	);
	console.log(
		`${colors.dim}  Memory limit: ${appConfig.max_memory_restart || 'none'}${
			colors.reset
		}`
	);
	if (appConfig.args) {
		console.log(
			`${colors.dim}  Arguments: ${
				typeof appConfig.args === 'string'
					? appConfig.args
					: appConfig.args.join(' ')
			}${colors.reset}`
		);
	}

	return finalCmd;
}

// Function to create temporary ecosystem file with only new apps
async function createTempEcosystemFile(validApps) {
	const tempApps = [];

	// Get full configuration for each valid app
	validApps.forEach((app) => {
		const fullAppConfig = ecosystemData.apps.find(
			(ecoApp) =>
				ecoApp.name === app.name &&
				(ecoApp.namespace || 'default') === (app.namespace || 'default')
		);
		if (fullAppConfig) {
			tempApps.push(fullAppConfig);
		}
	});

	// Create temporary ecosystem configuration
	const tempEcosystem = {
		apps: tempApps,
	};

	// Generate temporary file name
	const timestamp = Date.now();
	const tempFileName = `ecosystem.temp.${timestamp}.config.js`;
	const tempFilePath = path.join(__dirname, tempFileName);

	// Write temporary ecosystem file
	const configContent = `module.exports = ${JSON.stringify(
		tempEcosystem,
		null,
		2
	)};`;

	try {
		fs.writeFileSync(tempFilePath, configContent, 'utf8');
		console.log(
			`${colors.dim}Created temp file with ${tempApps.length} apps${colors.reset}`
		);

		return tempFilePath;
	} catch (error) {
		throw new Error(
			`Failed to create temporary ecosystem file: ${error.message}`
		);
	}
}

// Function to sync new apps from ecosystem config to PM2
async function syncNewApps(results) {
	if (!results || results.newApps.length === 0) {
		console.log('');
		console.log(`${colors.yellow}No new applications to sync.${colors.reset}`);
		return;
	}

	console.log('');
	console.log(
		`${colors.brightYellow}🔄 Syncing ${results.newApps.length} new app${
			results.newApps.length > 1 ? 's' : ''
		}...${colors.reset}`
	);

	let successCount = 0;
	let errorCount = 0;
	let skippedCount = 0;

	// First, validate all apps before attempting to start any
	console.log(`${colors.dim}Validating configurations...${colors.reset}`);
	const validApps = [];

	results.newApps.forEach((app) => {
		// Find the full app config from ecosystem data (match by name AND namespace)
		const fullAppConfig = ecosystemData.apps.find(
			(ecoApp) =>
				ecoApp.name === app.name &&
				(ecoApp.namespace || 'default') === (app.namespace || 'default')
		);
		if (!fullAppConfig) {
			console.log(
				`${colors.red}❌ ${app.name}${colors.reset} ${colors.dim}(config not found)${colors.reset}`
			);
			errorCount++;
			return;
		}

		const validationErrors = validateAppConfig(fullAppConfig);

		if (validationErrors.length > 0) {
			console.log(
				`${colors.red}❌ ${app.name}${colors.reset} ${colors.dim}(${validationErrors[0]})${colors.reset}`
			);
			skippedCount++;
		} else {
			console.log(
				`${colors.green}✅ ${app.name}${colors.reset} ${colors.dim}(valid)${colors.reset}`
			);
			validApps.push(app);
		}
	});

	if (validApps.length === 0) {
		console.log(
			`${colors.yellow}No valid applications to start. All applications have configuration errors.${colors.reset}`
		);
		if (skippedCount > 0) {
			console.log(
				`${colors.dim}Skipped ${skippedCount} applications due to validation errors.${colors.reset}`
			);
		}
		return;
	}

	// Create temporary ecosystem file with only new apps
	console.log(`${colors.dim}Starting configurations...${colors.reset}`);
	const tempEcosystemFile = await createTempEcosystemFile(validApps);

	try {
		// Start all new apps using the temporary ecosystem file (suppress PM2 output)
		const startCmd = `pm2 start "${tempEcosystemFile}"`;
		const output = execSync(startCmd, {
			encoding: 'utf8',
			stdio: 'pipe', // Suppress PM2 output
		});

		// Small delay to ensure PM2 processes are fully registered
		await new Promise((resolve) => setTimeout(resolve, 1000));

		// Check which apps actually started successfully
		const newPM2Data = getCurrentPM2Data();
		validApps.forEach((app) => {
			const pm2Process = newPM2Data.find(
				(pm2Proc) => pm2Proc.name === app.name
			);

			if (pm2Process && pm2Process.pm2_env?.status === 'online') {
				console.log(
					`${colors.green}✅ ${app.name}${colors.reset} ${colors.dim}(ID: ${pm2Process.pm_id})${colors.reset}`
				);
				successCount++;
			} else if (pm2Process) {
				console.log(
					`${colors.red}❌ ${app.name}${colors.reset} ${colors.dim}(Status: ${
						pm2Process.pm2_env?.status || 'unknown'
					})${colors.reset}`
				);
				errorCount++;
			} else {
				console.log(
					`${colors.red}❌ ${app.name}${colors.reset} ${colors.dim}(Not found in PM2)${colors.reset}`
				);
				errorCount++;
			}
		});
	} catch (error) {
		console.log(
			`${colors.red}❌ Failed to start apps: ${error.message}${colors.reset}`
		);
		errorCount = validApps.length;
	} finally {
		// Clean up temporary file silently
		try {
			fs.unlinkSync(tempEcosystemFile);
		} catch (cleanupError) {
			// Ignore cleanup errors in normal operation
		}
	}

	console.log('');
	if (skippedCount > 0) {
		console.log(
			`${colors.dim}Sync complete: ${colors.green}${successCount} started${colors.reset}, ${colors.red}${errorCount} failed${colors.reset}, ${colors.yellow}${skippedCount} skipped${colors.reset}`
		);
	} else {
		console.log(
			`${colors.dim}Sync complete: ${colors.green}${successCount} started${colors.reset}, ${colors.red}${errorCount} failed${colors.reset}`
		);
	}

	if (successCount > 0) {
		// Refresh data after sync (silent)
		pm2Data = getCurrentPM2Data();
		comparisonResults = compareConfigWithPM2(ecosystemData, pm2Data);

		// Show updated status only if there are still issues
		displayComparisonResults(comparisonResults);
	}
}

// Function to start interactive mode
function startInteractiveMode() {
	const readline = require('readline');

	const rl = readline.createInterface({
		input: process.stdin,
		output: process.stdout,
	});

	// Don't show help immediately - will show suggestions at the end if needed

	const askForInput = () => {
		const prompt = `${colors.bgMagenta}${colors.white} PM2 Shell ${colors.reset}${colors.magenta}❯${colors.reset}${colors.bgGreen}${colors.white} Reload ${colors.reset}${colors.green}❯${colors.reset} `;

		rl.question(prompt, async (input) => {
			const parts = input
				.trim()
				.split(' ')
				.filter((part) => part.length > 0);
			const command = parts[0]?.toLowerCase() || '';
			const argument = parts[1];

			try {
				switch (command) {
					case 'help':
					case 'h':
						showHelp();
						break;

					case 'cls':
					case 'clear':
						console.clear();
						break;

					case 's':
					case 'start':
						if (!argument) {
							console.log('');
							console.log(
								`${colors.red}Please provide a process ID: start <id>${colors.reset}`
							);
						} else {
							try {
								console.log('');
								console.log(
									`${colors.yellow}🚀 Starting instance ${argument}...${colors.reset}`
								);
								execSync(`pm2 start ${argument}`, { stdio: 'pipe' });
								console.log(
									`${colors.green}✅ Instance ${argument} started successfully${colors.reset}`
								);
								console.log('');

								// Show updated PM2 status using pm2-status.js
								try {
									const pm2StatusPath = path.join(__dirname, 'pm2-status.js');
									if (fs.existsSync(pm2StatusPath)) {
										const statusOutput = execSync(
											`node "${pm2StatusPath}" --hide-suggest`,
											{
												encoding: 'utf8',
												cwd: process.cwd(),
											}
										);
										console.log(statusOutput.trim());
									} else {
										const pm2Output = execSync('pm2 list', {
											encoding: 'utf8',
										});
										console.log(pm2Output.trim());
									}
								} catch (statusError) {
									console.log(
										`${colors.yellow}Warning: Could not display updated status${colors.reset}`
									);
								}

								// Refresh data
								pm2Data = getCurrentPM2Data();
								comparisonResults = compareConfigWithPM2(
									ecosystemData,
									pm2Data
								);
							} catch (error) {
								console.log(
									`${colors.red}❌ Error starting process ${argument}: ${error.message}${colors.reset}`
								);
							}
						}
						break;

					case 'st':
					case 'stop':
						if (!argument) {
							console.log('');
							console.log(
								`${colors.red}Please provide a process ID: stop <id>${colors.reset}`
							);
						} else {
							try {
								console.log('');
								console.log(
									`${colors.yellow}⏹️  Stopping instance ${argument}...${colors.reset}`
								);
								execSync(`pm2 stop ${argument}`, { stdio: 'pipe' });
								console.log(
									`${colors.green}✅ Instance ${argument} stopped successfully${colors.reset}`
								);
								console.log('');

								// Show updated PM2 status using pm2-status.js
								try {
									const pm2StatusPath = path.join(__dirname, 'pm2-status.js');
									if (fs.existsSync(pm2StatusPath)) {
										const statusOutput = execSync(
											`node "${pm2StatusPath}" --hide-suggest`,
											{
												encoding: 'utf8',
												cwd: process.cwd(),
											}
										);
										console.log(statusOutput.trim());
									} else {
										const pm2Output = execSync('pm2 list', {
											encoding: 'utf8',
										});
										console.log(pm2Output.trim());
									}
								} catch (statusError) {
									console.log(
										`${colors.yellow}Warning: Could not display updated status${colors.reset}`
									);
								}

								// Refresh data
								pm2Data = getCurrentPM2Data();
								comparisonResults = compareConfigWithPM2(
									ecosystemData,
									pm2Data
								);
							} catch (error) {
								console.log(
									`${colors.red}❌ Error stopping process ${argument}: ${error.message}${colors.reset}`
								);
							}
						}
						break;

					case 'r':
					case 'reload':
						if (!argument) {
							console.log('');
							console.log(
								`${colors.red}Please provide a process ID or 'all': reload <id|all>${colors.reset}`
							);
						} else {
							try {
								if (argument.toLowerCase() === 'all') {
									console.log('');
									console.log(
										`${colors.yellow}🔄 Reloading all instances...${colors.reset}`
									);
									execSync('pm2 reload all', { stdio: 'pipe' });
									console.log(
										`${colors.green}✅ All instances reloaded successfully${colors.reset}`
									);
								} else {
									console.log('');
									console.log(
										`${colors.yellow}🔄 Reloading instance ${argument}...${colors.reset}`
									);
									execSync(`pm2 reload ${argument}`, { stdio: 'pipe' });
									console.log(
										`${colors.green}✅ Instance ${argument} reloaded successfully${colors.reset}`
									);
								}
								console.log('');

								// Show updated PM2 status using pm2-status.js
								try {
									const pm2StatusPath = path.join(__dirname, 'pm2-status.js');
									if (fs.existsSync(pm2StatusPath)) {
										const statusOutput = execSync(
											`node "${pm2StatusPath}" --hide-suggest`,
											{
												encoding: 'utf8',
												cwd: process.cwd(),
											}
										);
										console.log(statusOutput.trim());
									} else {
										const pm2Output = execSync('pm2 list', {
											encoding: 'utf8',
										});
										console.log(pm2Output.trim());
									}
								} catch (statusError) {
									console.log(
										`${colors.yellow}Warning: Could not display updated status${colors.reset}`
									);
								}

								// Refresh data
								pm2Data = getCurrentPM2Data();
								comparisonResults = compareConfigWithPM2(
									ecosystemData,
									pm2Data
								);
							} catch (error) {
								console.log(
									`${colors.red}❌ Error reloading process ${argument}: ${error.message}${colors.reset}`
								);
							}
						}
						break;

					case 'sy':
					case 'sync':
						if (comparisonResults) {
							await syncNewApps(comparisonResults);
						} else {
							console.log(
								`${colors.red}No comparison data available. Please restart the tool.${colors.reset}`
							);
						}
						break;

					case 'save':
						try {
							console.log('');
							console.log(
								`${colors.yellow}💾 Saving PM2 process list...${colors.reset}`
							);
							execSync('pm2 save', { stdio: 'pipe' });
							console.log(
								`${colors.green}✅ PM2 process list saved successfully${colors.reset}`
							);
							console.log('');
						} catch (error) {
							console.log(
								`${colors.red}❌ Error saving PM2 process list: ${error.message}${colors.reset}`
							);
						}
						break;

					case 'c':
					case 'config':
						console.log(
							`${colors.dim}Opening PM2 config editor...${colors.reset}`
						);
						try {
							const configPath = path.join(__dirname, 'pm2-config.js');
							if (fs.existsSync(configPath)) {
								rl.close();
								const configProcess = spawn('node', [configPath], {
									stdio: 'inherit',
									cwd: process.cwd(),
								});

								configProcess.on('close', (code) => {
									// Restart interactive mode after config editor closes
									console.log(
										`${colors.dim}Config editor closed. Restarting PM2 reload helper...${colors.reset}`
									);
									console.log('');
									// Refresh ecosystem data
									if (selectedConfig) {
										ecosystemData = loadEcosystemConfig(selectedConfig.path);
										pm2Data = getCurrentPM2Data();
										comparisonResults = compareConfigWithPM2(
											ecosystemData,
											pm2Data
										);
										displayComparisonResults(comparisonResults);
										showSuggestions();
									}
									startInteractiveMode();
								});

								return; // Don't continue with current rl instance
							} else {
								console.log(
									`${colors.red}pm2-config.js not found in script directory${colors.reset}`
								);
							}
						} catch (error) {
							console.log(
								`${colors.red}Error opening config editor: ${error.message}${colors.reset}`
							);
						}
						break;

					case 'stat':
					case 'status':
						if (comparisonResults) {
							// Check for --full argument
							if (argument === '--full') {
								// Show full pm2-status.js output instead of comparison
								try {
									const pm2StatusPath = path.join(__dirname, 'pm2-status.js');
									if (fs.existsSync(pm2StatusPath)) {
										console.log(' ');
										const statusOutput = execSync(
											`node "${pm2StatusPath}" --hide-suggest`,
											{
												encoding: 'utf8',
												cwd: process.cwd(),
											}
										);
										console.log(statusOutput.trim());
									} else {
										// Fallback to direct pm2 list
										console.log(
											`${colors.yellow}pm2-status.js not found, using fallback pm2 list${colors.reset}`
										);
										const pm2Output = execSync('pm2 list', {
											encoding: 'utf8',
										});
										console.log(pm2Output.trim());
									}
								} catch (error) {
									console.log(
										`${colors.red}Error running full PM2 status: ${error.message}${colors.reset}`
									);
								}
							} else {
								// Default behavior - show comparison table
								pm2Data = getCurrentPM2Data();
								comparisonResults = compareConfigWithPM2(
									ecosystemData,
									pm2Data
								);
								displayComparisonResults(comparisonResults);
							}
						} else {
							console.log(
								`${colors.red}No comparison data available. Please restart the tool.${colors.reset}`
							);
						}
						break;

					case 'w':
					case 'which':
						if (!argument) {
							console.log(
								`${colors.red}Please provide a process ID or path: which <id|path>${colors.reset}`
							);
							console.log(`${colors.dim}Examples:${colors.reset}`);
							console.log(
								`${colors.dim}  which 0${colors.reset}                     ${colors.gray}# Show details for process ID 0${colors.reset}`
							);
							console.log(
								`${colors.dim}  which /var/www/dev/project${colors.reset}  ${colors.gray}# Show details for process at path${colors.reset}`
							);
							console.log(
								`${colors.dim}  which myapp${colors.reset}                ${colors.gray}# Show details for process named 'myapp'${colors.reset}`
							);
						} else {
							console.log(
								`${colors.dim}Executing: pm2-which.js ${argument}${colors.reset}`
							);
							try {
								const whichPath = path.join(__dirname, 'pm2-which.js');

								// Check if pm2-which.js exists
								if (fs.existsSync(whichPath)) {
									const whichOutput = execSync(
										`node "${whichPath}" ${argument}`,
										{
											encoding: 'utf8',
											cwd: process.cwd(),
										}
									);
									console.log(whichOutput.trim());
								} else {
									console.log(
										`${colors.red}pm2-which.js not found in current directory${colors.reset}`
									);
									console.log(
										`${colors.dim}Expected path: ${whichPath}${colors.reset}`
									);
								}
							} catch (error) {
								console.log(
									`${colors.red}Error running pm2-which: ${error.message}${colors.reset}`
								);
							}
						}
						break;

					case 'ss':
					case 'switch-shell':
						console.log('');
						const shells = showShellMenu();
						if (!shells || shells.length === 0) {
							break;
						}

						// Use the existing readline interface to avoid input duplication
						console.log(
							`${colors.dim}Enter shell number (1-${shells.length}) or 'a'/'abort' to cancel:${colors.reset}`
						);

						// Temporarily change the prompt and handle the input manually
						const originalPrompt = rl.getPrompt();
						rl.setPrompt(`${colors.brightCyan}Choice: ${colors.reset}`);
						rl.prompt();

						// Create a one-time listener for the next line
						const handleShellChoice = (choice) => {
							rl.removeListener('line', handleShellChoice);
							rl.setPrompt(originalPrompt);

							const input = choice.trim().toLowerCase();

							// Check for abort commands
							if (input === 'a' || input === 'abort') {
								console.log(
									`${colors.yellow}Shell switching cancelled.${colors.reset}`
								);
								console.log('');
								askForInput();
								return;
							}

							// Check for number selection
							const selectedIndex = parseInt(input) - 1;
							if (selectedIndex >= 0 && selectedIndex < shells.length) {
								const selectedShell = shells[selectedIndex];
								console.log(
									`${colors.dim}Switching to ${selectedShell.name}...${colors.reset}`
								);
								if (switchToShell(selectedShell.key, rl)) {
									return; // Don't continue with current process
								}
							} else {
								console.log(
									`${colors.red}Invalid selection. Please enter a number 1-${shells.length} or 'a'/'abort'.${colors.reset}`
								);
							}

							// Continue with main loop if switch failed or invalid input
							console.log('');
							askForInput();
						};

						rl.once('line', handleShellChoice);
						return; // Don't ask for input again immediately

					case 'switch':
						// Legacy command - show deprecation notice and redirect
						console.log(
							`${colors.yellow}Note: 'switch' command is deprecated. Use 'switch-shell' instead.${colors.reset}`
						);
						console.log('');
						const legacyShells = showShellMenu();
						if (legacyShells && legacyShells.length > 0) {
							if (switchToShell(legacyShells[0].key, rl)) {
								return; // Don't continue with current process
							}
						}
						break;

					case 'q':
					case 'quit':
					case 'e':
					case 'exit':
						console.log(
							`${colors.dim}Exiting PM2 reload helper...${colors.reset}`
						);
						rl.close();
						process.exit(0);
						break;

					default:
						if (command) {
							console.log(
								`${colors.red}Unknown command: ${command}${colors.reset}`
							);
							console.log(
								`${colors.dim}Type 'help' to see available commands${colors.reset}`
							);
						}
						break;
				}
			} catch (error) {
				console.log(
					`${colors.red}Error executing command: ${error.message}${colors.reset}`
				);
			}

			console.log('');
			askForInput();
		});
	};

	askForInput();
}

// Main execution flow
async function main() {
	console.clear();

	// Step 1: Show PM2 status first
	showPM2Status();

	// Step 2: Check if config file was provided as argument
	if (providedConfigPath) {
		// Resolve path relative to user's current working directory
		const resolvedConfigPath = path.resolve(process.cwd(), providedConfigPath);

		console.log(
			`${colors.bold}${colors.brightCyan}📁 Using provided ecosystem config...${colors.reset}`
		);
		console.log(
			`${colors.dim}Config file: ${resolvedConfigPath}${colors.reset}`
		);

		// Check if provided file exists
		if (!fs.existsSync(resolvedConfigPath)) {
			console.log(
				`${colors.red}Error: Provided config file does not exist: ${resolvedConfigPath}${colors.reset}`
			);
			process.exit(1);
		}

		// Check if it's actually a file
		if (!fs.statSync(resolvedConfigPath).isFile()) {
			console.log(
				`${colors.red}Error: Provided path is not a file: ${resolvedConfigPath}${colors.reset}`
			);
			process.exit(1);
		}

		// Set up selectedConfig object
		selectedConfig = {
			index: 1,
			path: resolvedConfigPath,
			exists: true,
			label: '✅',
		};

		console.log(
			`${colors.green}✅ Using config: ${selectedConfig.path}${colors.reset}`
		);
		if (autoSync) {
			console.log(
				`${colors.dim}Auto-sync is enabled - will sync new apps after analysis${colors.reset}`
			);
		}
		await continueExecution();
		return;
	}

	// Step 3: Scan for ecosystem configs (original flow)
	console.log(
		`${colors.bold}${colors.brightCyan}🔍 Scanning for ecosystem.config.js files...${colors.reset}`
	);
	if (autoSync) {
		console.log(
			`${colors.dim}Auto-sync is enabled - will sync new apps after config selection${colors.reset}`
		);
	}

	const configs = scanEcosystemConfigs();
	const availableConfigs = configs.filter((config) => config.exists);

	if (availableConfigs.length === 0) {
		console.log(
			`${colors.red}No ecosystem.config.js files found in standard locations.${colors.reset}`
		);
		console.log(`${colors.dim}Searched paths:${colors.reset}`);
		configs.forEach((config) => {
			console.log(`  ${config.label} ${config.path}`);
		});
		console.log('');
		console.log(
			`${colors.yellow}Please create an ecosystem.config.js file or run this script from a directory containing one.${colors.reset}`
		);
		process.exit(1);
	}

	// Step 4: Select ecosystem config
	console.log(
		`${colors.brightGreen}Found ecosystem.config.js files:${colors.reset}`
	);
	availableConfigs.forEach((config) => {
		console.log(`  ${config.index}. ${config.path} ${config.label}`);
	});

	if (availableConfigs.length === 1) {
		// Auto-select if only one config found
		selectedConfig = availableConfigs[0];
		console.log(
			`${colors.green}Auto-selecting: ${selectedConfig.path}${colors.reset}`
		);
	} else {
		// Let user choose
		const readline = require('readline');
		const rl = readline.createInterface({
			input: process.stdin,
			output: process.stdout,
		});

		rl.question(
			`${colors.brightCyan}Select config file (1-${availableConfigs.length}): ${colors.reset}`,
			async (choice) => {
				const selectedIndex = parseInt(choice) - 1;
				if (selectedIndex < 0 || selectedIndex >= availableConfigs.length) {
					console.log(`${colors.red}Invalid selection${colors.reset}`);
					rl.close();
					process.exit(1);
				}

				selectedConfig = availableConfigs[selectedIndex];
				rl.close();
				await continueExecution();
			}
		);
		return;
	}

	await continueExecution();
}

async function continueExecution() {
	console.log(
		`${colors.dim}Loading ecosystem config: ${selectedConfig.path}${colors.reset}`
	);

	// Step 4: Load ecosystem config and compare with PM2
	ecosystemData = loadEcosystemConfig(selectedConfig.path);
	if (!ecosystemData) {
		console.log(`${colors.red}Failed to load ecosystem config${colors.reset}`);
		process.exit(1);
	}

	pm2Data = getCurrentPM2Data();
	comparisonResults = compareConfigWithPM2(ecosystemData, pm2Data);

	// Step 5: Display comparison results
	displayComparisonResults(comparisonResults);

	// Step 6: Auto-sync if --sync flag was provided
	if (autoSync) {
		console.log(
			`${colors.dim}Auto-sync enabled, running sync command...${colors.reset}`
		);
		console.log('');
		await syncNewApps(comparisonResults);
		console.log('');
		console.log(
			`${colors.green}✅ Auto-sync completed! You can continue with interactive commands.${colors.reset}`
		);
	}

	// Step 7: Show suggestions
	showSuggestions();

	// Step 8: Start interactive mode
	startInteractiveMode();
}

// Handle Ctrl+C gracefully
process.on('SIGINT', () => {
	console.log('');
	console.log(`${colors.dim}Exiting PM2 reload helper...${colors.reset}`);
	process.exit(0);
});

// Start the main execution
main().catch((error) => {
	console.error(`${colors.red}Error: ${error.message}${colors.reset}`);
	process.exit(1);
});
