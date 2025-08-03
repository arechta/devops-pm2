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
	black: '\x1b[1;30m', // Changed to bright black for better visibility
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
	bgYellow: '\x1b[43m',
	bgBlue: '\x1b[44m',
	bgMagenta: '\x1b[45m',
	bgCyan: '\x1b[46m',
};

// Available shell modes configuration
const availableShells = {
	'pm2-status': {
		name: 'PM2 Status',
		description: 'Advanced PM2 process management with file operations',
		script: 'pm2-status.js',
		args: ['--interactive'], // Force interactive mode
		current: true,
	},
	'pm2-reload': {
		name: 'PM2 Reload',
		description: 'Ecosystem configuration management and sync',
		script: 'pm2-reload.js',
		args: [], // No special args needed
		current: false,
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
		const path = require('path');
		const fs = require('fs');
		const shellPath = path.join(__dirname, shell.script);
		if (fs.existsSync(shellPath)) {
			rl.close();
			const { spawn } = require('child_process');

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

// Default columns matching pm2 status
const defaultColumns = [
	'id',
	'name',
	'namespace',
	'version',
	'mode',
	'pid',
	'uptime',
	'restart',
	'status',
	'port',
	'cpu',
	'mem',
	'user',
	'watching',
];
let columns = [...defaultColumns];
let sortBy = '';
let showCommands = false;
let interactiveMode = false;
let hideSuggestions = false;

// Terminal size detection
function getTerminalSize() {
	return {
		width: process.stdout.columns || 120,
		height: process.stdout.rows || 30,
	};
}

// Function to get visible text length (without color codes and hyperlink codes)
function getVisibleTextLength(text) {
	// Remove ANSI color codes and OSC 8 hyperlink codes for length calculation
	return text
		.replace(/\x1b\[[0-9;]*m/g, '') // Remove ANSI color codes
		.replace(/\x1b\]8;;.*?\x07/g, '') // Remove OSC 8 start codes
		.replace(/\x1b\]8;;\x07/g, '').length; // Remove OSC 8 end codes
}

// Function to truncate text to fit column width
function truncateText(text, maxWidth) {
	const visibleLength = getVisibleTextLength(text);
	if (visibleLength <= maxWidth) {
		return text;
	}
	// Leave space for ellipsis
	const ellipsis = '...';
	const availableWidth = maxWidth - ellipsis.length;
	if (availableWidth <= 0) {
		return ellipsis;
	}

	// For text with color codes and hyperlink codes, we need to truncate the visible part
	const visibleText = text
		.replace(/\x1b\[[0-9;]*m/g, '') // Remove ANSI color codes
		.replace(/\x1b\]8;;.*?\x07/g, '') // Remove OSC 8 start codes
		.replace(/\x1b\]8;;\x07/g, ''); // Remove OSC 8 end codes

	const truncatedVisible = visibleText.substring(0, availableWidth) + ellipsis;

	// For now, just return the truncated visible text without reconstructing codes
	// This is simpler and avoids complex code reconstruction
	return truncatedVisible;
}

// Function to determine which columns to show based on terminal width
function getResponsiveColumns(terminalWidth) {
	// Priority order: most important to least important
	const priorityColumns = [
		'id', // Always show - essential
		'name', // Always show - essential
		'namespace', // Always show - essential
		'status', // Always show - essential
		'port', // High priority - important for debugging
		'cpu', // High priority
		'mem', // High priority
		'pid', // Medium priority
		'uptime', // Medium priority
		'mode', // Medium priority
		'restart', // Low priority
		'version', // Low priority
		'user', // Very low priority
		'watching', // Very low priority
	];

	// Minimum width requirements for each column (with truncation)
	const columnWidths = {
		id: 5, // Increased spacing
		name: Math.min(35, Math.max(15, Math.floor(terminalWidth * 0.3))), // Responsive name width
		status: 9,
		port: 6, // Port numbers (e.g., "3000", "8080", "N/A")
		cpu: 7,
		mem: 9,
		pid: 7, // Increased spacing
		uptime: 9,
		mode: 14,
		restart: 4, // Increased spacing
		version: 11,
		namespace: 14,
		user: 7,
		watching: 11,
	};

	// Calculate border and separator overhead
	const borderOverhead = 2; // Left and right borders
	const separatorOverhead = (priorityColumns.length - 1) * 1; // "│" between columns

	let availableWidth = terminalWidth - borderOverhead - separatorOverhead;
	let selectedColumns = [];

	// Always include essential columns
	selectedColumns.push('id', 'name', 'namespace', 'status');
	availableWidth -=
		columnWidths['id'] +
		columnWidths['name'] +
		columnWidths['namespace'] +
		columnWidths['status'];

	// Add other columns based on available width
	for (const col of priorityColumns) {
		if (selectedColumns.includes(col)) continue; // Skip already selected

		if (availableWidth >= columnWidths[col]) {
			selectedColumns.push(col);
			availableWidth -= columnWidths[col];
		} else {
			// If we can't fit this column, stop adding more
			break;
		}
	}

	return selectedColumns;
}

// Parse CLI arguments
const args = process.argv.slice(2);

// Using standalone dialog helper script - no global state needed

// No special handling needed - using standalone dialog helper script

// Check for standalone dialog mode
if (
	args.includes('--dialog') ||
	args.includes('--tui') ||
	args.includes('--ui')
) {
	const path = require('path');
	const { spawn } = require('child_process');

	// Run dialog helper directly
	const helperPath = path.join(path.dirname(__filename), 'pm2-config.js');
	const dialogProcess = spawn('node', [helperPath, ...args], {
		stdio: 'inherit',
		cwd: process.cwd(),
	});

	dialogProcess.on('close', (code) => {
		process.exit(code);
	});

	dialogProcess.on('error', (error) => {
		console.error('Error running dialog helper:', error.message);
		process.exit(1);
	});

	return; // Don't continue with normal PM2 execution
}

for (let i = 0; i < args.length; i++) {
	switch (args[i]) {
		case '--sort':
			sortBy = args[i + 1];
			i++;
			break;
		case '--only-column':
			columns = args[i + 1].split(',');
			i++;
			break;
		case '--full':
			// Force full columns regardless of terminal size
			columns = [...defaultColumns];
			break;
		case '--compact':
			// Force compact mode
			columns = ['id', 'name', 'namespace', 'status', 'port', 'cpu', 'mem'];
			break;
		case '--list-cwd':
			// Show available commands for each process
			showCommands = true;
			break;
		case '-i':
		case '--i':
		case '--interactive':
			// Enable interactive mode
			interactiveMode = true;
			break;
		case '--hide-suggest':
			// Hide suggestion messages
			hideSuggestions = true;
			break;
		default:
			console.error(`Unknown parameter: ${args[i]}`);
			console.error(
				`Available options: --sort, --only-column, --full, --compact, --list-cwd, --interactive, --hide-suggest`
			);
			process.exit(1);
	}
}

// Function to format uptime
function formatUptime(uptime) {
	if (!uptime) return '0';
	const hours = Math.floor((Date.now() - uptime) / 1000 / 3600);
	return `${hours}h`;
}

// Function to get status color
function getStatusColor(status) {
	switch (status) {
		case 'online':
			return colors.brightGreen;
		case 'stopped':
			return colors.brightRed;
		case 'errored':
			return colors.brightRed;
		case 'stopping':
			return colors.brightYellow;
		case 'launching':
			return colors.brightYellow;
		default:
			return colors.white;
	}
}

// Function to get name prefix color
function getNamePrefixColor(name) {
	if (!name || typeof name !== 'string') return colors.white;

	const prefix = name.split(':')[0];
	switch (prefix) {
		case 'Middleware':
			return colors.brightBlue;
		case 'Module':
			return colors.brightGreen;
		case 'App':
			return colors.brightYellow;
		case 'Service':
			return colors.brightMagenta;
		case 'API':
			return colors.brightCyan;
		case 'Core':
			return colors.brightRed;
		default:
			return colors.white;
	}
}

// Function to analyze name prefixes and show summary
function analyzeNamePrefixes(data) {
	const prefixCounts = {};

	data.forEach((row) => {
		if (row.name && typeof row.name === 'string') {
			const prefix = row.name.split(':')[0];
			prefixCounts[prefix] = (prefixCounts[prefix] || 0) + 1;
		}
	});

	if (Object.keys(prefixCounts).length > 0) {
		console.log(`${colors.dim}Name prefix groups:${colors.reset}`);
		Object.entries(prefixCounts).forEach(([prefix, count]) => {
			const color = getNamePrefixColor(prefix);
			console.log(`  ${color}${prefix}${colors.reset}: ${count} items`);
		});
		console.log(''); // Empty line for spacing
	}
}

// Function to detect terminal support for hyperlinks
function supportsHyperlinks() {
	// Check if terminal supports hyperlinks by looking at common terminal types
	const term = process.env.TERM || '';
	const termProgram = process.env.TERM_PROGRAM || '';

	// Common terminals that support OSC 8
	const supportedTerms = [
		'xterm-256color',
		'xterm',
		'screen',
		'screen-256color',
		'tmux',
		'tmux-256color',
		'iTerm.app',
		'iTerm2',
	];

	return supportedTerms.some(
		(supported) => term.includes(supported) || termProgram.includes(supported)
	);
}

// Function to create clickable link
function createClickableLink(text, command) {
	// Check if we should use clickable links
	const useClickableLinks =
		process.env.PM2_CLICKABLE !== 'false' && supportsHyperlinks();

	if (useClickableLinks) {
		return `\x1b]8;;${command}\x07${text}\x1b]8;;\x07`;
	} else {
		// Fallback: Add a visual indicator that the text is clickable
		return `${text} ${colors.dim}[${command}]${colors.reset}`;
	}
}

// Function to show available commands for each process
function showProcessCommands(data) {
	console.log(
		`${colors.dim}Available commands for each process:${colors.reset}`
	);
	data.forEach((row) => {
		const command =
			row.cwd !== 'N/A' ? `cd "${row.cwd}"` : `pm2 show ${row.id}`;
		const prefix = getNamePrefixColor(row.name.split(':')[0]);
		const nameWithPrefix = formatNameWithColoredPrefix(
			row.name,
			row.cwd,
			row.id
		);

		console.log(
			`  ${colors.brightCyan}${row.id}${colors.reset}: ${nameWithPrefix} → ${colors.dim}${command}${colors.reset}`
		);
	});
	console.log(''); // Empty line for spacing
}

// Function to start interactive mode
function startInteractiveMode(data) {
	// Prevent multiple instances
	if (global.interactiveModeActive) {
		console.log(
			`${colors.yellow}Interactive mode is already active${colors.reset}`
		);
		return;
	}

	// Reset global flags
	global.interactiveModeActive = true;
	global.inSubProcess = false;

	// Clean up any existing readline interface
	if (global.currentRl) {
		try {
			if (!global.currentRl.closed) {
				global.currentRl.close();
			}
		} catch (error) {
			// Ignore errors if already closed
		}
		global.currentRl = null;
	}

	// Small delay to ensure cleanup is complete
	setTimeout(() => {
		startInteractiveModeInternal(data);
	}, 100);
}

// TUI Box Drawing Characters
const TUI_CHARS = {
	horizontal: '─',
	vertical: '│',
	topLeft: '┌',
	topRight: '┐',
	bottomLeft: '└',
	bottomRight: '┘',
	cross: '┼',
	teeUp: '┴',
	teeDown: '┬',
	teeLeft: '┤',
	teeRight: '├',
	double: '═',
	doubleVertical: '║',
	doubleTopLeft: '╔',
	doubleTopRight: '╗',
	doubleBottomLeft: '╚',
	doubleBottomRight: '╝',
};

// TUI Style config editor
function startEcosystemConfigEditorTUI(navigationState, rl, askForInput) {
	console.clear();

	// Draw main TUI window
	const width = 70;
	const height = 20;

	// Header
	console.log(
		`${colors.bold}${colors.brightBlue}${
			TUI_CHARS.doubleTopLeft
		}${TUI_CHARS.double.repeat(width - 2)}${TUI_CHARS.doubleTopRight}${
			colors.reset
		}`
	);
	console.log(
		`${colors.bold}${colors.brightBlue}${TUI_CHARS.doubleVertical}${
			colors.reset
		}${' '.repeat(18)}${colors.bold}${
			colors.brightWhite
		}PM2 Ecosystem Configuration${colors.reset}${' '.repeat(17)}${colors.bold}${
			colors.brightBlue
		}${TUI_CHARS.doubleVertical}${colors.reset}`
	);
	console.log(
		`${colors.bold}${colors.brightBlue}${
			TUI_CHARS.doubleBottomLeft
		}${TUI_CHARS.double.repeat(width - 2)}${TUI_CHARS.doubleBottomRight}${
			colors.reset
		}`
	);
	console.log('');

	// Scan for config files
	const configs = scanEcosystemConfigs(navigationState);

	// Create TUI menu
	drawTUIMenu(
		'Select Configuration File',
		configs.map((config) => ({
			label: `${config.path} ${config.label}`,
			value: config,
			enabled: config.exists,
		})),
		(selectedConfig) => {
			if (!selectedConfig || !selectedConfig.exists) {
				console.log(
					`${colors.red}Invalid selection or file does not exist${colors.reset}`
				);
				setTimeout(() => askForInput(), 1500);
				return;
			}

			// Load and show TUI editor for selected config
			showTUIConfigApps(selectedConfig.path, rl, askForInput);
		},
		() => {
			// Cancel callback
			console.clear();
			askForInput();
		}
	);
}

// Function to draw TUI style menu
function drawTUIMenu(title, items, selectCallback, cancelCallback) {
	let selectedIndex = 0;
	const maxDisplay = 12; // Max items to show at once
	let scrollOffset = 0;

	function redrawMenu() {
		// Clear previous menu area
		process.stdout.write('\x1b[H'); // Move cursor to home

		const width = 70;

		// Title box
		console.log(
			`${colors.brightCyan}${TUI_CHARS.topLeft}${TUI_CHARS.horizontal.repeat(
				width - 2
			)}${TUI_CHARS.topRight}${colors.reset}`
		);
		console.log(
			`${colors.brightCyan}${TUI_CHARS.vertical}${colors.reset} ${
				colors.bold
			}${title}${colors.reset}${' '.repeat(width - title.length - 4)} ${
				colors.brightCyan
			}${TUI_CHARS.vertical}${colors.reset}`
		);
		console.log(
			`${colors.brightCyan}${TUI_CHARS.teeRight}${TUI_CHARS.horizontal.repeat(
				width - 2
			)}${TUI_CHARS.teeLeft}${colors.reset}`
		);

		// Menu items
		const displayItems = items.slice(scrollOffset, scrollOffset + maxDisplay);
		displayItems.forEach((item, index) => {
			const globalIndex = scrollOffset + index;
			const isSelected = globalIndex === selectedIndex;
			const isEnabled = item.enabled !== false;

			let line = ' ';
			if (isSelected) {
				line += `${colors.bgWhite}${colors.black}`;
			} else if (!isEnabled) {
				line += `${colors.dim}`;
			}

			line += isSelected ? '► ' : '  ';
			line += item.label;

			// Pad to width
			const labelLength = item.label.length;
			const padding = width - labelLength - 6;
			line += ' '.repeat(Math.max(0, padding));

			if (isSelected) {
				line += `${colors.reset}`;
			} else if (!isEnabled) {
				line += `${colors.reset}`;
			}

			console.log(
				`${colors.brightCyan}${TUI_CHARS.vertical}${colors.reset}${line} ${colors.brightCyan}${TUI_CHARS.vertical}${colors.reset}`
			);
		});

		// Fill remaining space
		const remainingLines = maxDisplay - displayItems.length;
		for (let i = 0; i < remainingLines; i++) {
			console.log(
				`${colors.brightCyan}${TUI_CHARS.vertical}${colors.reset}${' '.repeat(
					width - 2
				)} ${colors.brightCyan}${TUI_CHARS.vertical}${colors.reset}`
			);
		}

		// Bottom border and instructions
		console.log(
			`${colors.brightCyan}${TUI_CHARS.bottomLeft}${TUI_CHARS.horizontal.repeat(
				width - 2
			)}${TUI_CHARS.bottomRight}${colors.reset}`
		);
		console.log('');
		console.log(
			`${colors.dim}Navigation: ↑/↓ Select, Enter Confirm, ESC/Q Cancel${colors.reset}`
		);
	}

	// Initial draw
	console.clear();
	redrawMenu();

	// Handle keyboard input
	if (process.stdin.isTTY) {
		process.stdin.setRawMode(true);
		process.stdin.resume();
		process.stdin.setEncoding('utf8');
	}

	const handleKeypress = (key) => {
		switch (key) {
			case '\u001b[A': // Up arrow
				selectedIndex = Math.max(0, selectedIndex - 1);
				if (selectedIndex < scrollOffset) {
					scrollOffset = selectedIndex;
				}
				redrawMenu();
				break;

			case '\u001b[B': // Down arrow
				selectedIndex = Math.min(items.length - 1, selectedIndex + 1);
				if (selectedIndex >= scrollOffset + maxDisplay) {
					scrollOffset = selectedIndex - maxDisplay + 1;
				}
				redrawMenu();
				break;

			case '\r': // Enter
			case '\n':
				process.stdin.removeListener('data', handleKeypress);
				if (process.stdin.isTTY) {
					process.stdin.setRawMode(false);
				}
				console.clear();
				selectCallback(items[selectedIndex].value);
				break;

			case '\u001b': // ESC
			case 'q':
			case 'Q':
				process.stdin.removeListener('data', handleKeypress);
				if (process.stdin.isTTY) {
					process.stdin.setRawMode(false);
				}
				console.clear();
				cancelCallback();
				break;
		}
	};

	process.stdin.on('data', handleKeypress);
}

// TUI for showing and editing config apps
function showTUIConfigApps(configPath, rl, askForInput) {
	const config = loadEcosystemConfig(configPath);

	if (!config || !config.apps || !Array.isArray(config.apps)) {
		console.log(
			`${colors.red}Invalid or empty ecosystem config${colors.reset}`
		);
		setTimeout(() => askForInput(), 1500);
		return;
	}

	const menuItems = config.apps.map((app, index) => ({
		label: `${app.name} (Instances: ${app.instances || 1}, NS: ${
			app.namespace || 'default'
		})`,
		value: { app, index },
		enabled: true,
	}));

	// Add special menu items
	menuItems.push(
		{ label: '--- Add New App ---', value: { action: 'add' }, enabled: true },
		{ label: '--- Save & Exit ---', value: { action: 'save' }, enabled: true },
		{
			label: '--- Exit Without Saving ---',
			value: { action: 'cancel' },
			enabled: true,
		}
	);

	drawTUIMenu(
		`Editing: ${configPath}`,
		menuItems,
		(selected) => {
			if (selected.action === 'add') {
				// Add new app with TUI
				addNewAppTUI(config, rl, () =>
					showTUIConfigApps(configPath, rl, askForInput)
				);
			} else if (selected.action === 'save') {
				saveEcosystemConfig(configPath, config);
				console.log(
					`${colors.green}Configuration saved successfully!${colors.reset}`
				);
				setTimeout(() => askForInput(), 1500);
			} else if (selected.action === 'cancel') {
				askForInput();
			} else {
				// Edit specific app with TUI
				editAppTUI(selected.app, rl, () =>
					showTUIConfigApps(configPath, rl, askForInput)
				);
			}
		},
		() => {
			askForInput();
		}
	);
}

// TUI for editing individual app
function editAppTUI(app, rl, returnCallback) {
	const editableProps = [
		{ key: 'name', label: 'Name', value: app.name },
		{ key: 'script', label: 'Script', value: app.script },
		{ key: 'cwd', label: 'Working Directory', value: app.cwd },
		{ key: 'instances', label: 'Instances', value: app.instances },
		{ key: 'exec_mode', label: 'Execution Mode', value: app.exec_mode },
		{ key: 'namespace', label: 'Namespace', value: app.namespace },
		{
			key: 'env.NODE_ENV',
			label: 'Node Environment',
			value: app.env?.NODE_ENV,
		},
	];

	const menuItems = editableProps.map((prop) => ({
		label: `${prop.label}: ${prop.value || 'N/A'}`,
		value: prop,
		enabled: true,
	}));

	// Add navigation items
	menuItems.push(
		{
			label: '--- Save & Return ---',
			value: { action: 'save' },
			enabled: true,
		},
		{
			label: '--- Return Without Saving ---',
			value: { action: 'cancel' },
			enabled: true,
		}
	);

	drawTUIMenu(
		`Editing App: ${app.name}`,
		menuItems,
		(selected) => {
			if (selected.action === 'save' || selected.action === 'cancel') {
				returnCallback();
			} else {
				// Edit property with simple input
				console.clear();
				console.log(
					`${colors.brightCyan}Editing: ${selected.label}${colors.reset}`
				);
				console.log(
					`${colors.dim}Current value: ${selected.value || 'N/A'}${
						colors.reset
					}`
				);
				console.log('');

				// Restore normal input mode
				if (process.stdin.isTTY) {
					process.stdin.setRawMode(false);
				}

				rl.question(
					`${colors.brightCyan}Enter new value (or press Enter to keep current): ${colors.reset}`,
					(newValue) => {
						if (newValue.trim()) {
							if (selected.key.includes('.')) {
								// Handle nested properties like env.PORT
								const [parent, child] = selected.key.split('.');
								if (!app[parent]) app[parent] = {};
								app[parent][child] = isNaN(newValue)
									? newValue
									: parseInt(newValue);
							} else {
								// Handle direct properties
								app[selected.key] = isNaN(newValue)
									? newValue
									: parseInt(newValue);
							}
							console.log(
								`${colors.green}Updated ${selected.label} to: ${newValue}${colors.reset}`
							);
						}

						setTimeout(() => editAppTUI(app, rl, returnCallback), 1000);
					}
				);
			}
		},
		() => {
			returnCallback();
		}
	);
}

// TUI for adding new app
function addNewAppTUI(config, rl, returnCallback) {
	console.clear();
	console.log(
		`${colors.bold}${colors.brightCyan}Adding New PM2 Application${colors.reset}`
	);
	console.log('');

	const newApp = {
		name: '',
		script: '',
		cwd: '',
		instances: 1,
		exec_mode: 'fork_mode',
		namespace: 'dev',
		env: {
			NODE_ENV: 'development',
		},
	};

	const questions = [
		{ key: 'name', label: 'App Name', required: true },
		{ key: 'script', label: 'Script Path', required: true },
		{ key: 'cwd', label: 'Working Directory', required: true },
		{ key: 'namespace', label: 'Namespace', required: false, default: 'dev' },
	];

	let currentQuestion = 0;

	function askNextQuestion() {
		if (currentQuestion >= questions.length) {
			config.apps.push(newApp);
			console.log(
				`${colors.green}New app "${newApp.name}" added successfully!${colors.reset}`
			);
			setTimeout(returnCallback, 2000);
			return;
		}

		const q = questions[currentQuestion];
		const prompt = `${colors.brightCyan}${q.label}${
			q.required ? ' (required)' : ''
		}:${colors.reset} `;

		rl.question(prompt, (answer) => {
			if (q.required && !answer.trim()) {
				console.log(`${colors.red}This field is required${colors.reset}`);
				askNextQuestion();
				return;
			}

			const value = answer.trim() || q.default || '';

			if (q.key.includes('.')) {
				const [parent, child] = q.key.split('.');
				if (!newApp[parent]) newApp[parent] = {};
				newApp[parent][child] = isNaN(value) ? value : parseInt(value);
			} else {
				newApp[q.key] = isNaN(value) ? value : parseInt(value);
			}

			currentQuestion++;
			askNextQuestion();
		});
	}

	askNextQuestion();
}

// Function to scan for ecosystem.config.js files
function scanEcosystemConfigs(navigationState) {
	const path = require('path');
	const fs = require('fs');

	const possiblePaths = [
		'/var/www/ecosystem.config.js',
		path.join(
			require('path').dirname(require.main.filename),
			'ecosystem.config.js'
		),
		'/home/root/.pm2/ecosystem.config.js',
	];

	// Add PM2 context path if in PM2 mode
	if (navigationState.isInPM2Context && navigationState.currentDirectory) {
		possiblePaths.push(
			path.join(navigationState.currentDirectory, 'ecosystem.config.js')
		);
	}

	const foundConfigs = [];
	possiblePaths.forEach((configPath, index) => {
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

// Parse metadata comments from config file
function parseMetadataComments(configPath) {
	const fs = require('fs');

	try {
		const fileContent = fs.readFileSync(configPath, 'utf8');
		const lines = fileContent.split('\n');
		const metadata = [];

		let currentMetadata = null;
		let inCommentBlock = false;
		let appIndex = 0;

		for (let i = 0; i < lines.length; i++) {
			const line = lines[i].trim();

			// Start of comment block
			if (line === '// ----') {
				if (!inCommentBlock) {
					inCommentBlock = true;
					currentMetadata = {
						name: '',
						type: '',
						usedBy: '',
						baseUrl: '',
					};
				} else {
					// End of comment block
					inCommentBlock = false;
					if (currentMetadata) {
						metadata[appIndex] = currentMetadata;
						appIndex++;
						currentMetadata = null;
					}
				}
			} else if (inCommentBlock && line.startsWith('//')) {
				// Parse metadata lines
				const cleanLine = line.replace('//', '').trim();
				if (cleanLine.startsWith('Name:')) {
					currentMetadata.name = cleanLine.replace('Name:', '').trim();
				} else if (cleanLine.startsWith('Type:')) {
					currentMetadata.type = cleanLine.replace('Type:', '').trim();
				} else if (cleanLine.startsWith('Used by:')) {
					let usedByValue = cleanLine.replace('Used by:', '').trim();
					// Handle different quote formats: "Enterprise, Consdoc" or 'Enterprise, Consdoc'
					if (
						(usedByValue.startsWith('"') && usedByValue.endsWith('"')) ||
						(usedByValue.startsWith("'") && usedByValue.endsWith("'"))
					) {
						usedByValue = usedByValue.slice(1, -1);
					}
					currentMetadata.usedBy = usedByValue;
				} else if (cleanLine.startsWith('Base URL:')) {
					currentMetadata.baseUrl = cleanLine.replace('Base URL:', '').trim();
				}
			}
		}

		return metadata;
	} catch (error) {
		return [];
	}
}

// Function to load and parse ecosystem config with metadata
function loadEcosystemConfig(configPath) {
	const fs = require('fs');

	if (!fs.existsSync(configPath)) {
		return null;
	}

	try {
		// Clear require cache to get fresh copy
		delete require.cache[require.resolve(configPath)];
		const config = require(configPath);

		// Parse and attach metadata to each app
		const metadata = parseMetadataComments(configPath);
		if (config && config.apps && Array.isArray(config.apps)) {
			config.apps.forEach((app, index) => {
				app._metadata = metadata[index] || {
					name: '',
					type: '',
					usedBy: '',
					baseUrl: '',
				};
			});
		}

		return config;
	} catch (error) {
		console.log(
			`${colors.red}Error loading config: ${error.message}${colors.reset}`
		);
		return null;
	}
}

// Auto-detect and validate inquirer from global npm packages (system-wide or nvm)
function detectGlobalInquirer() {
	const { execSync } = require('child_process');
	const path = require('path');
	const fs = require('fs');

	// Helper function to validate inquirer object
	function validateInquirer(inquirer, source) {
		if (!inquirer) return null;

		// Debug: Show what properties the inquirer object has
		const inquirerProps = Object.keys(inquirer);
		console.log(
			`${
				colors.dim
			}Debug: Inquirer object properties at ${source}: ${inquirerProps.join(
				', '
			)}${colors.reset}`
		);

		// Check if it has the prompt method
		if (typeof inquirer.prompt === 'function') {
			console.log(
				`${colors.dim}✅ Valid inquirer found: ${source}${colors.reset}`
			);
			return inquirer;
		}

		// Handle different inquirer versions/exports
		if (inquirer.default && typeof inquirer.default.prompt === 'function') {
			console.log(
				`${colors.dim}✅ Valid inquirer found (ES module): ${source}${colors.reset}`
			);
			return inquirer.default;
		}

		// Check if it's a newer version with different structure
		if (
			inquirer.createPromptModule &&
			typeof inquirer.createPromptModule === 'function'
		) {
			try {
				const prompt = inquirer.createPromptModule();
				console.log(
					`${colors.dim}✅ Valid inquirer found (prompt module): ${source}${colors.reset}`
				);
				return { prompt };
			} catch (e) {
				console.log(
					`${colors.dim}Error creating prompt module: ${e.message}${colors.reset}`
				);
			}
		}

		// Check if it's a different export structure
		if (inquirer.inquirer && typeof inquirer.inquirer.prompt === 'function') {
			console.log(
				`${colors.dim}✅ Valid inquirer found (nested): ${source}${colors.reset}`
			);
			return inquirer.inquirer;
		}

		console.log(
			`${colors.dim}❌ Invalid inquirer at ${source} - missing prompt method${colors.reset}`
		);
		console.log(
			`${colors.dim}Available methods: ${Object.keys(inquirer)
				.filter((key) => typeof inquirer[key] === 'function')
				.join(', ')}${colors.reset}`
		);
		return null;
	}

	try {
		// Method 1: Try direct require (works if inquirer is locally installed)
		const inquirer = require('inquirer');
		const validated = validateInquirer(inquirer, 'Local project installation');
		if (validated) return validated;
	} catch (localError) {
		// Continue to global detection
	}

	// Method 2: Detect global npm root and try to require from there
	try {
		const globalRoot = execSync('npm root -g', {
			encoding: 'utf8',
			stdio: 'pipe',
		}).trim();
		const globalInquirerPath = path.join(globalRoot, 'inquirer');

		if (fs.existsSync(globalInquirerPath)) {
			try {
				const inquirer = require(globalInquirerPath);
				const validated = validateInquirer(
					inquirer,
					`Global npm (${globalRoot})`
				);
				if (validated) return validated;
			} catch (requireError) {
				console.log(
					`${colors.dim}❌ Error requiring from ${globalInquirerPath}: ${requireError.message}${colors.reset}`
				);
			}
		}
	} catch (globalError) {
		// Continue to other methods
	}

	// Method 3: Try common global paths (system-wide and nvm)
	const commonPaths = [
		// Windows system-wide
		'C:\\Users\\' +
			(process.env.USERNAME || 'user') +
			'\\AppData\\Roaming\\npm\\node_modules\\inquirer',
		'C:\\Program Files\\nodejs\\node_modules\\inquirer',
		// Windows nvm paths
		process.env.NVM_HOME
			? path.join(process.env.NVM_HOME, 'node_modules', 'inquirer')
			: null,
		// Unix/Linux system-wide
		'/usr/local/lib/node_modules/inquirer',
		'/usr/lib/node_modules/inquirer',
		// Unix/Linux nvm paths (will be handled separately with dynamic version detection)
		process.env.HOME
			? path.join(process.env.HOME, '.nvm', 'lib', 'node_modules', 'inquirer')
			: null,
		process.env.HOME
			? path.join(
					process.env.HOME,
					'.npm-global',
					'lib',
					'node_modules',
					'inquirer'
			  )
			: null,
	].filter(Boolean);

	for (const inquirerPath of commonPaths) {
		try {
			if (fs.existsSync(inquirerPath)) {
				const inquirer = require(inquirerPath);
				const validated = validateInquirer(
					inquirer,
					`System path (${inquirerPath})`
				);
				if (validated) return validated;
			}
		} catch (pathError) {
			console.log(
				`${colors.dim}❌ Error requiring from ${inquirerPath}: ${pathError.message}${colors.reset}`
			);
			continue;
		}
	}

	// Method 4: Try to get nvm current version and check its global modules
	if (process.env.NVM_HOME || process.env.HOME) {
		try {
			const nodeVersion = execSync('node --version', {
				encoding: 'utf8',
				stdio: 'pipe',
			}).trim();
			const nvmPaths = [
				// Windows NVM
				process.env.NVM_HOME
					? path.join(
							process.env.NVM_HOME,
							nodeVersion,
							'node_modules',
							'inquirer'
					  )
					: null,
				// Unix NVM
				process.env.HOME
					? path.join(
							process.env.HOME,
							'.nvm',
							'versions',
							'node',
							nodeVersion,
							'lib',
							'node_modules',
							'inquirer'
					  )
					: null,
			].filter(Boolean);

			for (const nvmPath of nvmPaths) {
				try {
					if (fs.existsSync(nvmPath)) {
						const inquirer = require(nvmPath);
						const validated = validateInquirer(inquirer, `NVM (${nvmPath})`);
						if (validated) return validated;
					}
				} catch (nvmError) {
					console.log(
						`${colors.dim}❌ Error requiring from ${nvmPath}: ${nvmError.message}${colors.reset}`
					);
					continue;
				}
			}
		} catch (versionError) {
			// Continue to fallback
		}
	}

	return null;
}

// Test system dependencies and tools
function testSystemDependencies(askForInput) {
	console.log(
		`${colors.bold}${colors.brightCyan}🔧 System Dependencies & Tools Check${colors.reset}`
	);
	console.log('');

	const { execSync } = require('child_process');
	const os = require('os');
	const isWindows = os.platform() === 'win32';

	// Define tools to check with their commands and installation instructions
	const tools = [
		{
			name: 'Node.js',
			cmd: 'node --version',
			installWin:
				'Download from nodejs.org or use: winget install OpenJS.NodeJS',
			installLinux:
				'curl -fsSL https://deb.nodesource.com/setup_lts.x | sudo -E bash - && sudo apt-get install -y nodejs',
			required: true,
		},
		{
			name: 'npm',
			cmd: 'npm --version',
			installWin: 'Comes with Node.js',
			installLinux:
				'sudo apt install npm (Ubuntu/Debian) or sudo yum install npm (RHEL/CentOS)',
			required: true,
		},
		{
			name: 'PM2',
			cmd: 'pm2 --version',
			installWin: 'npm install -g pm2',
			installLinux: 'npm install -g pm2',
			required: true,
		},
		{
			name: 'Git',
			cmd: 'git --version',
			installWin: 'Download from git-scm.com or use: winget install Git.Git',
			installLinux:
				'sudo apt install git (Ubuntu/Debian) or sudo yum install git (RHEL/CentOS)',
			required: true,
		},
		{
			name: 'Dialog Utility',
			cmd: 'dialog --version',
			installWin: 'Not available on Windows (uses built-in dialogs instead)',
			installLinux:
				'sudo apt install dialog (Ubuntu/Debian) or sudo yum install dialog (RHEL/CentOS)',
			required: false,
		},
		{
			name: 'Inquirer (npm)',
			cmd: 'npm list -g inquirer',
			installWin: 'npm install -g inquirer@^8.0.0',
			installLinux: 'npm install -g inquirer@^8.0.0',
			required: false,
		},
	];

	// System commands that should be available
	const systemCommands = [
		{
			name: 'cd',
			cmd: isWindows ? 'cd /?' : 'which cd',
			builtin: true,
		},
		{
			name: 'ls/dir',
			cmd: isWindows ? 'dir /?' : 'which ls',
			builtin: true,
		},
		{
			name: 'pwd',
			cmd: isWindows ? 'echo %cd%' : 'which pwd',
			builtin: true,
		},
		{
			name: 'cp/copy',
			cmd: isWindows ? 'copy /?' : 'which cp',
			builtin: true,
		},
		{
			name: 'mv/move',
			cmd: isWindows ? 'move /?' : 'which mv',
			builtin: true,
		},
		{
			name: 'rm/del',
			cmd: isWindows ? 'del /?' : 'which rm',
			builtin: true,
		},
		{
			name: 'mkdir',
			cmd: isWindows ? 'mkdir /?' : 'which mkdir',
			builtin: true,
		},
		{
			name: 'touch',
			cmd: isWindows ? 'echo.' : 'which touch',
			builtin: !isWindows, // touch doesn't exist on Windows by default
		},
		{
			name: 'nano/notepad',
			cmd: isWindows ? 'notepad /?' : 'which nano',
			installWin: 'Built-in (notepad)',
			installLinux:
				'sudo apt install nano (Ubuntu/Debian) or sudo yum install nano (RHEL/CentOS)',
			builtin: isWindows,
		},
	];

	console.log(
		`${colors.brightYellow}📋 Required Tools & Dependencies:${colors.reset}`
	);
	console.log('');

	let allRequiredFound = true;
	let totalChecked = 0;
	let foundCount = 0;

	// Check main tools
	for (const tool of tools) {
		totalChecked++;
		try {
			let result;
			let version = '';

			if (tool.name === 'Inquirer (npm)') {
				// Special handling for inquirer
				try {
					result = execSync(tool.cmd, { encoding: 'utf8', stdio: 'pipe' });
					if (result.includes('inquirer@')) {
						const match = result.match(/inquirer@([\d\.]+)/);
						version = match ? match[1] : 'detected';
					} else {
						throw new Error('Not found');
					}
				} catch {
					// Try detecting through our detectGlobalInquirer function
					const inquirer = detectGlobalInquirer();
					if (inquirer) {
						version = 'detected (working)';
					} else {
						throw new Error('Not found');
					}
				}
			} else {
				result = execSync(tool.cmd, { encoding: 'utf8', stdio: 'pipe' });
				// Extract version from output
				const versionMatch = result.match(/v?(\d+\.[\d\.]+)/);
				version = versionMatch ? versionMatch[1] : 'detected';
			}

			console.log(
				`  ${colors.green}✅ ${tool.name}${colors.reset}${
					version ? ` ${colors.dim}(v${version})${colors.reset}` : ''
				}`
			);
			foundCount++;
		} catch (error) {
			const status = tool.required ? colors.red + '❌' : colors.yellow + '⚠️';
			console.log(
				`  ${status} ${tool.name}${colors.reset} ${colors.dim}(not found)${colors.reset}`
			);

			if (tool.required) {
				allRequiredFound = false;
				console.log(
					`    ${colors.dim}Install: ${
						isWindows ? tool.installWin : tool.installLinux
					}${colors.reset}`
				);
			} else {
				console.log(
					`    ${colors.dim}Optional: ${
						isWindows ? tool.installWin : tool.installLinux
					}${colors.reset}`
				);
			}
		}
	}

	console.log('');
	console.log(`${colors.brightYellow}🛠️  System Commands:${colors.reset}`);
	console.log('');

	// Check system commands
	for (const cmd of systemCommands) {
		totalChecked++;
		try {
			if (cmd.builtin && isWindows) {
				// Windows built-in commands
				console.log(
					`  ${colors.green}✅ ${cmd.name}${colors.reset} ${colors.dim}(built-in)${colors.reset}`
				);
				foundCount++;
			} else if (cmd.builtin && !isWindows) {
				// Unix built-in commands
				console.log(
					`  ${colors.green}✅ ${cmd.name}${colors.reset} ${colors.dim}(built-in)${colors.reset}`
				);
				foundCount++;
			} else {
				execSync(cmd.cmd, { encoding: 'utf8', stdio: 'pipe' });
				console.log(`  ${colors.green}✅ ${cmd.name}${colors.reset}`);
				foundCount++;
			}
		} catch (error) {
			if (cmd.name === 'touch' && isWindows) {
				console.log(
					`  ${colors.yellow}⚠️ ${cmd.name}${colors.reset} ${colors.dim}(Windows uses different commands)${colors.reset}`
				);
				foundCount++; // Don't count as missing on Windows
			} else {
				console.log(
					`  ${colors.red}❌ ${cmd.name}${colors.reset} ${colors.dim}(not found)${colors.reset}`
				);
				if (cmd.installWin || cmd.installLinux) {
					console.log(
						`    ${colors.dim}Install: ${
							isWindows ? cmd.installWin : cmd.installLinux
						}${colors.reset}`
					);
				}
			}
		}
	}

	console.log('');
	console.log(`${colors.brightCyan}📊 Summary:${colors.reset}`);
	console.log(
		`  Found: ${colors.green}${foundCount}${colors.reset}/${totalChecked} tools`
	);

	if (allRequiredFound) {
		console.log(
			`  ${colors.green}✅ All required dependencies are installed!${colors.reset}`
		);
	} else {
		console.log(
			`  ${colors.red}❌ Some required dependencies are missing${colors.reset}`
		);
	}

	console.log('');
	console.log(`${colors.brightYellow}💡 Platform Info:${colors.reset}`);
	console.log(
		`  OS: ${colors.cyan}${os.type()} ${os.release()}${colors.reset}`
	);
	console.log(`  Architecture: ${colors.cyan}${os.arch()}${colors.reset}`);
	console.log(`  Platform: ${colors.cyan}${os.platform()}${colors.reset}`);

	console.log('');
	console.log(
		`${colors.dim}Returning to PM2 interactive shell...${colors.reset}`
	);
	console.log('');

	setTimeout(() => {
		console.clear();
		askForInput();
	}, 5000);
}

// Removed old '--dialog-only' functions - now using standalone pm2-config.js

// Run dialog config editor in isolation, then restart interactive mode
function runDialogConfigEditorIsolated(navigationState) {
	const { spawn } = require('child_process');
	const path = require('path');

	// Use standalone dialog helper script (like test-dialog-menu.js)
	process.stdout.write('\x1b[0m'); // Reset all formatting

	const helperPath = path.join(path.dirname(__filename), 'pm2-config.js');
	const dialogProcess = spawn(
		'node',
		[helperPath, JSON.stringify(navigationState)],
		{
			stdio: 'inherit',
			cwd: navigationState.currentDirectory,
		}
	);

	dialogProcess.on('close', (code) => {
		// Clear any color codes that might interfere
		process.stdout.write('\x1b[0m');

		// Restart PM2 interactive mode
		startInteractiveModeInternal();
	});

	dialogProcess.on('error', (error) => {
		// Clear any color codes that might interfere
		process.stdout.write('\x1b[0m');
		startInteractiveModeInternal();
	});
}

// Check if dialog utility is available on the system
function isDialogAvailable() {
	const { execSync } = require('child_process');
	const os = require('os');

	try {
		// Use appropriate command based on OS
		if (os.platform() === 'win32') {
			execSync('where dialog', { stdio: 'pipe' });
		} else {
			execSync('which dialog', { stdio: 'pipe' });
		}
		return true;
	} catch (error) {
		try {
			// Try alternative check - directly test dialog
			execSync('dialog --version', { stdio: 'pipe' });
			return true;
		} catch (secondError) {
			return false;
		}
	}
}

// Interactive ecosystem config editor with multiple interface options
async function startEcosystemConfigEditor(
	navigationState,
	rl,
	askForInput,
	useDialog = false
) {
	// Check for dialog utility if requested
	if (useDialog) {
		if (isDialogAvailable()) {
			console.log(
				`${colors.green}✅ Using dialog utility for TUI experience${colors.reset}`
			);
			console.log('');
			await startEcosystemConfigEditorDialog(navigationState, rl, askForInput);
			return;
		} else {
			console.log(
				`${colors.yellow}⚠️  Dialog utility not found on system${colors.reset}`
			);
			console.log(
				`${colors.dim}   Install on Ubuntu/Debian: sudo apt install dialog${colors.reset}`
			);
			console.log(
				`${colors.dim}   Install on RHEL/CentOS: sudo yum install dialog${colors.reset}`
			);
			console.log(
				`${colors.dim}   Install on macOS: brew install dialog${colors.reset}`
			);
			console.log(
				`${colors.dim}   Falling back to inquirer/basic interface...${colors.reset}`
			);
			console.log('');
		}
	}

	// Auto-detect inquirer from global or local packages
	const inquirer = detectGlobalInquirer();

	if (inquirer) {
		console.log(
			`${colors.green}✅ Using inquirer for enhanced TUI experience${colors.reset}`
		);
		console.log('');
		startEcosystemConfigEditorInquirer(
			navigationState,
			rl,
			askForInput,
			inquirer
		);
	} else {
		// Inquirer not available, use basic implementation
		console.log(
			`${colors.yellow}💡 Enhanced TUI requires inquirer package${colors.reset}`
		);
		console.log(
			`${colors.dim}   Install compatible version: npm install -g inquirer@^8.0.0${colors.reset}`
		);
		console.log(
			`${colors.dim}   Or locally: npm install inquirer@^8.0.0${colors.reset}`
		);
		console.log(
			`${colors.dim}   Note: Inquirer v9+ uses ES modules which may cause issues${colors.reset}`
		);
		console.log(
			`${colors.dim}   Alternative: Use 'c --dialog' for dialog utility interface${colors.reset}`
		);
		console.log(
			`${colors.dim}   Falling back to basic text interface...${colors.reset}`
		);
		console.log('');
		startEcosystemConfigEditorBasic(navigationState, rl, askForInput);
	}
}

// Dialog utility-based config editor
async function startEcosystemConfigEditorDialog(
	navigationState,
	rl,
	askForInput
) {
	const { execSync } = require('child_process');
	const fs = require('fs');

	// Scan for config files
	const configs = scanEcosystemConfigs(navigationState);
	const availableConfigs = configs.filter((config) => config.exists);

	if (availableConfigs.length === 0) {
		execSync(
			`dialog --title "PM2 Config Editor" --msgbox "No ecosystem.config.js files found in standard locations." 6 50`,
			{ stdio: 'inherit' }
		);
		askForInput();
		return;
	}

	// Create menu options for config files
	const menuItems = availableConfigs
		.map((config, index) => `${index + 1} "${config.path} ${config.label}"`)
		.join(' ');

	try {
		// Store current SIGINT handlers and restore default behavior for dialog
		const currentSigintHandlers = process.listeners('SIGINT').slice();
		process.removeAllListeners('SIGINT');

		// Temporarily close readline to allow dialog to take control
		rl.pause();

		const result = execSync(
			`dialog --title "PM2 Ecosystem Configuration Editor" --menu "Select configuration file to edit:" 15 80 ${availableConfigs.length} ${menuItems} 2>&1`,
			{ encoding: 'utf8', stdio: ['inherit', 'pipe', 'pipe'] }
		);

		const selectedIndex = parseInt(result.trim()) - 1;
		const selectedConfig = availableConfigs[selectedIndex];

		// Resume readline and restore SIGINT handlers
		rl.resume();
		currentSigintHandlers.forEach((handler) => process.on('SIGINT', handler));

		if (selectedConfig && selectedConfig.exists) {
			await editEcosystemConfigDialog(selectedConfig.path, rl, askForInput);
		} else {
			askForInput();
		}
	} catch (error) {
		// Resume readline and restore SIGINT handlers in case of error
		rl.resume();
		currentSigintHandlers.forEach((handler) => process.on('SIGINT', handler));
		// User cancelled or error occurred
		askForInput();
	}
}

// Edit ecosystem config using dialog
async function editEcosystemConfigDialog(configPath, rl, askForInput) {
	const { execSync } = require('child_process');
	const config = loadEcosystemConfig(configPath);

	if (!config || !config.apps || !Array.isArray(config.apps)) {
		execSync(
			`dialog --title "Error" --msgbox "Invalid or empty ecosystem config file." 6 50`,
			{ stdio: 'inherit' }
		);
		askForInput();
		return;
	}

	async function showMainMenu() {
		// Create menu items for apps - build as array, not string
		const menuItems = [];

		// Add app items
		config.apps.forEach((app, index) => {
			menuItems.push((index + 1).toString());
			menuItems.push(
				`Edit: ${app.name} (Instances: ${app.instances || 1}, NS: ${
					app.namespace || 'default'
				})`
			);
		});

		// Add extra menu items
		menuItems.push((config.apps.length + 1).toString());
		menuItems.push('Add New App');
		menuItems.push((config.apps.length + 2).toString());
		menuItems.push('Save & Exit');
		menuItems.push((config.apps.length + 3).toString());
		menuItems.push('Exit Without Saving');

		const menuHeight = Math.min(15, config.apps.length + 6);
		const totalItems = config.apps.length + 3;

		try {
			// Store current SIGINT handlers and restore default behavior for dialog
			const currentSigintHandlers = process.listeners('SIGINT').slice();
			process.removeAllListeners('SIGINT');

			// Temporarily pause readline to allow dialog to take control
			rl.pause();

			// Use spawn instead of execSync for better dialog handling
			const { spawn } = require('child_process');
			const dialogArgs = [
				'--title',
				`Editing: ${configPath}`,
				'--menu',
				`Found ${config.apps.length} apps. What would you like to do?`,
				menuHeight.toString(),
				'80',
				totalItems.toString(),
				...menuItems,
			];

			const dialogProcess = spawn('dialog', dialogArgs, {
				stdio: ['inherit', 'inherit', 'pipe'],
			});

			dialogProcess.on('error', (error) => {
				console.log('Dialog process error:', error);
			});

			let dialogOutput = '';
			dialogProcess.stderr.on('data', (data) => {
				dialogOutput += data.toString();
			});

			await new Promise((resolve) => {
				dialogProcess.on('close', async (code) => {
					// Resume readline and restore SIGINT handlers
					rl.resume();
					currentSigintHandlers.forEach((handler) =>
						process.on('SIGINT', handler)
					);

					if (code === 0) {
						const choice = parseInt(dialogOutput.trim());

						if (choice <= config.apps.length) {
							// Edit specific app
							editAppDialog(
								config.apps[choice - 1],
								config,
								configPath,
								rl,
								askForInput,
								showMainMenu
							);
						} else if (choice === config.apps.length + 1) {
							// Add new app
							addNewAppDialog(
								config,
								configPath,
								rl,
								askForInput,
								showMainMenu
							);
						} else if (choice === config.apps.length + 2) {
							// Save & Exit
							if (saveEcosystemConfig(configPath, config)) {
								execSync(
									`dialog --title "Success" --msgbox "Configuration saved successfully!" 6 40`,
									{ stdio: 'inherit' }
								);
							} else {
								execSync(
									`dialog --title "Error" --msgbox "Failed to save configuration!" 6 40`,
									{ stdio: 'inherit' }
								);
							}
							askForInput();
						} else if (choice === config.apps.length + 3) {
							// Exit without saving
							try {
								execSync(
									`dialog --title "Confirm" --yesno "Exit without saving changes?" 6 40`,
									{ stdio: 'inherit' }
								);
								askForInput();
							} catch (noError) {
								// User chose No, return to menu
								await showMainMenu();
							}
						}
					} else {
						// User cancelled or dialog failed
						askForInput();
					}
					resolve();
				});
			});
		} catch (error) {
			// Resume readline and restore SIGINT handlers in case of error
			rl.resume();
			currentSigintHandlers.forEach((handler) => process.on('SIGINT', handler));
			// User cancelled
			askForInput();
		}
	}

	await showMainMenu();
}

// Dialog functions moved to pm2-config.js

// All dialog functions moved to pm2-config.js

// Safe wrapper for inquirer.prompt with proper readline interface management
function safeInquirerPrompt(
	inquirer,
	questions,
	successCallback,
	errorCallback,
	mainRl
) {
	try {
		if (!inquirer || typeof inquirer.prompt !== 'function') {
			throw new Error('inquirer.prompt is not available or not a function');
		}

		// Store reference to original process properties to restore later
		const originalTitle = process.title;
		const originalStdout = process.stdout.write;

		// Temporarily pause the main readline interface if available
		if (mainRl && typeof mainRl.pause === 'function') {
			mainRl.pause();
		}

		// Set up a cleanup function
		const cleanup = () => {
			// Restore original process properties
			process.title = originalTitle;
			process.stdout.write = originalStdout;

			// Resume the main readline interface
			if (mainRl && typeof mainRl.resume === 'function') {
				mainRl.resume();
			}
		};

		inquirer
			.prompt(questions)
			.then((answers) => {
				cleanup();
				if (successCallback) successCallback(answers);
			})
			.catch((error) => {
				cleanup();
				console.log(
					`${colors.red}Inquirer error: ${error.message}${colors.reset}`
				);
				if (errorCallback) errorCallback(error);
			});
	} catch (syncError) {
		// Resume the main readline interface on sync error
		if (mainRl && typeof mainRl.resume === 'function') {
			mainRl.resume();
		}
		console.log(
			`${colors.red}Inquirer setup error: ${syncError.message}${colors.reset}`
		);
		console.log(
			`${colors.yellow}Falling back to basic text interface...${colors.reset}`
		);
		if (errorCallback) errorCallback(syncError);
	}
}

// Enhanced config editor using inquirer
function startEcosystemConfigEditorInquirer(
	navigationState,
	rl,
	askForInput,
	inquirer
) {
	console.clear();
	console.log(
		`${colors.bold}${colors.brightCyan}📋 PM2 Ecosystem Configuration Editor${colors.reset}`
	);
	console.log('');

	// Scan for config files
	const configs = scanEcosystemConfigs(navigationState);
	const availableConfigs = configs.filter((config) => config.exists);

	if (availableConfigs.length === 0) {
		console.log(
			`${colors.red}No ecosystem.config.js files found${colors.reset}`
		);
		console.log(
			`${colors.dim}Returning to PM2 interactive shell...${colors.reset}`
		);
		// Immediately return to main shell
		process.nextTick(() => {
			console.clear();
			// Ensure we're using the original readline interface
			if (rl && typeof rl.resume === 'function') {
				rl.resume();
			}
			askForInput();
		});
		return;
	}

	const questions = [
		{
			type: 'list',
			name: 'configFile',
			message: 'Select configuration file to edit:',
			choices: availableConfigs.map((config) => ({
				name: `${config.path} ${config.label}`,
				value: config.path,
			})),
			pageSize: 10,
		},
	];

	safeInquirerPrompt(
		inquirer,
		questions,
		(answers) => {
			editEcosystemConfigInquirer(
				answers.configFile,
				askForInput,
				inquirer,
				rl
			);
		},
		(error) => {
			console.log(
				`${colors.yellow}Config file selection failed, switching to basic text interface${colors.reset}`
			);
			console.log('');
			startEcosystemConfigEditorBasic(navigationState, rl, askForInput);
		},
		rl
	);
}

// Edit config using inquirer
function editEcosystemConfigInquirer(configPath, askForInput, inquirer, rl) {
	const config = loadEcosystemConfig(configPath);

	if (!config || !config.apps || !Array.isArray(config.apps)) {
		console.log(
			`${colors.red}Invalid or empty ecosystem config${colors.reset}`
		);
		console.log(
			`${colors.dim}Returning to PM2 interactive shell...${colors.reset}`
		);
		// Immediately return to main shell
		process.nextTick(() => {
			console.clear();
			// Ensure we're using the original readline interface
			if (rl && typeof rl.resume === 'function') {
				rl.resume();
			}
			askForInput();
		});
		return;
	}

	function showMainMenu() {
		console.clear();
		console.log(
			`${colors.bold}${colors.brightCyan}Editing: ${configPath}${colors.reset}`
		);
		console.log(`${colors.dim}Found ${config.apps.length} apps${colors.reset}`);
		console.log('');

		const choices = [
			...config.apps.map((app, index) => ({
				name: `${app.name} (Instances: ${app.instances || 1}, NS: ${
					app.namespace || 'default'
				})`,
				value: { action: 'edit', index },
			})),
			{ name: '────────────────', value: { action: 'separator' } },
			{ name: '➕ Add New App', value: { action: 'add' } },
			{ name: '💾 Save & Exit', value: { action: 'save' } },
			{ name: '🚫 Exit Without Saving', value: { action: 'cancel' } },
		];

		const questions = [
			{
				type: 'list',
				name: 'choice',
				message: 'What would you like to do?',
				choices: choices,
				pageSize: 15,
			},
		];

		safeInquirerPrompt(
			inquirer,
			questions,
			(answers) => {
				const choice = answers.choice;

				if (choice.action === 'separator') {
					showMainMenu(); // Ignore separator selection
					return;
				}

				switch (choice.action) {
					case 'edit':
						editAppInquirer(
							config.apps[choice.index],
							showMainMenu,
							inquirer,
							rl
						);
						break;
					case 'add':
						addNewAppInquirer(config, showMainMenu, inquirer, rl);
						break;
					case 'save':
						if (saveEcosystemConfig(configPath, config)) {
							console.log(
								`${colors.green}✅ Configuration saved successfully!${colors.reset}`
							);
						} else {
							console.log(
								`${colors.red}❌ Failed to save configuration${colors.reset}`
							);
						}
						console.log(
							`${colors.dim}Returning to PM2 interactive shell...${colors.reset}`
						);
						console.log('');
						// Immediately return to main shell
						process.nextTick(() => {
							console.clear();
							// Ensure we're using the original readline interface
							if (rl && typeof rl.resume === 'function') {
								rl.resume();
							}
							askForInput();
						});
						return; // Ensure we don't continue processing
					case 'cancel':
						console.log(
							`${colors.yellow}Cancelled without saving${colors.reset}`
						);
						console.log(
							`${colors.dim}Returning to PM2 interactive shell...${colors.reset}`
						);
						console.log('');
						// Immediately return to main shell
						process.nextTick(() => {
							console.clear();
							// Ensure we're using the original readline interface
							if (rl && typeof rl.resume === 'function') {
								rl.resume();
							}
							askForInput();
						});
						return; // Ensure we don't continue processing
				}
			},
			(error) => {
				console.log(
					`${colors.red}Inquirer error in main menu: ${error.message}${colors.reset}`
				);
				console.log(
					`${colors.yellow}Returning to PM2 interactive shell...${colors.reset}`
				);
				// Immediately return to main shell
				process.nextTick(() => {
					console.clear();
					// Ensure we're using the original readline interface
					if (rl && typeof rl.resume === 'function') {
						rl.resume();
					}
					askForInput();
				});
			},
			rl
		);
	}

	showMainMenu();
}

// Edit individual app using inquirer
function editAppInquirer(app, returnCallback, inquirer, rl) {
	// Initialize metadata if not present
	if (!app._metadata) {
		app._metadata = {
			name: '',
			type: '',
			usedBy: '',
			baseUrl: '',
		};
	}

	function showAppEditMenu() {
		console.clear();
		console.log(
			`${colors.bold}${colors.brightCyan}Editing App: ${app.name}${colors.reset}`
		);
		console.log('');

		const editableProps = [
			// Regular app fields
			{ key: 'name', label: 'Name', value: app.name },
			{ key: 'script', label: 'Script', value: app.script },
			{ key: 'cwd', label: 'Working Directory', value: app.cwd },
			{ key: 'instances', label: 'Instances', value: app.instances },
			{ key: 'exec_mode', label: 'Execution Mode', value: app.exec_mode },
			{ key: 'namespace', label: 'Namespace', value: app.namespace },
			{
				key: 'env.NODE_ENV',
				label: 'Node Environment',
				value: app.env?.NODE_ENV,
			},

			// Metadata fields (optional) - at bottom
			{
				key: '_metadata.name',
				label: 'Metadata Name (Optional)',
				value: app._metadata.name,
				isMetadata: true,
			},
			{
				key: '_metadata.type',
				label: 'Metadata Type (Optional)',
				value: app._metadata.type,
				isMetadata: true,
			},
			{
				key: '_metadata.usedBy',
				label: 'Metadata Used By (comma-sep)',
				value: app._metadata.usedBy,
				isMetadata: true,
			},
			{
				key: '_metadata.baseUrl',
				label: 'Metadata Base URL (Optional)',
				value: app._metadata.baseUrl,
				isMetadata: true,
			},
		];

		const choices = [
			...editableProps.map((prop) => ({
				name: `${prop.label}: ${colors.dim}${prop.value || 'N/A'}${
					colors.reset
				}`,
				value: prop,
			})),
			{ name: '────────────────', value: { action: 'separator' } },
			{ name: '⬅️  Return to Main Menu', value: { action: 'return' } },
		];

		const questions = [
			{
				type: 'list',
				name: 'property',
				message: 'Select property to edit:',
				choices: choices,
				pageSize: 12,
			},
		];

		safeInquirerPrompt(
			inquirer,
			questions,
			(answers) => {
				if (answers.property.action === 'return') {
					returnCallback();
					return;
				}

				if (answers.property.action === 'separator') {
					showAppEditMenu(); // Ignore separator selection
					return;
				}

				const prop = answers.property;

				// Special prompt for metadata Used By field
				let promptMessage = `Enter new value for ${prop.label}:`;
				if (prop.key === '_metadata.usedBy') {
					promptMessage = `Enter new value for ${prop.label}:\n${colors.dim}(Multiple values can be separated by commas, e.g: Enterprise, Consdoc)${colors.reset}`;
				}

				const valueQuestions = [
					{
						type: 'input',
						name: 'newValue',
						message: promptMessage,
						default: prop.value || '',
					},
				];

				safeInquirerPrompt(
					inquirer,
					valueQuestions,
					(valueAnswers) => {
						const newValue = valueAnswers.newValue;

						if (newValue.trim() || prop.isMetadata) {
							if (prop.key.startsWith('_metadata.')) {
								// Handle metadata properties
								const metadataField = prop.key.split('.')[1];
								app._metadata[metadataField] = newValue.trim();
								console.log(
									`${colors.green}✅ Updated ${
										prop.label
									} to: ${newValue.trim()}${colors.reset}`
								);
							} else if (prop.key.includes('.')) {
								// Handle nested properties like env.PORT
								const [parent, child] = prop.key.split('.');
								if (!app[parent]) app[parent] = {};
								app[parent][child] = isNaN(newValue)
									? newValue
									: parseInt(newValue);
								console.log(
									`${colors.green}✅ Updated ${prop.label} to: ${newValue}${colors.reset}`
								);
							} else {
								// Handle direct properties
								app[prop.key] = isNaN(newValue) ? newValue : parseInt(newValue);
								console.log(
									`${colors.green}✅ Updated ${prop.label} to: ${newValue}${colors.reset}`
								);
							}
						}

						setTimeout(showAppEditMenu, 1000);
					},
					(error) => {
						console.log(
							`${colors.red}Error updating property: ${error.message}${colors.reset}`
						);
						setTimeout(showAppEditMenu, 1500);
					},
					rl
				);
			},
			(error) => {
				console.log(
					`${colors.red}Error in app edit menu: ${error.message}${colors.reset}`
				);
				console.log(
					`${colors.yellow}Returning to config main menu...${colors.reset}`
				);
				setTimeout(() => {
					console.clear();
					returnCallback();
				}, 1500);
			},
			rl
		);
	}

	showAppEditMenu();
}

// Add new app using inquirer
function addNewAppInquirer(config, returnCallback, inquirer, rl) {
	console.clear();
	console.log(
		`${colors.bold}${colors.brightCyan}Adding New PM2 Application${colors.reset}`
	);
	console.log('');

	const questions = [
		// Required app fields first
		{
			type: 'input',
			name: 'name',
			message: 'App Name:',
			validate: (input) => (input.trim() ? true : 'App name is required'),
		},
		{
			type: 'input',
			name: 'script',
			message: 'Script Path:',
			validate: (input) => (input.trim() ? true : 'Script path is required'),
		},
		{
			type: 'input',
			name: 'cwd',
			message: 'Working Directory:',
			validate: (input) =>
				input.trim() ? true : 'Working directory is required',
		},

		{
			type: 'list',
			name: 'namespace',
			message: 'Namespace:',
			choices: ['dev', 'staging', 'production'],
			default: 'dev',
		},
		{
			type: 'list',
			name: 'exec_mode',
			message: 'Execution Mode:',
			choices: ['fork_mode', 'cluster_mode'],
			default: 'fork_mode',
		},
		{
			type: 'number',
			name: 'instances',
			message: 'Instances:',
			default: 1,
		},

		// Metadata fields (optional) at bottom
		{
			type: 'input',
			name: 'metaName',
			message: 'Meta Name (optional):',
			default: '',
		},
		{
			type: 'input',
			name: 'metaType',
			message: 'Meta Type (optional):',
			default: '',
		},
		{
			type: 'input',
			name: 'metaUsedBy',
			message:
				'Meta Used By (comma-sep, optional):\n(Multiple values can be separated by commas, e.g: Enterprise, Consdoc)',
			default: '',
		},
		{
			type: 'input',
			name: 'metaBaseUrl',
			message: 'Meta Base URL (optional):',
			default: '',
		},
	];

	safeInquirerPrompt(
		inquirer,
		questions,
		(answers) => {
			const newApp = {
				name: answers.name,
				script: answers.script,
				cwd: answers.cwd,
				instances: answers.instances,
				exec_mode: answers.exec_mode,
				namespace: answers.namespace,
				env: {
					NODE_ENV: 'development',
				},
				_metadata: {
					name: answers.metaName || '',
					type: answers.metaType || '',
					usedBy: answers.metaUsedBy || '',
					baseUrl: answers.metaBaseUrl || '',
				},
			};

			config.apps.push(newApp);
			console.log(
				`${colors.green}✅ New app "${newApp.name}" added successfully!${colors.reset}`
			);
			setTimeout(returnCallback, 1500);
		},
		(error) => {
			console.log(
				`${colors.red}Error adding new app: ${error.message}${colors.reset}`
			);
			console.log(
				`${colors.yellow}Returning to config main menu...${colors.reset}`
			);
			setTimeout(() => {
				console.clear();
				returnCallback();
			}, 1500);
		},
		rl
	);
}

// Basic config editor (fallback when inquirer not available)
function startEcosystemConfigEditorBasic(navigationState, rl, askForInput) {
	console.log(
		`${colors.bold}${colors.brightCyan}📋 PM2 Ecosystem Configuration Editor${colors.reset}`
	);
	console.log('');

	// Scan for config files
	const configs = scanEcosystemConfigs(navigationState);
	console.log(`${colors.brightGreen}Found configuration files:${colors.reset}`);

	configs.forEach((config) => {
		console.log(`  ${config.index}. ${config.path} ${config.label}`);
	});

	console.log('');
	console.log(
		`${colors.dim}Select config file to edit, or 'q' to return:${colors.reset}`
	);

	rl.question(`${colors.brightCyan}Choice: ${colors.reset}`, (choice) => {
		if (choice.toLowerCase() === 'q') {
			console.log('');
			askForInput();
			return;
		}

		const selectedIndex = parseInt(choice) - 1;
		if (selectedIndex < 0 || selectedIndex >= configs.length) {
			console.log(`${colors.red}Invalid selection${colors.reset}`);
			console.log('');
			askForInput();
			return;
		}

		const selectedConfig = configs[selectedIndex];
		if (!selectedConfig.exists) {
			console.log(
				`${colors.red}Config file does not exist: ${selectedConfig.path}${colors.reset}`
			);
			console.log('');
			askForInput();
			return;
		}

		// Load and edit the config
		editEcosystemConfig(selectedConfig.path, rl, askForInput);
	});
}

// Function to edit specific ecosystem config
function editEcosystemConfig(
	configPath,
	rl,
	askForInput,
	existingConfig = null
) {
	// Use existing config if provided, otherwise load from file
	const config = existingConfig || loadEcosystemConfig(configPath);

	if (!config || !config.apps || !Array.isArray(config.apps)) {
		console.log(
			`${colors.red}Invalid or empty ecosystem config${colors.reset}`
		);
		console.log('');
		askForInput();
		return;
	}

	function showConfigMenu() {
		console.clear();
		console.log(
			`${colors.bold}${colors.brightCyan}Editing: ${configPath}${colors.reset}`
		);
		console.log('');

		// Show apps list
		console.log(`${colors.brightGreen}Apps in configuration:${colors.reset}`);
		config.apps.forEach((app, index) => {
			const instances = app.instances || 1;
			const status = app.namespace || 'default';
			console.log(
				`  ${index + 1}. ${colors.brightCyan}${app.name}${colors.reset} ${
					colors.dim
				}(Instances: ${instances}, NS: ${status})${colors.reset}`
			);
		});

		console.log('');
		console.log(
			`${colors.dim}Commands: [1-${config.apps.length}] edit app, 'a' add app, 's' save & exit, 'q' quit without saving${colors.reset}`
		);

		rl.question(`${colors.brightCyan}Choice: ${colors.reset}`, (choice) => {
			if (choice.toLowerCase() === 'q') {
				console.log(`${colors.yellow}Cancelled without saving${colors.reset}`);
				console.log('');
				askForInput();
				return;
			}

			if (choice.toLowerCase() === 's') {
				// Save config
				if (saveEcosystemConfig(configPath, config)) {
					console.log(
						`${colors.green}Configuration saved successfully!${colors.reset}`
					);
				} else {
					console.log(
						`${colors.red}Failed to save configuration!${colors.reset}`
					);
				}
				console.log('');
				askForInput();
				return;
			}

			if (choice.toLowerCase() === 'a') {
				// Add new app - pass the current config to maintain state
				addNewApp(config, rl, () => {
					// Return to menu with the updated config (don't reload from file)
					showConfigMenu();
				});
				return;
			}

			// Edit specific app
			const appIndex = parseInt(choice) - 1;
			if (appIndex < 0 || appIndex >= config.apps.length) {
				console.log(`${colors.red}Invalid app selection${colors.reset}`);
				setTimeout(showConfigMenu, 1000);
				return;
			}

			editApp(config.apps[appIndex], rl, () => {
				// Return to menu with the updated config (don't reload from file)
				showConfigMenu();
			});
		});
	}

	showConfigMenu();
}

// Function to edit individual app
function editApp(app, rl, returnCallback) {
	console.clear();
	console.log(
		`${colors.bold}${colors.brightCyan}Editing App: ${app.name}${colors.reset}`
	);
	console.log('');

	// Initialize metadata if not present
	if (!app._metadata) {
		app._metadata = {
			name: '',
			type: '',
			usedBy: '',
			baseUrl: '',
		};
	}

	const editableProps = [
		// Regular app fields
		{ key: 'name', label: 'Name', value: app.name },
		{ key: 'script', label: 'Script', value: app.script },
		{ key: 'cwd', label: 'Working Directory', value: app.cwd },
		{ key: 'instances', label: 'Instances', value: app.instances },
		{ key: 'exec_mode', label: 'Execution Mode', value: app.exec_mode },
		{ key: 'namespace', label: 'Namespace', value: app.namespace },
		{
			key: 'env.NODE_ENV',
			label: 'Node Environment',
			value: app.env?.NODE_ENV,
		},

		// Metadata fields (optional) - at bottom
		{
			key: '_metadata.name',
			label: 'Metadata Name (Optional)',
			value: app._metadata.name,
			isMetadata: true,
		},
		{
			key: '_metadata.type',
			label: 'Metadata Type (Optional)',
			value: app._metadata.type,
			isMetadata: true,
		},
		{
			key: '_metadata.usedBy',
			label: 'Metadata Used By (comma-sep)',
			value: app._metadata.usedBy,
			isMetadata: true,
		},
		{
			key: '_metadata.baseUrl',
			label: 'Metadata Base URL (Optional)',
			value: app._metadata.baseUrl,
			isMetadata: true,
		},
	];

	editableProps.forEach((prop, index) => {
		console.log(
			`  ${index + 1}. ${colors.brightCyan}${prop.label}:${colors.reset} ${
				prop.value || colors.dim + 'N/A' + colors.reset
			}`
		);
	});

	console.log('');
	console.log(
		`${colors.dim}Commands: [1-${editableProps.length}] edit property, 's' save & return, 'q' return without saving${colors.reset}`
	);

	rl.question(`${colors.brightCyan}Choice: ${colors.reset}`, (choice) => {
		if (choice.toLowerCase() === 'q' || choice.toLowerCase() === 's') {
			returnCallback();
			return;
		}

		const propIndex = parseInt(choice) - 1;
		if (propIndex < 0 || propIndex >= editableProps.length) {
			console.log(`${colors.red}Invalid property selection${colors.reset}`);
			editApp(app, rl, returnCallback);
			return;
		}

		const prop = editableProps[propIndex];
		console.log('');

		// Special prompt for metadata Used By field
		let promptText = `${colors.brightCyan}Enter new value for ${prop.label}:${colors.reset} `;
		if (prop.key === '_metadata.usedBy') {
			promptText = `${colors.brightCyan}Enter new value for ${prop.label}:${colors.reset}\n${colors.dim}(Multiple values can be separated by commas, e.g: Enterprise, Consdoc)${colors.reset}\n> `;
		}

		rl.question(promptText, (newValue) => {
			if (newValue.trim() || prop.isMetadata) {
				if (prop.key.startsWith('_metadata.')) {
					// Handle metadata properties
					const metadataField = prop.key.split('.')[1];
					app._metadata[metadataField] = newValue.trim();
					console.log(
						`${colors.green}Updated ${prop.label} to: ${newValue.trim()}${
							colors.reset
						}`
					);
				} else if (prop.key.includes('.')) {
					// Handle nested properties like env.PORT
					const [parent, child] = prop.key.split('.');
					if (!app[parent]) app[parent] = {};
					app[parent][child] = isNaN(newValue) ? newValue : parseInt(newValue);
					console.log(
						`${colors.green}Updated ${prop.label} to: ${newValue}${colors.reset}`
					);
				} else {
					// Handle direct properties
					app[prop.key] = isNaN(newValue) ? newValue : parseInt(newValue);
					console.log(
						`${colors.green}Updated ${prop.label} to: ${newValue}${colors.reset}`
					);
				}
			}

			setTimeout(() => editApp(app, rl, returnCallback), 1000);
		});
	});
}

// Function to add new app
function addNewApp(config, rl, returnCallback) {
	console.clear();
	console.log(
		`${colors.bold}${colors.brightCyan}Adding New App${colors.reset}`
	);
	console.log('');

	const newApp = {
		name: '',
		script: '',
		cwd: '',
		instances: 1,
		exec_mode: 'fork_mode',
		namespace: 'dev',
		env: {
			NODE_ENV: 'development',
		},
		_metadata: {
			name: '',
			type: '',
			usedBy: '',
			baseUrl: '',
		},
	};

	const questions = [
		// Required app fields first
		{ key: 'name', label: 'App Name', required: true },
		{ key: 'script', label: 'Script Path', required: true },
		{ key: 'cwd', label: 'Working Directory', required: true },
		{ key: 'namespace', label: 'Namespace', required: false, default: 'dev' },

		// Metadata fields (optional) at bottom
		{
			key: '_metadata.name',
			label: 'Meta Name (optional)',
			required: false,
			isMetadata: true,
		},
		{
			key: '_metadata.type',
			label: 'Meta Type (optional)',
			required: false,
			isMetadata: true,
		},
		{
			key: '_metadata.usedBy',
			label: 'Meta Used By (comma-sep)',
			required: false,
			isMetadata: true,
		},
		{
			key: '_metadata.baseUrl',
			label: 'Meta Base URL (optional)',
			required: false,
			isMetadata: true,
		},
	];

	let currentQuestion = 0;

	function askNextQuestion() {
		if (currentQuestion >= questions.length) {
			config.apps.push(newApp);
			console.log(
				`${colors.green}New app "${newApp.name}" added successfully!${colors.reset}`
			);
			setTimeout(returnCallback, 1500);
			return;
		}

		const q = questions[currentQuestion];

		// Special prompt for metadata Used By field
		let prompt = `${colors.brightCyan}${q.label}${
			q.required ? ' (required)' : ''
		}:${colors.reset} `;

		if (q.key === '_metadata.usedBy') {
			prompt = `${colors.brightCyan}${q.label}:${colors.reset}\n${colors.dim}(Multiple values can be separated by commas, e.g: Enterprise, Consdoc)${colors.reset}\n> `;
		}

		rl.question(prompt, (answer) => {
			if (q.required && !answer.trim()) {
				console.log(`${colors.red}This field is required${colors.reset}`);
				askNextQuestion();
				return;
			}

			const value = answer.trim() || q.default || '';

			if (q.key.startsWith('_metadata.')) {
				// Handle metadata properties
				const metadataField = q.key.split('.')[1];
				newApp._metadata[metadataField] = value;
			} else if (q.key.includes('.')) {
				const [parent, child] = q.key.split('.');
				if (!newApp[parent]) newApp[parent] = {};
				newApp[parent][child] = isNaN(value) ? value : parseInt(value);
			} else {
				newApp[q.key] = isNaN(value) ? value : parseInt(value);
			}

			currentQuestion++;
			askNextQuestion();
		});
	}

	askNextQuestion();
}

// Function to save ecosystem config
function saveEcosystemConfig(configPath, config) {
	const fs = require('fs');

	try {
		// Generate formatted config with structured comments
		let configContent = 'module.exports = {\n\tapps: [\n';

		config.apps.forEach((app, index) => {
			// Use metadata from app._metadata or generate defaults
			const metadata = app._metadata || {};
			let metadataName = metadata.name || '';
			let metadataType = metadata.type || '';
			let metadataUsedBy = metadata.usedBy || '';
			let metadataBaseUrl = metadata.baseUrl || '';

			// If metadata is empty, try to generate from app name
			if (
				!metadataName &&
				!metadataType &&
				!metadataUsedBy &&
				!metadataBaseUrl
			) {
				const appName = app.name || 'Unknown App';

				// Parse app name to extract type
				if (appName.includes('Middleware:')) {
					metadataType = 'Middleware';
					metadataName = appName.replace('Middleware:', '').trim();
				} else if (appName.includes('Module:')) {
					metadataType = 'Module';
					metadataName = appName.replace('Module:', '').trim();
				} else if (appName.includes('Service:')) {
					metadataType = 'Service';
					metadataName = appName.replace('Service:', '').trim();
				} else if (appName.includes('App:')) {
					metadataType = 'App';
					metadataName = appName.replace('App:', '').trim();
				} else {
					metadataName = appName;
					metadataType = 'App';
				}

				metadataUsedBy = metadataName;

				// Generate base URL from environment and port
				const namespace = app.namespace || 'dev';
				if (metadataType === 'Middleware') {
					metadataBaseUrl = `https://api-${namespace}.konstruksi.ai`;
				} else if (metadataType === 'Service') {
					metadataBaseUrl = `https://services-${namespace}.konstruksi.ai`;
				} else if (metadataType === 'App') {
					if (metadataName.toLowerCase().includes('conspact')) {
						metadataBaseUrl = `https://api-lite-${namespace}.konstruksi.ai`;
					} else {
						metadataBaseUrl = `https://${metadataName
							.toLowerCase()
							.replace(/\s+/g, '')}.konstruksi.ai`;
					}
				} else {
					metadataBaseUrl = `https://api-${namespace}.konstruksi.ai`;
				}
			}

			// Add structured comment block
			configContent += '\t\t// ----\n';
			configContent += `\t\t// Name: ${metadataName}\n`;
			configContent += `\t\t// Type: ${metadataType}\n`;
			configContent += `\t\t// Used by: ${metadataUsedBy}\n`;
			configContent += `\t\t// Base URL: ${metadataBaseUrl}\n`;
			configContent += '\t\t// ----\n';

			// Create clean app object without metadata and PORT
			const cleanApp = { ...app };
			delete cleanApp._metadata;

			// Remove PORT from env if it exists (ports managed via .env files)
			if (cleanApp.env && cleanApp.env.PORT) {
				delete cleanApp.env.PORT;
			}

			// Add the app configuration
			const appJson = JSON.stringify(cleanApp, null, '\t\t');
			const formattedApp = appJson
				.replace(/^/gm, '\t\t')
				.replace(/^\t\t/, '\t\t');
			configContent += formattedApp;

			// Add comma if not the last app
			if (index < config.apps.length - 1) {
				configContent += ',\n';
			} else {
				configContent += '\n';
			}
		});

		configContent += '\t]\n};\n';

		fs.writeFileSync(configPath, configContent, 'utf8');
		return true;
	} catch (error) {
		console.log(
			`${colors.red}Error saving config: ${error.message}${colors.reset}`
		);
		return false;
	}
}

// Function to display help menu in a beautiful, organized way
function showHelp() {
	const helpData = {
		title: 'Interactive PM2 Management Mode',
		sections: [
			{
				title: 'PM2 Process Management',
				commands: [
					{ cmd: 'help/h', desc: 'Show this help menu' },
					{ cmd: 'status/stat/list', desc: 'Show PM2 status table' },
					{ cmd: 'i <id>', desc: 'Show PM2 info for process ID' },
					{
						cmd: 'w/which <id|path>',
						desc: 'Show detailed PM2 process information',
					},
					{ cmd: 'f [id]', desc: 'Flush logs (all or specific ID)' },
					{ cmd: 'l <id>', desc: 'Show recent logs for process ID' },
					{ cmd: 'lr <id>', desc: 'Show real-time logs (interactive)' },
					{ cmd: 'r <id>', desc: 'Reload/restart process ID' },
					{ cmd: 's <id>', desc: 'Start process ID' },
					{ cmd: 'st <id>', desc: 'Stop process ID' },
					{ cmd: 'd <id>', desc: 'Delete process ID' },
					{ cmd: 'save', desc: 'Save PM2 configuration' },
					{
						cmd: 'p/port',
						desc: 'Launch PM2 Port Manager (interactive port scanner)',
					},
					{
						cmd: 'c/config [--dialog|--tui|--ui]',
						desc: 'Interactive ecosystem.config.js editor (inquirer/dialog/basic)',
					},
				],
			},
			{
				title: 'Navigation & File Operations',
				commands: [
					{
						cmd: 'cd [id|path]',
						desc: 'Navigate to PM2 process dir, path, or original dir (no args)',
					},
					{ cmd: 'ls [id|path]', desc: 'List current/process/path directory' },
					{ cmd: 'pwd', desc: 'Show current working directory' },
					{
						cmd: 'nano <file>',
						desc: 'Edit file with nano (notepad on Windows)',
					},
					{ cmd: 'cp <src> <dst>', desc: 'Copy files/directories' },
					{ cmd: 'mv <src> <dst>', desc: 'Move/rename files/directories' },
					{ cmd: 'rm [-r] [-f] <file>', desc: 'Remove files/directories' },
					{ cmd: 'mkdir <dir>', desc: 'Create directories' },
					{ cmd: 'touch <file>', desc: 'Create files or update timestamps' },
				],
			},
			{
				title: 'Git Integration',
				commands: [
					{
						cmd: 'git/g <args>',
						desc: 'Execute git commands with all arguments',
					},
				],
			},
			{
				title: 'System Commands',
				commands: [
					{ cmd: 'cls/clear', desc: 'Clear screen' },
					{ cmd: 'test-deps', desc: 'Check system dependencies and tools' },
					{
						cmd: 'switch-shell/ss',
						desc: 'Interactive shell mode selection menu',
					},
					{ cmd: 'q', desc: 'Quit interactive mode' },
				],
			},
		],
		tips: [
			'Navigation: cd <id> goes to PM2 process dir, cd alone returns to original execution dir',
			"Paths: Support relative paths like 'cd 0/src' or 'ls ../logs'",
			"PM2 Paths: mkdir/touch/cd support PM2 IDs (e.g., 'mkdir 0/logs', 'touch 1/config.json')",
			'File Operations: All paths resolved relative to current directory context',
			'rm flags: -r for recursive, -f for force (no confirmation)',
			'Tab Completion: Press TAB to see options. cd shows only directories',
			"Git Integration: Use 'git' or 'g' to run git commands with full interactive support",
		],
	};

	// Build the help output
	const output = [];

	// Title
	output.push('');
	const boxWidth = 64;
	const titleText = helpData.title;
	const titlePadding = Math.max(0, boxWidth - 2 - titleText.length); // -2 for side borders
	const leftPad = Math.floor(titlePadding / 2);
	const rightPad = titlePadding - leftPad;

	output.push(
		`${colors.bold}${colors.brightCyan}╔${'═'.repeat(boxWidth - 2)}╗${
			colors.reset
		}`
	);
	output.push(
		`${colors.bold}${colors.brightCyan}║${colors.reset}${' '.repeat(leftPad)}${
			colors.bold
		}${colors.brightYellow}${titleText}${colors.reset}${' '.repeat(rightPad)}${
			colors.bold
		}${colors.brightCyan}║${colors.reset}`
	);
	output.push(
		`${colors.bold}${colors.brightCyan}╚${'═'.repeat(boxWidth - 2)}╝${
			colors.reset
		}`
	);
	output.push('');

	// Sections
	helpData.sections.forEach((section, index) => {
		// Section header
		output.push(
			`${colors.bold}${colors.brightGreen}📋 ${section.title}:${colors.reset}`
		);

		// Commands
		section.commands.forEach((command) => {
			output.push(
				`  ${colors.brightCyan}${command.cmd.padEnd(20)}${colors.reset} - ${
					command.desc
				}`
			);
		});

		// Add spacing between sections (except last one)
		if (index < helpData.sections.length - 1) {
			output.push('');
		}
	});

	// Tips section
	output.push('');
	output.push(
		`${colors.bold}${colors.brightMagenta}💡 Tips & Usage:${colors.reset}`
	);
	helpData.tips.forEach((tip) => {
		output.push(`${colors.dim}  • ${tip}${colors.reset}`);
	});

	output.push('');

	// Output everything in one go
	console.log(output.join('\n'));
}

// Internal function to actually start the interactive mode
function startInteractiveModeInternal(data) {
	try {
		// Ensure stdin is in the correct state for readline
		if (process.stdin.isTTY) {
			try {
				process.stdin.setRawMode(false);
				process.stdin.resume();
				process.stdin.setEncoding('utf8');
			} catch (e) {
				// Ignore errors, stdin might already be in correct state
			}
		}

		const readline = require('readline');

		// Create dynamic autocomplete/tab completion function
		const completer = (line) => {
			const completions = [];
			const parts = line.trim().split(' ');
			const currentWord = parts[parts.length - 1] || '';
			const command = parts[0]?.toLowerCase() || '';

			// Available commands
			const commands = [
				'help',
				'h',
				'status',
				'stat',
				'list',
				'i',
				'info',
				'f',
				'flush',
				'l',
				'log',
				'logs',
				'lr',
				'logs-realtime',
				'r',
				'reload',
				'restart',
				'switch',
				'switch-shell',
				'ss',
				's',
				'start',
				'st',
				'stop',
				'd',
				'delete',
				'del',
				'cd',
				'ls',
				'll',
				'dir',
				'pwd',
				'nano',
				'cp',
				'mv',
				'rm',
				'mkdir',
				'touch',
				'cls',
				'clear',
				'save',
				'c',
				'config',
				'p',
				'port',
				'test-deps',
				'w',
				'which',
				'git',
				'g',
				'q',
				'quit',
				'exit',
			];

			try {
				if (parts.length === 1) {
					// Command completion
					completions.push(
						...commands.filter((cmd) => cmd.startsWith(currentWord))
					);
				} else {
					// Argument completion based on command type
					const pathCommands = [
						'cd',
						'ls',
						'll',
						'dir',
						'nano',
						'cp',
						'mv',
						'rm',
						'mkdir',
						'touch',
					];
					const idCommands = [
						'i',
						'info',
						'f',
						'flush',
						'l',
						'log',
						'logs',
						'lr',
						'logs-realtime',
						'r',
						'reload',
						'restart',
						's',
						'start',
						'st',
						'stop',
						'd',
						'delete',
						'del',
					];

					if (pathCommands.includes(command)) {
						// File/directory path completion
						const fs = require('fs');
						const path = require('path');

						// Always use the current active directory from navigationState
						let searchDir = navigationState.currentDirectory;
						let prefix = '';

						// No special early exit - handle completion logic below

						// Check if currentWord starts with PM2 process ID (e.g., "0/", "1/src/")
						const pm2IdMatch = currentWord.match(/^(\d+)([/\\].*)?$/);

						if (pm2IdMatch) {
							// Handle PM2 process ID path completion (e.g., "0/src", "1/")
							const processId = parseInt(pm2IdMatch[1]);
							const subPath = pm2IdMatch[2] || '/'; // Default to "/" if no subpath

							try {
								// Get PM2 process info
								const rawData = execSync('pm2 jlist', { encoding: 'utf8' });
								const jlistData = JSON.parse(rawData);
								const pm2Process = jlistData.find((p) => p.pm_id === processId);

								if (!pm2Process) {
									console.log(
										`${colors.red}PM2 process ${processId} not found${colors.reset}`
									);
									return; // Exit early
								}

								const cwd = pm2Process.pm2_env?.cwd || null;
								if (!cwd || cwd === 'N/A') {
									console.log(
										`${colors.red}No working directory found for PM2 process ${processId}${colors.reset}`
									);
									return; // Exit early
								}

								// Now handle the subpath relative to the PM2 process cwd
								if (subPath.endsWith('/') || subPath.endsWith('\\')) {
									// Path ends with separator (e.g., "0/", "0/src/")
									const cleanSubPath = subPath.slice(1, -1); // Remove leading and trailing separators
									if (cleanSubPath) {
										searchDir = path.resolve(cwd, cleanSubPath);
									} else {
										searchDir = cwd; // Just the PM2 process root
									}
									prefix = ''; // We want all items in the directory
								} else {
									// Path does NOT end with separator (e.g., "0/sr", "0/src/app")
									const cleanSubPath = subPath.slice(1); // Remove leading separator
									const lastSep = Math.max(
										cleanSubPath.lastIndexOf('/'),
										cleanSubPath.lastIndexOf('\\')
									);

									if (lastSep >= 0) {
										// Has subdirectory structure
										const dirPart = cleanSubPath.substring(0, lastSep);
										prefix = cleanSubPath.substring(lastSep + 1);
										searchDir = path.resolve(cwd, dirPart);
									} else {
										// Direct child of PM2 process root
										prefix = cleanSubPath;
										searchDir = cwd;
									}
								}
							} catch (error) {
								console.log(
									`${colors.red}Error getting PM2 process info: ${error.message}${colors.reset}`
								);
								return; // Exit early
							}
						} else if (
							currentWord.includes('/') ||
							currentWord.includes('\\')
						) {
							// Handle regular partial paths (non-PM2)
							const separator = process.platform === 'win32' ? '\\' : '/';
							const lastSep = Math.max(
								currentWord.lastIndexOf('/'),
								currentWord.lastIndexOf('\\')
							);
							if (lastSep >= 0) {
								if (currentWord.endsWith('/') || currentWord.endsWith('\\')) {
									// Path ends with separator (e.g., "src/application/")
									// Show contents of that directory
									const dirPart = currentWord.slice(0, -1); // Remove trailing separator
									if (path.isAbsolute(dirPart)) {
										searchDir = dirPart;
									} else {
										searchDir = path.resolve(
											navigationState.currentDirectory,
											dirPart
										);
									}
									prefix = ''; // We want all items in the directory
								} else {
									// Path does NOT end with separator (e.g., "src/application")
									// Show parent directory contents for completion
									const dirPart = currentWord.substring(0, lastSep + 1);
									prefix = currentWord.substring(lastSep + 1);

									if (path.isAbsolute(dirPart)) {
										searchDir = dirPart;
									} else {
										searchDir = path.resolve(
											navigationState.currentDirectory,
											dirPart
										);
									}
								}
							}
						} else {
							prefix = currentWord;
						}

						if (fs.existsSync(searchDir)) {
							try {
								const items = fs.readdirSync(searchDir);
								const filtered = items
									.filter((item) => {
										// Filter hidden files unless prefix starts with dot
										if (item.startsWith('.') && !prefix.startsWith('.')) {
											return false;
										}
										return item.startsWith(prefix);
									})
									.map((item) => {
										const fullPath = path.join(searchDir, item);
										const isDir = fs.lstatSync(fullPath).isDirectory();
										const basePath = currentWord.substring(
											0,
											currentWord.length - prefix.length
										);

										// For cd command, only show directories
										if (command === 'cd' && !isDir) {
											return null; // Skip files for cd command
										}

										// For directories, add separator for non-cd commands; for cd, don't auto-add separator
										if (isDir) {
											if (command === 'cd') {
												return basePath + item; // Don't auto-add separator for cd
											} else {
												return basePath + item + path.sep; // Add separator for other commands
											}
										} else {
											return basePath + item;
										}
									})
									.filter((item) => item !== null); // Remove null entries (files filtered out for cd)

								// Sort directories first, then files
								filtered.sort((a, b) => {
									const aIsDir = a.endsWith(path.sep);
									const bIsDir = b.endsWith(path.sep);
									if (aIsDir && !bIsDir) return -1;
									if (!aIsDir && bIsDir) return 1;
									return a.localeCompare(b);
								});

								completions.push(...filtered);
							} catch (e) {
								// Ignore errors reading directory
							}
						}

						// For cd command, also suggest PM2 process IDs
						if (
							command === 'cd' &&
							!currentWord.includes('/') &&
							!currentWord.includes('\\')
						) {
							const pm2Ids = data
								.map((p) => p.id.toString())
								.filter((id) => id.startsWith(currentWord));
							completions.push(...pm2Ids);
						}
					} else if (idCommands.includes(command)) {
						// PM2 process ID completion
						const pm2Ids = data
							.map((p) => p.id.toString())
							.filter((id) => id.startsWith(currentWord));
						const pm2Names = data
							.map((p) => p.name)
							.filter((name) => name.startsWith(currentWord));
						completions.push(...pm2Ids, ...pm2Names);
					} else if (['c', 'config'].includes(command)) {
						// Config command flags completion
						const configFlags = ['--dialog', '--tui', '--ui'];
						completions.push(
							...configFlags.filter((flag) => flag.startsWith(currentWord))
						);
					}
				}
			} catch (error) {
				// Ignore completion errors
			}

			// Remove duplicates and sort
			const uniqueCompletions = [...new Set(completions)].sort();

			return [uniqueCompletions, line];
		};

		const rl = readline.createInterface({
			input: process.stdin,
			output: process.stdout,
			completer: (line, callback) => {
				const [completions, originalLine] = completer(line);
				const parts = line.trim().split(' ');
				const currentWord = parts[parts.length - 1] || '';

				if (completions.length === 0) {
					// No completions found
					callback(null, [[], currentWord]);
				} else if (completions.length === 1) {
					// Single completion - auto-complete it immediately
					callback(null, [completions, currentWord]);
				} else {
					// Multiple completions - show list
					console.log(
						`\n${colors.dim}Available options (${completions.length}):${colors.reset}`
					);

					// Group by type (directories vs files)
					const command = parts[0]?.toLowerCase() || '';
					let dirs, files;

					if (command === 'cd') {
						// For cd command, all completions are directories (files are filtered out)
						dirs = completions;
						files = [];
					} else {
						// For other commands, use the traditional approach
						dirs = completions.filter(
							(c) => c.endsWith('/') || c.endsWith('\\')
						);
						files = completions.filter(
							(c) => !c.endsWith('/') && !c.endsWith('\\')
						);
					}

					if (dirs.length > 0) {
						console.log(`${colors.blue}Directories:${colors.reset}`);
						dirs.forEach((dir) => {
							// Extract just the directory name from the full path
							let name;
							if (command === 'cd') {
								// For cd command, directories don't have trailing separators
								const pathParts = dir.split(/[/\\]/);
								name = pathParts[pathParts.length - 1] || 'unknown';
							} else {
								// For other commands, remove trailing separators first
								const pathParts = dir.replace(/[/\\]+$/, '').split(/[/\\]/);
								name =
									pathParts[pathParts.length - 1] ||
									pathParts[pathParts.length - 2] ||
									'unknown';
							}
							console.log(`  📁 ${colors.brightBlue}${name}/${colors.reset}`);
						});
					}

					if (files.length > 0) {
						console.log(`${colors.green}Files:${colors.reset}`);
						files.forEach((file) => {
							// Extract just the filename from the full path
							const pathParts = file.split(/[/\\]/);
							const name = pathParts[pathParts.length - 1] || 'unknown';
							console.log(`  📄 ${colors.brightGreen}${name}${colors.reset}`);
						});
					}

					console.log(
						`${colors.dim}Type more characters to narrow down, or select a specific file/directory${colors.reset}`
					);

					// Find common prefix for partial auto-completion
					let commonPrefix = completions[0];
					for (let i = 1; i < completions.length; i++) {
						while (
							commonPrefix.length > 0 &&
							!completions[i].startsWith(commonPrefix)
						) {
							commonPrefix = commonPrefix.slice(0, -1);
						}
					}

					// If common prefix is longer than current word, offer partial completion
					if (commonPrefix.length > currentWord.length) {
						callback(null, [[commonPrefix], currentWord]);
					} else {
						// No useful common prefix, just show the list
						callback(null, [[], currentWord]);
					}
				}
			},
		});

		// Store the current readline interface globally
		global.currentRl = rl;

		// Make sure we're not in sub-process mode and reset interactive mode flag
		global.inSubProcess = false;
		global.interactiveModeActive = true;

		// Initialize navigation context
		const scriptPath = require('path').dirname(require.main.filename);
		const originalExecutionDirectory = process.cwd(); // Directory where script was executed

		// Use an object to store current state so it can be updated by reference
		const navigationState = {
			currentDirectory: originalExecutionDirectory, // Use execution directory, not script directory
			originalDirectory: originalExecutionDirectory, // Store original for cd without args
			scriptDirectory: scriptPath, // Keep reference to script directory if needed
			isInPM2Context: false,
			currentPM2Id: null,
		};

		// Aliases for backward compatibility
		let currentDirectory = navigationState.currentDirectory;
		let isInPM2Context = navigationState.isInPM2Context;
		let currentPM2Id = navigationState.currentPM2Id;

		// Function to update navigation state
		const updateNavigationState = (newDir, newContext, newId) => {
			navigationState.currentDirectory = newDir;
			navigationState.isInPM2Context = newContext;
			navigationState.currentPM2Id = newId;
			// Update aliases
			currentDirectory = newDir;
			isInPM2Context = newContext;
			currentPM2Id = newId;
		};

		// Function to generate dynamic modern prompt (fish/powerline style)
		const getPrompt = () => {
			if (navigationState.isInPM2Context) {
				// Multi-segment prompt for PM2 context
				let processInfo = '?';

				if (navigationState.currentPM2Id !== null) {
					try {
						// Get PM2 process info to show name instead of just ID
						const rawData = execSync('pm2 jlist', { encoding: 'utf8' });
						const jlistData = JSON.parse(rawData);
						const pm2Process = jlistData.find(
							(p) => p.pm_id === navigationState.currentPM2Id
						);

						if (pm2Process && pm2Process.name) {
							// Show process name, truncate from start like directory paths
							const processName =
								pm2Process.name.length > 15
									? '...' + pm2Process.name.slice(-12)
									: pm2Process.name;
							processInfo = `${navigationState.currentPM2Id}:${processName}`;
						} else {
							processInfo = navigationState.currentPM2Id.toString();
						}
					} catch (error) {
						// Fallback to just showing the ID if PM2 call fails
						processInfo = navigationState.currentPM2Id.toString();
					}
				}

				const path = navigationState.currentDirectory;
				const shortPath = path.length > 35 ? '...' + path.slice(-32) : path;

				return (
					`${colors.bgMagenta}${colors.white} PM2 Shell ${colors.reset}` +
					`${colors.magenta}❯${colors.reset}` +
					`${colors.bgBlue}${colors.white} ${processInfo} ${colors.reset}` +
					`${colors.blue}❯${colors.reset}` +
					`${colors.bgYellow}${colors.black} ${shortPath} ${colors.reset}` +
					`${colors.yellow}❯${colors.reset} `
				);
			} else {
				// Simple prompt for general interactive mode
				return (
					`${colors.bgMagenta}${colors.white} PM2 Shell${colors.reset}` +
					`${colors.magenta}❯${colors.reset}` +
					`${colors.bgGreen}${colors.white} Status ${colors.reset}` +
					`${colors.green}❯${colors.reset} `
				);
			}
		};

		// Display the beautiful help menu
		showHelp();

		const askForInput = () => {
			rl.question(getPrompt(), async (input) => {
				const parts = input
					.trim()
					.split(' ')
					.filter((part) => part.length > 0);

				// Handle empty input
				if (parts.length === 0) {
					askForInput();
					return;
				}

				const command = parts[0].toLowerCase();
				const argument = parts[1]; // Keep as string for path support
				const args = parts.slice(1); // All arguments after command
				const id = parseInt(parts[1]);

				try {
					const { execSync } = require('child_process');

					switch (command) {
						case 'help':
						case 'h':
							showHelp();
							break;

						case 'status':
						case 'stat':
						case 'list':
							console.log(
								`${colors.dim}Refreshing PM2 status table...${colors.reset}`
							);

							// Call the main function to regenerate and display the table
							try {
								// Get PM2 data and recreate the table
								let refreshData = getPM2Data();
								if (refreshData.length === 0) {
									console.log(
										`${colors.red}No PM2 processes found${colors.reset}`
									);
								} else {
									// Analyze and display name prefix groups
									analyzeNamePrefixes(refreshData);

									// Create and display table
									const refreshedTable = createTable(refreshData);
									console.log(refreshedTable);

									console.log(
										`${colors.dim}Use 'help' to see available commands${colors.reset}`
									);
								}
							} catch (error) {
								console.log(
									`${colors.red}Error refreshing status: ${error.message}${colors.reset}`
								);
							}
							break;

						case 'i':
						case 'info':
							if (isNaN(id)) {
								console.log(
									`${colors.red}Please provide a process ID: i <id>${colors.reset}`
								);
							} else {
								console.log(
									`${colors.dim}Executing: pm2 info ${id}${colors.reset}`
								);
								const info = execSync(`pm2 info ${id}`, { encoding: 'utf8' });
								console.log(info);
							}
							break;

						case 'f':
						case 'flush':
							if (isNaN(id)) {
								// Flush all logs
								console.log(`${colors.dim}Executing: pm2 flush${colors.reset}`);
								const flush = execSync('pm2 flush', { encoding: 'utf8' });
								console.log(flush);
							} else {
								// Flush specific process logs
								console.log(
									`${colors.dim}Executing: pm2 flush ${id}${colors.reset}`
								);
								const flushId = execSync(`pm2 flush ${id}`, {
									encoding: 'utf8',
								});
								console.log(flushId);
							}
							break;

						case 'cls':
						case 'clear':
							console.clear();
							console.log(`${colors.dim}Screen cleared${colors.reset}`);
							break;

						case 'save':
							console.log(`${colors.dim}Executing: pm2 save${colors.reset}`);
							const save = execSync('pm2 save', { encoding: 'utf8' });
							console.log(save);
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
									const path = require('path');
									const whichPath = path.join(__dirname, 'pm2-which.js');

									// Check if pm2-which.js exists
									if (require('fs').existsSync(whichPath)) {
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

						case 'l':
						case 'log':
						case 'logs':
							if (isNaN(id)) {
								console.log(
									`${colors.red}Please provide a process ID: l <id>${colors.reset}`
								);
							} else {
								console.log(
									`${colors.dim}Getting recent logs for process ${id}...${colors.reset}`
								);

								// Use jlist approach like lr command but without real-time
								try {
									const rawData = execSync('pm2 jlist', { encoding: 'utf8' });
									const jlistData = JSON.parse(rawData);

									// Find the specific process by ID
									const pm2Process = jlistData.find((p) => p.pm_id === id);

									if (!pm2Process) {
										console.log(
											`${colors.red}Process ${id} not found${colors.reset}`
										);
										break;
									}

									// Get log file paths from the process data
									const outLogPath =
										pm2Process.pm2_env?.pm_out_log_path || null;
									const errorLogPath =
										pm2Process.pm2_env?.pm_err_log_path || null;

									if (!outLogPath && !errorLogPath) {
										console.log(
											`${colors.red}Could not find log files for process ${id}${colors.reset}`
										);
										break;
									}

									let hasLogs = false;

									// Show output log if it exists
									if (outLogPath && require('fs').existsSync(outLogPath)) {
										try {
											const outContent = execSync(
												`tail -n 20 "${outLogPath}"`,
												{ encoding: 'utf8' }
											);
											if (outContent.trim()) {
												console.log(
													`${colors.brightGreen}=== Output Log (Last 20 Lines) ===${colors.reset}`
												);
												console.log(outContent.trim());
												hasLogs = true;
											}
										} catch (error) {
											console.log(
												`${colors.yellow}Could not read output log file.${colors.reset}`
											);
										}
									}

									if (hasLogs) console.log(''); // Add spacing between logs

									// Show error log if it exists
									if (errorLogPath && require('fs').existsSync(errorLogPath)) {
										try {
											const errorContent = execSync(
												`tail -n 20 "${errorLogPath}"`,
												{ encoding: 'utf8' }
											);
											if (errorContent.trim()) {
												console.log(
													`${colors.brightRed}=== Error Log (Last 20 Lines) ===${colors.reset}`
												);
												console.log(errorContent.trim());
												hasLogs = true;
											}
										} catch (error) {
											console.log(
												`${colors.yellow}Could not read error log file.${colors.reset}`
											);
										}
									}

									if (!hasLogs) {
										console.log(
											`${colors.yellow}No log content found or logs are empty${colors.reset}`
										);
									}
								} catch (error) {
									console.log(
										`${colors.red}Error getting process info: ${error.message}${colors.reset}`
									);
								}
							}
							break;

						case 'ls':
						case 'll':
						case 'dir':
							try {
								let targetDirectory = navigationState.currentDirectory;

								if (!argument) {
									// No argument - list current working directory
									targetDirectory = navigationState.currentDirectory;
									console.log(
										`${colors.dim}Listing current directory: ${targetDirectory}${colors.reset}`
									);
								} else if (!isNaN(id)) {
									// Numeric argument - PM2 process ID
									console.log(
										`${colors.dim}Getting directory listing for process ${id}...${colors.reset}`
									);

									const rawData = execSync('pm2 jlist', { encoding: 'utf8' });
									const jlistData = JSON.parse(rawData);

									const pm2Process = jlistData.find((p) => p.pm_id === id);

									if (!pm2Process) {
										console.log(
											`${colors.red}Process ${id} not found${colors.reset}`
										);
										break;
									}

									const cwd = pm2Process.pm2_env?.cwd || null;

									if (!cwd || cwd === 'N/A') {
										console.log(
											`${colors.red}No working directory found for process ${id}${colors.reset}`
										);
										break;
									}

									targetDirectory = cwd;
								} else {
									// Path argument - resolve relative to current directory
									const path = require('path');
									if (path.isAbsolute(argument)) {
										targetDirectory = argument;
									} else {
										targetDirectory = path.resolve(
											navigationState.currentDirectory,
											argument
										);
									}
									console.log(
										`${colors.dim}Listing directory: ${targetDirectory}${colors.reset}`
									);
								}

								// Execute the listing command
								const lsCommand =
									process.platform === 'win32'
										? `dir /a "${targetDirectory}"`
										: `ls -la "${targetDirectory}"`;
								const dirContent = execSync(lsCommand, { encoding: 'utf8' });
								console.log(dirContent);
							} catch (error) {
								console.log(
									`${colors.red}Error getting directory listing: ${error.message}${colors.reset}`
								);
							}
							break;

						case 'lr':
						case 'logs-realtime':
							if (isNaN(id)) {
								console.log(
									`${colors.red}Please provide a process ID: lr <id>${colors.reset}`
								);
							} else {
								// Prevent multiple lr commands from running simultaneously
								if (global.inSubProcess) {
									console.log(
										`${colors.yellow}A log watching process is already running. Please exit it first.${colors.reset}`
									);
									break;
								}
								console.log(
									`${colors.dim}Starting real-time logs for process ${id}...${colors.reset}`
								);
								console.log(
									`${colors.dim}Press Ctrl+C to stop logs and return to interactive mode${colors.reset}`
								);

								// Set sub-process flag
								global.inSubProcess = true;

								// Pause the readline interface temporarily
								rl.pause();

								// Set up stdin for raw input mode to capture keys properly
								if (process.stdin.isTTY) {
									try {
										process.stdin.setRawMode(true);
										process.stdin.resume();
										process.stdin.setEncoding('utf8');
									} catch (e) {
										console.log(
											`${colors.yellow}Warning: Could not set raw mode: ${e.message}${colors.reset}`
										);
									}
								}

								// Store original SIGINT handlers
								const originalSigintHandlers = process
									.listeners('SIGINT')
									.slice();
								process.removeAllListeners('SIGINT');

								// Get process info using jlist for reliable JSON data
								try {
									const rawData = execSync('pm2 jlist', { encoding: 'utf8' });
									const data = JSON.parse(rawData);

									// Find the specific process by ID
									const pm2Process = data.find((p) => p.pm_id === id);

									if (!pm2Process) {
										console.log(
											`${colors.red}Process ${id} not found${colors.reset}`
										);
										global.inSubProcess = false;

										// Restore stdin to normal mode
										if (process.stdin.isTTY) {
											try {
												process.stdin.setRawMode(false);
											} catch (e) {}
										}

										process.removeAllListeners('SIGINT');
										originalSigintHandlers.forEach((handler) =>
											process.on('SIGINT', handler)
										);
										rl.resume();
										setTimeout(() => {
											console.log('');
											askForInput();
										}, 100);
										return;
									}

									// Get log file paths from the process data
									const outLogPath =
										pm2Process.pm2_env?.pm_out_log_path || null;
									const errorLogPath =
										pm2Process.pm2_env?.pm_err_log_path || null;

									if (!outLogPath && !errorLogPath) {
										console.log(
											`${colors.red}Could not find log files for process ${id}${colors.reset}`
										);
										global.inSubProcess = false;

										// Restore stdin to normal mode
										if (process.stdin.isTTY) {
											try {
												process.stdin.setRawMode(false);
											} catch (e) {}
										}

										process.removeAllListeners('SIGINT');
										originalSigintHandlers.forEach((handler) =>
											process.on('SIGINT', handler)
										);
										rl.resume();
										setTimeout(() => {
											console.log('');
											askForInput();
										}, 100);
										return;
									}

									// Log file paths found
									if (outLogPath) {
										console.log(
											`${colors.dim}Output log: ${outLogPath}${colors.reset}`
										);
									}
									if (errorLogPath) {
										console.log(
											`${colors.dim}Error log: ${errorLogPath}${colors.reset}`
										);
									}

									console.log(
										`${colors.dim}Setting up real-time log watching...${colors.reset}`
									);

									// Initialize variables that will be used in the SIGINT handler
									let logWatchingActive = true;
									let heartbeat = null;
									let outLogWatcher = null;
									let errorLogWatcher = null;
									let exitTimeout = null;

									// Start watching log files for changes
									const fs = require('fs');
									const path = require('path');

									// Handle Ctrl+C to stop watching
									let handleSigint = () => {
										if (!logWatchingActive) return; // Prevent multiple calls
										logWatchingActive = false;

										console.log(
											`\n${colors.dim}Stopping real-time logs...${colors.reset}`
										);

										// Clear sub-process flag immediately
										global.inSubProcess = false;

										// Clear heartbeat and cleanup watchers
										if (heartbeat) {
											clearInterval(heartbeat);
											heartbeat = null;
										}
										if (outLogWatcher) {
											try {
												outLogWatcher.close();
											} catch (e) {}
											outLogWatcher = null;
										}
										if (errorLogWatcher) {
											try {
												errorLogWatcher.close();
											} catch (e) {}
											errorLogWatcher = null;
										}

										// Clear timeout if it exists
										if (exitTimeout) {
											clearTimeout(exitTimeout);
											exitTimeout = null;
										}

										// Restore original SIGINT handlers first
										process.removeAllListeners('SIGINT');
										originalSigintHandlers.forEach((handler) =>
											process.on('SIGINT', handler)
										);

										// Restore stdin to normal mode and prepare for readline
										if (process.stdin.isTTY) {
											try {
												process.stdin.setRawMode(false);
												// Pause stdin briefly to reset state
												process.stdin.pause();
											} catch (e) {}
										}

										// Resume readline interface and return to interactive mode
										console.log(
											`${colors.dim}Returned to interactive mode${colors.reset}`
										);
										console.log(''); // Empty line for spacing

										// Always restart the interactive mode to ensure clean state
										// This is more reliable than trying to resume the existing readline
										setTimeout(() => {
											// Make sure we clear any lingering global state
											global.inSubProcess = false;
											global.interactiveModeActive = false;
											global.currentRl = null;

											// Close the current readline interface
											if (rl && !rl.closed) {
												try {
													rl.close();
												} catch (e) {}
											}

											// Restart interactive mode with fresh state
											startInteractiveModeInternal(data);
										}, 100);
									};

									// Set up SIGINT handler
									process.on('SIGINT', handleSigint);

									// SIGINT handler is now registered

									// Set up keyboard input handler for raw mode
									const keyHandler = (key) => {
										if (!logWatchingActive) return;

										// Handle Ctrl+C (character code 3)
										if (key === '\u0003') {
											handleSigint();
											return;
										}

										// Handle 'q' key
										if (key === 'q' || key === 'Q') {
											console.log(
												`${colors.dim}Exiting log watching mode...${colors.reset}`
											);
											handleSigint();
											return;
										}

										// Handle ESC key (alternative exit) - but check for arrow keys first
										if (key === '\u001b[A') {
											// Up arrow key - increase line count
											const oldCount = currentLineCount;
											currentLineCount = Math.min(currentLineCount + 5, 100); // Max 100 lines
											if (currentLineCount !== oldCount) {
												showLineCountChange = true;
												lineCountChangeMessage = `📈 Increased to ${currentLineCount} lines`;
												refreshCombinedDisplay();
											} else {
												showLineCountChange = true;
												lineCountChangeMessage = `⚠️ Already at maximum (${currentLineCount} lines)`;
												refreshCombinedDisplay();
											}
											return;
										}

										if (key === '\u001b[B') {
											// Down arrow key - decrease line count
											const oldCount = currentLineCount;
											currentLineCount = Math.max(currentLineCount - 5, 5); // Min 5 lines
											if (currentLineCount !== oldCount) {
												showLineCountChange = true;
												lineCountChangeMessage = `📉 Decreased to ${currentLineCount} lines`;
												refreshCombinedDisplay();
											} else {
												showLineCountChange = true;
												lineCountChangeMessage = `⚠️ Already at minimum (${currentLineCount} lines)`;
												refreshCombinedDisplay();
											}
											return;
										}

										// Handle + key (increase line count)
										if (key === '+' || key === '=') {
											const oldCount = currentLineCount;
											currentLineCount = Math.min(currentLineCount + 5, 100); // Max 100 lines
											if (currentLineCount !== oldCount) {
												showLineCountChange = true;
												lineCountChangeMessage = `➕ Increased to ${currentLineCount} lines`;
												refreshCombinedDisplay();
											} else {
												showLineCountChange = true;
												lineCountChangeMessage = `⚠️ Already at maximum (${currentLineCount} lines)`;
												refreshCombinedDisplay();
											}
											return;
										}

										// Handle - key (decrease line count)
										if (key === '-' || key === '_') {
											const oldCount = currentLineCount;
											currentLineCount = Math.max(currentLineCount - 5, 5); // Min 5 lines
											if (currentLineCount !== oldCount) {
												showLineCountChange = true;
												lineCountChangeMessage = `➖ Decreased to ${currentLineCount} lines`;
												refreshCombinedDisplay();
											} else {
												showLineCountChange = true;
												lineCountChangeMessage = `⚠️ Already at minimum (${currentLineCount} lines)`;
												refreshCombinedDisplay();
											}
											return;
										}

										// Handle number keys for quick line count selection
										if (key >= '1' && key <= '9') {
											const quickCounts = {
												1: 5,
												2: 10,
												3: 15,
												4: 20,
												5: 25,
												6: 30,
												7: 40,
												8: 50,
												9: 100,
											};
											const oldCount = currentLineCount;
											currentLineCount = quickCounts[key];
											showLineCountChange = true;
											lineCountChangeMessage = `🔢 Quick set to ${currentLineCount} lines`;
											refreshCombinedDisplay();
											return;
										}

										// Handle ESC key (alternative exit) - only plain ESC, not arrow sequences
										if (key === '\u001b') {
											console.log(
												`${colors.dim}ESC pressed, exiting log watching mode...${colors.reset}`
											);
											handleSigint();
											return;
										}
									};

									// Add keyboard handler
									process.stdin.on('data', keyHandler);

									// Update handleSigint to properly clean up
									const originalHandleSigint = handleSigint;
									handleSigint = function () {
										// Remove our keyboard handler
										process.stdin.removeListener('data', keyHandler);
										// Call original handler
										originalHandleSigint();
									};

									// Set up a timeout to ensure we can exit if something goes wrong
									exitTimeout = setTimeout(() => {
										console.log(
											`${colors.yellow}Warning: Log watching timeout reached${colors.reset}`
										);
										handleSigint();
									}, 300000); // 5 minutes timeout

									// Create a combined log display function for better UX when multiple logs exist
									let combinedDebounceTimer = null;
									let lastCombinedContent = '';
									let currentLineCount = 10; // Default line count
									let showLineCountChange = false;
									let lineCountChangeMessage = '';

									const refreshCombinedDisplay = () => {
										try {
											console.clear();
											console.log(
												`${colors.dim}Real-time log watching active.${colors.reset}`
											);
											console.log(
												`${colors.dim}Controls: Exit: Ctrl+C/'q'/ESC | Lines: ↑/+ add 5, ↓/- sub 5 | Quick: 1-9 (${colors.brightCyan}${currentLineCount}${colors.dim} lines)${colors.reset}`
											);
											console.log(
												`${colors.dim}Quick line counts: 1=5, 2=10, 3=15, 4=20, 5=25, 6=30, 7=40, 8=50, 9=100${colors.reset}`
											);
											console.log('');

											// Show line count change feedback if needed
											if (showLineCountChange) {
												console.log(
													`${colors.brightYellow}${lineCountChangeMessage}${colors.reset}`
												);
												console.log('');
												showLineCountChange = false; // Reset after showing
											}

											// Show current timestamp
											const timestamp = new Date().toLocaleTimeString();
											console.log(
												`${colors.dim}Last updated: ${timestamp}${colors.reset}`
											);
											console.log('');

											let hasContent = false;
											let combinedContent = '';

											// Show output log if it exists
											if (outLogPath && fs.existsSync(outLogPath)) {
												try {
													const outContent = execSync(
														`tail -n ${currentLineCount} "${outLogPath}"`,
														{ encoding: 'utf8' }
													);
													if (outContent.trim()) {
														console.log(
															`${colors.brightGreen}=== Output Log (Last ${currentLineCount} Lines) ===${colors.reset}`
														);
														console.log(outContent.trim());
														console.log('');
														combinedContent += outContent;
														hasContent = true;
													}
												} catch (e) {}
											}

											// Show error log if it exists
											if (errorLogPath && fs.existsSync(errorLogPath)) {
												try {
													const errorContent = execSync(
														`tail -n ${currentLineCount} "${errorLogPath}"`,
														{ encoding: 'utf8' }
													);
													if (errorContent.trim()) {
														console.log(
															`${colors.brightRed}=== Error Log (Last ${currentLineCount} Lines) ===${colors.reset}`
														);
														console.log(errorContent.trim());
														console.log('');
														combinedContent += errorContent;
														hasContent = true;
													}
												} catch (e) {}
											}

											if (!hasContent) {
												console.log(
													`${colors.dim}No log content found or logs are empty${colors.reset}`
												);
											}

											console.log(
												`${colors.dim}Watching for changes... (showing ${currentLineCount} lines)${colors.reset}`
											);
											lastCombinedContent = combinedContent;
										} catch (error) {
											// Ignore errors
										}
									};

									// Modified watchLogFile for combined display
									const watchLogFileForCombined = (
										filePath,
										logType,
										color
									) => {
										if (!filePath || !fs.existsSync(filePath)) return null;

										const watcher = fs.watch(
											filePath,
											(eventType, filename) => {
												if (eventType === 'change' && logWatchingActive) {
													// Clear any existing timer
													if (combinedDebounceTimer) {
														clearTimeout(combinedDebounceTimer);
													}

													// Set a new timer to debounce rapid file changes
													combinedDebounceTimer = setTimeout(
														refreshCombinedDisplay,
														200
													);
												}
											}
										);

										return watcher;
									};

									// Start watching both log files with combined display
									if (outLogPath) {
										outLogWatcher = watchLogFileForCombined(
											outLogPath,
											'Output',
											colors.brightGreen
										);
									}

									if (errorLogPath) {
										errorLogWatcher = watchLogFileForCombined(
											errorLogPath,
											'Error',
											colors.brightRed
										);
									}

									// Show initial combined display
									setTimeout(refreshCombinedDisplay, 100);

									// Keep the process alive with a heartbeat
									heartbeat = setInterval(() => {
										// This keeps the event loop active
										if (!logWatchingActive) {
											// Stop the heartbeat if watching is no longer active
											if (heartbeat) {
												clearInterval(heartbeat);
												heartbeat = null;
											}
										}
									}, 1000);

									// The handleSigint function already includes cleanup

									// Don't call askForInput() here - let the process stay in watching mode
									return; // Exit the function and stay in watching mode
								} catch (error) {
									console.log(
										`${colors.red}Error getting process info: ${error.message}${colors.reset}`
									);
									global.inSubProcess = false;

									// Restore stdin to normal mode
									if (process.stdin.isTTY) {
										try {
											process.stdin.setRawMode(false);
										} catch (e) {}
									}

									// Remove any stdin listeners we added
									process.stdin.removeAllListeners('data');

									// Restore original SIGINT handlers
									process.removeAllListeners('SIGINT');
									originalSigintHandlers.forEach((handler) =>
										process.on('SIGINT', handler)
									);

									// Resume readline
									rl.resume();
									setTimeout(() => {
										console.log('');
										askForInput();
									}, 100);
								}
							}
							break;

						case 'r':
						case 'reload':
						case 'restart':
							if (isNaN(id)) {
								console.log(
									`${colors.red}Please provide a process ID: r <id>${colors.reset}`
								);
							} else {
								console.log(
									`${colors.dim}Executing: pm2 reload ${id}${colors.reset}`
								);
								const reload = execSync(`pm2 reload ${id}`, {
									encoding: 'utf8',
								});
								console.log(reload);
							}
							break;

						case 's':
						case 'start':
							if (isNaN(id)) {
								console.log(
									`${colors.red}Please provide a process ID: s <id>${colors.reset}`
								);
							} else {
								console.log(
									`${colors.dim}Executing: pm2 start ${id}${colors.reset}`
								);
								const start = execSync(`pm2 start ${id}`, { encoding: 'utf8' });
								console.log(start);
							}
							break;

						case 'st':
						case 'stop':
							if (isNaN(id)) {
								console.log(
									`${colors.red}Please provide a process ID: st <id>${colors.reset}`
								);
							} else {
								console.log(
									`${colors.dim}Executing: pm2 stop ${id}${colors.reset}`
								);
								const stop = execSync(`pm2 stop ${id}`, { encoding: 'utf8' });
								console.log(stop);
							}
							break;

						case 'd':
						case 'delete':
						case 'del':
							if (isNaN(id)) {
								console.log(
									`${colors.red}Please provide a process ID: d <id>${colors.reset}`
								);
							} else {
								console.log(
									`${colors.dim}Executing: pm2 delete ${id}${colors.reset}`
								);
								const deleteResult = execSync(`pm2 delete ${id}`, {
									encoding: 'utf8',
								});
								console.log(deleteResult);
							}
							break;

						case 'cd':
							try {
								if (!argument) {
									// No argument - return to original execution directory
									updateNavigationState(
										navigationState.originalDirectory,
										false,
										null
									);
									console.log(
										`${colors.dim}Returned to original directory: ${navigationState.originalDirectory}${colors.reset}`
									);
								} else if (!isNaN(id)) {
									// Numeric argument - PM2 process ID, optionally with path
									const path = require('path');
									const separator =
										process.platform === 'win32' ? /[/\\]/ : /\//;
									const pathParts = argument.split(separator);
									const processId = parseInt(pathParts[0]);
									const subPath = pathParts.slice(1).join(path.sep);

									console.log(
										`${colors.dim}Navigating to process ${processId} directory...${colors.reset}`
									);

									const rawData = execSync('pm2 jlist', { encoding: 'utf8' });
									const jlistData = JSON.parse(rawData);

									const pm2Process = jlistData.find(
										(p) => p.pm_id === processId
									);

									if (!pm2Process) {
										console.log(
											`${colors.red}Process ${processId} not found${colors.reset}`
										);
										break;
									}

									const cwd = pm2Process.pm2_env?.cwd || null;

									if (!cwd || cwd === 'N/A') {
										console.log(
											`${colors.red}No working directory found for process ${processId}${colors.reset}`
										);
										break;
									}

									// Set context to PM2 process directory
									const targetDir = subPath ? path.resolve(cwd, subPath) : cwd;

									// Verify directory exists
									if (!require('fs').existsSync(targetDir)) {
										console.log(
											`${colors.red}Directory does not exist: ${targetDir}${colors.reset}`
										);
										// Use the PM2 process root directory instead
										updateNavigationState(cwd, true, processId);
									} else {
										updateNavigationState(targetDir, true, processId);
									}

									console.log(
										`${colors.green}Changed to: ${navigationState.currentDirectory}${colors.reset}`
									);
									console.log(
										`${colors.dim}PM2 Context: Process ${processId} (${pm2Process.name})${colors.reset}`
									);
								} else {
									// Path argument - resolve relative to current directory
									const path = require('path');
									let targetDirectory;

									if (path.isAbsolute(argument)) {
										targetDirectory = argument;
									} else {
										targetDirectory = path.resolve(
											navigationState.currentDirectory,
											argument
										);
									}

									// Verify directory exists
									if (!require('fs').existsSync(targetDirectory)) {
										console.log(
											`${colors.red}Directory does not exist: ${targetDirectory}${colors.reset}`
										);
										break;
									}

									updateNavigationState(
										targetDirectory,
										navigationState.isInPM2Context,
										navigationState.currentPM2Id
									);
									console.log(
										`${colors.green}Changed to: ${navigationState.currentDirectory}${colors.reset}`
									);

									// Update context based on whether we're still in a PM2 directory
									if (
										navigationState.isInPM2Context &&
										navigationState.currentPM2Id !== null
									) {
										// Check if we're still within the PM2 process directory
										const rawData = execSync('pm2 jlist', { encoding: 'utf8' });
										const jlistData = JSON.parse(rawData);
										const pm2Process = jlistData.find(
											(p) => p.pm_id === navigationState.currentPM2Id
										);

										if (pm2Process && pm2Process.pm2_env?.cwd) {
											const pm2Root = pm2Process.pm2_env.cwd;
											if (
												!navigationState.currentDirectory.startsWith(pm2Root)
											) {
												// We've navigated outside the PM2 process directory
												updateNavigationState(
													navigationState.currentDirectory,
													false,
													null
												);
											}
										}
									}
								}
							} catch (error) {
								console.log(
									`${colors.red}Error changing directory: ${error.message}${colors.reset}`
								);
							}
							break;

						case 'pwd':
							console.log(
								`${colors.dim}Current directory: ${colors.brightGreen}${navigationState.currentDirectory}${colors.reset}`
							);
							if (
								navigationState.isInPM2Context &&
								navigationState.currentPM2Id !== null
							) {
								console.log(
									`${colors.dim}PM2 context: Process ${navigationState.currentPM2Id}${colors.reset}`
								);
							} else {
								console.log(
									`${colors.dim}Context: Script directory${colors.reset}`
								);
							}
							break;

						case 'nano':
							if (!args.length) {
								console.log(
									`${colors.red}Usage: nano <filename>${colors.reset}`
								);
							} else {
								try {
									const path = require('path');
									const targetFile = path.isAbsolute(args[0])
										? args[0]
										: path.resolve(navigationState.currentDirectory, args[0]);

									console.log(
										`${colors.dim}Opening ${targetFile} in nano...${colors.reset}`
									);

									if (process.platform === 'win32') {
										// On Windows, try notepad as fallback
										console.log(
											`${colors.yellow}Note: Using notepad on Windows (nano not available)${colors.reset}`
										);
										execSync(`notepad "${targetFile}"`, { stdio: 'inherit' });
									} else {
										// On Unix-like systems, use nano
										execSync(`nano "${targetFile}"`, { stdio: 'inherit' });
									}

									console.log(`${colors.dim}Editor closed.${colors.reset}`);
								} catch (error) {
									console.log(
										`${colors.red}Error opening editor: ${error.message}${colors.reset}`
									);
								}
							}
							break;

						case 'cp':
							if (args.length < 2) {
								console.log(
									`${colors.red}Usage: cp <source> <destination>${colors.reset}`
								);
							} else {
								try {
									const path = require('path');
									const source = path.isAbsolute(args[0])
										? args[0]
										: path.resolve(navigationState.currentDirectory, args[0]);
									const dest = path.isAbsolute(args[1])
										? args[1]
										: path.resolve(navigationState.currentDirectory, args[1]);

									console.log(
										`${colors.dim}Copying ${source} to ${dest}...${colors.reset}`
									);

									if (process.platform === 'win32') {
										// Windows copy command
										const fs = require('fs');
										if (fs.lstatSync(source).isDirectory()) {
											execSync(`xcopy /E /I /Y "${source}" "${dest}"`, {
												stdio: 'inherit',
											});
										} else {
											execSync(`copy "${source}" "${dest}"`, {
												stdio: 'inherit',
											});
										}
									} else {
										// Unix cp command with recursive support
										execSync(`cp -r "${source}" "${dest}"`, {
											stdio: 'inherit',
										});
									}

									console.log(
										`${colors.green}Copy completed successfully.${colors.reset}`
									);
								} catch (error) {
									console.log(
										`${colors.red}Error copying: ${error.message}${colors.reset}`
									);
								}
							}
							break;

						case 'mv':
							if (args.length < 2) {
								console.log(
									`${colors.red}Usage: mv <source> <destination>${colors.reset}`
								);
							} else {
								try {
									const path = require('path');
									const source = path.isAbsolute(args[0])
										? args[0]
										: path.resolve(navigationState.currentDirectory, args[0]);
									const dest = path.isAbsolute(args[1])
										? args[1]
										: path.resolve(navigationState.currentDirectory, args[1]);

									console.log(
										`${colors.dim}Moving ${source} to ${dest}...${colors.reset}`
									);

									if (process.platform === 'win32') {
										// Windows move command
										execSync(`move "${source}" "${dest}"`, {
											stdio: 'inherit',
										});
									} else {
										// Unix mv command
										execSync(`mv "${source}" "${dest}"`, { stdio: 'inherit' });
									}

									console.log(
										`${colors.green}Move completed successfully.${colors.reset}`
									);
								} catch (error) {
									console.log(
										`${colors.red}Error moving: ${error.message}${colors.reset}`
									);
								}
							}
							break;

						case 'rm':
							if (!args.length) {
								console.log(
									`${colors.red}Usage: rm [-r] [-f] <file|directory>${colors.reset}`
								);
								console.log(
									`${colors.dim}  -r: recursive (for directories)${colors.reset}`
								);
								console.log(
									`${colors.dim}  -f: force (no confirmation)${colors.reset}`
								);
							} else {
								try {
									const path = require('path');
									let recursive = false;
									let force = false;
									let targets = [];

									// Parse flags and targets
									for (const arg of args) {
										if (arg === '-r' || arg === '-rf' || arg === '-fr') {
											recursive = true;
											if (arg.includes('f')) force = true;
										} else if (arg === '-f') {
											force = true;
										} else if (!arg.startsWith('-')) {
											targets.push(arg);
										}
									}

									if (!targets.length) {
										console.log(
											`${colors.red}No files specified for removal${colors.reset}`
										);
										break;
									}

									// Resolve paths
									const resolvedTargets = targets.map((target) =>
										path.isAbsolute(target)
											? target
											: path.resolve(navigationState.currentDirectory, target)
									);

									// Check if files exist
									const fs = require('fs');
									const existingTargets = resolvedTargets.filter((target) =>
										fs.existsSync(target)
									);

									if (!existingTargets.length) {
										console.log(
											`${colors.red}No existing files found to remove${colors.reset}`
										);
										break;
									}

									// Show what will be removed
									console.log(
										`${colors.dim}Files/directories to remove:${colors.reset}`
									);
									existingTargets.forEach((target) => {
										const isDir = fs.lstatSync(target).isDirectory();
										console.log(`  ${isDir ? '📁' : '📄'} ${target}`);
									});

									// Confirmation prompt (unless -f flag is used)
									if (!force) {
										console.log('');
										const confirmRl = require('readline').createInterface({
											input: process.stdin,
											output: process.stdout,
										});

										confirmRl.question(
											`${colors.yellow}Are you sure you want to remove these ${existingTargets.length} item(s)? (y/N): ${colors.reset}`,
											(answer) => {
												confirmRl.close();

												if (
													answer.toLowerCase() === 'y' ||
													answer.toLowerCase() === 'yes'
												) {
													performRemoval();
												} else {
													console.log(
														`${colors.dim}Operation cancelled.${colors.reset}`
													);
													askForInput();
												}
											}
										);
										return; // Exit early, will continue after confirmation
									} else {
										performRemoval();
									}

									function performRemoval() {
										try {
											existingTargets.forEach((target) => {
												if (process.platform === 'win32') {
													const isDir = fs.lstatSync(target).isDirectory();
													if (isDir && recursive) {
														execSync(`rmdir /s /q "${target}"`, {
															stdio: 'inherit',
														});
													} else if (!isDir) {
														execSync(`del /f "${target}"`, {
															stdio: 'inherit',
														});
													} else {
														console.log(
															`${colors.red}${target} is a directory, use -r flag to remove recursively${colors.reset}`
														);
													}
												} else {
													if (recursive) {
														execSync(`rm -rf "${target}"`, {
															stdio: 'inherit',
														});
													} else {
														execSync(`rm -f "${target}"`, { stdio: 'inherit' });
													}
												}
											});

											console.log(
												`${colors.green}Removal completed successfully.${colors.reset}`
											);
										} catch (error) {
											console.log(
												`${colors.red}Error removing files: ${error.message}${colors.reset}`
											);
										}
										askForInput();
									}
								} catch (error) {
									console.log(
										`${colors.red}Error processing removal: ${error.message}${colors.reset}`
									);
								}
							}
							break;

						case 'mkdir':
							if (!args.length) {
								console.log(
									`${colors.red}Usage: mkdir <directory>${colors.reset}`
								);
							} else {
								try {
									const path = require('path');
									const fs = require('fs');

									for (const dirArg of args) {
										let targetDir;

										// Check if the path starts with a PM2 process ID
										const separator =
											process.platform === 'win32' ? /[/\\]/ : /\//;
										const pathParts = dirArg.split(separator);
										const firstPart = pathParts[0];
										const processId = parseInt(firstPart);

										if (!isNaN(processId) && !path.isAbsolute(dirArg)) {
											// This looks like a PM2 process ID path
											try {
												const rawData = execSync('pm2 jlist', {
													encoding: 'utf8',
												});
												const jlistData = JSON.parse(rawData);

												const pm2Process = jlistData.find(
													(p) => p.pm_id === processId
												);

												if (!pm2Process) {
													console.log(
														`${colors.red}Process ${processId} not found${colors.reset}`
													);
													continue;
												}

												const cwd = pm2Process.pm2_env?.cwd || null;

												if (!cwd || cwd === 'N/A') {
													console.log(
														`${colors.red}No working directory found for process ${processId}${colors.reset}`
													);
													continue;
												}

												// Build the target path using PM2 process cwd
												const subPath = pathParts.slice(1).join(path.sep);
												targetDir = subPath ? path.resolve(cwd, subPath) : cwd;
											} catch (pm2Error) {
												console.log(
													`${colors.red}Error getting PM2 process info: ${pm2Error.message}${colors.reset}`
												);
												continue;
											}
										} else {
											// Regular path resolution
											targetDir = path.isAbsolute(dirArg)
												? dirArg
												: path.resolve(
														navigationState.currentDirectory,
														dirArg
												  );
										}

										console.log(
											`${colors.dim}Creating directory: ${targetDir}${colors.reset}`
										);

										if (fs.existsSync(targetDir)) {
											console.log(
												`${colors.yellow}Directory already exists: ${targetDir}${colors.reset}`
											);
											continue;
										}

										fs.mkdirSync(targetDir, { recursive: true });
										console.log(
											`${colors.green}Directory created successfully: ${targetDir}${colors.reset}`
										);
									}
								} catch (error) {
									console.log(
										`${colors.red}Error creating directory: ${error.message}${colors.reset}`
									);
								}
							}
							break;

						case 'touch':
							if (!args.length) {
								console.log(
									`${colors.red}Usage: touch <filename>${colors.reset}`
								);
							} else {
								try {
									const path = require('path');
									const fs = require('fs');

									for (const fileArg of args) {
										let targetFile;

										// Check if the path starts with a PM2 process ID
										const separator =
											process.platform === 'win32' ? /[/\\]/ : /\//;
										const pathParts = fileArg.split(separator);
										const firstPart = pathParts[0];
										const processId = parseInt(firstPart);

										if (!isNaN(processId) && !path.isAbsolute(fileArg)) {
											// This looks like a PM2 process ID path
											try {
												const rawData = execSync('pm2 jlist', {
													encoding: 'utf8',
												});
												const jlistData = JSON.parse(rawData);

												const pm2Process = jlistData.find(
													(p) => p.pm_id === processId
												);

												if (!pm2Process) {
													console.log(
														`${colors.red}Process ${processId} not found${colors.reset}`
													);
													continue;
												}

												const cwd = pm2Process.pm2_env?.cwd || null;

												if (!cwd || cwd === 'N/A') {
													console.log(
														`${colors.red}No working directory found for process ${processId}${colors.reset}`
													);
													continue;
												}

												// Build the target path using PM2 process cwd
												const subPath = pathParts.slice(1).join(path.sep);
												targetFile = subPath
													? path.resolve(cwd, subPath)
													: path.resolve(cwd, 'touched_file');
											} catch (pm2Error) {
												console.log(
													`${colors.red}Error getting PM2 process info: ${pm2Error.message}${colors.reset}`
												);
												continue;
											}
										} else {
											// Regular path resolution
											targetFile = path.isAbsolute(fileArg)
												? fileArg
												: path.resolve(
														navigationState.currentDirectory,
														fileArg
												  );
										}

										console.log(
											`${colors.dim}Creating/updating file: ${targetFile}${colors.reset}`
										);

										if (fs.existsSync(targetFile)) {
											// Update file timestamp (like Unix touch)
											const now = new Date();
											fs.utimesSync(targetFile, now, now);
											console.log(
												`${colors.green}File timestamp updated: ${targetFile}${colors.reset}`
											);
										} else {
											// Create empty file
											const dir = path.dirname(targetFile);
											if (!fs.existsSync(dir)) {
												fs.mkdirSync(dir, { recursive: true });
											}
											fs.writeFileSync(targetFile, '');
											console.log(
												`${colors.green}File created successfully: ${targetFile}${colors.reset}`
											);
										}
									}
								} catch (error) {
									console.log(
										`${colors.red}Error creating/updating file: ${error.message}${colors.reset}`
									);
								}
							}
							break;

						case 'c':
						case 'config':
							// Check for dialog/TUI flags
							const useDialog =
								args.includes('--dialog') ||
								args.includes('--tui') ||
								args.includes('--ui');

							if (useDialog) {
								// Exit interactive mode to run dialog in isolation
								console.log(
									`${colors.green}✅ Exiting interactive mode to run dialog...${colors.reset}`
								);
								rl.close();

								// Run dialog in isolated subprocess
								runDialogConfigEditorIsolated(navigationState);
								return;
							} else {
								await startEcosystemConfigEditor(
									navigationState,
									rl,
									askForInput,
									useDialog
								);
								return; // Don't call askForInput again
							}

						case 'p':
						case 'port':
							console.log(
								`${colors.green}🔌 Launching PM2 Port Manager...${colors.reset}`
							);

							try {
								// Check if pm2-port.js exists
								const fs = require('fs');
								const path = require('path');
								const portScriptPath = path.join(__dirname, 'pm2-port.js');

								if (!fs.existsSync(portScriptPath)) {
									console.log(
										`${colors.red}Error: pm2-port.js not found in current directory${colors.reset}`
									);
									console.log(
										`${colors.dim}Expected path: ${portScriptPath}${colors.reset}`
									);
									break;
								}

								// Execute pm2-port.js with proper stdio inheritance for dialog interaction
								console.log(
									`${colors.dim}Executing: node pm2-port.js${colors.reset}`
								);
								console.log(
									`${colors.dim}Press Ctrl+C to return to PM2 status interactive mode${colors.reset}`
								);
								console.log(''); // Add spacing

								const result = execSync('node pm2-port.js', {
									cwd: __dirname,
									stdio: 'inherit', // This enables interactive dialog input/output
									encoding: 'utf8',
								});

								console.log(''); // Add spacing after pm2-port.js exits
								console.log(
									`${colors.green}✅ PM2 Port Manager completed.${colors.reset}`
								);
								console.log(
									`${colors.dim}Returned to PM2 status interactive mode.${colors.reset}`
								);
							} catch (error) {
								console.log(''); // Add spacing if there was an error
								if (error.status === 130) {
									// Ctrl+C was pressed
									console.log(
										`${colors.yellow}PM2 Port Manager was interrupted.${colors.reset}`
									);
								} else {
									console.log(
										`${colors.red}Error running PM2 Port Manager: ${error.message}${colors.reset}`
									);
								}
								console.log(
									`${colors.dim}Returned to PM2 status interactive mode.${colors.reset}`
								);
							}
							break;

						case 'test-deps':
							testSystemDependencies(askForInput);
							return; // Don't call askForInput again

						case 'git':
						case 'g':
							if (!args.length) {
								console.log(
									`${colors.red}Usage: git <git-command> [arguments]${colors.reset}`
								);
								console.log(`${colors.dim}Examples:${colors.reset}`);
								console.log(
									`  ${colors.brightCyan}git status${colors.reset} or ${colors.brightCyan}g status${colors.reset} - Show git status`
								);
								console.log(
									`  ${colors.brightCyan}git fetch --all${colors.reset} or ${colors.brightCyan}g fetch --all${colors.reset} - Fetch from all remotes`
								);
								console.log(
									`  ${colors.brightCyan}git pull${colors.reset} or ${colors.brightCyan}g pull${colors.reset} - Pull latest changes`
								);
								console.log(
									`  ${colors.brightCyan}git log --oneline -10${colors.reset} or ${colors.brightCyan}g log --oneline -10${colors.reset} - Show last 10 commits`
								);
							} else {
								try {
									// Prepare git command with all arguments
									const gitCommand = `git ${args.join(' ')}`;
									console.log(
										`${colors.dim}Executing: ${gitCommand}${colors.reset}`
									);
									console.log(
										`${colors.dim}Working directory: ${navigationState.currentDirectory}${colors.reset}`
									);

									// Execute git command with proper stdio inheritance for interactive input
									// This allows git to prompt for username/password if needed
									const result = execSync(gitCommand, {
										cwd: navigationState.currentDirectory,
										stdio: 'inherit', // This enables interactive input/output
										encoding: 'utf8',
									});

									// Note: when stdio is 'inherit', execSync doesn't return output
									// as it's directly piped to the terminal
									console.log(
										`${colors.green}Git command completed successfully.${colors.reset}`
									);
								} catch (error) {
									// Git command failed
									console.log(
										`${colors.red}Git command failed with exit code ${
											error.status || 'unknown'
										}${colors.reset}`
									);
									if (
										error.message &&
										error.message !== `Command failed: git ${args.join(' ')}`
									) {
										console.log(
											`${colors.red}Error: ${error.message}${colors.reset}`
										);
									}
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

						case 'reload':
						case 'switch':
							// Legacy commands - show deprecation notice and redirect
							console.log(
								`${colors.yellow}Note: 'reload'/'switch' commands are deprecated. Use 'switch-shell' instead.${colors.reset}`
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
						case 'exit':
							console.log(
								`${colors.dim}Exiting interactive mode${colors.reset}`
							);
							try {
								if (!rl.closed) {
									rl.close();
								}
							} catch (error) {
								console.log(
									`${colors.red}Error closing readline: ${error.message}${colors.reset}`
								);
							}
							return;

						default:
							console.log(
								`${colors.red}Unknown command: ${command}${colors.reset}`
							);
							console.log(
								`${colors.dim}Type 'q' to quit or 'i' for info${colors.reset}`
							);
					}
				} catch (error) {
					console.error(
						`${colors.red}Error executing command: ${error.message}${colors.reset}`
					);
					if (error.stderr) {
						console.error(
							`${colors.red}stderr: ${error.stderr}${colors.reset}`
						);
					}
				}

				// Only continue if readline is still active
				if (!rl.closed) {
					console.log(''); // Empty line
					askForInput(); // Ask again
				}
			});
		};

		// Handle Ctrl+C gracefully
		rl.on('SIGINT', () => {
			// Only show exit message if we're not in a sub-process
			if (!global.inSubProcess) {
				console.log('\n');
				console.log(`${colors.dim}Exiting interactive mode${colors.reset}`);
				global.interactiveModeActive = false;
				if (!rl.closed) {
					rl.close();
				}
			} else {
				// If we're in a sub-process, let the sub-process handle the SIGINT
				// Don't do anything here to avoid conflicts
			}
		});

		// Handle close event to clean up
		rl.on('close', () => {
			global.currentRl = null;
			global.interactiveModeActive = false;
		});

		askForInput();
	} catch (error) {
		console.error(
			`${colors.red}Error starting interactive mode: ${error.message}${colors.reset}`
		);
		global.interactiveModeActive = false;
		global.currentRl = null;
		process.exit(1);
	}
}

// Function to format name with colored prefix and clickable link
function formatNameWithColoredPrefix(name, cwd, id) {
	if (!name || typeof name !== 'string') return name;

	const colonIndex = name.indexOf(':');
	if (colonIndex === -1) return name; // No colon found, return as is

	const prefix = name.substring(0, colonIndex); // Exclude the colon for color lookup
	const prefixWithColon = name.substring(0, colonIndex + 1); // Include the colon for display
	const suffix = name.substring(colonIndex + 1); // Everything after the colon

	const prefixColor = getNamePrefixColor(prefix);

	// Create clickable command
	const clickCommand = cwd !== 'N/A' ? `cd "${cwd}"` : `pm2 show ${id}`;

	// Format the full name with clickable link
	const fullName = `${prefixColor}${prefixWithColon}${colors.reset}${suffix}`;

	return createClickableLink(fullName, clickCommand);
}

// Function to get cell color based on column
function getCellColor(columnName, value) {
	switch (columnName) {
		case 'id':
			return colors.brightCyan;
		case 'name':
			return getNamePrefixColor(value);
		case 'mode':
			return colors.bgWhite + colors.black; // White background, black text
		case 'status':
			return getStatusColor(value);
		case 'watching':
			return colors.gray;
		default:
			return colors.white;
	}
}

// Function to scan .env file in a specific directory for PORT value
function scanEnvFileForPort(envFilePath) {
	try {
		if (!fs.existsSync(envFilePath)) {
			return null;
		}

		const envContent = fs.readFileSync(envFilePath, 'utf8');
		const lines = envContent.split('\n');

		// Find PORT line
		for (let i = 0; i < lines.length; i++) {
			const line = lines[i].trim();
			// Match PORT=value or PORT = value (with optional quotes)
			const portMatch = line.match(/^PORT\s*=\s*["']?(\d+)["']?/);
			if (portMatch) {
				return portMatch[1];
			}
		}

		return null;
	} catch (error) {
		return null;
	}
}

// Function to find Node.js processes by script path correlation
function findNodeProcessByScriptPath(pm2Process) {
	try {
		const pm2Cwd = pm2Process.pm2_env?.cwd;
		const pm2Script =
			pm2Process.pm2_env?.pm_exec_path || pm2Process.pm2_env?.script;

		if (!pm2Cwd || !pm2Script) {
			return null;
		}

		// Get all Node.js processes with their command lines
		const psOutput = execSync(`ps aux | grep -E 'node|npm' | grep -v grep`, {
			encoding: 'utf8',
			timeout: 3000,
		}).trim();

		if (!psOutput) {
			return null;
		}

		const lines = psOutput.split('\n');

		for (const line of lines) {
			const parts = line.trim().split(/\s+/);
			if (parts.length < 11) continue;

			const pid = parts[1];
			const command = parts.slice(10).join(' ');

			// Check if this process matches our PM2 process by script path or CWD
			if (command.includes(pm2Script) || command.includes(pm2Cwd)) {
				// Verify PID matches if PM2 has a valid PID
				if (
					pm2Process.pid &&
					pm2Process.pid !== 0 &&
					pid === pm2Process.pid.toString()
				) {
					return pid;
				}

				// If PM2 PID is 0 or doesn't match, check by path correlation
				if (command.includes(pm2Script)) {
					return pid;
				}
			}
		}

		return null;
	} catch (error) {
		return null;
	}
}

// Function to get port from PID using network tools
function getPortFromPID(pid) {
	try {
		// Use netstat to find listening ports for this PID
		const netstatOutput = execSync(
			`netstat -tulpn 2>/dev/null | grep ":.*LISTEN.*${pid}/" || echo ""`,
			{ encoding: 'utf8', timeout: 2000 }
		).trim();

		if (netstatOutput) {
			// Extract port numbers from netstat output
			const portMatches = netstatOutput.match(/:(\d+)\s+.*LISTEN.*${pid}\//g);
			if (portMatches && portMatches.length > 0) {
				// Get the first port found
				const portMatch = portMatches[0].match(/:(\d+)/);
				if (portMatch) {
					return portMatch[1];
				}
			}
		}

		// Fallback: Use lsof if netstat didn't work
		const lsofOutput = execSync(
			`lsof -i -P -n | grep ${pid} | grep LISTEN | head -1 || echo ""`,
			{ encoding: 'utf8', timeout: 2000 }
		).trim();

		if (lsofOutput) {
			const lsofPortMatch = lsofOutput.match(/:(\d+)\s+\(LISTEN\)/);
			if (lsofPortMatch) {
				return lsofPortMatch[1];
			}
		}

		return null;
	} catch (error) {
		return null;
	}
}

// Function to scan nginx config files for matching root path and extract proxy_pass ports
function scanNginxConfigForPort(pm2Cwd) {
	try {
		if (!pm2Cwd) {
			return null;
		}

		// Get all nginx config files
		const nginxConfigDir = '/etc/nginx/sites-available/';
		if (!fs.existsSync(nginxConfigDir)) {
			return null;
		}

		const configFiles = fs.readdirSync(nginxConfigDir);

		for (const configFile of configFiles) {
			// Skip backup files and hidden files
			if (configFile.startsWith('.') || configFile.match(/\.bak-\d+$/)) {
				continue;
			}

			const configPath = path.join(nginxConfigDir, configFile);

			try {
				const configContent = fs.readFileSync(configPath, 'utf8');

				// Check if this nginx config has a root directive matching our PM2 CWD
				if (hasMatchingRoot(configContent, pm2Cwd)) {
					// Extract port from proxy_pass directives
					const port = extractProxyPassPort(configContent);
					if (port) {
						return port;
					}
				}
			} catch (error) {
				// Skip files that can't be read
				continue;
			}
		}

		return null;
	} catch (error) {
		return null;
	}
}

// Function to check if nginx config has a root directive matching the PM2 CWD
function hasMatchingRoot(configContent, pm2Cwd) {
	try {
		const lines = configContent.split('\n');
		const normalizedPM2Cwd = path.resolve(pm2Cwd);

		for (const line of lines) {
			const trimmedLine = line.trim();

			// Look for root directive: root /path/to/directory;
			const rootMatch = trimmedLine.match(/^\s*root\s+([^;\s]+)\s*;/);
			if (rootMatch) {
				const rootPath = rootMatch[1];
				const normalizedRootPath = path.resolve(rootPath);

				// More flexible path matching strategies
				if (isPathRelated(normalizedPM2Cwd, normalizedRootPath)) {
					return true;
				}
			}
		}

		return false;
	} catch (error) {
		return false;
	}
}

// Function to check if two paths are related (flexible matching)
function isPathRelated(pm2Path, nginxRootPath) {
	try {
		// Normalize paths and split into segments
		const pm2Segments = pm2Path.split(path.sep).filter((seg) => seg.length > 0);
		const nginxSegments = nginxRootPath
			.split(path.sep)
			.filter((seg) => seg.length > 0);

		// Strategy 1: Direct parent-child relationship
		if (
			pm2Path.startsWith(nginxRootPath) ||
			nginxRootPath.startsWith(pm2Path)
		) {
			return true;
		}

		// Strategy 2: Check if paths share a significant common base (at least 3 segments)
		let commonSegments = 0;
		const minLength = Math.min(pm2Segments.length, nginxSegments.length);

		for (let i = 0; i < minLength; i++) {
			if (pm2Segments[i] === nginxSegments[i]) {
				commonSegments++;
			} else {
				break;
			}
		}

		// If they share at least 3 path segments (e.g., /var/www/projectA), consider them related
		if (commonSegments >= 3) {
			return true;
		}

		// Strategy 3: Check if one path contains the other using indexOf (for complex nested structures)
		if (
			pm2Path.indexOf(nginxRootPath) !== -1 ||
			nginxRootPath.indexOf(pm2Path) !== -1
		) {
			return true;
		}

		// Strategy 4: Extract project name and check if they're in the same project
		const pm2ProjectName = extractProjectName(pm2Path);
		const nginxProjectName = extractProjectName(nginxRootPath);

		if (
			pm2ProjectName &&
			nginxProjectName &&
			pm2ProjectName === nginxProjectName
		) {
			return true;
		}

		return false;
	} catch (error) {
		return false;
	}
}

// Function to extract project name from path (assuming /var/www/projectName pattern)
function extractProjectName(fullPath) {
	try {
		const segments = fullPath.split(path.sep).filter((seg) => seg.length > 0);

		// Look for common patterns: /var/www/projectName, /home/user/projectName, etc.
		const wwwIndex = segments.indexOf('www');
		if (wwwIndex !== -1 && wwwIndex + 1 < segments.length) {
			return segments[wwwIndex + 1];
		}

		// Look for project patterns in user directories
		const homeIndex = segments.indexOf('home');
		if (homeIndex !== -1 && homeIndex + 2 < segments.length) {
			return segments[homeIndex + 2]; // /home/user/projectName
		}

		// Look for projects in other common locations
		if (segments.length >= 3) {
			// Return the 3rd segment as potential project name
			return segments[2];
		}

		return null;
	} catch (error) {
		return null;
	}
}

// Function to extract port from proxy_pass directives in nginx config
function extractProxyPassPort(configContent) {
	try {
		const lines = configContent.split('\n');

		for (const line of lines) {
			const trimmedLine = line.trim();

			// Look for proxy_pass directives with localhost or 127.0.0.1
			// Examples:
			// proxy_pass http://localhost:3000;
			// proxy_pass http://127.0.0.1:8080/;
			const proxyPassMatch = trimmedLine.match(
				/^\s*proxy_pass\s+https?:\/\/(?:localhost|127\.0\.0\.1):(\d+)/
			);
			if (proxyPassMatch) {
				return proxyPassMatch[1];
			}
		}

		return null;
	} catch (error) {
		return null;
	}
}

// Enhanced function to get port for a PM2 process with multiple detection strategies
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

		// Strategy 4: Find Node.js process by script path correlation and check its ports
		const correlatedPID = findNodeProcessByScriptPath(process);
		if (correlatedPID && correlatedPID !== pid) {
			const portFromCorrelatedPID = getPortFromPID(correlatedPID);
			if (portFromCorrelatedPID) {
				return portFromCorrelatedPID;
			}
		}

		// Strategy 5: Scan Nginx configuration files for matching root path and proxy_pass ports
		if (pm2Cwd) {
			const nginxPort = scanNginxConfigForPort(pm2Cwd);
			if (nginxPort) {
				return nginxPort;
			}
		}

		return 'N/A';
	} catch (error) {
		return 'N/A';
	}
}

// Function to get PM2 data
function getPM2Data() {
	try {
		const rawData = execSync('pm2 jlist', { encoding: 'utf8' });
		const data = JSON.parse(rawData);

		return data.map((process) => {
			return {
				id: process.pm_id || 0,
				name: process.name,
				namespace: process.pm2_env.namespace || 'default',
				version: process.pm2_env.version || 'N/A',
				mode: process.pm2_env.exec_mode || 'N/A',
				pid: process.pid === 0 ? '0' : process.pid,
				uptime: formatUptime(process.pm2_env.pm_uptime),
				restart: process.pm2_env.restart_time,
				status: process.pm2_env.status,
				port: getPortForPM2Process(process),
				cpu: `${process.monit.cpu}%`,
				mem: `${Math.floor((process.monit.memory || 0) / 1024 / 1024)}mb`,
				user: process.pm2_env.username || 'N/A',
				watching: process.pm2_env.watch ? 'enabled' : 'disabled',
				cwd: process.pm2_env.cwd || 'N/A',
			};
		});
	} catch (error) {
		console.error(
			`${colors.red}Error getting PM2 data: ${error.message}${colors.reset}`
		);
		process.exit(1);
	}
}

// Function to sort data
function sortData(data, sortBy) {
	if (!sortBy) return data;

	return data.sort((a, b) => {
		const aVal = a[sortBy];
		const bVal = b[sortBy];

		// Handle numeric values
		if (typeof aVal === 'number' && typeof bVal === 'number') {
			return aVal - bVal;
		}

		// Handle string values
		return String(aVal).localeCompare(String(bVal));
	});
}

// Function to calculate optimal column widths
function calculateColumnWidths(data, columns) {
	const widths = {};

	// Initialize with header lengths
	columns.forEach((col) => {
		const headerLength = col === 'restart' ? 1 : col.length;
		widths[col] = headerLength;
	});

	// Calculate max width for each column based on data
	data.forEach((row) => {
		columns.forEach((col) => {
			const value = String(row[col] || '');
			let length = value.length;

			// Special handling for name column - calculate width without color codes
			if (col === 'name') {
				// For name column, we need to account for the formatted name with colors
				const formattedName = formatNameWithColoredPrefix(
					value,
					row.cwd,
					row.id
				);
				length = getVisibleTextLength(formattedName);
			}

			if (length > widths[col]) {
				widths[col] = length;
			}
		});
	});

	// Add padding and ensure minimum spacing
	columns.forEach((col) => {
		// Use the calculated width (max of header or data) + padding
		const calculatedWidth = widths[col] + 2; // +2 for left and right padding

		// Only apply minimum width if the calculated width is too small
		let minWidth = getMinimumWidth(col);

		// Special handling for ID column to ensure consistent spacing
		if (col === 'id') {
			// ID column should accommodate 2-digit numbers with equal padding
			minWidth = Math.max(minWidth, 4); // 2 digits + 1 left space + 1 right space
		}

		// Use the larger of calculated width or minimum width
		widths[col] = Math.max(calculatedWidth, minWidth);
	});

	return widths;
}

// Function to get minimum width for a column
function getMinimumWidth(col) {
	switch (col) {
		case 'id':
			return 5; // Minimum for 2-digit numbers with padding
		case 'pid':
			return 7; // Minimum for process IDs
		case 'uptime':
			return 6; // Minimum for "uptime" header (6 chars)
		case 'restart':
			return 3; // Minimum for "↺" symbol with padding
		case 'cpu':
			return 5; // Minimum for "cpu" header (3 chars) + padding
		case 'mem':
			return 5; // Minimum for "mem" header (3 chars) + padding
		case 'user':
			return 6; // Minimum for "user" header (4 chars) + padding
		case 'watching':
			return 11; // Minimum for "watching" header (8 chars) + padding
		case 'mode':
			return 6; // Minimum for "mode" header (4 chars) + padding
		case 'namespace':
			return 10; // Minimum for "namespace" header (9 chars) + padding
		case 'version':
			return 9; // Minimum for "version" header (7 chars) + padding
		case 'status':
			return 8; // Minimum for "status" header (6 chars) + padding
		case 'name':
			return 15; // Minimum for name column
		default:
			return 10;
	}
}

// Function to pad text to specified width
function padText(text, width, align = 'left') {
	const str = String(text);
	if (align === 'right') {
		return str.padStart(width);
	}
	return str.padEnd(width);
}

// Function to create table using custom rendering
function createTable(data) {
	// Calculate optimal column widths
	const columnWidths = calculateColumnWidths(data, columns);

	// Prepare headers
	const headers = columns.map((col) => {
		switch (col) {
			case 'restart':
				return '↺';
			default:
				return col;
		}
	});

	// Prepare data rows
	const rows = data.map((row) => {
		return columns.map((col) => {
			const value = row[col];
			const stringValue =
				value !== undefined && value !== null ? String(value) : '';

			// Special handling for name column - format with colored prefix and clickable link
			if (col === 'name') {
				return formatNameWithColoredPrefix(stringValue, row.cwd, row.id);
			}

			return stringValue;
		});
	});

	// Build table string
	let tableString = '';

	// Top border (gray color)
	tableString += `${colors.gray}┌`;
	columns.forEach((col, index) => {
		tableString += '─'.repeat(columnWidths[col]);
		if (index < columns.length - 1) {
			tableString += '┬';
		}
	});
	tableString += `┐${colors.reset}\n`;

	// Header row (blue/cyan color)
	tableString += `${colors.gray}│${colors.reset}`;
	columns.forEach((col, index) => {
		const headerText = headers[index];
		tableString += ` ${colors.brightCyan}${headerText}${colors.reset}`;
		tableString += ' '.repeat(columnWidths[col] - headerText.length - 1);
		if (index < columns.length - 1) {
			tableString += `${colors.gray}│${colors.reset}`;
		}
	});
	tableString += `${colors.gray}│${colors.reset}\n`;

	// Header separator (gray color)
	tableString += `${colors.gray}├`;
	columns.forEach((col, index) => {
		tableString += '─'.repeat(columnWidths[col]);
		if (index < columns.length - 1) {
			tableString += '┼';
		}
	});
	tableString += `┤${colors.reset}\n`;

	// Data rows (no borders between rows)
	rows.forEach((row, rowIndex) => {
		tableString += `${colors.gray}│${colors.reset}`;
		columns.forEach((col, index) => {
			const cellText = row[index] || ''; // Use array index since row is an array
			const columnName = col; // Use the column name directly

			// Truncate text to fit column width
			const maxCellWidth = columnWidths[col] - 2; // -2 for padding spaces
			const truncatedText = truncateText(cellText, maxCellWidth);

			if (columnName === 'mode') {
				// Special handling for mode column with background
				// Use black text on white background like PM2 original
				const textWithBg = `${colors.bgWhite}${colors.black}${truncatedText}${colors.reset}`;
				tableString += ` ${textWithBg}`;
				tableString += ' '.repeat(
					columnWidths[col] - getVisibleTextLength(truncatedText) - 1
				);
			} else if (columnName === 'name') {
				// Special handling for name column - already has color codes embedded
				const cellWidth = columnWidths[col];
				const textWidth = getVisibleTextLength(truncatedText);
				const totalPadding = cellWidth - textWidth;
				const leftPadding = 1; // Always 1 space on left
				const rightPadding = totalPadding - leftPadding;

				tableString += ' '.repeat(leftPadding);
				tableString += truncatedText; // Already formatted with colors
				tableString += ' '.repeat(rightPadding);
			} else {
				// Normal cell with color
				const cellColor = getCellColor(columnName, truncatedText);

				// Special handling for ID column to center the numbers
				if (columnName === 'id') {
					const cellWidth = columnWidths[col];
					const textWidth = getVisibleTextLength(truncatedText);
					const totalPadding = cellWidth - textWidth;
					const leftPadding = Math.floor(totalPadding / 2);
					const rightPadding = totalPadding - leftPadding;

					tableString += ' '.repeat(leftPadding);
					tableString += `${cellColor}${truncatedText}${colors.reset}`;
					tableString += ' '.repeat(rightPadding);
				} else {
					// Other columns: left-aligned with equal padding
					const cellWidth = columnWidths[col];
					const textWidth = getVisibleTextLength(truncatedText);
					const totalPadding = cellWidth - textWidth;
					const leftPadding = 1; // Always 1 space on left
					const rightPadding = totalPadding - leftPadding;

					tableString += ' '.repeat(leftPadding);
					tableString += `${cellColor}${truncatedText}${colors.reset}`;
					tableString += ' '.repeat(rightPadding);
				}
			}

			if (index < columns.length - 1) {
				tableString += `${colors.gray}│${colors.reset}`;
			}
		});
		tableString += `${colors.gray}│${colors.reset}\n`;
	});

	// Bottom border (gray color)
	tableString += `${colors.gray}└`;
	columns.forEach((col, index) => {
		tableString += '─'.repeat(columnWidths[col]);
		if (index < columns.length - 1) {
			tableString += '┴';
		}
	});
	tableString += `┘${colors.reset}\n`;

	return tableString;
}

// Main execution
function main() {
	console.log('');

	// Get terminal size
	const terminalSize = getTerminalSize();

	// Auto-detect responsive columns if not manually specified
	if (
		columns.length === defaultColumns.length &&
		!args.includes('--full') &&
		!args.includes('--compact')
	) {
		columns = getResponsiveColumns(terminalSize.width);
		console.log(
			`${colors.dim}Terminal width: ${terminalSize.width} chars - showing ${columns.length}/${defaultColumns.length} columns${colors.reset}`
		);
	}

	// Get PM2 data
	let data = getPM2Data();

	if (data.length === 0) {
		console.error(`${colors.red}No PM2 processes found${colors.reset}`);
		process.exit(1);
	}

	// Sort data if requested
	if (sortBy) {
		data = sortData(data, sortBy);
	}

	// Analyze and display name prefix groups
	analyzeNamePrefixes(data);

	// Create and display table
	const tableString = createTable(data);
	console.log(tableString);

	// Show commands if requested
	if (showCommands) {
		showProcessCommands(data);
	}

	// Start interactive mode if requested
	if (interactiveMode) {
		startInteractiveMode(data);
	} else if (!hideSuggestions) {
		console.log(
			`${colors.dim}Use pm2 show <id|name> to get more details about an app${colors.reset}`
		);
		console.log(
			`${colors.dim}Use --full for all columns, --compact for minimal columns${colors.reset}`
		);
		console.log(
			`${colors.dim}Use --list-cwd to see available commands for each process${colors.reset}`
		);
		console.log(
			`${colors.dim}Use ${colors.white}--(i)nteractive${colors.reset}${colors.dim} to enter interactive mode${colors.reset}`
		);

		// Show clickable link info
		if (supportsHyperlinks()) {
			// console.log(
			// 	`${colors.dim}💡 Click on process names to navigate to their directories${colors.reset}`
			// );
		} else {
			console.log(
				`${colors.dim}💡 Process names show commands to run (e.g., [cd "/path"] or [pm2 show 0])${colors.reset}`
			);
		}
		console.log(' ');
	}
}

// Run the script
main();
