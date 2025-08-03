#!/usr/bin/env node

// PM2 Port Manager - Comprehensive port scanning and management using dialog
const { spawn, execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

// Colors for console output (when not using dialog)
const colors = {
	red: '\x1b[0;31m',
	green: '\x1b[0;32m',
	yellow: '\x1b[1;33m',
	blue: '\x1b[0;34m',
	magenta: '\x1b[0;35m',
	cyan: '\x1b[0;36m',
	white: '\x1b[1;37m',
	gray: '\x1b[90m',
	bold: '\x1b[1m',
	dim: '\x1b[2m',
	reset: '\x1b[0m',
	brightBlue: '\x1b[94m',
	brightCyan: '\x1b[96m',
	brightGreen: '\x1b[92m',
	brightRed: '\x1b[91m',
	brightYellow: '\x1b[93m',
	orange: '\x1b[38;5;208m',
};

// Function to clear screen on exit
function clearScreen() {
	// Clear screen using ANSI escape sequences
	process.stdout.write('\x1b[2J\x1b[H');
}

// Debug logging system - writes to file instead of console since dialog hides output
const LOG_FILE = '/var/www/pm2-port.log';

function logDebug(...args) {
	const timestamp = new Date().toISOString();
	const message = args
		.map((arg) =>
			typeof arg === 'object' ? JSON.stringify(arg, null, 2) : String(arg)
		)
		.join(' ');
	const logEntry = `[${timestamp}] ${message}\n`;

	try {
		fs.appendFileSync(LOG_FILE, logEntry);
	} catch (error) {
		// Silent fallback - if we can't log to file, we'll just skip debug logging
	}
}

function logError(...args) {
	const timestamp = new Date().toISOString();
	const message = args
		.map((arg) =>
			typeof arg === 'object' ? JSON.stringify(arg, null, 2) : String(arg)
		)
		.join(' ');
	const logEntry = `[${timestamp}] ERROR: ${message}\n`;

	try {
		fs.appendFileSync(LOG_FILE, logEntry);
	} catch (error) {
		// Fallback to console if file write fails
		console.error(`[ERROR] ${message}`);
	}
}

// Initialize log file at start of each run
try {
	fs.writeFileSync(
		LOG_FILE,
		`=== PM2 Port Manager Started at ${new Date().toISOString()} ===\n`
	);
	logDebug('PM2 Port Manager initialized with file logging');
} catch (error) {
	// Silent fallback - if we can't log to file, we'll just skip debug logging
}

// Global state
let portData = {
	runningProcesses: [],
	ecosystemPorts: [],
	envFilePorts: [],
	pm2Processes: [],
	summary: [],
};

// Parse command line arguments
const args = process.argv.slice(2);
const showHelp = args.includes('--help') || args.includes('-h');

if (showHelp) {
	showUsage();
	process.exit(0);
}

// Function to show usage information
function showUsage() {
	console.log(
		`${colors.bold}${colors.brightCyan}🔌 PM2 Port Manager${colors.reset}`
	);
	console.log('');
	console.log(`${colors.bold}Usage:${colors.reset}`);
	console.log(
		`  ${colors.brightCyan}./pm2-port.js${colors.reset}                    - Launch interactive port scanner`
	);
	console.log(
		`  ${colors.brightCyan}./pm2-port.js${colors.reset} ${colors.brightYellow}<port>${colors.reset}             - Show details for specific port`
	);
	console.log(
		`  ${colors.brightCyan}./pm2-port.js${colors.reset} ${colors.gray}--search${colors.reset} ${colors.brightYellow}<port>${colors.reset}    - Search for port usage`
	);
	console.log(
		`  ${colors.brightCyan}./pm2-port.js${colors.reset} ${colors.gray}-s${colors.reset} ${colors.brightYellow}<port>${colors.reset}          - Search for port usage (short)`
	);
	console.log(
		`  ${colors.brightCyan}./pm2-port.js${colors.reset} ${colors.gray}--switch${colors.reset} ${colors.brightYellow}<old> <new>${colors.reset}  - Switch PM2 port directly`
	);
	console.log(
		`  ${colors.brightCyan}./pm2-port.js${colors.reset} ${colors.gray}-sw${colors.reset} ${colors.brightYellow}<old> <new>${colors.reset}    - Switch PM2 port (short)`
	);
	console.log(
		`  ${colors.brightCyan}./pm2-port.js${colors.reset} ${colors.gray}--help | -h${colors.reset}         - Show this help message`
	);
	console.log('');
	console.log(`${colors.bold}Examples:${colors.reset}`);
	console.log(
		`  ${colors.dim}./pm2-port.js 3000${colors.reset}           Show details for port 3000`
	);
	console.log(
		`  ${colors.dim}./pm2-port.js --search 8080${colors.reset}  Check if port 8080 is available`
	);
	console.log(
		`  ${colors.dim}./pm2-port.js -sw 3000 4000${colors.reset}  Change PM2 service from port 3000 to 4000`
	);
	console.log('');
	console.log(`${colors.bold}CLI Mode Behavior:${colors.reset}`);
	console.log(
		`  ${colors.dim}• CLI commands are one-shot executions (no interactive menu)${colors.reset}`
	);
	console.log(
		`  ${colors.dim}• Results are displayed and program exits automatically${colors.reset}`
	);
	console.log(
		`  ${colors.dim}• --search mode: "Search again" button continues in interactive mode${colors.reset}`
	);
	console.log('');
	console.log(`${colors.bold}Description:${colors.reset}`);
	console.log(
		`  ${colors.dim}Comprehensive port scanning and management tool that:${colors.reset}`
	);
	console.log(
		`  ${colors.dim}• Scans running Node.js processes for port usage${colors.reset}`
	);
	console.log(
		`  ${colors.dim}• Analyzes ecosystem.config.js for defined ports${colors.reset}`
	);
	console.log(
		`  ${colors.dim}• Checks .env files in project directories${colors.reset}`
	);
	console.log(
		`  ${colors.dim}• Monitors PM2 process port allocation${colors.reset}`
	);
	console.log(
		`  ${colors.dim}• Presents findings in an interactive dialog interface${colors.reset}`
	);
	console.log(
		`  ${colors.dim}• Direct CLI access for automation and scripting${colors.reset}`
	);
	console.log('');
}

// Function to check if dialog is available
function isDialogAvailable() {
	try {
		execSync('which dialog', { stdio: 'pipe' });
		return true;
	} catch (error) {
		return false;
	}
}

// Function to scan for ecosystem.config.js files
function scanEcosystemConfigs() {
	const possiblePaths = [
		'/var/www/ecosystem.config.js',
		path.join(__dirname, 'ecosystem.config.js'),
		path.join(process.cwd(), 'ecosystem.config.js'),
		path.join(process.env.HOME || '/root', '.pm2', 'ecosystem.config.js'),
	];

	// Remove duplicates and check existence
	const uniquePaths = [...new Set(possiblePaths)];
	return uniquePaths.filter((configPath) => fs.existsSync(configPath));
}

// Function to load ecosystem config
function loadEcosystemConfig(configPath) {
	if (!fs.existsSync(configPath)) {
		return null;
	}

	try {
		// Clear require cache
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

// Function to scan running Node.js processes for ports
async function scanRunningNodeProcesses() {
	const results = [];

	try {
		// Get all Node.js processes with their command lines
		const psOutput = execSync(
			"ps aux | grep -E 'node|npm' | grep -v grep | grep -E '/var/www|PORT='",
			{ encoding: 'utf8' }
		).trim();

		if (psOutput) {
			const lines = psOutput.split('\n');

			for (const line of lines) {
				const parts = line.trim().split(/\s+/);
				if (parts.length < 11) continue;

				const pid = parts[1];
				const user = parts[0];
				const command = parts.slice(10).join(' ');

				// Check if process points to /var/www
				if (command.includes('/var/www')) {
					// Try to find listening ports for this PID
					try {
						const netstatOutput = execSync(
							`netstat -tulpn 2>/dev/null | grep :${pid}/ || lsof -i -P -n | grep ${pid} | grep LISTEN || echo ""`,
							{ encoding: 'utf8' }
						).trim();

						if (netstatOutput) {
							const portMatches = netstatOutput.match(/:(\d+)/g);
							if (portMatches) {
								const ports = portMatches.map((match) => match.substring(1));
								ports.forEach((port) => {
									const resources = getProcessResources(pid);
									// Try to extract app name from command or path
									const extractedName = extractAppNameFromCommand(command);
									results.push({
										pid,
										user,
										port,
										name: extractedName,
										command:
											command.length > 80
												? command.substring(0, 80) + '...'
												: command,
										source: 'running_process',
										path: extractPath(command),
										namespace: extractNamespace(command),
										resources: resources,
									});
								});
							}
						}

						// Also check if PORT is mentioned in command line
						const portMatch = command.match(/PORT[=\s]+(\d+)/i);
						if (portMatch) {
							const port = portMatch[1];
							const resources = getProcessResources(pid);
							// Try to extract app name from command or path
							const extractedName = extractAppNameFromCommand(command);
							results.push({
								pid,
								user,
								port,
								name: extractedName,
								command:
									command.length > 80
										? command.substring(0, 80) + '...'
										: command,
								source: 'command_line',
								path: extractPath(command),
								namespace: extractNamespace(command),
								resources: resources,
							});
						}
					} catch (error) {
						// Skip this process if netstat/lsof fails
					}
				}
			}
		}
	} catch (error) {
		// No processes found or command failed
	}

	return results;
}

// Function to extract path from command
function extractPath(command) {
	// Try to find /var/www path
	const varWwwMatch = command.match(/\/var\/www\/[^\s]+/);
	if (varWwwMatch) {
		return varWwwMatch[0];
	}

	// Try to find any absolute path
	const pathMatch = command.match(/\/[^\s]+/);
	if (pathMatch) {
		return pathMatch[0];
	}

	return 'unknown';
}

// Function to extract namespace from command or path
function extractNamespace(command) {
	// Try to extract namespace from path like /var/www/dev/, /var/www/staging/, etc.
	const namespaceMatch = command.match(
		/\/var\/www\/(dev|staging|production)\//
	);
	if (namespaceMatch) {
		return namespaceMatch[1];
	}

	// Try to find NODE_ENV in command line
	const nodeEnvMatch = command.match(
		/NODE_ENV[=\s]+(dev|development|staging|production)/i
	);
	if (nodeEnvMatch) {
		const env = nodeEnvMatch[1].toLowerCase();
		if (env === 'development') return 'dev';
		return env;
	}

	// Default to 'unknown' if no namespace found
	return 'unknown';
}

// Function to extract app name from command line
function extractAppNameFromCommand(command) {
	// Try to extract from full /var/www path structure: /var/www/project/type/file
	const fullPathMatch = command.match(/\/var\/www\/([^\/]+)\/([^\/\s]+)/);
	if (fullPathMatch) {
		const projectName = fullPathMatch[1];
		const subPath = fullPathMatch[2];

		// Create intelligent name based on project and subpath
		const intelligentName = createIntelligentName(projectName, subPath);
		if (intelligentName) return intelligentName;
	}

	// Try to extract PM2 app name from command like "PM2 v5.3.0: God Daemon (/home/pm2/.pm2) -> start /var/www/..."
	const pm2AppMatch = command.match(/PM2.*?\/var\/www\/[^\/]+\/([^\/]+)/);
	if (pm2AppMatch) {
		return cleanAppName(pm2AppMatch[1]);
	}

	// Try to extract from /var/www path structure (single level)
	const pathMatch = command.match(/\/var\/www\/([^\/\s]+)/);
	if (pathMatch) {
		return cleanAppName(pathMatch[1]);
	}

	// Try to extract from script name
	const scriptMatch = command.match(/node\s+([^\/\s]*\.js)/);
	if (scriptMatch) {
		return cleanAppName(scriptMatch[1].replace('.js', ''));
	}

	// Fallback to generic name
	return 'Running Process';
}

// Function to create intelligent names from project and subpath
function createIntelligentName(projectName, subPath) {
	// Clean project name for better readability
	const cleanProject = cleanAppName(projectName);

	// Handle common patterns with project-specific naming
	if (subPath.includes('api-gateway') || subPath.includes('gateway')) {
		return `${cleanProject}: API Gateway`;
	}

	if (subPath.includes('middlewares') || subPath.includes('middleware')) {
		// If project name is already descriptive enough, just use it
		if (
			cleanProject.toLowerCase().includes('middleware') ||
			cleanProject.toLowerCase().includes('api') ||
			cleanProject.toLowerCase().includes('gateway')
		) {
			return cleanProject;
		}
		return `${cleanProject}: Middleware`;
	}

	if (subPath.includes('modules') || subPath.includes('module')) {
		// If project name is already descriptive enough, just use it
		if (
			cleanProject.toLowerCase().includes('module') ||
			cleanProject.toLowerCase().includes('core') ||
			cleanProject.toLowerCase().includes('library')
		) {
			return cleanProject;
		}
		return `${cleanProject}: Module`;
	}

	if (subPath.includes('services') || subPath.includes('service')) {
		// If project name is already descriptive enough, just use it
		if (
			cleanProject.toLowerCase().includes('service') ||
			cleanProject.toLowerCase().includes('api') ||
			cleanProject.toLowerCase().includes('backend')
		) {
			return cleanProject;
		}
		return `${cleanProject}: Service`;
	}

	if (subPath.includes('apps') || subPath.includes('app')) {
		// If project name is already descriptive enough, just use it
		if (
			cleanProject.toLowerCase().includes('app') ||
			cleanProject.toLowerCase().includes('web') ||
			cleanProject.toLowerCase().includes('client')
		) {
			return cleanProject;
		}
		return `${cleanProject}: App`;
	}

	// For build/dist directories, try to get more specific names
	if (subPath.includes('build') || subPath.includes('dist')) {
		return cleanProject;
	}

	// If subPath looks like a specific service/component name
	const cleanSubPath = cleanAppName(subPath);
	if (
		cleanSubPath &&
		cleanSubPath.length > 3 &&
		!cleanSubPath.toLowerCase().includes('index') &&
		!cleanSubPath.toLowerCase().includes('main') &&
		!cleanSubPath.toLowerCase().includes('server')
	) {
		return `${cleanProject}: ${cleanSubPath}`;
	}

	// Default to just the clean project name
	return cleanProject;
}

// Function to clean up app names
function cleanAppName(name) {
	if (!name) return 'Unknown';

	// Convert dashes and underscores to spaces, then title case
	let cleaned = name
		.replace(/[-_]/g, ' ')
		.replace(/[^a-zA-Z0-9\s]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();

	// Title case each word
	cleaned = cleaned
		.split(' ')
		.map((word) => {
			if (word.length === 0) return '';
			return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
		})
		.join(' ');

	// Handle common abbreviations
	cleaned = cleaned
		.replace(/\bApi\b/g, 'API')
		.replace(/\bSql\b/g, 'SQL')
		.replace(/\bDb\b/g, 'Database')
		.replace(/\bJs\b/g, 'JavaScript')
		.replace(/\bTs\b/g, 'TypeScript')
		.replace(/\bUi\b/g, 'UI')
		.replace(/\bId\b/g, 'ID');

	return cleaned || 'Unknown';
}

// Function to get resource usage for a process
function getProcessResources(pid) {
	try {
		// Get CPU and memory usage from ps
		const psOutput = execSync(
			`ps -p ${pid} -o pid,pcpu,pmem,vsz,rss --no-headers`,
			{ encoding: 'utf8' }
		).trim();

		if (psOutput) {
			const parts = psOutput.split(/\s+/);
			if (parts.length >= 5) {
				return {
					cpu: parseFloat(parts[1]) || 0,
					memory: parseFloat(parts[2]) || 0,
					virtualMemory: parseInt(parts[3]) || 0, // KB
					physicalMemory: parseInt(parts[4]) || 0, // KB
				};
			}
		}
	} catch (error) {
		// Process might not exist anymore
	}

	return {
		cpu: 0,
		memory: 0,
		virtualMemory: 0,
		physicalMemory: 0,
	};
}

// Function to get git information from a directory
function getGitInfo(projectPath) {
	if (!projectPath || !fs.existsSync(projectPath)) {
		return null;
	}

	const gitPath = path.join(projectPath, '.git');
	if (!fs.existsSync(gitPath)) {
		return null;
	}

	try {
		// Get current branch
		const branchOutput = execSync('git branch --show-current', {
			cwd: projectPath,
			encoding: 'utf8',
		}).trim();

		// Get commit hash
		const commitHashOutput = execSync('git log -1 --format="%h"', {
			cwd: projectPath,
			encoding: 'utf8',
		}).trim();

		// Get commit date (relative time)
		const commitDateOutput = execSync('git log -1 --format="%cr"', {
			cwd: projectPath,
			encoding: 'utf8',
		}).trim();

		// Get commit message (subject only)
		const commitMsgOutput = execSync('git log -1 --format="%s"', {
			cwd: projectPath,
			encoding: 'utf8',
		}).trim();

		// Get commit author
		const authorOutput = execSync('git log -1 --format="%an"', {
			cwd: projectPath,
			encoding: 'utf8',
		}).trim();

		return {
			branch: branchOutput || 'unknown',
			commitDate: commitDateOutput || 'No commits',
			commitId: commitHashOutput || 'Unknown',
			commitMessage: commitMsgOutput || 'No message',
			commitAuthor: authorOutput || 'Unknown',
		};
	} catch (error) {
		return {
			branch: 'unknown',
			commitDate: 'Git error',
			commitId: 'Unknown',
			commitMessage: 'Git error',
			commitAuthor: 'Unknown',
		};
	}
}

// Function to get directory storage and file statistics
function getDirectoryStats(projectPath) {
	if (!projectPath || !fs.existsSync(projectPath)) {
		return {
			storageUsage: 0,
			totalFiles: 0,
			totalDirectories: 0,
		};
	}

	try {
		// Get storage usage (in KB)
		let storageUsage = 0;
		try {
			const duOutput = execSync(`du -sk "${projectPath}"`, {
				encoding: 'utf8',
			}).trim();
			const sizeMatch = duOutput.match(/^(\d+)/);
			storageUsage = sizeMatch ? parseInt(sizeMatch[1]) : 0;
		} catch (error) {
			// Fallback for systems without du command
			storageUsage = 0;
		}

		// Count files and directories
		const { files, directories } = countFilesAndDirectories(projectPath);

		return {
			storageUsage: storageUsage, // KB
			totalFiles: files,
			totalDirectories: directories,
		};
	} catch (error) {
		return {
			storageUsage: 0,
			totalFiles: 0,
			totalDirectories: 0,
		};
	}
}

// Function to recursively count files and directories
function countFilesAndDirectories(dirPath) {
	let files = 0;
	let directories = 0;

	try {
		const items = fs.readdirSync(dirPath);

		for (const item of items) {
			// Skip common ignore patterns
			if (item.startsWith('.') && item !== '.env') continue;
			if (item === 'node_modules') continue;
			if (item === 'dist' || item === 'build') continue;

			const itemPath = path.join(dirPath, item);
			try {
				const stats = fs.statSync(itemPath);

				if (stats.isDirectory()) {
					directories++;
					// Recursively count subdirectories (with depth limit)
					if (directories < 1000) {
						// Prevent infinite recursion
						const subCounts = countFilesAndDirectories(itemPath);
						files += subCounts.files;
						directories += subCounts.directories;
					}
				} else if (stats.isFile()) {
					files++;
				}
			} catch (error) {
				// Skip files we can't access
			}
		}
	} catch (error) {
		// Directory not accessible
	}

	return { files, directories };
}

// Function to format storage size
function formatStorageSize(sizeKB) {
	if (sizeKB === 0) return 'Unknown';

	if (sizeKB < 1024) {
		return `${sizeKB} KB`;
	} else if (sizeKB < 1024 * 1024) {
		return `${Math.round(sizeKB / 1024)} MB`;
	} else {
		return `${Math.round(sizeKB / (1024 * 1024))} GB`;
	}
}

// Function to get terminal size
function getTerminalSize() {
	try {
		// Try to get terminal size from process.stdout
		if (process.stdout.columns && process.stdout.rows) {
			return {
				width: process.stdout.columns,
				height: process.stdout.rows,
			};
		}

		// Fallback: try to get terminal size using tput
		const widthOutput = execSync('tput cols', { encoding: 'utf8' }).trim();
		const heightOutput = execSync('tput lines', { encoding: 'utf8' }).trim();

		const width = parseInt(widthOutput) || 80;
		const height = parseInt(heightOutput) || 24;

		return { width, height };
	} catch (error) {
		// Default fallback size
		return { width: 80, height: 24 };
	}
}

// Function to calculate responsive dialog dimensions
function getResponsiveDialogSize(terminalSize, contentType = 'details') {
	const { width: termWidth, height: termHeight } = terminalSize;

	let dialogWidth, dialogHeight;

	if (contentType === 'details') {
		// For details dialog - use more of the screen
		dialogWidth = Math.min(Math.max(90, Math.floor(termWidth * 0.85)), 120);
		dialogHeight = Math.min(Math.max(20, Math.floor(termHeight * 0.8)), 35);
	} else if (contentType === 'main') {
		// For main port list dialog
		dialogWidth = Math.min(Math.max(80, Math.floor(termWidth * 0.75)), 100);
		dialogHeight = Math.min(Math.max(15, Math.floor(termHeight * 0.7)), 25);
	} else {
		// Default
		dialogWidth = Math.min(Math.max(70, Math.floor(termWidth * 0.7)), 90);
		dialogHeight = Math.min(Math.max(12, Math.floor(termHeight * 0.6)), 20);
	}

	return { width: dialogWidth, height: dialogHeight };
}

// Function to scan ecosystem.config.js for ports
function scanEcosystemPorts() {
	const results = [];
	const configs = scanEcosystemConfigs();

	configs.forEach((configPath) => {
		const config = loadEcosystemConfig(configPath);
		if (config && config.apps && Array.isArray(config.apps)) {
			// Also read the raw file content to find line numbers
			const fileContent = fs.readFileSync(configPath, 'utf8');
			const lines = fileContent.split('\n');

			config.apps.forEach((app) => {
				if (app.env && app.env.PORT) {
					// Find the line number where PORT is defined for this app
					let lineNumber = 'unknown';
					const appName = app.name || 'Unknown';

					// Look for PORT definition in the vicinity of the app name
					for (let i = 0; i < lines.length; i++) {
						const line = lines[i];
						if (
							line.includes(`"name": "${appName}"`) ||
							line.includes(`name: "${appName}"`)
						) {
							// Found app definition, now look for PORT in the next several lines
							for (let j = i; j < Math.min(i + 20, lines.length); j++) {
								if (
									lines[j].includes('PORT') &&
									lines[j].includes(app.env.PORT)
								) {
									lineNumber = j + 1; // Line numbers start from 1
									break;
								}
							}
							break;
						}
					}

					results.push({
						name: app.name || 'Unknown',
						port: app.env.PORT,
						cwd: app.cwd || 'N/A',
						namespace: app.namespace || 'default',
						source: 'ecosystem_config',
						configPath: configPath,
						lineNumber: lineNumber,
					});
				}
			});
		}
	});

	return results;
}

// Function to scan .env files in project directories
function scanEnvFiles() {
	const results = [];
	const configs = scanEcosystemConfigs();

	configs.forEach((configPath) => {
		const config = loadEcosystemConfig(configPath);
		if (config && config.apps && Array.isArray(config.apps)) {
			config.apps.forEach((app) => {
				if (app.cwd && fs.existsSync(app.cwd)) {
					const envPath = path.join(app.cwd, '.env');
					if (fs.existsSync(envPath)) {
						try {
							const envContent = fs.readFileSync(envPath, 'utf8');
							const lines = envContent.split('\n');

							// Find PORT line and its line number
							for (let i = 0; i < lines.length; i++) {
								const line = lines[i];
								const portMatch = line.match(/^PORT\s*=\s*(\d+)/);
								if (portMatch) {
									results.push({
										name: app.name || 'Unknown',
										port: portMatch[1],
										cwd: app.cwd,
										envFile: envPath,
										source: 'env_file',
										lineNumber: i + 1, // Line numbers start from 1
										namespace: app.namespace || 'default',
									});
									break; // Only take the first PORT definition
								}
							}
						} catch (error) {
							// Skip if can't read .env file
						}
					}
				}
			});
		}
	});

	return results;
}

// Function to get PM2 process data (both with and without PORT)
function scanPM2Processes() {
	const results = [];

	try {
		const pm2Output = execSync('pm2 jlist', { encoding: 'utf8' });
		const pm2Data = JSON.parse(pm2Output);

		pm2Data.forEach((proc) => {
			const envVars = proc.pm2_env?.env || {};
			const port = envVars.PORT || envVars.port;

			// Include PM2 processes WITH PORT (for direct port-based detection)
			if (port) {
				results.push({
					id: proc.pm_id,
					pid: proc.pid,
					name: proc.name,
					port: port,
					status: proc.pm2_env?.status || 'unknown',
					cwd: proc.pm2_env?.cwd || 'N/A',
					namespace: proc.pm2_env?.namespace || 'default',
					script: proc.pm2_env?.pm_exec_path || proc.pm2_env?.script || 'N/A',
					source: 'pm2_process',
				});
			}
		});
	} catch (error) {
		// PM2 not available or no processes
	}

	return results;
}

// Function to get ALL PM2 processes (for path-based matching)
function getAllPM2Processes() {
	const results = [];

	try {
		const pm2Output = execSync('pm2 jlist', { encoding: 'utf8' });
		const pm2Data = JSON.parse(pm2Output);

		pm2Data.forEach((proc) => {
			results.push({
				id: proc.pm_id,
				pid: proc.pid,
				name: proc.name,
				status: proc.pm2_env?.status || 'unknown',
				cwd: proc.pm2_env?.cwd || null,
				namespace: proc.pm2_env?.namespace || 'default',
				script: proc.pm2_env?.pm_exec_path || proc.pm2_env?.script || null,
				envVars: proc.pm2_env?.env || {},
			});
		});
	} catch (error) {
		logError('Error getting all PM2 processes:', error);
	}

	return results;
}

// Function to extract Node.js PIDs from portInfo sources (independent of PM2)
function getNodeJsPidsFromPortInfo(portInfo) {
	const nodePids = new Set();

	if (!portInfo.sources) {
		return [];
	}

	for (const source of portInfo.sources) {
		// Check for process sources (from ps/netstat scanning)
		if (source.type === 'process' && source.pid) {
			// Check if it's a Node.js process
			if (
				source.command &&
				(source.command.includes('node') ||
					source.command.includes('npm') ||
					source.command.includes('yarn') ||
					source.name === 'node')
			) {
				logDebug(`Found Node.js process PID from portInfo:`, {
					pid: source.pid,
					name: source.name,
					command: source.command,
				});
				nodePids.add(source.pid);
			}
		}

		// Check nested sources
		if (source.allSources) {
			for (const subSource of source.allSources) {
				if (subSource.type === 'process' && subSource.pid) {
					if (
						subSource.command &&
						(subSource.command.includes('node') ||
							subSource.command.includes('npm') ||
							subSource.command.includes('yarn') ||
							subSource.name === 'node')
					) {
						logDebug(`Found Node.js process PID from nested source:`, {
							pid: subSource.pid,
							name: subSource.name,
							command: subSource.command,
						});
						nodePids.add(subSource.pid);
					}
				}
			}
		}
	}

	return Array.from(nodePids);
}

// Function to scan nginx configurations for port usage
async function scanNginxConfigurations(oldPort) {
	const nginxConfigDir = '/etc/nginx/sites-available';
	const results = [];

	try {
		logDebug(
			`Scanning nginx configurations in ${nginxConfigDir} for port ${oldPort}...`
		);

		// Check if nginx config directory exists
		if (!fs.existsSync(nginxConfigDir)) {
			logDebug(`Nginx config directory ${nginxConfigDir} does not exist`);
			return results;
		}

		// Get list of files in sites-available
		const configFiles = fs.readdirSync(nginxConfigDir);
		logDebug(`Found ${configFiles.length} nginx config files:`, configFiles);

		for (const fileName of configFiles) {
			const filePath = path.join(nginxConfigDir, fileName);

			// Skip directories, hidden files, and backup files
			if (
				!fs.statSync(filePath).isFile() ||
				fileName.startsWith('.') ||
				fileName.match(/\.bak-\d+$/)
			) {
				logDebug(
					`Skipping file: ${fileName} (${
						fileName.startsWith('.')
							? 'hidden'
							: fileName.match(/\.bak-\d+$/)
							? 'backup'
							: 'directory'
					})`
				);
				continue;
			}

			try {
				const content = fs.readFileSync(filePath, 'utf8');
				const lines = content.split('\n');
				const foundLines = [];

				// Search for port patterns in each line
				for (let i = 0; i < lines.length; i++) {
					const line = lines[i];
					const lineNumber = i + 1;

					// Look for common nginx port patterns
					const patterns = [
						new RegExp(`http://127\\.0\\.0\\.1:${oldPort}\\b`, 'g'),
						new RegExp(`http://localhost:${oldPort}\\b`, 'g'),
						new RegExp(`https://127\\.0\\.0\\.1:${oldPort}\\b`, 'g'),
						new RegExp(`https://localhost:${oldPort}\\b`, 'g'),
						new RegExp(`:${oldPort}\\b`, 'g'), // Generic port pattern
					];

					for (const pattern of patterns) {
						if (pattern.test(line)) {
							foundLines.push({
								lineNumber: lineNumber,
								content: line.trim(),
								pattern: pattern.source,
							});
							break; // Only count each line once
						}
					}
				}

				if (foundLines.length > 0) {
					logDebug(`Found port ${oldPort} in ${fileName}:`, foundLines);
					results.push({
						fileName: fileName,
						filePath: filePath,
						foundLines: foundLines,
						totalLines: lines.length,
					});
				}
			} catch (fileError) {
				logError(`Error reading nginx config file ${filePath}:`, fileError);
			}
		}

		logDebug(
			`Nginx scan complete. Found port ${oldPort} in ${results.length} files.`
		);
		return results;
	} catch (error) {
		logError('Error scanning nginx configurations:', error);
		return results;
	}
}

// Function to modify nginx configuration files
async function modifyNginxConfigurations(nginxFiles, oldPort, newPort) {
	const results = {
		success: true,
		modifiedFiles: [],
		backupFiles: [],
		errors: [],
		editDetails: [],
	};

	if (nginxFiles.length === 0) {
		logDebug('No nginx files to modify');
		return results;
	}

	logDebug(`Modifying ${nginxFiles.length} nginx configuration files...`);

	for (const nginxFile of nginxFiles) {
		try {
			const { fileName, filePath, foundLines } = nginxFile;
			const timestamp = Date.now();
			const backupPath = `${filePath}.bak-${timestamp}`;

			logDebug(`Processing nginx file: ${fileName}`);

			// Read original file content
			const originalContent = fs.readFileSync(filePath, 'utf8');

			// Create backup
			fs.writeFileSync(backupPath, originalContent);
			logDebug(`Created nginx backup: ${backupPath}`);
			results.backupFiles.push(backupPath);

			// Modify content with enhanced comments
			const originalLines = originalContent.split('\n');
			const modifiedLines = [];
			const editedLines = [];

			// Define port replacement patterns
			const replacements = [
				{
					from: new RegExp(`http://127\\.0\\.0\\.1:${oldPort}\\b`, 'g'),
					to: `http://127.0.0.1:${newPort}`,
					description: `http://127.0.0.1:${oldPort} → http://127.0.0.1:${newPort}`,
				},
				{
					from: new RegExp(`http://localhost:${oldPort}\\b`, 'g'),
					to: `http://localhost:${newPort}`,
					description: `http://localhost:${oldPort} → http://localhost:${newPort}`,
				},
				{
					from: new RegExp(`https://127\\.0\\.0\\.1:${oldPort}\\b`, 'g'),
					to: `https://127.0.0.1:${newPort}`,
					description: `https://127.0.0.1:${oldPort} → https://127.0.0.1:${newPort}`,
				},
				{
					from: new RegExp(`https://localhost:${oldPort}\\b`, 'g'),
					to: `https://localhost:${newPort}`,
					description: `https://localhost:${oldPort} → https://localhost:${newPort}`,
				},
			];

			// Process each line, removing existing pm2-port.js comment blocks and adding new ones
			let i = 0;
			while (i < originalLines.length) {
				const originalLine = originalLines[i];
				const trimmedLine = originalLine.trim();

				// Check if this is the start of our comment block
				if (trimmedLine === '##') {
					// Look ahead to see if this is our comment block
					let isOurCommentBlock = false;
					let blockEndIndex = -1;

					// Check the next few lines to see if this is our comment pattern
					for (let j = i + 1; j < Math.min(i + 8, originalLines.length); j++) {
						const nextLine = originalLines[j].trim();
						if (nextLine.startsWith('# Tools: pm2-port.js')) {
							isOurCommentBlock = true;
						}
						if (nextLine === '##' && isOurCommentBlock) {
							blockEndIndex = j;
							break;
						}
					}

					if (isOurCommentBlock && blockEndIndex > -1) {
						// Skip our entire comment block
						logDebug(
							`Removing existing pm2-port.js comment block from lines ${
								i + 1
							} to ${blockEndIndex + 1}`
						);
						i = blockEndIndex + 1; // Skip past the entire block
						continue;
					}
				}

				let modifiedLine = originalLine;
				let lineWasModified = false;
				let changeDescription = '';

				// Check if this line needs modification (don't process comment lines)
				const isOurComment =
					trimmedLine.startsWith('# Tools:') ||
					trimmedLine.startsWith('# Executed by:') ||
					trimmedLine.startsWith('# Port change:') ||
					trimmedLine.startsWith('# Backup:') ||
					trimmedLine.startsWith('# Modified:');

				if (!isOurComment && trimmedLine !== '##') {
					for (const replacement of replacements) {
						if (replacement.from.test(originalLine)) {
							modifiedLine = originalLine.replace(
								replacement.from,
								replacement.to
							);
							lineWasModified = true;
							changeDescription = replacement.description;
							logDebug(`Line ${i + 1} in ${fileName}: ${changeDescription}`);
							break; // Only process first match per line
						}
					}
				}

				// If line was modified, add new comment block above it
				if (lineWasModified) {
					const lineNumber = i + 1;
					const indentation = originalLine.match(/^(\s*)/)[1]; // Preserve indentation

					// Get current user information
					const userInfo = getCurrentUserInfo();

					// Format timestamp in requested format
					const now = new Date();
					const formattedTimestamp = formatTimestamp(now);

					logDebug(
						`Creating new comment block for modified line ${lineNumber}`
					);

					// Add new professional comment block
					const commentBlock = [
						`${indentation}##`,
						`${indentation}# Tools: pm2-port.js`,
						`${indentation}# Executed by: ${userInfo}`,
						`${indentation}# Port change: ${changeDescription}`,
						`${indentation}# Backup: ${backupPath}`,
						`${indentation}# Modified: ${formattedTimestamp}`,
						`${indentation}##`,
					];

					// Add comment block and modified line
					commentBlock.forEach((line) => modifiedLines.push(line));
					modifiedLines.push(modifiedLine);

					logDebug(
						`Added new comment block replacing any existing ones for line ${lineNumber}`
					);

					// Track the edit details
					editedLines.push({
						lineNumber: lineNumber,
						oldContent: originalLine.trim(),
						newContent: modifiedLine.trim(),
						changeDescription: changeDescription,
						commentsAdded: 7,
					});
				} else {
					// Line unchanged, keep it (our comment blocks were already removed above)
					modifiedLines.push(originalLine);
				}

				i++;
			}

			const modifiedContent = modifiedLines.join('\n');

			logDebug(
				`Nginx file processing complete for ${fileName}, writing ${modifiedLines.length} lines...`
			);

			// Write modified content
			fs.writeFileSync(filePath, modifiedContent);
			logDebug(`Successfully updated nginx file: ${filePath}`);

			results.modifiedFiles.push(filePath);
			results.editDetails.push({
				fileName: fileName,
				filePath: filePath,
				backupPath: backupPath,
				editedLines: editedLines,
				totalEdits: editedLines.length,
			});
		} catch (error) {
			logError(`Error modifying nginx file ${nginxFile.filePath}:`, error);
			results.errors.push(
				`Failed to modify ${nginxFile.fileName}: ${error.message}`
			);
			results.success = false;
		}
	}

	logDebug(
		`Nginx file modification completed. Modified ${results.modifiedFiles.length} files, ${results.errors.length} errors`
	);
	return results;
}

// Function to test nginx configuration
async function testNginxConfiguration() {
	try {
		logDebug('Starting nginx configuration test with "nginx -t"...');

		const testOutput = execSync('nginx -t', {
			encoding: 'utf8',
			stdio: 'pipe',
			timeout: 30000, // 30 second timeout
		});

		logDebug('Nginx configuration test completed successfully:', testOutput);
		return { success: true, output: testOutput };
	} catch (error) {
		logError('Nginx configuration test failed:', error);
		return {
			success: false,
			error: error.message,
			output: error.stderr || error.stdout || 'Unknown nginx test error',
		};
	}
}

// Function to restart nginx service
async function restartNginxService() {
	try {
		logDebug(
			'Starting nginx service restart with "systemctl restart nginx"...'
		);

		const restartOutput = execSync('systemctl restart nginx', {
			encoding: 'utf8',
			stdio: 'pipe',
			timeout: 30000, // 30 second timeout
		});

		logDebug('Nginx service restart completed successfully:', restartOutput);
		return { success: true, output: restartOutput };
	} catch (error) {
		logError('Failed to restart nginx service:', error);
		return {
			success: false,
			error: error.message,
			output: error.stderr || error.stdout || 'Unknown nginx restart error',
		};
	}
}

// Function to revert nginx configuration from backup
async function revertNginxConfiguration(backupFiles) {
	const results = {
		success: true,
		revertedFiles: [],
		errors: [],
	};

	logDebug(`Reverting ${backupFiles.length} nginx configuration files...`);

	for (const backupPath of backupFiles) {
		try {
			// Extract original file path
			const originalPath = backupPath.replace(/\.bak-\d+$/, '');

			// Read backup content
			const backupContent = fs.readFileSync(backupPath, 'utf8');

			// Restore original content
			fs.writeFileSync(originalPath, backupContent);

			logDebug(`Reverted nginx config: ${originalPath} from ${backupPath}`);
			results.revertedFiles.push(originalPath);
		} catch (error) {
			logError(`Error reverting nginx config ${backupPath}:`, error);
			results.errors.push(
				`Failed to revert ${path.basename(backupPath)}: ${error.message}`
			);
			results.success = false;
		}
	}

	return results;
}

// Function to handle nginx configuration workflow
async function handleNginxConfigurationWorkflow(oldPort, newPort) {
	const result = {
		success: true,
		scanned: false,
		modified: false,
		tested: false,
		restarted: false,
		filesFound: 0,
		filesModified: 0,
		editDetails: [],
		errors: [],
		message: 'No nginx configurations processed',
	};

	try {
		// Step 1: Scan for nginx configurations
		logDebug(`Starting nginx configuration workflow: ${oldPort} → ${newPort}`);
		const nginxFiles = await scanNginxConfigurations(oldPort);
		result.scanned = true;
		result.filesFound = nginxFiles.length;

		if (nginxFiles.length === 0) {
			result.message = 'No nginx configurations found containing the old port';
			logDebug('No nginx files found with old port, skipping nginx workflow');
			return result;
		}

		logDebug(`Found ${nginxFiles.length} nginx files to modify`);

		// Step 2: Modify nginx configurations
		const modifyResult = await modifyNginxConfigurations(
			nginxFiles,
			oldPort,
			newPort
		);
		result.modified = modifyResult.success;
		result.filesModified = modifyResult.modifiedFiles.length;
		result.editDetails = modifyResult.editDetails;

		if (!modifyResult.success) {
			result.success = false;
			result.errors.push(...modifyResult.errors);
			result.message = 'Failed to modify nginx configurations';
			return result;
		}

		// Step 3: Test nginx configuration
		logDebug('Starting nginx configuration test step...');
		const testResult = await testNginxConfiguration();
		result.tested = testResult.success;
		logDebug(`Nginx test completed with result: ${testResult.success}`);

		if (!testResult.success) {
			result.success = false;
			result.errors.push(`Nginx test failed: ${testResult.error}`);

			// Revert changes
			logDebug('Nginx test failed, reverting configuration changes...');
			const revertResult = await revertNginxConfiguration(
				modifyResult.backupFiles
			);
			if (revertResult.success) {
				result.message =
					'Nginx configuration test failed, changes reverted. Please manually edit nginx configurations.';
			} else {
				result.message =
					'Nginx configuration test failed and revert failed. Manual intervention required.';
				result.errors.push(...revertResult.errors);
			}
			return result;
		}

		// Step 4: Restart nginx service
		logDebug('Starting nginx service restart step...');
		const restartResult = await restartNginxService();
		result.restarted = restartResult.success;
		logDebug(`Nginx restart completed with result: ${restartResult.success}`);

		if (!restartResult.success) {
			result.success = false;
			result.errors.push(`Nginx restart failed: ${restartResult.error}`);
			result.message = 'Nginx configuration updated but restart failed';
			return result;
		}

		result.message = `Successfully updated ${result.filesModified} nginx configuration files and restarted service`;
		logDebug('Nginx configuration workflow completed successfully');
	} catch (error) {
		logError('Error in nginx configuration workflow:', error);
		result.success = false;
		result.errors.push(`Nginx workflow error: ${error.message}`);
		result.message = 'Nginx configuration workflow failed';
	}

	logDebug('Nginx configuration workflow function ending, returning result');
	return result;
}

// Function to get current user information with sudo detection
function getCurrentUserInfo() {
	try {
		// Get the current user who executed the script
		const currentUser = process.env.USER || process.env.USERNAME || 'unknown';

		// Check if running under sudo
		const sudoUser = process.env.SUDO_USER;
		const realUser = process.env.LOGNAME || process.env.SUDO_USER;

		logDebug(
			`Current user info: USER=${currentUser}, SUDO_USER=${sudoUser}, LOGNAME=${realUser}`
		);

		if (sudoUser && sudoUser !== currentUser) {
			// Script is running under sudo
			return `${sudoUser} as root`;
		} else if (currentUser === 'root' && realUser && realUser !== 'root') {
			// Alternative way to detect sudo
			return `${realUser} as root`;
		} else {
			// Normal user or root login
			return currentUser;
		}
	} catch (error) {
		logError('Error getting user info:', error);
		return 'unknown';
	}
}

// Function to format timestamp in requested format (with Indonesian month names)
function formatTimestamp(date) {
	try {
		const days = [
			'Sunday',
			'Monday',
			'Tuesday',
			'Wednesday',
			'Thursday',
			'Friday',
			'Saturday',
		];
		const months = [
			'Januari',
			'Februari',
			'Maret',
			'April',
			'Mei',
			'Juni',
			'Juli',
			'Agustus',
			'September',
			'Oktober',
			'November',
			'Desember',
		];

		const dayName = days[date.getDay()];
		const day = date.getDate().toString().padStart(2, '0');
		const monthName = months[date.getMonth()];
		const year = date.getFullYear();
		const hours = date.getHours().toString().padStart(2, '0');
		const minutes = date.getMinutes().toString().padStart(2, '0');
		const seconds = date.getSeconds().toString().padStart(2, '0');

		return `${dayName}, ${day} ${monthName} ${year} - ${hours}:${minutes}:${seconds}`;
	} catch (error) {
		logError('Error formatting timestamp:', error);
		return date.toISOString();
	}
}

// Function to generate detailed workflow report in markdown format
async function generateWorkflowReport(
	oldPort,
	newPort,
	workflowSteps,
	errors,
	finalStatus,
	pm2ProcessInfo,
	workflowData,
	executionTime
) {
	try {
		const timestamp = Date.now();
		const dateStr = new Date().toISOString();
		const pm2Id = pm2ProcessInfo ? pm2ProcessInfo.id : 'unknown';
		const reportFileName = `${pm2Id}_workflow-port-changes.${timestamp}.md`;
		const reportPath = path.join('/var/www', reportFileName);

		logDebug(`Generating workflow report: ${reportPath}`);

		// Format timestamps properly
		const formattedDateTime = formatTimestamp(new Date());
		const userInfo = getCurrentUserInfo();

		let reportContent = `# 🔄 Port Change (Workflow Report)\n\n`;
		reportContent += `> **📋 DevOps Automation Report** | Generated by PM2 Port Manager\n\n`;

		// Executive Summary Table
		reportContent += `## 📊 Executive Summary\n\n`;
		reportContent += `| Field | Details |\n`;
		reportContent += `|-------|----------|\n`;
		reportContent += `| **🕒 Generated** | ${formattedDateTime} |\n`;
		reportContent += `| **👤 Executed by** | ${userInfo} |\n`;
		reportContent += `| **🔄 Port Change** | \`${oldPort}\` → \`${newPort}\` |\n`;
		reportContent += `| **⏱️ Execution Time** | ${executionTime} seconds |\n`;
		reportContent += `| **🖥️ PM2 Process** | ${
			pm2ProcessInfo
				? `ID \`${pm2ProcessInfo.id}\` - "${pm2ProcessInfo.name}"`
				: 'N/A'
		} |\n`;
		reportContent += `| **📁 Report File** | \`${reportFileName}\` |\n\n`;

		// Workflow Overview Table
		reportContent += `## 📈 Workflow Overview\n\n`;
		const totalSteps = pm2ProcessInfo ? 9 : 6;
		const successfulSteps = workflowSteps.filter((step) =>
			step.includes('✅')
		).length;
		const failedSteps = errors.length;
		const skippedSteps = workflowSteps.filter((step) =>
			step.includes('ℹ️')
		).length;

		reportContent += `| Status | Count | Percentage |\n`;
		reportContent += `|--------|-------|------------|\n`;
		reportContent += `| ✅ **Successful** | ${successfulSteps} | ${Math.round(
			(successfulSteps / totalSteps) * 100
		)}% |\n`;
		reportContent += `| ❌ **Failed** | ${failedSteps} | ${Math.round(
			(failedSteps / totalSteps) * 100
		)}% |\n`;
		reportContent += `| ℹ️ **Skipped** | ${skippedSteps} | ${Math.round(
			(skippedSteps / totalSteps) * 100
		)}% |\n`;
		reportContent += `| **📋 Total Steps** | **${totalSteps}** | **100%** |\n\n`;

		// Detailed Step Results
		reportContent += `## 🔍 Detailed Step Results\n\n`;

		// Step 1: PM2 Stop (if applicable)
		if (pm2ProcessInfo) {
			const stopSuccess = workflowSteps.some((step) =>
				step.includes('Stopped PM2 process')
			);
			reportContent += `### 1. Stop PM2 Process: ${
				stopSuccess ? '✅ SUCCESS' : '❌ FAILED'
			}\n`;
			if (stopSuccess) {
				reportContent += `- Stopped PM2 process ${pm2ProcessInfo.id} - "${pm2ProcessInfo.name}"\n`;
				reportContent += `- Saved PM2 configuration\n`;
			}
			reportContent += `\n`;
		}

		// Step 2: Node.js PID Cleanup
		const pidStepNumber = pm2ProcessInfo ? 2 : 1;
		const pidCleanupSuccess = workflowSteps.some(
			(step) =>
				step.includes('Process cleanup') || step.includes('killed process')
		);
		const noProcessFound = workflowSteps.some((step) =>
			step.includes('No Node.js processes found')
		);
		reportContent += `### ${pidStepNumber}. Node.js Process Check: ${
			pidCleanupSuccess || noProcessFound ? '✅ SUCCESS' : '❌ FAILED'
		}\n`;
		if (pidCleanupSuccess) {
			reportContent += `- Successfully terminated Node.js processes on port ${oldPort}\n`;
		} else if (noProcessFound) {
			reportContent += `- No Node.js processes detected on port ${oldPort}\n`;
		}
		reportContent += `\n`;

		// Step 3/4: Configuration Files with table
		const configStepNumber = pm2ProcessInfo ? 4 : 3;
		const configSuccess = workflowSteps.some((step) =>
			step.includes('Modified configuration files')
		);
		reportContent += `### ${configStepNumber}. Configuration Files: ${
			configSuccess ? '✅ SUCCESS' : '❌ FAILED'
		}\n\n`;
		if (workflowData.modifiedFiles && workflowData.modifiedFiles.length > 0) {
			reportContent += `| # | File Type | File Path |\n`;
			reportContent += `|---|-----------|----------|\n`;
			workflowData.modifiedFiles.forEach((file, index) => {
				const fileType = file.includes('ecosystem.config.js')
					? '🌐 Ecosystem Config'
					: file.includes('.env')
					? '🔧 Environment Config'
					: '📝 Configuration';
				reportContent += `| ${index + 1} | ${fileType} | \`${file}\` |\n`;
			});
			reportContent += `\n`;
		} else {
			reportContent += `*No configuration files were modified.*\n\n`;
		}

		// Step 4/5: Nginx Configuration
		const nginxStepNumber = pm2ProcessInfo ? 5 : 4;
		if (workflowData.nginxResult) {
			const nginxResult = workflowData.nginxResult;
			if (nginxResult.filesFound > 0) {
				if (nginxResult.success) {
					reportContent += `### ${nginxStepNumber}. Nginx Configuration: ✅ SUCCESS\n`;
					reportContent += `- Updated ${nginxResult.filesModified} nginx configuration files\n`;
					reportContent += `- Nginx configuration test passed\n`;
					reportContent += `- Nginx service restarted successfully\n\n`;

					if (nginxResult.editDetails && nginxResult.editDetails.length > 0) {
						reportContent += `**Nginx Files Modified:**\n\n`;
						reportContent += `| File | Edits | Backup Location |\n`;
						reportContent += `|------|-------|----------------|\n`;
						nginxResult.editDetails.forEach((detail, index) => {
							reportContent += `| \`${detail.fileName}\` | ${detail.totalEdits} changes | \`${detail.backupPath}\` |\n`;
						});
						reportContent += `\n`;

						// Detailed changes table
						reportContent += `**Detailed Changes:**\n\n`;
						reportContent += `| File | Line | Change Description |\n`;
						reportContent += `|------|------|-------------------|\n`;
						nginxResult.editDetails.forEach((detail) => {
							if (detail.editedLines && detail.editedLines.length > 0) {
								detail.editedLines.forEach((edit) => {
									reportContent += `| \`${detail.fileName}\` | ${edit.lineNumber} | ${edit.changeDescription} |\n`;
								});
							}
						});
						reportContent += `\n`;
					}
				} else {
					if (nginxResult.tested === false) {
						reportContent += `### ${nginxStepNumber}. Nginx Configuration: ⚠️ TEST FAILED\n`;
						reportContent += `- Configuration test failed with \`nginx -t\`\n`;
						reportContent += `- All changes automatically reverted from backups\n`;
						reportContent += `- **Action Required:** Manual nginx configuration needed\n`;
					} else {
						reportContent += `### ${nginxStepNumber}. Nginx Configuration: ❌ FAILED\n`;
						reportContent += `- Error: ${nginxResult.message}\n`;
					}
				}
			} else {
				reportContent += `### ${nginxStepNumber}. Nginx Configuration: ℹ️ NOT NEEDED\n`;
				reportContent += `- No nginx configurations found containing port ${oldPort}\n`;
			}
		}
		reportContent += `\n`;

		// Build steps
		const backupStepNum = pm2ProcessInfo ? 6 : 5;
		const buildStepNum = pm2ProcessInfo ? 7 : 6;

		if (workflowData.buildCleanupResult) {
			const backupSuccess = workflowData.buildCleanupResult.success;
			reportContent += `### ${backupStepNum}. Build Backup: ${
				backupSuccess ? '✅ SUCCESS' : '❌ FAILED'
			}\n`;
			if (backupSuccess && workflowData.buildCleanupResult.deleted) {
				reportContent += `- **Backup Created:** \`${workflowData.buildBackupPath}\`\n`;
			} else if (backupSuccess) {
				reportContent += `- ${workflowData.buildCleanupResult.message}\n`;
			}
			reportContent += `\n`;
		}

		if (workflowData.buildCommand) {
			const buildSuccess = workflowSteps.some((step) =>
				step.includes('Built project')
			);
			const buildSkipped =
				workflowData.buildCommand === 'Build step skipped by user';
			if (buildSkipped) {
				reportContent += `### ${buildStepNum}. Project Build: ℹ️ SKIPPED\n`;
				reportContent += `- User chose to skip build step\n`;
			} else {
				reportContent += `### ${buildStepNum}. Project Build: ${
					buildSuccess ? '✅ SUCCESS' : '❌ FAILED'
				}\n`;
				reportContent += `- **Command:** \`${workflowData.buildCommand}\`\n`;
				if (workflowData.buildOutputPath) {
					reportContent += `- **Output:** \`${workflowData.buildOutputPath}\`\n`;
				}
			}
			reportContent += `\n`;
		}

		// PM2 Restart and Validation
		if (pm2ProcessInfo) {
			const restartSuccess = workflowSteps.some((step) =>
				step.includes('Restarted PM2 process')
			);
			reportContent += `### 8. PM2 Restart: ${
				restartSuccess ? '✅ SUCCESS' : '❌ FAILED'
			}\n`;
			if (restartSuccess) {
				reportContent += `- Restarted PM2 process with PORT=${newPort}\n`;
				reportContent += `- PM2 ID preserved: ${pm2ProcessInfo.id}\n`;
			}
			reportContent += `\n`;

			if (finalStatus) {
				const isOnline = finalStatus.status === 'online';
				const hasExpectedPort = finalStatus.portMatches;
				reportContent += `### 9. Status Validation: ${
					isOnline && (hasExpectedPort || !finalStatus.expectedPort)
						? '✅ SUCCESS'
						: '❌ FAILED'
				}\n`;
				reportContent += `- **Current Status:** ${finalStatus.status.toUpperCase()}\n`;
				if (finalStatus.currentPort) {
					reportContent += `- **Actually Listening On:** Port ${finalStatus.currentPort}\n`;
				} else if (finalStatus.expectedPort) {
					reportContent += `- **Expected Port:** ${finalStatus.expectedPort} (not detected)\n`;
				}
				if (finalStatus.nodePid) {
					reportContent += `- **Node.js PID:** ${finalStatus.nodePid}\n`;
				}
				reportContent += `\n`;
			}
		}

		// Errors Section
		if (errors.length > 0) {
			reportContent += `## ⚠️ Issues Encountered\n\n`;
			errors.forEach((error, index) => {
				reportContent += `${index + 1}. ${error}\n`;
			});
			reportContent += `\n`;
		}

		// Backup Files Reference with enhanced table
		reportContent += `## 📁 Backup Files Created\n\n`;
		const backupFiles = [];

		// Add configuration file backups (ecosystem.config.js and .env files)
		if (
			workflowData.configBackupFiles &&
			workflowData.configBackupFiles.length > 0
		) {
			workflowData.configBackupFiles.forEach((backup) => {
				backupFiles.push(backup);
			});
		}

		// Add nginx backups
		if (workflowData.nginxResult && workflowData.nginxResult.editDetails) {
			workflowData.nginxResult.editDetails.forEach((detail) => {
				if (detail.backupPath) {
					backupFiles.push({
						type: 'Nginx Configuration',
						original: detail.filePath,
						backup: detail.backupPath,
					});
				}
			});
		}

		// Add build backup
		if (workflowData.buildBackupPath) {
			backupFiles.push({
				type: 'Build Directory',
				original: workflowData.buildCleanupResult.originalPath,
				backup: workflowData.buildBackupPath,
			});
		}

		if (backupFiles.length > 0) {
			reportContent += `| # | Type | Original Path | Backup Path | Created |\n`;
			reportContent += `|---|------|---------------|-------------|----------|\n`;
			backupFiles.forEach((backup, index) => {
				const typeIcon = backup.type.includes('Ecosystem')
					? '🌐'
					: backup.type.includes('Environment')
					? '🔧'
					: backup.type.includes('Nginx')
					? '🔧'
					: backup.type.includes('Build')
					? '📦'
					: '📝';
				const backupTimestamp = backup.backup.match(/\.bak-(\d+)/)
					? formatTimestamp(
							new Date(parseInt(backup.backup.match(/\.bak-(\d+)/)[1]))
					  )
					: formattedDateTime;
				reportContent += `| ${index + 1} | ${typeIcon} ${backup.type} | \`${
					backup.original
				}\` | \`${backup.backup}\` | ${backupTimestamp} |\n`;
			});
			reportContent += `\n`;
		} else {
			reportContent += `*No backup files were created during this workflow.*\n\n`;
		}

		// Final Status with enhanced formatting
		const isFullSuccess =
			errors.length === 0 && (!finalStatus || finalStatus.status === 'online');

		reportContent += `## 🎯 Final Result\n\n`;
		reportContent += `| Status | Result | Details |\n`;
		reportContent += `|--------|--------|---------|\n`;
		if (isFullSuccess) {
			reportContent += `| ✅ **SUCCESS** | **Port change completed successfully!** | All systems operational on port \`${newPort}\` |\n`;
			reportContent += `| 🚀 **Operations** | System Ready | PM2 process running and port listening |\n`;
		} else {
			reportContent += `| ⚠️ **PARTIAL** | **Port change completed with issues** | Some steps failed or require manual attention |\n`;
			reportContent += `| 🔧 **Action Required** | Manual Review Needed | Check failed steps and error details above |\n`;
		}
		reportContent += `\n`;

		// Performance Summary
		reportContent += `## ⚡ Performance Summary\n\n`;
		reportContent += `| Metric | Value | Status |\n`;
		reportContent += `|--------|-------|--------|\n`;
		reportContent += `| **Execution Time** | ${executionTime} seconds | ${
			executionTime < 30
				? '🟢 Fast'
				: executionTime < 60
				? '🟡 Moderate'
				: '🔴 Slow'
		} |\n`;
		reportContent += `| **Success Rate** | ${Math.round(
			(successfulSteps / totalSteps) * 100
		)}% | ${
			successfulSteps === totalSteps
				? '🟢 Perfect'
				: successfulSteps >= totalSteps * 0.8
				? '🟡 Good'
				: '🔴 Poor'
		} |\n`;
		reportContent += `| **Backup Files** | ${backupFiles.length} created | ${
			backupFiles.length > 0 ? '✅ Protected' : 'ℹ️ None needed'
		} |\n`;
		reportContent += `| **Port Status** | ${newPort} | ${
			isFullSuccess ? '✅ Active' : '⚠️ Check required'
		} |\n`;
		reportContent += `\n`;

		reportContent += `---\n\n`;
		reportContent += `<div align="left">\n\n`;
		reportContent += `**🔧 PM2 Port Manager** | DevOps Automation Tool\n\n`;
		reportContent += `📅 **Generated:** ${formattedDateTime}  \n`;
		reportContent += `👤 **Executed by:** ${userInfo}  \n`;
		reportContent += `📁 **Report file:** \`${reportFileName}\`  \n\n`;
		reportContent += `*For support or issues, reach out to the developer at arechta.dev@gmail.com <Asphira Andreas>*\n\n`;
		reportContent += `</div>\n`;

		// Write report file
		fs.writeFileSync(reportPath, reportContent);
		logDebug(`Workflow report written to: ${reportPath}`);

		return {
			success: true,
			reportPath: reportPath,
			reportFileName: reportFileName,
		};
	} catch (error) {
		logError('Failed to generate workflow report:', error);
		return {
			success: false,
			error: error.message,
		};
	}
}

// Function to kill a specific Node.js process by PID
async function killNodeJsProcess(pid) {
	try {
		logDebug(`Killing Node.js process PID: ${pid}`);

		// Check if the process is still running
		try {
			const psOutput = execSync(`ps -p ${pid} -o pid,comm,cmd --no-headers`, {
				encoding: 'utf8',
				stdio: 'pipe',
			}).trim();

			if (psOutput) {
				logDebug(`Process ${pid} is running:`, psOutput);

				// Try graceful kill first (SIGTERM)
				try {
					execSync(`kill -TERM ${pid}`, { stdio: 'pipe' });
					logDebug(`Sent SIGTERM to process ${pid}`);
				} catch (e) {
					logDebug(`SIGTERM failed for ${pid}: ${e.message}`);
				}

				// Wait a bit and check if it's still running
				await new Promise((resolve) => setTimeout(resolve, 2000));

				try {
					const checkOutput = execSync(`ps -p ${pid} --no-headers`, {
						encoding: 'utf8',
						stdio: 'pipe',
					}).trim();

					if (checkOutput) {
						logDebug(`Process ${pid} still running, using SIGKILL...`);
						try {
							execSync(`kill -KILL ${pid}`, { stdio: 'pipe' });
							logDebug(`Sent SIGKILL to process ${pid}`);
						} catch (e) {
							logDebug(`SIGKILL failed for ${pid}: ${e.message}`);
						}

						await new Promise((resolve) => setTimeout(resolve, 1000));

						// Final check
						try {
							const finalCheck = execSync(`ps -p ${pid} --no-headers`, {
								encoding: 'utf8',
								stdio: 'pipe',
							}).trim();

							if (finalCheck) {
								return {
									success: false,
									error: `Process ${pid} still exists after SIGKILL`,
								};
							}
						} catch (e) {
							// Process not found - good!
							logDebug(`Process ${pid} successfully terminated`);
						}
					}
				} catch (e) {
					// Process not found - good!
					logDebug(`Process ${pid} terminated after SIGTERM`);
				}

				return {
					success: true,
					message: `Successfully killed Node.js process ${pid}`,
				};
			} else {
				logDebug(`Process ${pid} not found - already terminated`);
				return { success: true, message: `Process ${pid} already terminated` };
			}
		} catch (psError) {
			// Process not found - it's already gone
			logDebug(`Process ${pid} not running: ${psError.message}`);
			return { success: true, message: `Process ${pid} not running` };
		}
	} catch (error) {
		logError(`Error killing Node.js process ${pid}:`, error);
		return { success: false, error: error.message };
	}
}

// Function to create summary of all findings with PID-based deduplication
function createPortSummary(
	runningProcesses,
	ecosystemPorts,
	envFilePorts,
	pm2Processes
) {
	const portMap = new Map();

	// Combine all port data
	const allSources = [
		...runningProcesses.map((p) => ({ ...p, type: 'process' })),
		...ecosystemPorts.map((p) => ({ ...p, type: 'ecosystem' })),
		...envFilePorts.map((p) => ({ ...p, type: 'env' })),
		...pm2Processes.map((p) => ({ ...p, type: 'pm2' })),
	];

	// Group sources by port first
	allSources.forEach((item) => {
		const port = item.port.toString();
		if (!portMap.has(port)) {
			portMap.set(port, []);
		}
		portMap.get(port).push(item);
	});

	// Process each port's sources to merge by PID and detect real conflicts
	const finalResults = [];

	portMap.forEach((sources, port) => {
		// Group sources by PID (deduplicate same process from different scans)
		const pidGroups = new Map();
		const noPidSources = []; // Sources without PID (ecosystem, env files)

		sources.forEach((source) => {
			if (source.pid) {
				// Group by PID
				const pidKey = source.pid.toString();
				if (!pidGroups.has(pidKey)) {
					pidGroups.set(pidKey, []);
				}
				pidGroups.get(pidKey).push(source);
			} else {
				// Keep sources without PID separate
				noPidSources.push(source);
			}
		});

		// Create merged entries for each PID group
		const mergedSources = [];

		// Process PID groups (merge same PID into one entry)
		pidGroups.forEach((pidSources, pid) => {
			const merged = mergeSameProcessSources(pidSources);
			mergedSources.push(merged);
		});

		// Add non-PID sources as separate entries
		mergedSources.push(...noPidSources);

		// Create port summary
		const portInfo = createPortInfo(port, mergedSources);
		finalResults.push(portInfo);
	});

	return finalResults.sort((a, b) => parseInt(a.port) - parseInt(b.port));
}

// Function to merge sources from the same process (same PID)
function mergeSameProcessSources(sources) {
	if (sources.length === 1) {
		return sources[0];
	}

	// Use the most detailed source as base (prefer PM2, then process, then others)
	const sourceOrder = {
		pm2: 1,
		process: 2,
		command_line: 3,
		ecosystem: 4,
		env: 5,
	};
	const primarySource = sources.reduce((best, current) => {
		const bestPriority = sourceOrder[best.type] || 999;
		const currentPriority = sourceOrder[current.type] || 999;
		return currentPriority < bestPriority ? current : best;
	});

	// Merge information from all sources
	const merged = { ...primarySource };

	// Collect all sources for reference
	merged.allSources = sources;

	// Use the best name available (prefer PM2 names over extracted names)
	const pm2Source = sources.find((s) => s.type === 'pm2');
	if (pm2Source && pm2Source.name) {
		merged.name = pm2Source.name;
	}

	// Collect all unique paths
	const allPaths = new Set();
	sources.forEach((s) => {
		if (s.cwd) allPaths.add(s.cwd);
		if (s.path) allPaths.add(s.path);
	});
	merged.allPaths = Array.from(allPaths);

	// Use the most specific namespace
	const namespaces = sources
		.filter((s) => s.namespace && s.namespace !== 'unknown')
		.map((s) => s.namespace);
	if (namespaces.length > 0) {
		merged.namespace = namespaces[0];
	}

	return merged;
}

// Function to create port info structure
function createPortInfo(port, sources) {
	const paths = new Set();
	const namespaces = new Set();

	sources.forEach((source) => {
		if (source.cwd) paths.add(source.cwd);
		if (source.path) paths.add(source.path);
		if (source.allPaths) source.allPaths.forEach((p) => paths.add(p));
		if (source.namespace) namespaces.add(source.namespace);
	});

	// Smart name selection - prioritize PM2 names and avoid duplicates
	const names = getSmartPortNames(sources);

	// Determine if there are real conflicts using intelligent path matching
	const conflicts = detectRealConflicts(sources);

	return {
		port: port,
		sources: sources,
		names: names,
		paths: paths,
		namespaces: namespaces,
		conflicts: conflicts,
	};
}

// Function to intelligently select port names with correct priority order
function getSmartPortNames(sources) {
	const names = new Set();

	logDebug('=== Name Selection Debug ===');
	logDebug(`Total sources: ${sources.length}`);
	sources.forEach((source, index) => {
		logDebug(
			`Source ${index + 1}: type=${source.type}, name="${source.name}", cwd="${
				source.cwd
			}", path="${source.path}"`
		);
	});

	// PRIORITY 1: PM2 service names (highest priority - user's request)
	const pm2Sources = sources.filter((s) => s.type === 'pm2');
	logDebug(`Found ${pm2Sources.length} PM2 sources`);

	if (pm2Sources.length > 0) {
		for (const source of pm2Sources) {
			logDebug(
				`Checking PM2 source: name="${
					source.name
				}", isGeneric=${isExtremelyGeneric(source.name)}`
			);
			if (source.name && !isExtremelyGeneric(source.name)) {
				logDebug(`Priority 1 - Using PM2 name: ${source.name}`);
				names.add(source.name);
				return names;
			}
		}
		logDebug('All PM2 names were generic or missing');
	}

	// PRIORITY 2: Ecosystem config names based on CWD matching
	const ecosystemName = findEcosystemNameByCwd(sources);
	if (ecosystemName) {
		logDebug(`Priority 2 - Using ecosystem config name: ${ecosystemName}`);
		names.add(ecosystemName);
		return names;
	}

	// PRIORITY 3: Get remaining names with descriptiveness scoring
	logDebug('Falling back to descriptiveness scoring...');
	const processSources = sources.filter((s) => s.type === 'process');
	const otherSources = sources.filter(
		(s) => !['pm2', 'process'].includes(s.type)
	);

	// Collect all names with their descriptiveness scores
	const nameOptions = [];

	// Add any remaining PM2 names (even if generic)
	pm2Sources.forEach((source) => {
		if (source.name) {
			const score = calculateDescriptiveness(source.name);
			logDebug(`Adding PM2 name option: "${source.name}" (score: ${score})`);
			nameOptions.push({
				name: source.name,
				source: 'pm2',
				priority: 10,
				descriptiveness: score,
			});
		}
	});

	// Process names (often well-formatted like "Middleware: middlewares")
	processSources.forEach((source) => {
		if (source.name) {
			const score = calculateDescriptiveness(source.name);
			logDebug(
				`Adding process name option: "${source.name}" (score: ${score})`
			);
			nameOptions.push({
				name: source.name,
				source: 'process',
				priority: 8,
				descriptiveness: score,
			});
		}
	});

	// Other source names (lower priority)
	otherSources.forEach((source) => {
		if (source.name) {
			const score = calculateDescriptiveness(source.name);
			logDebug(
				`Adding ${source.type} name option: "${source.name}" (score: ${score})`
			);
			nameOptions.push({
				name: source.name,
				source: source.type,
				priority: 5,
				descriptiveness: score,
			});
		}
	});

	if (nameOptions.length === 0) {
		logDebug('No name options available');
		return names;
	}

	logDebug(`Total name options: ${nameOptions.length}`);

	// Remove duplicates (same name from different sources)
	const uniqueNameOptions = nameOptions.filter(
		(option, index, arr) =>
			arr.findIndex((other) => other.name === option.name) === index
	);

	logDebug(`Unique name options: ${uniqueNameOptions.length}`);

	// STRONGLY prioritize PM2 names - they should almost always win
	const pm2Options = uniqueNameOptions.filter((opt) => opt.source === 'pm2');
	const nonPm2Options = uniqueNameOptions.filter((opt) => opt.source !== 'pm2');

	if (pm2Options.length > 0) {
		// Find the best PM2 name
		const bestPm2 = pm2Options.reduce((best, current) =>
			current.descriptiveness > best.descriptiveness ? current : best
		);

		logDebug(
			`Best PM2 option: "${bestPm2.name}" (score: ${bestPm2.descriptiveness})`
		);

		// Only override PM2 names if they are extremely generic AND we have a much better alternative
		const isGenericPm2Name = isExtremelyGeneric(bestPm2.name);

		if (isGenericPm2Name && nonPm2Options.length > 0) {
			const bestNonPm2 = nonPm2Options.reduce((best, current) =>
				current.descriptiveness > best.descriptiveness ? current : best
			);

			logDebug(
				`Best non-PM2 option: "${bestNonPm2.name}" (score: ${bestNonPm2.descriptiveness})`
			);

			// Only use non-PM2 if PM2 name is extremely generic AND non-PM2 is very descriptive
			if (bestNonPm2.descriptiveness > 25) {
				// High threshold for overriding PM2
				logDebug(
					`Priority 3 - Using non-PM2 name (high score): ${bestNonPm2.name}`
				);
				names.add(bestNonPm2.name);
			} else {
				logDebug(
					`Priority 3 - Using PM2 name (even if generic): ${bestPm2.name}`
				);
				names.add(bestPm2.name); // Still prefer PM2 even if generic
			}
		} else {
			// PM2 name is good enough, always use it
			logDebug(`Priority 3 - Using PM2 name: ${bestPm2.name}`);
			names.add(bestPm2.name);
		}
	} else {
		// No PM2 names, use the most descriptive available
		const bestOption = uniqueNameOptions.reduce((best, current) =>
			current.descriptiveness > best.descriptiveness ? current : best
		);
		logDebug(`Priority 3 - Using best available name: ${bestOption.name}`);
		names.add(bestOption.name);
	}

	logDebug(`Final selected name: ${Array.from(names)[0]}`);
	return names;
}

// Function to find ecosystem config name based on CWD matching
function findEcosystemNameByCwd(sources) {
	try {
		logDebug('=== Ecosystem Config Name Matching ===');

		// Get CWD paths from all sources (not just PM2)
		let targetCwd = null;

		// First try PM2 sources
		const pm2Sources = sources.filter((s) => s.type === 'pm2');
		for (const source of pm2Sources) {
			if (source.cwd && source.cwd !== 'N/A') {
				targetCwd = source.cwd;
				logDebug(`Found PM2 CWD: ${targetCwd}`);
				break;
			}
		}

		// If no CWD found in PM2 sources, try process sources
		if (!targetCwd) {
			for (const source of sources) {
				if (source.cwd && source.cwd !== 'N/A') {
					targetCwd = source.cwd;
					logDebug(`Found ${source.type} CWD: ${targetCwd}`);
					break;
				}
				// Also try extracting from path
				if (source.path && source.path !== 'N/A') {
					// Extract directory from path like "/var/www/dev/middlewares/open-ai/dist/index.js"
					const dirPath = path.dirname(source.path);
					if (dirPath && dirPath !== '.' && dirPath !== '/') {
						targetCwd = dirPath;
						logDebug(`Extracted CWD from path: ${targetCwd}`);
						break;
					}
				}
			}
		}

		if (!targetCwd) {
			logDebug('No CWD found in any sources');
			return null;
		}

		// Load ecosystem configs and search for matching CWD
		const ecosystemConfigs = [
			'/var/www/ecosystem.config.js',
			'ecosystem.config.js',
			'./ecosystem.config.js',
		];

		logDebug(`Searching for CWD match: ${targetCwd}`);

		for (const configPath of ecosystemConfigs) {
			try {
				logDebug(`Checking config: ${configPath}`);
				if (!fs.existsSync(configPath)) {
					logDebug(`Config not found: ${configPath}`);
					continue;
				}

				const config = loadEcosystemConfig(configPath);
				if (!config || !config.apps || !Array.isArray(config.apps)) {
					logDebug(`Invalid config structure: ${configPath}`);
					continue;
				}

				logDebug(`Found ${config.apps.length} apps in ${configPath}`);

				// Look for matching CWD in ecosystem config
				for (const app of config.apps) {
					if (app.cwd && app.name) {
						// Normalize paths for comparison
						const appCwd = path.resolve(app.cwd);
						const normalizedTargetCwd = path.resolve(targetCwd);

						logDebug(`Comparing app "${app.name}":`);
						logDebug(`  App CWD: ${appCwd}`);
						logDebug(`  Target CWD: ${normalizedTargetCwd}`);

						// Try exact match first
						if (appCwd === normalizedTargetCwd) {
							logDebug(`✅ Exact match found: ${app.name}`);
							return app.name;
						}

						// Try partial match (target CWD is within app CWD or vice versa)
						if (
							normalizedTargetCwd.startsWith(appCwd) ||
							appCwd.startsWith(normalizedTargetCwd)
						) {
							logDebug(`✅ Partial match found: ${app.name}`);
							return app.name;
						}

						// Try path segment matching (for cases like /var/www/dev/middleware vs /var/www/dev/middlewares/api-gateway)
						if (arePathsRelated(normalizedTargetCwd, appCwd)) {
							logDebug(`✅ Related path match found: ${app.name}`);
							return app.name;
						}

						logDebug(`❌ No match for app: ${app.name}`);
					}
				}
			} catch (error) {
				logDebug(`Error processing config ${configPath}: ${error.message}`);
				continue;
			}
		}

		return null;
	} catch (error) {
		return null;
	}
}

// Function to check if two paths are related (for CWD matching)
function arePathsRelated(path1, path2) {
	try {
		logDebug(`  Checking path relation: "${path1}" vs "${path2}"`);

		const segments1 = path1.split(path.sep).filter((seg) => seg.length > 0);
		const segments2 = path2.split(path.sep).filter((seg) => seg.length > 0);

		logDebug(`    Segments1: [${segments1.join(', ')}]`);
		logDebug(`    Segments2: [${segments2.join(', ')}]`);

		// If paths share at least 3 segments and one contains significant parts of the other
		let commonSegments = 0;
		const minLength = Math.min(segments1.length, segments2.length);

		for (let i = 0; i < minLength; i++) {
			if (segments1[i] === segments2[i]) {
				commonSegments++;
			} else {
				break;
			}
		}

		logDebug(`    Common segments: ${commonSegments}`);

		// Require at least 3 common segments (e.g., /var/www/dev)
		if (commonSegments >= 3) {
			// Check if the remaining parts are related
			const remaining1 = segments1.slice(commonSegments);
			const remaining2 = segments2.slice(commonSegments);

			logDebug(`    Remaining1: [${remaining1.join(', ')}]`);
			logDebug(`    Remaining2: [${remaining2.join(', ')}]`);

			// If one path has no remaining parts, they're related
			if (remaining1.length === 0 || remaining2.length === 0) {
				logDebug(`    ✅ Related: one path has no remaining parts`);
				return true;
			}

			// Check if remaining parts share common project names
			const project1 = remaining1[0] || '';
			const project2 = remaining2[0] || '';

			logDebug(`    Comparing projects: "${project1}" vs "${project2}"`);

			// Fuzzy matching for project names
			if (project1.includes(project2) || project2.includes(project1)) {
				logDebug(`    ✅ Related: project names contain each other`);
				return true;
			}

			// Check for similar project names (e.g., "middleware" vs "middlewares")
			const normalizedProject1 = project1.toLowerCase().replace(/s$/, '');
			const normalizedProject2 = project2.toLowerCase().replace(/s$/, '');
			logDebug(
				`    Normalized: "${normalizedProject1}" vs "${normalizedProject2}"`
			);

			if (normalizedProject1 === normalizedProject2) {
				logDebug(`    ✅ Related: normalized project names match`);
				return true;
			}
		}

		logDebug(`    ❌ Not related`);
		return false;
	} catch (error) {
		logDebug(`    Error in path relation check: ${error.message}`);
		return false;
	}
}

// Function to check if a PM2 name is extremely generic (allowing override)
function isExtremelyGeneric(name) {
	if (!name) return true;

	const lowerName = name.toLowerCase().trim();

	// List of extremely generic names that provide no real information
	const extremelyGenericTerms = [
		'app',
		'application',
		'service',
		'process',
		'server',
		'worker',
		'daemon',
		'main',
		'index',
		'start',
		'run',
		'launch',
		'default',
		'unnamed',
		'unknown',
	];

	// Check if the name is exactly one of these generic terms
	if (extremelyGenericTerms.includes(lowerName)) {
		return true;
	}

	// Check if it's just a generic term with a number (app1, service2, etc.)
	const genericWithNumber = extremelyGenericTerms.some((term) =>
		lowerName.match(new RegExp(`^${term}\\d*$`))
	);

	if (genericWithNumber) {
		return true;
	}

	// If name is very short (1-2 characters) it's probably not descriptive
	if (lowerName.length <= 2) {
		return true;
	}

	// Otherwise, the PM2 name is descriptive enough to keep
	return false;
}

// Function to calculate how descriptive a name is
function calculateDescriptiveness(name) {
	if (!name) return 0;

	let score = 0;

	// Base score for length (longer names often more descriptive)
	score += Math.min(name.length, 30); // Cap at 30 to avoid extremely long names

	// Bonus for having colons (indicates categorization like "Middleware: API Gateway")
	if (name.includes(':')) score += 20;

	// Bonus for mixed case (indicates proper formatting)
	if (/[a-z]/.test(name) && /[A-Z]/.test(name)) score += 10;

	// Bonus for spaces (indicates multi-word descriptive names)
	const spaceCount = (name.match(/\s/g) || []).length;
	score += spaceCount * 5;

	// Penalty for generic terms when they're the main part
	const lowerName = name.toLowerCase();
	if (
		lowerName === 'app' ||
		lowerName === 'service' ||
		lowerName === 'process'
	) {
		score -= 20;
	}

	// Bonus for specific descriptive terms
	if (
		lowerName.includes('api') ||
		lowerName.includes('gateway') ||
		lowerName.includes('middleware')
	) {
		score += 10;
	}

	// Bonus for having multiple meaningful words
	const meaningfulWords = name
		.split(/[^a-zA-Z0-9]+/)
		.filter(
			(word) =>
				word.length > 2 &&
				!['app', 'the', 'and', 'for'].includes(word.toLowerCase())
		);
	score += meaningfulWords.length * 3;

	return score;
}

// Function to find the best PM2 name when multiple exist
function findBestPm2Name(pm2Names) {
	if (pm2Names.length === 1) return pm2Names[0];

	// Strategy 1: Prefer longer, more descriptive names
	const longestName = pm2Names.reduce((longest, current) =>
		current.length > longest.length ? current : longest
	);

	// Strategy 2: Check if names are similar and pick the best
	const similar = findSimilarName(pm2Names);
	if (similar) return similar;

	// Strategy 3: Prefer names without generic terms
	const nonGeneric = pm2Names.filter(
		(name) =>
			!name.toLowerCase().includes('app') &&
			!name.toLowerCase().includes('service') &&
			!name.toLowerCase().includes('process')
	);

	if (nonGeneric.length > 0) {
		return nonGeneric[0];
	}

	// Strategy 4: Return the longest name as default
	return longestName;
}

// Function to find similar names (e.g., "API Gateway" and "api-gateway")
function findSimilarName(names) {
	if (names.length < 2) return null;

	// Normalize names for comparison
	const normalized = names.map((name) => ({
		original: name,
		normalized: name.toLowerCase().replace(/[^a-z0-9]/g, ''),
	}));

	// Check if any names are similar when normalized
	for (let i = 0; i < normalized.length; i++) {
		for (let j = i + 1; j < normalized.length; j++) {
			const name1 = normalized[i].normalized;
			const name2 = normalized[j].normalized;

			// If names are very similar, return the longer/more descriptive one
			if (name1.includes(name2) || name2.includes(name1)) {
				return normalized[i].original.length > normalized[j].original.length
					? normalized[i].original
					: normalized[j].original;
			}
		}
	}

	return null;
}

// Function to filter out similar names, keeping only genuinely different ones
function filterDissimilarNames(names) {
	if (names.length <= 1) return names;

	const result = [];
	const normalized = names.map((name) =>
		name.toLowerCase().replace(/[^a-z0-9]/g, '')
	);

	for (let i = 0; i < names.length; i++) {
		let isSimilar = false;

		// Check if this name is similar to any already added names
		for (const addedName of result) {
			const addedNormalized = addedName.toLowerCase().replace(/[^a-z0-9]/g, '');

			// Consider names similar if one contains the other
			if (
				normalized[i].includes(addedNormalized) ||
				addedNormalized.includes(normalized[i])
			) {
				isSimilar = true;
				break;
			}
		}

		if (!isSimilar) {
			result.push(names[i]);
		}
	}

	return result;
}

// Function to detect real conflicts by analyzing PIDs and paths
function detectRealConflicts(sources) {
	if (sources.length <= 1) return false;

	// Group sources by their likely project identity
	const projectGroups = new Map();

	sources.forEach((source) => {
		let projectKey = null;

		// For sources with PID, use PID as primary identifier
		if (source.pid) {
			projectKey = `pid_${source.pid}`;
		}
		// For sources without PID, try to match them to existing PID groups by path
		else {
			const matchingPidGroup = findMatchingPidGroup(source, projectGroups);
			if (matchingPidGroup) {
				projectKey = matchingPidGroup;
			} else {
				// Create new project group based on working directory
				const basePath = getBasePath(source);
				projectKey = `project_${basePath}`;
			}
		}

		if (!projectGroups.has(projectKey)) {
			projectGroups.set(projectKey, []);
		}
		projectGroups.get(projectKey).push(source);
	});

	// Only flag as conflict if we have multiple distinct project groups
	return projectGroups.size > 1;
}

// Function to find a matching PID group for a non-PID source
function findMatchingPidGroup(source, projectGroups) {
	const sourcePath = getBasePath(source);
	if (!sourcePath) return null;

	// Look through existing PID groups to find path matches
	for (const [groupKey, groupSources] of projectGroups.entries()) {
		if (groupKey.startsWith('pid_')) {
			// Check if any source in this PID group has a matching path
			const hasMatchingPath = groupSources.some((groupSource) => {
				const groupPath = getBasePath(groupSource);
				return groupPath && pathsMatch(sourcePath, groupPath);
			});

			if (hasMatchingPath) {
				return groupKey;
			}
		}
	}

	return null;
}

// Function to extract base project path from a source
function getBasePath(source) {
	// For ecosystem and env sources, use cwd
	if (source.cwd) {
		return normalizePath(source.cwd);
	}

	// For process sources, extract from path
	if (source.path) {
		const path = normalizePath(source.path);
		// Try to get the project directory (not the specific file)
		if (path.includes('/var/www/')) {
			const match = path.match(/\/var\/www\/[^\/]+\/[^\/]+/);
			return match ? match[0] : path;
		}
		return path;
	}

	// For allPaths (merged sources), use the first meaningful path
	if (source.allPaths && source.allPaths.length > 0) {
		return normalizePath(source.allPaths[0]);
	}

	return null;
}

// Function to normalize path for comparison
function normalizePath(path) {
	return path.replace(/\/+$/, ''); // Remove trailing slashes
}

// Function to check if two paths refer to the same project
function pathsMatch(path1, path2) {
	if (!path1 || !path2) return false;

	const norm1 = normalizePath(path1);
	const norm2 = normalizePath(path2);

	// Exact match
	if (norm1 === norm2) return true;

	// Check if one path is a subdirectory of the other (same project)
	const shorter = norm1.length <= norm2.length ? norm1 : norm2;
	const longer = norm1.length > norm2.length ? norm1 : norm2;

	// Allow for build directories, subdirectories, etc.
	return longer.startsWith(shorter + '/') || shorter === longer;
}

// Function to show port details in dialog
function showPortDetails(portInfo) {
	let detailText = ``;

	if (portInfo.conflicts) {
		detailText += `⚠️ CONFLICT DETECTED ⚠️\nMultiple projects using the same port!\n\n`;
	}
	detailText += `Projects: ${Array.from(portInfo.names)
		.map((name) => name.replace(/:/g, ' -'))
		.join(', ')}\n`;
	detailText += `Port: ${portInfo.port}\n`;

	// Add namespace information
	if (portInfo.namespaces && portInfo.namespaces.size > 0) {
		detailText += `Namespace: ${Array.from(portInfo.namespaces).join('/')}\n`;
	}

	if (portInfo.paths.size > 0) {
		detailText += `Paths:\n${Array.from(portInfo.paths)
			.map((p) => `• ${p}`)
			.join('\n')}\n\n`;
	}

	// Add comprehensive resource usage information
	detailText += `Resource Usage:\n`;

	// Get project path from the first available source
	let projectPath = null;
	for (const source of portInfo.sources) {
		if (source.cwd) {
			projectPath = source.cwd;
			break;
		}
		if (source.allPaths && source.allPaths.length > 0) {
			projectPath = source.allPaths[0];
			break;
		}
	}

	// Get terminal size and calculate responsive dimensions for dynamic truncation
	const terminalSize = getTerminalSize();
	const dialogSize = getResponsiveDialogSize(terminalSize, 'details');

	// Get git information if project path is available
	const gitInfo = projectPath ? getGitInfo(projectPath) : null;
	if (gitInfo) {
		detailText += `• On branch: ${gitInfo.branch}\n`;
		detailText += `• Last commit: ${gitInfo.commitDate}\n`;
		detailText += `• Commit ID: ${gitInfo.commitId}\n`;

		// Dynamically truncate commit message based on dialog width
		let commitMessage = gitInfo.commitMessage;
		const commitPrefix = `• Commit Message: `;
		const availableWidth = dialogSize.width - commitPrefix.length - 4; // -4 for dialog borders/padding
		if (commitMessage.length > availableWidth) {
			commitMessage = commitMessage.substring(0, availableWidth - 3) + '...';
		}
		detailText += `${commitPrefix}${commitMessage}\n`;

		detailText += `• Commit by: ${gitInfo.commitAuthor}\n`;
	} else {
		detailText += `• On branch: Not a git repository\n`;
		detailText += `• Last commit: N/A\n`;
		detailText += `• Commit ID: N/A\n`;
		detailText += `• Commit Message: N/A\n`;
		detailText += `• Commit by: N/A\n`;
	}

	// Get process resources (CPU, Memory, Virtual)
	const processesWithResources = [];
	portInfo.sources.forEach((source) => {
		if (source.resources) {
			processesWithResources.push(source);
		} else if (source.allSources) {
			source.allSources.forEach((subSource) => {
				if (subSource.resources) {
					processesWithResources.push(subSource);
				}
			});
		}
	});

	// Deduplicate by PID and show process resources
	const seenPids = new Set();
	let hasProcessResources = false;
	processesWithResources.forEach((source) => {
		if (source.pid && !seenPids.has(source.pid)) {
			seenPids.add(source.pid);
			hasProcessResources = true;
			const res = source.resources;
			const memoryMB = Math.round(res.physicalMemory / 1024);
			const virtualMB = Math.round(res.virtualMemory / 1024);
			detailText += `• CPU: ${res.cpu}%\n`;
			detailText += `• Memory: ${res.memory}% (${memoryMB}MB)\n`;
			detailText += `• Virtual: ${virtualMB}MB\n`;
		}
	});

	if (!hasProcessResources) {
		detailText += `• CPU: N/A\n`;
		detailText += `• Memory: N/A\n`;
		detailText += `• Virtual: N/A\n`;
	}

	// Get directory statistics
	const dirStats = projectPath
		? getDirectoryStats(projectPath)
		: { storageUsage: 0, totalFiles: 0, totalDirectories: 0 };
	detailText += `• Storage usage: ${formatStorageSize(
		dirStats.storageUsage
	)}\n`;
	detailText += `• Total Files: ${dirStats.totalFiles}\n`;
	detailText += `• Total Directory: ${dirStats.totalDirectories}\n`;

	detailText += '\n';

	detailText += `Sources found:\n`;
	let sourceIndex = 1;

	portInfo.sources.forEach((source) => {
		// If this is a merged source, show all its sub-sources
		if (source.allSources && source.allSources.length > 1) {
			detailText += `${sourceIndex}. Process ID: ${source.pid} (detected from multiple sources):\n`;
			source.allSources.forEach((subSource, subIndex) => {
				detailText += `   ${String.fromCharCode(97 + subIndex)}. `;
				switch (subSource.type) {
					case 'process':
					case 'command_line':
						detailText += `Process scan (${subSource.user})`;
						break;
					case 'pm2':
						detailText += `PM2: ID - ${subSource.id}`;
						break;
				}
				detailText += '\n';
			});
		} else {
			// Single source
			detailText += `${sourceIndex}. `;
			switch (source.type) {
				case 'process':
				case 'command_line':
					detailText += `Process ID: ${source.pid} (${source.user})`;
					break;
				case 'ecosystem':
					const lineInfo =
						source.lineNumber && source.lineNumber !== 'unknown'
							? ` - lines (${source.lineNumber})`
							: '';
					detailText += `Global Ecosystem: ${source.name}${lineInfo}`;
					break;
				case 'env':
					const envLineInfo = source.lineNumber
						? ` - lines (${source.lineNumber})`
						: '';
					detailText += `Files (.env): ${source.envFile}${envLineInfo}`;
					break;
				case 'pm2':
					detailText += `PM2: ID - ${source.id}`;
					break;
			}
			detailText += '\n';
		}
		sourceIndex++;
	});

	const dialogArgs = [
		'--title',
		`Port ${portInfo.port} Details`,
		'--ok-label',
		'OK',
		'--extra-button',
		'--extra-label',
		'Edit Port',
		'--msgbox',
		detailText,
		dialogSize.height.toString(),
		dialogSize.width.toString(),
	];

	const dialogProcess = spawn('dialog', dialogArgs, {
		stdio: 'inherit',
	});

	return new Promise((resolve) => {
		dialogProcess.on('close', async (code) => {
			if (code === 3) {
				// "Edit Port" extra button pressed
				try {
					const editResult = await showEditPortDialog(portInfo);
					if (editResult === 'edited') {
						// Port was successfully edited, resolve with refresh signal
						resolve('refresh');
					} else {
						// Edit was cancelled or failed, just resolve normally
						resolve();
					}
				} catch (error) {
					console.error('Error in showEditPortDialog:', error);
					resolve();
				}
			} else {
				// "OK" button or ESC pressed
				resolve();
			}
		});
	});
}

// Function to show edit port dialog
async function showEditPortDialog(portInfo) {
	// Get terminal size and calculate responsive dimensions
	const terminalSize = getTerminalSize();
	const dialogSize = getResponsiveDialogSize(terminalSize, 'default');

	const dialogArgs = [
		'--title',
		`Edit Port ${portInfo.port}`,
		'--inputbox',
		`Current port: ${portInfo.port}\n\nEnter new port number (1-65535):`,
		'10',
		Math.min(dialogSize.width, 60).toString(),
		portInfo.port.toString(),
	];

	const dialogProcess = spawn('dialog', dialogArgs, {
		stdio: ['inherit', 'inherit', 'pipe'],
	});

	let dialogOutput = '';
	dialogProcess.stderr.on('data', (data) => {
		dialogOutput += data.toString();
	});

	return new Promise((resolve) => {
		dialogProcess.on('close', async (code) => {
			if (code === 0 && dialogOutput.trim()) {
				const newPortStr = dialogOutput.trim();
				const newPort = parseInt(newPortStr);

				// Validate port number
				if (isNaN(newPort) || newPort < 1 || newPort > 65535) {
					await showErrorDialog(
						'Invalid Port',
						`Invalid port number: ${newPortStr}\n\nPort number must be between 1 and 65535.`
					);
					resolve('cancelled');
					return;
				}

				// Check if new port is the same as current
				if (newPort === parseInt(portInfo.port)) {
					await showInfoDialog(
						'No Change',
						'New port is the same as current port. No changes needed.'
					);
					resolve('cancelled');
					return;
				}

				// Check if new port is already in use
				const portInUse = await checkPortInUse(newPort);
				if (portInUse) {
					const conflictMsg = `Port ${newPort} is already in use by another process.\n\nProcess: ${
						portInUse.name || 'Unknown'
					}\nPID: ${portInUse.pid || 'Unknown'}`;
					await showErrorDialog('Port Conflict', conflictMsg);
					resolve('cancelled');
					return;
				}

				// Get PM2 process info for this port
				const pm2ProcessInfo = await getPM2ProcessInfo(portInfo);

				// Show enhanced confirmation dialog
				let confirmMessage = `Change port from ${portInfo.port} to ${newPort}?\n\nThis will:`;
				if (pm2ProcessInfo) {
					confirmMessage += ` ${pm2ProcessInfo.id} - "${pm2ProcessInfo.name}"`;
				}
				confirmMessage += `\n• Stop and save PM2 configuration:\n  - Stop PM2 service\n  - Save PM2 process list (pm2 save --force)\n• Create backups:\n  - ecosystem.config.js files → <filename>.bak-<timestamp>\n  - .env files → <filename>.bak-<timestamp>\n  - Current build/dist folder → <foldername>_bak-<timestamp>\n  - nginx configuration files → <filename>.bak-<timestamp>\n• Modify configuration files:\n  - ecosystem.config.js files\n  - .env files in project directories\n  - nginx configuration files (scan /etc/nginx/sites-available/)\n• Auto-update nginx configurations:\n  - Search for old port in proxy_pass directives\n  - Update http://127.0.0.1:${portInfo.port} → http://127.0.0.1:${newPort}\n  - Update http://localhost:${portInfo.port} → http://localhost:${newPort}\n  - Test configuration with 'nginx -t'\n  - Restart nginx service if test passes\n• Clean and rebuild project:\n  - Delete current build/dist folder\n  - Execute build command\n• Restart PM2 service:\n  - Restart process using updated ecosystem config`;
				if (pm2ProcessInfo) {
					confirmMessage += `\n  - Process ID will remain: ${pm2ProcessInfo.id}`;
				}
				confirmMessage += `\n  - Save PM2 process list (pm2 save --force)\n\nAll changes are safely backed up before modification.`;

				const confirmResult = await showConfirmDialog(
					'Confirm Port Change',
					confirmMessage
				);

				if (confirmResult) {
					// Perform the enhanced port change workflow
					const workflowResult = await performPortChangeWorkflow(
						portInfo,
						newPort,
						pm2ProcessInfo
					);
					if (workflowResult.success) {
						resolve('edited');
					} else {
						resolve('cancelled');
					}
				} else {
					resolve('cancelled');
				}
			} else {
				// User cancelled or no input
				resolve('cancelled');
			}
		});
	});
}

// Function to get PM2 process info for a port
async function getPM2ProcessInfo(portInfo) {
	try {
		logDebug('=== getPM2ProcessInfo DEBUG ===');
		logDebug('Port:', portInfo.port);
		logDebug('Total sources:', portInfo.sources ? portInfo.sources.length : 0);

		if (!portInfo.sources) {
			logDebug('ERROR: No sources found in portInfo');
			return null;
		}

		// Method 1: Look for direct PM2 sources in the port info
		for (let i = 0; i < portInfo.sources.length; i++) {
			const source = portInfo.sources[i];
			logDebug(`Source ${i}:`, {
				type: source.type,
				id: source.id,
				name: source.name,
				pid: source.pid,
				cwd: source.cwd,
				hasAllSources: !!source.allSources,
			});

			if (source.type === 'pm2' && source.id) {
				logDebug('✅ Found PM2 source via PORT:', {
					id: source.id,
					name: source.name,
					pid: source.pid,
				});
				return {
					id: source.id,
					name: source.name || 'Unknown',
					pid: source.pid,
				};
			}

			// Check nested sources
			if (source.allSources) {
				logDebug(`Checking ${source.allSources.length} nested sources...`);
				for (let j = 0; j < source.allSources.length; j++) {
					const subSource = source.allSources[j];
					logDebug(`  SubSource ${j}:`, {
						type: subSource.type,
						id: subSource.id,
						name: subSource.name,
						pid: subSource.pid,
					});

					if (subSource.type === 'pm2' && subSource.id) {
						logDebug('✅ Found PM2 subsource via PORT:', {
							id: subSource.id,
							name: subSource.name,
							pid: subSource.pid,
						});
						return {
							id: subSource.id,
							name: subSource.name || 'Unknown',
							pid: subSource.pid,
						};
					}
				}
			}
		}

		logDebug('❌ No PM2 process found via PORT detection');

		// Method 2: Path-based matching when PORT detection fails
		logDebug('🔍 Attempting path-based PM2 detection...');
		const allPM2Processes = getAllPM2Processes();
		logDebug(`Found ${allPM2Processes.length} total PM2 processes to check`);

		// Get paths from running processes in portInfo
		const processSourcePaths = [];
		for (const source of portInfo.sources) {
			if (source.type === 'process') {
				if (source.cwd) processSourcePaths.push(source.cwd);
				if (source.path) processSourcePaths.push(source.path);
				if (source.allPaths) processSourcePaths.push(...source.allPaths);
			}
		}

		logDebug('Process paths to match:', processSourcePaths);

		// Try to match PM2 processes by CWD or script path
		for (const pm2Process of allPM2Processes) {
			logDebug(`Checking PM2 process:`, {
				id: pm2Process.id,
				name: pm2Process.name,
				cwd: pm2Process.cwd,
				script: pm2Process.script,
				status: pm2Process.status,
			});

			// Skip offline/stopped processes
			if (pm2Process.status !== 'online') {
				logDebug(
					`  Skipping ${pm2Process.name} - status: ${pm2Process.status}`
				);
				continue;
			}

			// Check if CWD matches any process paths
			if (pm2Process.cwd) {
				for (const processPath of processSourcePaths) {
					if (
						processPath &&
						(processPath.includes(pm2Process.cwd) ||
							pm2Process.cwd.includes(processPath) ||
							path.resolve(processPath) === path.resolve(pm2Process.cwd))
					) {
						logDebug('✅ Found PM2 process via CWD match:', {
							id: pm2Process.id,
							name: pm2Process.name,
							pm2Cwd: pm2Process.cwd,
							processPath: processPath,
						});
						return {
							id: pm2Process.id,
							name: pm2Process.name,
							pid: pm2Process.pid,
						};
					}
				}
			}

			// Check if script path matches
			if (pm2Process.script) {
				for (const processPath of processSourcePaths) {
					if (
						processPath &&
						(processPath.includes(path.dirname(pm2Process.script)) ||
							pm2Process.script.includes(processPath))
					) {
						logDebug('✅ Found PM2 process via script path match:', {
							id: pm2Process.id,
							name: pm2Process.name,
							pm2Script: pm2Process.script,
							processPath: processPath,
						});
						return {
							id: pm2Process.id,
							name: pm2Process.name,
							pid: pm2Process.pid,
						};
					}
				}
			}
		}

		logDebug('❌ No PM2 process found via path-based detection either');
		return null;
	} catch (error) {
		logError('Error getting PM2 process info:', error);
		return null;
	}
}

// Function to perform the complete port change workflow with progress dialogs
async function performPortChangeWorkflow(portInfo, newPort, pm2ProcessInfo) {
	const workflowSteps = [];
	const errors = [];
	const startTime = Date.now();

	// Debug logging to track PM2 process info
	logDebug('=== WORKFLOW START ===');
	logDebug(`Port: ${portInfo.port} → ${newPort}`);
	logDebug(`PM2 Process Info:`, pm2ProcessInfo);
	logDebug(`PM2 Process Info is null:`, pm2ProcessInfo === null);
	logDebug(`PM2 Process Info is undefined:`, pm2ProcessInfo === undefined);

	// Calculate total steps dynamically:
	// Always: Node.js PID check + Config changes + Nginx configs + Build backup + Build + Summary = 6 steps
	// With PM2: + PM2 Stop + PM2 Restart + Final validation = +3 = 9 steps total
	const totalSteps = pm2ProcessInfo ? 9 : 6;
	logDebug(
		`Total steps planned: ${totalSteps} (${
			pm2ProcessInfo ? 'WITH PM2' : 'WITHOUT PM2'
		})`
	);

	let currentStep = 1;

	// Create progress dialog
	const progressDialog = createWorkflowProgressDialog(totalSteps);

	let workflowData = {
		modifiedFiles: [],
		configBackupFiles: [],
		buildCommand: null,
		buildOutput: null,
		buildOutputPath: null,
		buildBackupPath: null,
		buildCleanupResult: null,
		nginxResult: null,
	};

	try {
		// Step 1: Stop PM2 process if available
		logDebug(`Checking PM2 condition: pm2ProcessInfo=${!!pm2ProcessInfo}`);
		if (pm2ProcessInfo) {
			logDebug('✅ PM2 ProcessInfo found - executing PM2 workflow steps');
			logDebug('PM2 Process Details:', {
				id: pm2ProcessInfo.id,
				name: pm2ProcessInfo.name,
				pid: pm2ProcessInfo.pid,
			});
			progressDialog.update(
				'Stopping PM2 Process',
				currentStep++,
				`Stopping PM2 process ${pm2ProcessInfo.id} - "${pm2ProcessInfo.name}"\nSaving PM2 configuration...`
			);

			logDebug(`Stopping PM2 process ${pm2ProcessInfo.id}...`);
			const stopResult = await stopPM2Process(pm2ProcessInfo.id);
			if (stopResult.success) {
				workflowSteps.push(
					`✅ Stopped PM2 process ${pm2ProcessInfo.id} - "${pm2ProcessInfo.name}" and saved configuration`
				);
			} else {
				progressDialog.close();
				errors.push(`❌ Failed to stop PM2 process: ${stopResult.error}`);
				throw new Error(`Failed to stop PM2 process: ${stopResult.error}`);
			}

			// Step 2: Check and kill Node.js process if still running
			progressDialog.update(
				'Checking Node.js Process',
				currentStep++,
				`Checking if Node.js process is still running...\nWill force kill if necessary.`
			);

			const killResult = await checkAndKillNodeProcess(
				pm2ProcessInfo.id,
				portInfo
			);
			if (killResult.success) {
				workflowSteps.push(`✅ Process cleanup: ${killResult.message}`);
			} else {
				errors.push(
					`❌ Failed to cleanup Node.js process: ${killResult.error}`
				);
				// Don't throw error here, continue with workflow
			}
		} else {
			logDebug('❌ No PM2 ProcessInfo - skipping PM2 stop/restart operations');
			logDebug(
				'This means Node.js PID check + config changes + nginx config + build will happen (6 steps total)'
			);
		}

		// Step 2/3: Always check for Node.js processes to kill (independent of PM2)
		progressDialog.update(
			'Checking Node.js Processes',
			currentStep++,
			`Scanning for Node.js processes using port ${portInfo.port}...\nWill force kill if found to free the port`
		);

		const nodeJsPids = getNodeJsPidsFromPortInfo(portInfo);
		logDebug(`Found ${nodeJsPids.length} Node.js PIDs to check:`, nodeJsPids);

		if (nodeJsPids.length > 0) {
			for (const nodePid of nodeJsPids) {
				logDebug(`Attempting to kill Node.js PID: ${nodePid}`);
				const killResult = await killNodeJsProcess(nodePid);
				if (killResult.success) {
					workflowSteps.push(`✅ Killed Node.js process PID: ${nodePid}`);
				} else {
					errors.push(
						`❌ Failed to kill Node.js process PID ${nodePid}: ${killResult.error}`
					);
				}
			}
		} else {
			workflowSteps.push(`ℹ️  No Node.js processes found to kill`);
		}

		// Step 3/4: Change port in configuration files
		progressDialog.update(
			'Modifying Configuration Files',
			currentStep++,
			`Creating backups and updating:\n• ecosystem.config.js files\n• .env files in project directories`
		);

		logDebug('Modifying configuration files...');
		const changeResult = await changePortInSources(portInfo, newPort);
		if (changeResult.success) {
			workflowData.modifiedFiles = changeResult.modifiedFiles;
			workflowData.configBackupFiles = changeResult.backupFiles || [];
			workflowSteps.push(
				`✅ Modified configuration files: ${changeResult.modifiedFiles.join(
					', '
				)}`
			);
		} else {
			progressDialog.close();
			errors.push(
				`❌ Failed to modify configuration files: ${changeResult.error}`
			);
			throw new Error(
				`Failed to modify configuration files: ${changeResult.error}`
			);
		}

		// Step 4/5: Handle nginx configuration updates
		progressDialog.update(
			'Updating Nginx Configurations',
			currentStep++,
			`Scanning /etc/nginx/sites-available/ for port ${portInfo.port}...\nBacking up and updating nginx configurations\nTesting and restarting nginx service`
		);

		logDebug('Starting nginx configuration workflow...');
		const nginxResult = await handleNginxConfigurationWorkflow(
			portInfo.port,
			newPort
		);
		logDebug('Nginx configuration workflow completed, processing results...');
		workflowData.nginxResult = nginxResult;

		if (nginxResult.scanned && nginxResult.filesFound > 0) {
			if (nginxResult.success) {
				workflowSteps.push(
					`✅ Updated ${nginxResult.filesModified} nginx configuration files and restarted service`
				);
			} else {
				if (nginxResult.tested === false) {
					// nginx test failed, changes were reverted
					workflowSteps.push(
						`⚠️  Nginx configuration test failed, changes reverted`
					);
					errors.push(`❌ Nginx workflow: ${nginxResult.message}`);
				} else {
					// Other nginx errors
					workflowSteps.push(`❌ Nginx configuration update failed`);
					errors.push(`❌ Nginx workflow: ${nginxResult.message}`);
				}
			}
		} else {
			workflowSteps.push(
				`ℹ️  No nginx configurations found for port ${portInfo.port}`
			);
		}

		// Step 5/6: Get project working directory and prepare for build
		const projectCwd = getProjectWorkingDirectory(portInfo);
		if (!projectCwd) {
			if (pm2ProcessInfo) {
				errors.push('❌ Could not determine project working directory');
			} else {
				// For non-PM2 processes, this is not critical
				workflowSteps.push('ℹ️  No project directory found for building');
			}
		}

		// Step 5: Backup and clean existing build output
		if (projectCwd) {
			progressDialog.update(
				'Backing Up Build Output',
				currentStep++,
				`Backing up existing build directory...\nCreating backup with timestamp\nCleaning old build artifacts`
			);

			logDebug(
				`Backing up and cleaning existing build output in ${projectCwd}...`
			);
			const cleanupResult = await backupAndCleanBuildOutput(projectCwd);
			workflowData.buildCleanupResult = cleanupResult;

			if (cleanupResult.success) {
				if (cleanupResult.deleted) {
					workflowData.buildBackupPath = cleanupResult.backupPath;
					workflowSteps.push(
						`✅ Backed up and cleaned build output: ${path.basename(
							cleanupResult.originalPath
						)} → ${path.basename(cleanupResult.backupPath)}`
					);
				} else {
					workflowSteps.push(`✅ Build cleanup: ${cleanupResult.message}`);
				}
			} else {
				errors.push(`❌ Build cleanup failed: ${cleanupResult.error}`);
				// Don't throw error here, continue with workflow
			}

			// Step 6: Build project
			logDebug(`Building project in ${projectCwd}...`);
			const buildResult = await handleProjectBuild(
				projectCwd,
				currentStep++,
				totalSteps,
				progressDialog
			);
			if (buildResult.success) {
				workflowData.buildCommand = buildResult.command;
				workflowData.buildOutput = buildResult.output;
				workflowData.buildOutputPath = await detectBuildOutputPath(
					projectCwd,
					buildResult.output
				);
				workflowSteps.push(`✅ Built project: ${buildResult.command}`);
			} else {
				errors.push(`❌ Build failed: ${buildResult.error}`);
				// Don't throw error here, continue with workflow
			}
		}

		// Step 7: Restart PM2 process with updated config
		if (pm2ProcessInfo) {
			progressDialog.update(
				'Restarting PM2 Process',
				currentStep++,
				`Restarting PM2 process with new configuration...\nProcess will use PORT=${newPort}\nSaving PM2 configuration...`
			);

			logDebug(
				`Restarting PM2 process ${pm2ProcessInfo.id} with updated ecosystem config (PORT=${newPort})...`
			);
			const restartResult = await restartPM2Process(pm2ProcessInfo.id, newPort);
			if (restartResult.success) {
				workflowSteps.push(
					`✅ Restarted PM2 process ${pm2ProcessInfo.id} with updated ecosystem config (PORT=${newPort})`
				);

				// Add validation results if available
				if (restartResult.validation) {
					const validation = restartResult.validation;
					if (validation.success) {
						// Show validation message based on actual port detection
						if (
							validation.currentPort !== undefined &&
							validation.currentPort !== null
						) {
							workflowSteps.push(
								`✅ Validation: Process is ${validation.status}, listening on port ${validation.currentPort} (PID: ${validation.nodePid})`
							);
						} else {
							workflowSteps.push(
								`✅ Validation: Process is ${validation.status} (PID: ${validation.nodePid})`
							);
						}
					} else {
						if (validation.error) {
							errors.push(`❌ Validation failed: ${validation.error}`);
						} else {
							const issues = [];
							if (!validation.isOnline)
								issues.push(`status is ${validation.status}`);
							if (!validation.portMatches && validation.expectedPort) {
								if (validation.currentPort) {
									issues.push(
										`listening on port ${validation.currentPort}, expected ${validation.expectedPort}`
									);
								} else {
									issues.push(
										`not listening on expected port ${validation.expectedPort}`
									);
								}
							}
							if (issues.length > 0) {
								errors.push(`❌ Validation issues: ${issues.join(', ')}`);
							}
						}
					}
				}
			} else {
				progressDialog.close();
				errors.push(`❌ Failed to restart PM2 process: ${restartResult.error}`);
				throw new Error(
					`Failed to restart PM2 process: ${restartResult.error}`
				);
			}

			// Step 8: Additional status check
			progressDialog.update(
				'Final Status Check',
				currentStep++,
				`Performing final status verification...\nChecking process health and port binding\nValidating service availability...`
			);

			// Additional wait and final check
			logDebug('Performing final status verification...');
			await new Promise((resolve) => setTimeout(resolve, 2000));

			const finalStatus = await checkPM2Status(pm2ProcessInfo.id);
			if (finalStatus) {
				workflowSteps.push(
					`ℹ️  Final verification: ${finalStatus.status.toUpperCase()}`
				);

				// Store validation results for summary dialog
				finalStatus.currentPort = restartResult.validation?.currentPort;
				finalStatus.expectedPort = newPort;
				finalStatus.portMatches = restartResult.validation?.portMatches;

				if (finalStatus.status !== 'online') {
					errors.push(`⚠️  PM2 process is ${finalStatus.status}, not online`);
				}
			} else {
				errors.push(`❌ Could not retrieve final PM2 process status`);
			}
		}

		// Close progress dialog
		progressDialog.close();

		// Calculate execution time
		const endTime = Date.now();
		const executionTime = Math.round((endTime - startTime) / 1000); // seconds

		// Show workflow summary
		await showWorkflowSummaryDialog(
			portInfo.port,
			newPort,
			workflowSteps,
			errors,
			pm2ProcessInfo ? await checkPM2Status(pm2ProcessInfo.id) : null,
			pm2ProcessInfo,
			workflowData,
			executionTime
		);

		// Consider it successful if at least the port was changed
		const portChangeSuccess = workflowSteps.some((step) =>
			step.includes('Modified configuration files')
		);
		const processRunning = pm2ProcessInfo
			? (await checkPM2Status(pm2ProcessInfo.id))?.status === 'online'
			: true; // If no PM2 process, consider it successful

		return {
			success: portChangeSuccess && (processRunning || !pm2ProcessInfo),
			workflowSteps,
			errors,
		};
	} catch (error) {
		// Make sure to close progress dialog on error
		progressDialog.close();

		console.error('Error in port change workflow:', error);
		await showErrorDialog(
			'Workflow Error',
			`An error occurred during the port change workflow: ${error.message}`
		);
		return { success: false, error: error.message };
	}
}

// Function to get project working directory
function getProjectWorkingDirectory(portInfo) {
	// Try to find a working directory from the sources
	for (const source of portInfo.sources) {
		if (source.cwd && fs.existsSync(source.cwd)) {
			return source.cwd;
		}
		if (source.allSources) {
			for (const subSource of source.allSources) {
				if (subSource.cwd && fs.existsSync(subSource.cwd)) {
					return subSource.cwd;
				}
			}
		}
	}
	return null;
}

// Function to validate PM2 process is stopped
async function validatePM2ProcessStopped(processId) {
	try {
		const output = execSync(`pm2 jlist`, {
			encoding: 'utf8',
			stdio: 'pipe',
		});

		const processes = JSON.parse(output);
		const targetProcess = processes.find((proc) => proc.pm_id == processId);

		if (!targetProcess) {
			return { success: true, status: 'not_found' };
		}

		const status = targetProcess.pm2_env.status;
		if (status === 'stopped' || status === 'offline') {
			return { success: true, status: status };
		}

		return {
			success: false,
			error: `Process ${processId} is still ${status}`,
			currentStatus: status,
		};
	} catch (error) {
		return { success: false, error: error.message };
	}
}

// Function to check and kill Node.js process by PID from PM2 data
async function checkAndKillNodeProcess(processId, portInfo) {
	try {
		// Get the actual Node.js PID from PM2 process data
		const listOutput = execSync(`pm2 jlist`, {
			encoding: 'utf8',
			stdio: 'pipe',
		});
		const processes = JSON.parse(listOutput);
		const targetProcess = processes.find((proc) => proc.pm_id == processId);

		if (!targetProcess) {
			return { success: true, message: 'PM2 process not found' };
		}

		// Get the actual Node.js process PID
		const nodePid = targetProcess.pid;

		if (!nodePid) {
			return { success: true, message: 'No Node.js PID found in PM2 data' };
		}

		logDebug(`Found PM2 process ${processId} with Node.js PID: ${nodePid}`);

		// Check if the process is still running
		try {
			const psOutput = execSync(
				`ps -p ${nodePid} -o pid,comm,cmd --no-headers`,
				{
					encoding: 'utf8',
					stdio: 'pipe',
				}
			).trim();

			if (psOutput) {
				logDebug(`Found running Node.js process: PID ${nodePid}`);
				logDebug(`Process details: ${psOutput}`);
				logDebug(`Attempting to kill process ${nodePid}...`);

				// Try graceful kill first (SIGTERM)
				try {
					execSync(`kill -TERM ${nodePid}`, { stdio: 'pipe' });
					logDebug(`Sent SIGTERM to process ${nodePid}`);
				} catch (e) {
					logDebug(`SIGTERM failed: ${e.message}`);
				}

				// Wait a bit and check if it's still running
				await new Promise((resolve) => setTimeout(resolve, 3000));

				try {
					const checkOutput = execSync(`ps -p ${nodePid} --no-headers`, {
						encoding: 'utf8',
						stdio: 'pipe',
					}).trim();

					if (checkOutput) {
						logDebug(
							`Process ${nodePid} still running, using force kill (SIGKILL)...`
						);
						try {
							execSync(`kill -KILL ${nodePid}`, { stdio: 'pipe' });
							logDebug(`Sent SIGKILL to process ${nodePid}`);
						} catch (e) {
							logDebug(`SIGKILL failed: ${e.message}`);
						}

						await new Promise((resolve) => setTimeout(resolve, 2000));

						// Final check
						try {
							const finalCheck = execSync(`ps -p ${nodePid} --no-headers`, {
								encoding: 'utf8',
								stdio: 'pipe',
							}).trim();

							if (finalCheck) {
								logDebug(`Process ${nodePid} still exists after SIGKILL!`);
								return {
									success: false,
									error: `Failed to kill stubborn Node.js process ${nodePid}`,
								};
							}
						} catch (e) {
							// Process not found - good!
							logDebug(`Process ${nodePid} successfully terminated`);
						}
					}
				} catch (e) {
					// Process not found - good!
					logDebug(`Process ${nodePid} terminated after SIGTERM`);
				}

				return {
					success: true,
					message: `Successfully killed Node.js process ${nodePid}`,
				};
			} else {
				logDebug(`Node.js process ${nodePid} not found - already terminated`);
				return { success: true, message: 'Node.js process already terminated' };
			}
		} catch (psError) {
			// Process not found - it's already gone
			logDebug(`Node.js process ${nodePid} not running: ${psError.message}`);
			return { success: true, message: 'Node.js process not running' };
		}
	} catch (error) {
		logError('Error in checkAndKillNodeProcess:', error);
		return { success: false, error: error.message };
	}
}

// Function to create and manage workflow progress dialog using dialog --gauge
function createWorkflowProgressDialog(totalSteps) {
	const terminalSize = getTerminalSize();
	const dialogSize = getResponsiveDialogSize(terminalSize, 'default');

	const dialogArgs = [
		'--title',
		'Port Change Progress',
		'--gauge',
		'Initializing...',
		Math.min(dialogSize.height, 12).toString(),
		Math.min(dialogSize.width, 70).toString(),
		'0',
	];

	const dialogProcess = spawn('dialog', dialogArgs, {
		stdio: ['pipe', 'inherit', 'inherit'],
	});

	return {
		process: dialogProcess,
		update: (step, stepNumber, description) => {
			const progressPercent = Math.round((stepNumber / totalSteps) * 100);
			const progressText = `Step ${stepNumber}/${totalSteps}: ${step}\n\n${description}`;

			try {
				// Send new percentage to update the progress bar
				dialogProcess.stdin.write(
					`XXX\n${progressPercent}\n${progressText}\nXXX\n`
				);
			} catch (e) {
				// Dialog might be closed
			}
		},
		close: () => {
			try {
				dialogProcess.stdin.end();
				dialogProcess.kill();
			} catch (e) {
				// Dialog already closed
			}
		},
	};
}

// Function to stop PM2 process and save configuration
async function stopPM2Process(processId) {
	try {
		logDebug(`Executing: pm2 stop ${processId}`);
		const stopOutput = execSync(`pm2 stop ${processId}`, {
			encoding: 'utf8',
			stdio: ['inherit', 'pipe', 'pipe'],
		});
		logDebug('PM2 stop output:', stopOutput);

		// Validate that the process was actually stopped
		const checkResult = await validatePM2ProcessStopped(processId);
		if (!checkResult.success) {
			throw new Error(
				`PM2 process ${processId} was not stopped: ${checkResult.error}`
			);
		}

		logDebug('Executing: pm2 save --force');
		const saveOutput = execSync('pm2 save --force', {
			encoding: 'utf8',
			stdio: ['inherit', 'pipe', 'pipe'],
		});
		logDebug('PM2 save output:', saveOutput);

		return { success: true, stopOutput, saveOutput };
	} catch (error) {
		logError('Error stopping PM2 process:', error);
		return { success: false, error: error.message };
	}
}

// Function to handle project build workflow
async function handleProjectBuild(
	projectCwd,
	stepNumber,
	totalSteps,
	progressDialog
) {
	try {
		// Read package.json to get build scripts
		const packageJsonPath = path.join(projectCwd, 'package.json');
		let buildScripts = [];

		if (fs.existsSync(packageJsonPath)) {
			const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
			if (packageJson.scripts) {
				// Get all build-related scripts
				const allBuildScripts = Object.keys(packageJson.scripts)
					.filter(
						(script) =>
							script.includes('build') ||
							script.includes('compile') ||
							script.includes('dist') ||
							script === 'start' ||
							script === 'dev'
					)
					.map((script) => ({
						name: script,
						command: packageJson.scripts[script],
					}));

				// Prioritize 'build' script first if it exists
				const buildScript = allBuildScripts.find(
					(script) => script.name === 'build'
				);
				const otherScripts = allBuildScripts.filter(
					(script) => script.name !== 'build'
				);

				if (buildScript) {
					buildScripts = [buildScript, ...otherScripts];
				} else {
					buildScripts = allBuildScripts;
				}
			}
		}

		// Close progress dialog temporarily for build script selection
		progressDialog.close();

		// Show build script selection dialog
		const selectedScript = await showBuildScriptSelectionDialog(
			projectCwd,
			buildScripts
		);

		if (selectedScript === 'cancelled' || selectedScript === 'skip') {
			return { success: true, command: 'Build step skipped by user' };
		}

		let buildCommand;
		if (selectedScript === 'custom') {
			// Show custom command input dialog
			buildCommand = await showCustomCommandDialog();
			if (!buildCommand) {
				return { success: false, error: 'No custom build command provided' };
			}
		} else {
			// Use selected npm script
			buildCommand = `npm run ${selectedScript}`;
		}

		// Recreate progress dialog for build execution
		const buildProgressDialog = createWorkflowProgressDialog(totalSteps);

		// Update to current step
		buildProgressDialog.update(
			'Rebuilding Project',
			stepNumber,
			`Executing: ${buildCommand}\n\nThis may take a few minutes...`
		);

		// Execute build command
		const buildResult = await executeBuildCommand(
			buildCommand,
			projectCwd,
			buildProgressDialog
		);

		// Close build progress dialog
		buildProgressDialog.close();

		return buildResult;
	} catch (error) {
		console.error('Error in build workflow:', error);
		return { success: false, error: error.message };
	}
}

// Function to show build script selection dialog
async function showBuildScriptSelectionDialog(projectCwd, buildScripts) {
	const terminalSize = getTerminalSize();
	const dialogSize = getResponsiveDialogSize(terminalSize, 'default');

	const menuItems = [];

	// Add available scripts
	buildScripts.forEach((script, index) => {
		menuItems.push((index + 1).toString());
		menuItems.push(`${script.name} - ${script.command}`);
	});

	// Add custom command option
	const customIndex = buildScripts.length + 1;
	menuItems.push(customIndex.toString());
	menuItems.push('Run custom build command');

	// Add skip option
	const skipIndex = buildScripts.length + 2;
	menuItems.push(skipIndex.toString());
	menuItems.push('Skip build step');

	let dialogMessage = `Project: ${projectCwd}\n\nSelect build script to execute:`;
	if (buildScripts.length === 0) {
		dialogMessage = `Project: ${projectCwd}\n\nNo build scripts found in package.json.\nYou can run a custom build command or skip the build step.`;
	}

	const dialogArgs = [
		'--title',
		'Build Script Selection',
		'--ok-label',
		'Continue',
		'--cancel-label',
		'Skip',
		'--menu',
		dialogMessage,
		Math.min(dialogSize.height, 20).toString(),
		Math.min(dialogSize.width, 80).toString(),
		menuItems.length / 2,
		...menuItems,
	];

	const dialogProcess = spawn('dialog', dialogArgs, {
		stdio: ['inherit', 'inherit', 'pipe'],
	});

	let dialogOutput = '';
	dialogProcess.stderr.on('data', (data) => {
		dialogOutput += data.toString();
	});

	return new Promise((resolve) => {
		dialogProcess.on('close', (code) => {
			if (code === 0 && dialogOutput.trim()) {
				const choice = parseInt(dialogOutput.trim());

				if (choice <= buildScripts.length) {
					// Selected a build script
					resolve(buildScripts[choice - 1].name);
				} else if (choice === customIndex) {
					// Selected custom command
					resolve('custom');
				} else {
					// Selected skip
					resolve('skip');
				}
			} else {
				// User pressed Skip button (cancel)
				resolve('skip');
			}
		});
	});
}

// Function to show custom command dialog
async function showCustomCommandDialog() {
	const terminalSize = getTerminalSize();
	const dialogSize = getResponsiveDialogSize(terminalSize, 'default');

	const dialogArgs = [
		'--title',
		'Custom Build Command',
		'--inputbox',
		'Enter custom build command:\n\nExamples:\n• npm run build\n• yarn build\n• make build\n• ./build.sh\n\nCommand will be executed in project working directory.',
		'12',
		Math.min(dialogSize.width, 70).toString(),
		'',
	];

	const dialogProcess = spawn('dialog', dialogArgs, {
		stdio: ['inherit', 'inherit', 'pipe'],
	});

	let dialogOutput = '';
	dialogProcess.stderr.on('data', (data) => {
		dialogOutput += data.toString();
	});

	return new Promise((resolve) => {
		dialogProcess.on('close', (code) => {
			if (code === 0 && dialogOutput.trim()) {
				resolve(dialogOutput.trim());
			} else {
				resolve(null);
			}
		});
	});
}

// Function to execute build command
async function executeBuildCommand(command, cwd, progressDialog) {
	try {
		logDebug(`Executing build command: ${command}`);
		logDebug(`Working directory: ${cwd}`);

		const output = execSync(command, {
			cwd: cwd,
			encoding: 'utf8',
			stdio: 'pipe',
			timeout: 300000, // 5 minute timeout
		});

		logDebug('Build command output:', output);
		return { success: true, command: command, output: output };
	} catch (error) {
		logError('Build command failed:', error);
		return { success: false, error: error.message, command: command };
	}
}

// Function to backup and delete build output directory
async function backupAndCleanBuildOutput(projectCwd) {
	try {
		// First, try to detect existing build output path
		const buildOutputPath = await detectBuildOutputPath(projectCwd, null);

		if (!buildOutputPath || !fs.existsSync(buildOutputPath)) {
			return {
				success: true,
				message: 'No existing build output found to backup',
				backupPath: null,
				deleted: false,
			};
		}

		// Create backup with timestamp
		const timestamp = Date.now();
		const outputDirName = path.basename(buildOutputPath);
		const parentDir = path.dirname(buildOutputPath);
		const backupPath = path.join(
			parentDir,
			`${outputDirName}_bak-${timestamp}`
		);

		logDebug(`Creating backup: ${buildOutputPath} → ${backupPath}`);

		// Copy directory to backup location
		await copyDirectory(buildOutputPath, backupPath);

		logDebug(`Deleting original build output: ${buildOutputPath}`);

		// Delete original directory
		await deleteDirectory(buildOutputPath);

		return {
			success: true,
			message: `Backed up and cleaned: ${outputDirName}`,
			backupPath: backupPath,
			originalPath: buildOutputPath,
			deleted: true,
		};
	} catch (error) {
		console.error('Error backing up build output:', error);
		return {
			success: false,
			error: error.message,
			backupPath: null,
			deleted: false,
		};
	}
}

// Function to copy directory recursively
async function copyDirectory(src, dest) {
	try {
		const stats = fs.statSync(src);
		if (stats.isDirectory()) {
			// Create destination directory
			if (!fs.existsSync(dest)) {
				fs.mkdirSync(dest, { recursive: true });
			}

			// Copy all files and subdirectories
			const items = fs.readdirSync(src);
			for (const item of items) {
				const srcPath = path.join(src, item);
				const destPath = path.join(dest, item);
				await copyDirectory(srcPath, destPath);
			}
		} else {
			// Copy file
			fs.copyFileSync(src, dest);
		}
	} catch (error) {
		throw new Error(`Failed to copy ${src} to ${dest}: ${error.message}`);
	}
}

// Function to delete directory recursively
async function deleteDirectory(dirPath) {
	try {
		if (fs.existsSync(dirPath)) {
			const items = fs.readdirSync(dirPath);
			for (const item of items) {
				const itemPath = path.join(dirPath, item);
				const stats = fs.statSync(itemPath);

				if (stats.isDirectory()) {
					await deleteDirectory(itemPath);
				} else {
					fs.unlinkSync(itemPath);
				}
			}
			fs.rmdirSync(dirPath);
		}
	} catch (error) {
		throw new Error(`Failed to delete directory ${dirPath}: ${error.message}`);
	}
}

// Function to detect build output path
async function detectBuildOutputPath(projectCwd, buildOutput) {
	try {
		// Common build output directories
		const commonOutputDirs = [
			'dist',
			'build',
			'.next',
			'out',
			'lib',
			'target',
			'public',
			'bin',
		];

		// Check if any common output directories exist and were recently modified
		for (const dir of commonOutputDirs) {
			const dirPath = path.join(projectCwd, dir);
			if (fs.existsSync(dirPath)) {
				const stats = fs.statSync(dirPath);
				// Check if directory was modified in the last 30 seconds (during build)
				const modifiedRecently = Date.now() - stats.mtime.getTime() < 30000;
				if (modifiedRecently) {
					return dirPath;
				}
			}
		}

		// Try to extract output path from build output text
		if (buildOutput) {
			// Look for patterns like "built to dist/" or "output: build/"
			const outputPatterns = [
				/built?\s+(?:to|in|at)\s+([^\s]+)/i,
				/output\s*:?\s*([^\s]+)/i,
				/generated\s+(?:to|in|at)\s+([^\s]+)/i,
				/writing\s+(?:to|in|at)\s+([^\s]+)/i,
			];

			for (const pattern of outputPatterns) {
				const match = buildOutput.match(pattern);
				if (match && match[1]) {
					const outputPath = path.resolve(projectCwd, match[1]);
					if (fs.existsSync(outputPath)) {
						return outputPath;
					}
				}
			}
		}

		// Default fallback - check for any directory that exists
		for (const dir of commonOutputDirs) {
			const dirPath = path.join(projectCwd, dir);
			if (fs.existsSync(dirPath)) {
				return dirPath;
			}
		}

		return null;
	} catch (error) {
		console.error('Error detecting build output path:', error);
		return null;
	}
}

// Function to restart PM2 process with new port (preserving process ID)
async function restartPM2Process(processId, newPort = null) {
	try {
		// Get the process info before restart
		logDebug(`Getting PM2 process info for ID ${processId}...`);
		const listOutput = execSync(`pm2 jlist`, {
			encoding: 'utf8',
			stdio: 'pipe',
		});
		const processes = JSON.parse(listOutput);
		const targetProcess = processes.find((proc) => proc.pm_id == processId);

		if (!targetProcess) {
			throw new Error(`PM2 process with ID ${processId} not found`);
		}

		const processName = targetProcess.name;
		logDebug(`Found process: ${processName} (ID: ${processId})`);

		if (newPort) {
			logDebug(`Restarting PM2 process with PORT=${newPort}...`);

			// Strategy 1: Try ecosystem-based restart (preserves ID)
			try {
				logDebug(`Strategy 1: Ecosystem restart - pm2 restart ${processName}`);
				const restartOutput = execSync(`pm2 restart ${processName}`, {
					encoding: 'utf8',
					stdio: 'pipe',
				});
				logDebug('PM2 ecosystem restart output:', restartOutput);
			} catch (restartError) {
				logDebug('Ecosystem restart failed, trying direct restart...');
				logDebug('Restart error:', restartError.message);

				// Strategy 2: Direct restart by ID
				logDebug(`Strategy 2: Direct restart - pm2 restart ${processId}`);
				const fallbackOutput = execSync(`pm2 restart ${processId}`, {
					encoding: 'utf8',
					stdio: 'pipe',
				});
				logDebug('PM2 direct restart output:', fallbackOutput);
			}
		} else {
			// Regular restart without port change
			logDebug(`Executing: pm2 restart ${processId}`);
			const restartOutput = execSync(`pm2 restart ${processId}`, {
				encoding: 'utf8',
				stdio: 'pipe',
			});
			logDebug('PM2 restart output:', restartOutput);
		}

		logDebug('Executing: pm2 save --force');
		const saveOutput = execSync('pm2 save --force', {
			encoding: 'utf8',
			stdio: 'pipe',
		});
		logDebug('PM2 save output:', saveOutput);

		// Validate the restart worked
		await new Promise((resolve) => setTimeout(resolve, 2000));
		const validationResult = await validatePM2Restart(processId, newPort);

		return {
			success: true,
			validation: validationResult,
		};
	} catch (error) {
		logDebug('Error restarting PM2 process:', error);
		return { success: false, error: error.message };
	}
}

// Function to validate PM2 restart by checking actual port usage through process inspection
async function validatePM2Restart(processId, expectedPort) {
	try {
		const listOutput = execSync(`pm2 jlist`, {
			encoding: 'utf8',
			stdio: 'pipe',
		});
		const processes = JSON.parse(listOutput);
		const targetProcess = processes.find((proc) => proc.pm_id == processId);

		if (!targetProcess) {
			return {
				success: false,
				error: `PM2 process ${processId} not found after restart`,
			};
		}

		const status = targetProcess.pm2_env?.status;
		const pm2Cwd = targetProcess.pm2_env?.cwd;
		const pm2Script =
			targetProcess.pm2_env?.pm_exec_path || targetProcess.pm2_env?.script;
		const nodePid = targetProcess.pid;

		logDebug(
			`PM2 Validation - Status: ${status}, PID: ${nodePid}, CWD: ${pm2Cwd}, Script: ${pm2Script}`
		);

		const isOnline = status === 'online';

		// Real port validation: Check what port the actual Node.js process is using
		let actualPort = null;
		let portMatches = false;
		let portValidationMessage = 'Could not determine actual port';

		if (isOnline && nodePid && expectedPort) {
			logDebug(`Checking actual port usage for Node.js PID ${nodePid}...`);

			// Method 1: Check port usage by PID using netstat
			try {
				const netstatOutput = execSync(
					`netstat -tulpn 2>/dev/null | grep ":${expectedPort} " | grep "${nodePid}/"`,
					{
						encoding: 'utf8',
						stdio: 'pipe',
					}
				).trim();

				if (netstatOutput) {
					logDebug(
						`Found port ${expectedPort} usage by PID ${nodePid}:`,
						netstatOutput
					);
					actualPort = expectedPort;
					portMatches = true;
					portValidationMessage = `Process is actually listening on port ${expectedPort}`;
				} else {
					logDebug(`PID ${nodePid} is not listening on port ${expectedPort}`);
				}
			} catch (netstatError) {
				logDebug(`Netstat check failed: ${netstatError.message}`);
			}

			// Method 2: If netstat didn't find it, try lsof (if available)
			if (!actualPort) {
				try {
					const lsofOutput = execSync(
						`lsof -p ${nodePid} -i :${expectedPort} 2>/dev/null`,
						{
							encoding: 'utf8',
							stdio: 'pipe',
						}
					).trim();

					if (lsofOutput) {
						logDebug(
							`lsof found port ${expectedPort} usage by PID ${nodePid}:`,
							lsofOutput
						);
						actualPort = expectedPort;
						portMatches = true;
						portValidationMessage = `Process is actually listening on port ${expectedPort}`;
					} else {
						logDebug(
							`lsof: PID ${nodePid} is not listening on port ${expectedPort}`
						);
					}
				} catch (lsofError) {
					logDebug(`lsof check failed: ${lsofError.message}`);
				}
			}

			// Method 3: Check what ports this PID is actually using
			if (!actualPort) {
				try {
					const allPortsOutput = execSync(
						`netstat -tulpn 2>/dev/null | grep "${nodePid}/" | grep LISTEN`,
						{
							encoding: 'utf8',
							stdio: 'pipe',
						}
					).trim();

					if (allPortsOutput) {
						logDebug(`All ports used by PID ${nodePid}:`, allPortsOutput);
						const portMatches = allPortsOutput.match(
							/:(\d+)\s+.*LISTEN.*${nodePid}\//g
						);
						if (portMatches) {
							const usedPorts = portMatches.map(
								(match) => match.match(/:(\d+)/)[1]
							);
							logDebug(`PID ${nodePid} is listening on ports:`, usedPorts);
							if (usedPorts.includes(expectedPort.toString())) {
								actualPort = expectedPort;
								portMatches = true;
								portValidationMessage = `Process is actually listening on port ${expectedPort}`;
							} else {
								actualPort = usedPorts[0]; // Take first port found
								portValidationMessage = `Process is listening on port ${actualPort}, expected ${expectedPort}`;
							}
						}
					} else {
						logDebug(`No listening ports found for PID ${nodePid}`);
						portValidationMessage = `Process PID ${nodePid} has no listening ports`;
					}
				} catch (allPortsError) {
					logDebug(`All ports check failed: ${allPortsError.message}`);
					portValidationMessage = `Could not check ports for PID ${nodePid}`;
				}
			}
		} else if (!expectedPort) {
			portValidationMessage = 'No expected port specified';
			portMatches = true; // No validation needed
		} else if (!isOnline) {
			portValidationMessage = 'Process not online, cannot check ports';
		}

		logDebug(`Real port validation result: ${portValidationMessage}`);

		return {
			success: isOnline && (portMatches || !expectedPort),
			status: status,
			currentPort: actualPort,
			expectedPort: expectedPort,
			portMatches: portMatches,
			isOnline: isOnline,
			portValidationMessage: portValidationMessage,
			nodePid: nodePid,
		};
	} catch (error) {
		return {
			success: false,
			error: `Validation failed: ${error.message}`,
		};
	}
}

// Function to check PM2 status
async function checkPM2Status(processId) {
	try {
		logDebug(`Checking PM2 status for process ${processId}`);
		const output = execSync(`pm2 jlist`, {
			encoding: 'utf8',
			stdio: 'pipe',
		});

		const processes = JSON.parse(output);
		const targetProcess = processes.find((proc) => proc.pm_id == processId);

		if (targetProcess) {
			return {
				id: targetProcess.pm_id,
				name: targetProcess.name,
				status: targetProcess.pm2_env.status,
				restarts: targetProcess.pm2_env.restart_time,
				uptime: targetProcess.pm2_env.uptime,
			};
		}

		return null;
	} catch (error) {
		console.error('Error checking PM2 status:', error);
		return null;
	}
}

// Function to show enhanced workflow summary dialog with detailed step status
async function showWorkflowSummaryDialog(
	oldPort,
	newPort,
	workflowSteps,
	errors,
	finalStatus,
	pm2ProcessInfo,
	workflowData,
	executionTime
) {
	const terminalSize = getTerminalSize();
	const dialogSize = getResponsiveDialogSize(terminalSize, 'details');

	// Generate detailed workflow report
	const reportResult = await generateWorkflowReport(
		oldPort,
		newPort,
		workflowSteps,
		errors,
		finalStatus,
		pm2ProcessInfo,
		workflowData,
		executionTime
	);

	let summaryText = `Port Change Workflow Summary\n`;
	summaryText += `Port changed from ${oldPort} to ${newPort}\n`;
	summaryText += `⏱️  Total execution time: ${executionTime} seconds\n`;

	// Add report workflow field
	if (reportResult.success) {
		summaryText += `📄 Report Workflow: ${reportResult.reportPath}\n`;
	} else {
		summaryText += `📄 Report Workflow: Failed to generate report\n`;
	}

	summaryText += `\n`;

	// Analyze step results for summary
	const totalSteps = pm2ProcessInfo ? 9 : 6;
	const successfulSteps = workflowSteps.filter((step) =>
		step.includes('✅')
	).length;
	const failedSteps = errors.length;
	const skippedSteps = workflowSteps.filter((step) =>
		step.includes('ℹ️')
	).length;

	summaryText += `📊 Workflow Overview:\n`;
	summaryText += `• Total steps: ${totalSteps}\n`;
	summaryText += `• Successful: ${successfulSteps} ✅\n`;
	summaryText += `• Failed: ${failedSteps} ❌\n`;
	summaryText += `• Skipped: ${skippedSteps} ℹ️\n\n`;

	// Detailed step breakdown
	summaryText += `🔍 Detailed Step Results:\n`;

	// Step 1: PM2 Stop
	if (pm2ProcessInfo) {
		const stopSuccess = workflowSteps.some((step) =>
			step.includes('Stopped PM2 process')
		);
		summaryText += `1. Stop PM2 Process: ${
			stopSuccess ? '✅ SUCCESS' : '❌ FAILED'
		}\n`;
		if (stopSuccess) {
			summaryText += `   └─ Stopped PM2 ID ${pm2ProcessInfo.id} - "${pm2ProcessInfo.name}"\n`;
		}
	}

	// Step 2: Node.js PID Kill (PM2-specific, via checkAndKillNodeProcess)
	if (pm2ProcessInfo) {
		const pm2KillSuccess = workflowSteps.some((step) =>
			step.includes('Process cleanup')
		);
		summaryText += `2. Node.js PID Cleanup (PM2): ${
			pm2KillSuccess ? '✅ SUCCESS' : '❌ FAILED'
		}\n`;
		const pm2KillStep = workflowSteps.find((step) =>
			step.includes('Process cleanup')
		);
		if (pm2KillStep) {
			summaryText += `   └─ ${pm2KillStep.replace(
				'✅ Process cleanup: ',
				''
			)}\n`;
		}
	}

	// Step 2/3: Node.js PID Kill (Independent, always runs)
	const independentKillSuccess = workflowSteps.some((step) =>
		step.includes('Killed Node.js process PID')
	);
	const noProcessFound = workflowSteps.some((step) =>
		step.includes('No Node.js processes found to kill')
	);
	const killStepNumber = pm2ProcessInfo ? 3 : 2;

	if (independentKillSuccess || noProcessFound) {
		summaryText += `${killStepNumber}. Node.js Process Check: ${
			independentKillSuccess ? '✅ SUCCESS' : 'ℹ️ NONE FOUND'
		}\n`;
		const killSteps = workflowSteps.filter((step) =>
			step.includes('Killed Node.js process PID')
		);
		if (killSteps.length > 0) {
			killSteps.forEach((step) => {
				const pid = step.match(/PID: (\d+)/)?.[1] || 'unknown';
				summaryText += `   └─ Killed process PID ${pid}\n`;
			});
		} else if (noProcessFound) {
			summaryText += `   └─ No Node.js processes detected on port\n`;
		}
	}

	// Step 3/4: Configuration Files
	const configSuccess = workflowSteps.some((step) =>
		step.includes('Modified configuration files')
	);
	const configStepNumber = pm2ProcessInfo ? 4 : 3;
	summaryText += `${configStepNumber}. Configuration Files: ${
		configSuccess ? '✅ SUCCESS' : '❌ FAILED'
	}\n`;
	if (workflowData.modifiedFiles && workflowData.modifiedFiles.length > 0) {
		workflowData.modifiedFiles.forEach((file, index) => {
			const letter = String.fromCharCode(97 + index);
			summaryText += `   ${letter}. ${path.basename(file)}\n`;
		});
	}

	// Step 4/5: Nginx Configuration Updates
	const nginxStepNumber = pm2ProcessInfo ? 5 : 4;
	if (workflowData.nginxResult) {
		const nginxResult = workflowData.nginxResult;
		if (nginxResult.filesFound > 0) {
			if (nginxResult.success) {
				summaryText += `${nginxStepNumber}. Nginx Configuration: ✅ SUCCESS\n`;
				summaryText += `   └─ Updated ${nginxResult.filesModified} configuration files\n`;
				summaryText += `   └─ Nginx test passed and service restarted\n`;

				// Show detailed edit information
				if (nginxResult.editDetails && nginxResult.editDetails.length > 0) {
					nginxResult.editDetails.forEach((detail, index) => {
						const letter = String.fromCharCode(97 + index);
						summaryText += `   ${letter}. ${detail.fileName} (${detail.totalEdits} edits)\n`;
						if (detail.editedLines && detail.editedLines.length > 0) {
							const firstEdit = detail.editedLines[0];
							summaryText += `      └─ Line ${firstEdit.lineNumber}: Updated port reference\n`;
						}
					});
				}
			} else {
				if (nginxResult.tested === false) {
					summaryText += `${nginxStepNumber}. Nginx Configuration: ⚠️ TEST FAILED\n`;
					summaryText += `   └─ Configuration test failed, changes reverted\n`;
					summaryText += `   └─ Manual nginx configuration required\n`;
				} else {
					summaryText += `${nginxStepNumber}. Nginx Configuration: ❌ FAILED\n`;
					summaryText += `   └─ ${nginxResult.message}\n`;
				}
			}
		} else {
			summaryText += `${nginxStepNumber}. Nginx Configuration: ℹ️ NOT NEEDED\n`;
			summaryText += `   └─ No nginx configurations found for port ${oldPort}\n`;
		}
	}

	// Step 5/6: Build Backup
	const backupStepNum = pm2ProcessInfo ? 6 : 5;
	if (workflowData.buildCleanupResult) {
		const backupSuccess = workflowData.buildCleanupResult.success;
		summaryText += `${backupStepNum}. Build Backup: ${
			backupSuccess ? '✅ SUCCESS' : '❌ FAILED'
		}\n`;
		if (backupSuccess && workflowData.buildCleanupResult.deleted) {
			const backupName = path.basename(
				workflowData.buildBackupPath || 'backup'
			);
			summaryText += `   └─ Created: ${backupName}\n`;
		} else if (backupSuccess) {
			summaryText += `   └─ ${workflowData.buildCleanupResult.message}\n`;
		}
	}

	// Step 6/7: Project Build
	const buildStepNum = pm2ProcessInfo ? 7 : 6;
	if (workflowData.buildCommand) {
		const buildSuccess = workflowSteps.some((step) =>
			step.includes('Built project')
		);
		const buildSkipped =
			workflowData.buildCommand === 'Build step skipped by user';
		if (buildSkipped) {
			summaryText += `${buildStepNum}. Project Build: ℹ️ SKIPPED\n`;
			summaryText += `   └─ User chose to skip build step\n`;
		} else {
			summaryText += `${buildStepNum}. Project Build: ${
				buildSuccess ? '✅ SUCCESS' : '❌ FAILED'
			}\n`;
			summaryText += `   └─ Command: ${workflowData.buildCommand}\n`;
			if (workflowData.buildOutputPath) {
				summaryText += `   └─ Output: ${path.basename(
					workflowData.buildOutputPath
				)}\n`;
			}
		}
	}

	// Step 8: PM2 Restart
	if (pm2ProcessInfo) {
		const restartSuccess = workflowSteps.some((step) =>
			step.includes('Restarted PM2 process')
		);
		summaryText += `8. PM2 Restart: ${
			restartSuccess ? '✅ SUCCESS' : '❌ FAILED'
		}\n`;
		if (restartSuccess) {
			summaryText += `   └─ Restarted with PORT=${newPort}\n`;
		}
	}

	// Step 9: Status Validation
	if (pm2ProcessInfo && finalStatus) {
		const isOnline = finalStatus.status === 'online';
		const hasExpectedPort = finalStatus.portMatches;
		summaryText += `9. Status Validation: ${
			isOnline && (hasExpectedPort || !finalStatus.expectedPort)
				? '✅ SUCCESS'
				: '❌ FAILED'
		}\n`;
		summaryText += `   └─ Current status: ${finalStatus.status.toUpperCase()}\n`;
		if (finalStatus.currentPort) {
			summaryText += `   └─ Actually listening on port: ${finalStatus.currentPort}\n`;
		} else if (finalStatus.expectedPort) {
			summaryText += `   └─ No listening ports detected (expected port ${finalStatus.expectedPort})\n`;
		}
	}

	summaryText += '\n';

	// Show errors if any
	if (errors.length > 0) {
		summaryText += `⚠️  Issues Encountered:\n`;
		errors.forEach((error, index) => {
			summaryText += `${index + 1}. ${error}\n`;
		});
		summaryText += '\n';
	}

	// Final verdict
	const isFullSuccess =
		errors.length === 0 &&
		(!finalStatus || finalStatus.status === 'online') &&
		configSuccess;

	const isPartialSuccess = configSuccess && errors.length <= 1;

	if (isFullSuccess) {
		summaryText += `🎉 Port change completed successfully!\n`;
		summaryText += `✅ All systems operational on port ${newPort}`;
	} else if (isPartialSuccess) {
		summaryText += `⚠️  Port change partially successful\n`;
		summaryText += `✅ Configuration updated to port ${newPort}\n`;
		summaryText += `⚠️  Please check PM2 status manually: pm2 status`;
	} else {
		summaryText += `❌ Port change encountered significant issues\n`;
		summaryText += `⚠️  Manual intervention may be required\n`;
		summaryText += `💡 Check: pm2 logs ${pm2ProcessInfo?.id || '0'}`;
	}

	const dialogTitle = isFullSuccess
		? 'Port Change Summary'
		: isPartialSuccess
		? 'Port Change Summary (Partial Success)'
		: 'Port Change Summary (Issues Detected)';

	const dialogArgs = [
		'--title',
		dialogTitle,
		'--msgbox',
		summaryText,
		dialogSize.height.toString(),
		dialogSize.width.toString(),
	];

	const dialogProcess = spawn('dialog', dialogArgs, {
		stdio: 'inherit',
	});

	return new Promise((resolve) => {
		dialogProcess.on('close', () => {
			resolve();
		});
	});
}

// Function to check if a port is in use
async function checkPortInUse(port) {
	try {
		// Use netstat to check if port is in use
		const netstatOutput = execSync(
			`netstat -tulpn 2>/dev/null | grep ":${port} "`,
			{
				encoding: 'utf8',
				stdio: 'pipe',
			}
		);

		if (netstatOutput.trim()) {
			const lines = netstatOutput.trim().split('\n');
			const firstLine = lines[0];
			const parts = firstLine.split(/\s+/);

			// Extract process info if available
			let processInfo = { pid: null, name: null };
			const lastPart = parts[parts.length - 1];
			if (lastPart && lastPart.includes('/')) {
				const [pid, name] = lastPart.split('/');
				processInfo = { pid, name };
			}

			return processInfo;
		}

		return null;
	} catch (error) {
		// If netstat fails, try lsof as fallback
		try {
			const lsofOutput = execSync(`lsof -i :${port} -t`, {
				encoding: 'utf8',
				stdio: 'pipe',
			});

			if (lsofOutput.trim()) {
				const pid = lsofOutput.trim().split('\n')[0];
				return { pid, name: 'Unknown' };
			}

			return null;
		} catch (lsofError) {
			// Both netstat and lsof failed, assume port is free
			return null;
		}
	}
}

// Function to release all ecosystem config file handles
function releaseEcosystemConfigHandles() {
	// Clear all ecosystem config files from require cache
	Object.keys(require.cache).forEach((key) => {
		if (
			key.includes('ecosystem.config.js') ||
			key.includes('ecosystem.config') ||
			key.endsWith('.config.js')
		) {
			delete require.cache[key];
		}
	});

	// Force garbage collection if available
	if (global.gc) {
		global.gc();
	}
}

// Function to change port in all source files
async function changePortInSources(portInfo, newPort) {
	const modifiedFiles = [];
	const backupFiles = [];
	const errors = [];

	try {
		// Release all file handles before attempting modifications
		releaseEcosystemConfigHandles();

		// Small delay to ensure file handles are completely released
		await new Promise((resolve) => setTimeout(resolve, 200));
		for (const source of portInfo.sources) {
			if (source.type === 'ecosystem') {
				// Modify ecosystem.config.js
				const result = await modifyEcosystemConfigPort(
					source.configPath,
					source.name,
					portInfo.port,
					newPort
				);
				if (result.success) {
					modifiedFiles.push(source.configPath);
					if (result.backupPath) {
						backupFiles.push({
							type: 'Ecosystem Configuration',
							original: source.configPath,
							backup: result.backupPath,
						});
					}
				} else {
					errors.push(`Ecosystem config ${source.configPath}: ${result.error}`);
				}
			} else if (source.type === 'env') {
				// Modify .env file
				const result = await modifyEnvFilePort(
					source.envFile,
					portInfo.port,
					newPort
				);
				if (result.success) {
					modifiedFiles.push(source.envFile);
					if (result.backupPath) {
						backupFiles.push({
							type: 'Environment Configuration',
							original: source.envFile,
							backup: result.backupPath,
						});
					}
				} else {
					errors.push(`Env file ${source.envFile}: ${result.error}`);
				}
			}
			// Handle merged sources
			else if (source.allSources) {
				for (const subSource of source.allSources) {
					if (subSource.type === 'ecosystem') {
						const result = await modifyEcosystemConfigPort(
							subSource.configPath,
							subSource.name,
							portInfo.port,
							newPort
						);
						if (result.success) {
							modifiedFiles.push(subSource.configPath);
							if (result.backupPath) {
								backupFiles.push({
									type: 'Ecosystem Configuration',
									original: subSource.configPath,
									backup: result.backupPath,
								});
							}
						} else {
							errors.push(
								`Ecosystem config ${subSource.configPath}: ${result.error}`
							);
						}
					} else if (subSource.type === 'env') {
						const result = await modifyEnvFilePort(
							subSource.envFile,
							portInfo.port,
							newPort
						);
						if (result.success) {
							modifiedFiles.push(subSource.envFile);
							if (result.backupPath) {
								backupFiles.push({
									type: 'Environment Configuration',
									original: subSource.envFile,
									backup: result.backupPath,
								});
							}
						} else {
							errors.push(`Env file ${subSource.envFile}: ${result.error}`);
						}
					}
				}
			}
		}

		if (errors.length > 0) {
			return {
				success: false,
				error: errors.join('\n'),
				modifiedFiles,
				backupFiles,
			};
		}

		return {
			success: true,
			modifiedFiles: [...new Set(modifiedFiles)], // Remove duplicates
			backupFiles: backupFiles, // Include backup files information
		};
	} catch (error) {
		return {
			success: false,
			error: error.message,
			modifiedFiles,
			backupFiles,
		};
	}
}

// Function to modify ecosystem.config.js port
async function modifyEcosystemConfigPort(
	configPath,
	appName,
	oldPort,
	newPort
) {
	try {
		logDebug(`Attempting to modify ecosystem config: ${configPath}`);

		// Clear require cache thoroughly to release file handles
		const resolvedPath = path.resolve(configPath);
		delete require.cache[resolvedPath];

		// Also clear any variations of the path
		Object.keys(require.cache).forEach((key) => {
			if (key.includes('ecosystem.config.js') || key === configPath) {
				delete require.cache[key];
				console.log(`Cleared from cache: ${key}`);
			}
		});

		// Force garbage collection if available
		if (global.gc) {
			global.gc();
			console.log('Forced garbage collection');
		}

		// Small delay to ensure file handles are released
		await new Promise((resolve) => setTimeout(resolve, 100));

		// Check file permissions
		try {
			fs.accessSync(configPath, fs.constants.R_OK | fs.constants.W_OK);
			console.log('File permissions check: OK');
		} catch (permError) {
			console.log(`File permissions check failed: ${permError.message}`);
		}

		// Read full file content
		const fileContent = fs.readFileSync(configPath, 'utf8');
		console.log(
			`Successfully read file content (${fileContent.length} characters)`
		);

		// Create backup
		const timestamp = Date.now();
		const backupPath = `${configPath}.bak-${timestamp}`;
		fs.writeFileSync(backupPath, fileContent, 'utf8');

		// Find and replace port for specific app
		let modifiedContent = fileContent;
		const lines = fileContent.split('\n');
		let foundApp = false;
		let inAppBlock = false;
		let inEnvBlock = false;
		let braceCount = 0;
		let envBraceCount = 0;
		let portModified = false;

		console.log(`Looking for app name: "${appName}" and port: ${oldPort}`);

		for (let i = 0; i < lines.length; i++) {
			const line = lines[i];

			// Check if we're entering an app block
			if (
				(line.includes(`"name": "${appName}"`) ||
					line.includes(`name: "${appName}"`)) &&
				!inAppBlock
			) {
				console.log(`Found app "${appName}" at line ${i + 1}: ${line.trim()}`);
				inAppBlock = true;
				foundApp = true;
				braceCount = 0; // Reset brace count when entering app block
			}

			// If we're in the app block, track braces and look for env section
			if (inAppBlock) {
				// Update brace count
				const openBraces = (line.match(/{/g) || []).length;
				const closeBraces = (line.match(/}/g) || []).length;
				braceCount += openBraces - closeBraces;

				// Look for env section within the app
				if (line.includes('"env"') && line.includes('{')) {
					console.log(`Found env block at line ${i + 1}: ${line.trim()}`);
					inEnvBlock = true;
					envBraceCount = 0;
				}

				// If we're in env block, look for PORT
				if (inEnvBlock) {
					envBraceCount += openBraces - closeBraces;

					// Look for PORT definition
					if (line.includes('PORT') && line.includes(oldPort.toString())) {
						console.log(`Found PORT line at ${i + 1}: ${line.trim()}`);
						// Replace the port value while preserving the format
						const newLine = line.replace(
							new RegExp(`(["']?)${oldPort}\\1`, 'g'),
							`$1${newPort}$1`
						);
						lines[i] = newLine;
						portModified = true;
						console.log(`Modified to: ${newLine.trim()}`);
					}

					// Check if we've exited the env block
					if (envBraceCount < 0) {
						inEnvBlock = false;
						console.log(`Exited env block at line ${i + 1}`);
					}
				}

				// Check if we've exited the app block
				if (braceCount < 0) {
					inAppBlock = false;
					console.log(`Exited app block at line ${i + 1}`);
					if (foundApp) break; // Stop after processing the target app
				}
			}
		}

		if (!foundApp) {
			console.log(`WARNING: App "${appName}" not found in config file`);
		}

		if (!portModified) {
			console.log(
				`WARNING: PORT ${oldPort} not found or not modified for app "${appName}"`
			);
			// Return error if we couldn't find/modify the port
			return {
				success: false,
				error: `Could not find PORT ${oldPort} for app "${appName}" in ${configPath}`,
			};
		}

		modifiedContent = lines.join('\n');

		// Validate the modification worked
		if (
			modifiedContent.includes(`"PORT": ${newPort}`) ||
			modifiedContent.includes(`"PORT":${newPort}`)
		) {
			console.log(
				`✅ Validation: Found new port ${newPort} in modified content`
			);
		} else {
			console.log(
				`❌ Validation: New port ${newPort} NOT found in modified content`
			);
			console.log(
				'Modified content preview:',
				modifiedContent.substring(0, 500)
			);
		}

		// Write modified content with retry logic
		let writeSuccess = false;
		let lastError = null;

		for (let attempt = 1; attempt <= 3; attempt++) {
			try {
				console.log(`Write attempt ${attempt} to ${configPath}...`);
				fs.writeFileSync(configPath, modifiedContent, 'utf8');
				console.log(`Write attempt ${attempt} successful!`);
				writeSuccess = true;
				break;
			} catch (error) {
				lastError = error;
				console.log(`Write attempt ${attempt} failed: ${error.message}`);
				console.log(`Error code: ${error.code}, Error errno: ${error.errno}`);

				if (attempt < 3) {
					console.log(`Waiting ${200 * attempt}ms before retry...`);
					// Wait before retry
					await new Promise((resolve) => setTimeout(resolve, 200 * attempt));

					// Try to clear cache again
					Object.keys(require.cache).forEach((key) => {
						if (key.includes('ecosystem.config.js') || key === configPath) {
							delete require.cache[key];
						}
					});
				}
			}
		}

		if (!writeSuccess) {
			// Try alternative approach using temporary file
			try {
				const tempPath = `${configPath}.tmp.${Date.now()}`;
				fs.writeFileSync(tempPath, modifiedContent, 'utf8');

				// Verify temp file was written correctly
				const tempContent = fs.readFileSync(tempPath, 'utf8');
				if (tempContent === modifiedContent) {
					// Move temp file to replace original
					fs.renameSync(tempPath, configPath);
					console.log('Successfully wrote using temporary file method');
					return { success: true, backupPath };
				} else {
					// Clean up temp file
					fs.unlinkSync(tempPath);
					throw new Error('Temporary file verification failed');
				}
			} catch (tempError) {
				console.log(`Temporary file method also failed: ${tempError.message}`);
				throw lastError;
			}
		}

		return { success: true, backupPath };
	} catch (error) {
		console.log(`Final error in modifyEcosystemConfigPort: ${error.message}`);

		// Provide more helpful error message if it's a file locking issue
		let errorMessage = error.message;
		if (
			error.code === 'EBUSY' ||
			error.code === 'EPERM' ||
			error.message.includes('in use')
		) {
			errorMessage = `Unable to modify ${configPath} - file may be in use by another process. Try stopping PM2 processes or restarting the script.`;
		}

		return { success: false, error: errorMessage };
	}
}

// Function to modify .env file port
async function modifyEnvFilePort(envFilePath, oldPort, newPort) {
	try {
		// Read full file content
		const fileContent = fs.readFileSync(envFilePath, 'utf8');

		// Create backup
		const timestamp = Date.now();
		const backupPath = `${envFilePath}.bak-${timestamp}`;
		fs.writeFileSync(backupPath, fileContent, 'utf8');

		// Replace PORT value while preserving format
		const modifiedContent = fileContent.replace(
			new RegExp(`^(PORT\\s*=\\s*)(['"]?)${oldPort}\\2(.*)$`, 'gm'),
			`$1$2${newPort}$2$3`
		);

		// Write modified content
		fs.writeFileSync(envFilePath, modifiedContent, 'utf8');

		return { success: true, backupPath };
	} catch (error) {
		return { success: false, error: error.message };
	}
}

// Helper functions for dialogs
async function showErrorDialog(title, message) {
	const dialogArgs = ['--title', title, '--msgbox', message, '10', '60'];
	const dialogProcess = spawn('dialog', dialogArgs, { stdio: 'inherit' });
	return new Promise((resolve) => {
		dialogProcess.on('close', () => resolve());
	});
}

async function showSuccessDialog(title, message) {
	const dialogArgs = ['--title', title, '--msgbox', message, '15', '70'];
	const dialogProcess = spawn('dialog', dialogArgs, { stdio: 'inherit' });
	return new Promise((resolve) => {
		dialogProcess.on('close', () => resolve());
	});
}

async function showInfoDialog(title, message) {
	const dialogArgs = ['--title', title, '--msgbox', message, '8', '50'];
	const dialogProcess = spawn('dialog', dialogArgs, { stdio: 'inherit' });
	return new Promise((resolve) => {
		dialogProcess.on('close', () => resolve());
	});
}

async function showConfirmDialog(title, message) {
	// Get current terminal size
	const terminalSize = getTerminalSize();
	const terminalWidth = terminalSize.width;
	const terminalHeight = terminalSize.height;

	// Calculate dynamic height based on message content
	const lines = message.split('\n');
	const messageHeight = lines.length;

	// Add padding for title, buttons, and borders
	const titleHeight = 1;
	const buttonHeight = 3;
	const borderHeight = 4;
	const totalHeight = messageHeight + titleHeight + buttonHeight + borderHeight;

	// Calculate width based on longest line
	const maxLineLength = Math.max(...lines.map((line) => line.length));
	const idealWidth = maxLineLength + 10; // Add padding
	const idealHeight = totalHeight;

	// Check if terminal supports the ideal size
	const minTerminalMargin = 4; // Minimum margin around dialog
	const maxSupportedWidth = terminalWidth - minTerminalMargin;
	const maxSupportedHeight = terminalHeight - minTerminalMargin;

	let finalWidth, finalHeight;
	let canFitContent = false;

	// Check if we can fit content without scrolling
	if (idealWidth <= maxSupportedWidth && idealHeight <= maxSupportedHeight) {
		// Terminal can support fit-content dialog
		finalWidth = Math.max(50, idealWidth);
		finalHeight = Math.max(8, idealHeight);
		canFitContent = true;
		logDebug(
			`Confirmation dialog: Fit-content mode - ${finalWidth}x${finalHeight} (terminal: ${terminalWidth}x${terminalHeight})`
		);
	} else {
		// Terminal is too small, use constrained sizing
		finalWidth = Math.max(50, Math.min(idealWidth, maxSupportedWidth, 100));
		finalHeight = Math.max(8, Math.min(idealHeight, maxSupportedHeight, 25));
		canFitContent = false;
		logDebug(
			`Confirmation dialog: Constrained mode - ${finalWidth}x${finalHeight} (ideal: ${idealWidth}x${idealHeight}, terminal: ${terminalWidth}x${terminalHeight})`
		);
	}

	// Log sizing decision
	if (!canFitContent) {
		logDebug(
			`Confirmation dialog will have scrolling due to terminal size constraints`
		);
	}

	const dialogArgs = [
		'--title',
		title,
		'--yesno',
		message,
		finalHeight.toString(),
		finalWidth.toString(),
	];

	const dialogProcess = spawn('dialog', dialogArgs, { stdio: 'inherit' });
	return new Promise((resolve) => {
		dialogProcess.on('close', (code) => {
			resolve(code === 0); // 0 = Yes, 1 = No
		});
	});
}

// Function to show main port management dialog
async function showMainDialog() {
	const menuItems = [];

	portData.summary.forEach((portInfo, index) => {
		menuItems.push((index + 1).toString());

		const names = Array.from(portInfo.names).join(', ') || 'Unknown';
		const namespaces = Array.from(portInfo.namespaces).join('/') || 'unknown';
		const conflictIndicator = portInfo.conflicts ? '⚠️ ' : '';
		const sourceCount = portInfo.sources.length;

		const displayText = `${conflictIndicator}Port ${portInfo.port.padStart(
			5
		)} - ${names} (NS: ${namespaces}, sources: ${sourceCount})`;
		menuItems.push(displayText.substring(0, 80));
	});

	// Add control items
	const controlStart = portData.summary.length + 1;
	menuItems.push(controlStart.toString());
	menuItems.push('🔄 Refresh Scan');
	menuItems.push((controlStart + 1).toString());
	menuItems.push('📊 Show Summary');
	menuItems.push((controlStart + 2).toString());
	menuItems.push('❌ Exit');

	// Get terminal size and calculate responsive dimensions
	const terminalSize = getTerminalSize();
	const dialogSize = getResponsiveDialogSize(terminalSize, 'details');

	const totalItems = portData.summary.length + 3;

	const dialogArgs = [
		'--title',
		'PM2 Port Manager - Port Usage Overview',
		'--ok-label',
		'View Detail',
		'--extra-button',
		'--extra-label',
		'Port of All process',
		'--cancel-label',
		'Search Port',
		'--help-button',
		'--help-label',
		'Exit',
		'--menu',
		`Found ${portData.summary.length} ports in use. Select port for details:`,
		dialogSize.height.toString(),
		dialogSize.width.toString(),
		totalItems.toString(),
		...menuItems,
	];

	const dialogProcess = spawn('dialog', dialogArgs, {
		stdio: ['inherit', 'inherit', 'pipe'],
	});

	let dialogOutput = '';
	dialogProcess.stderr.on('data', (data) => {
		dialogOutput += data.toString();
	});

	return new Promise((resolve) => {
		dialogProcess.on('close', async (code) => {
			if (code === 0 && dialogOutput.trim()) {
				// OK button pressed ("View Detail")
				const choice = parseInt(dialogOutput.trim());

				if (choice <= portData.summary.length) {
					// Show port details
					const portInfo = portData.summary[choice - 1];
					const detailResult = await showPortDetails(portInfo);
					if (detailResult === 'refresh') {
						resolve('refresh');
					} else {
						resolve('continue');
					}
				} else {
					const controlChoice = choice - portData.summary.length;
					switch (controlChoice) {
						case 1: // Refresh
							resolve('refresh');
							break;
						case 2: // Summary
							resolve('summary');
							break;
						case 3: // Exit
							resolve('exit');
							break;
						default:
							resolve('continue');
					}
				}
			} else if (code === 1) {
				// Cancel button pressed ("Search Port")
				resolve('search_port');
			} else if (code === 2) {
				// Help button pressed ("Exit")
				resolve('exit');
			} else if (code === 3) {
				// Extra button pressed ("Port of All process")
				resolve('show_all_process_ports');
			} else {
				// ESC pressed
				resolve('exit');
			}
		});
	});
}

// Function to scan all process ports (not just PM2)
function scanAllProcessPorts() {
	const results = [];

	try {
		// Use netstat to get all listening ports with process info
		const netstatOutput = execSync(
			'netstat -tulpn 2>/dev/null | grep LISTEN | grep -E ":([0-9]+)"',
			{ encoding: 'utf8' }
		).trim();

		if (netstatOutput) {
			const lines = netstatOutput.split('\n');

			lines.forEach((line) => {
				// Parse netstat output: tcp 0 0 0.0.0.0:22 0.0.0.0:* LISTEN 1234/sshd
				const parts = line.trim().split(/\s+/);
				if (parts.length >= 7) {
					const addressPort = parts[3];
					const processInfo = parts[6];

					// Extract port from address:port
					const portMatch = addressPort.match(/:(\d+)$/);
					if (portMatch) {
						const port = portMatch[1];

						// Extract PID and process name
						const processMatch = processInfo.match(/^(\d+)\/(.+)$/);
						if (processMatch) {
							const pid = processMatch[1];
							const processName = processMatch[2];

							results.push({
								port: parseInt(port),
								pid: parseInt(pid),
								processName: processName,
								protocol: parts[0],
								address: addressPort,
								source: 'system_process',
							});
						}
					}
				}
			});
		}
	} catch (error) {
		// Fallback to lsof if netstat fails
		try {
			const lsofOutput = execSync('lsof -i -P -n | grep LISTEN', {
				encoding: 'utf8',
			}).trim();

			if (lsofOutput) {
				const lines = lsofOutput.split('\n');

				lines.forEach((line) => {
					// Parse lsof output: node 1234 user 123u IPv4 0x123 0t0 TCP *:3000 (LISTEN)
					const parts = line.trim().split(/\s+/);
					if (parts.length >= 9) {
						const processName = parts[0];
						const pid = parts[1];
						const addressPort = parts[8];

						// Extract port from *:port or address:port
						const portMatch = addressPort.match(/:(\d+)$/);
						if (portMatch) {
							const port = portMatch[1];

							results.push({
								port: parseInt(port),
								pid: parseInt(pid),
								processName: processName,
								protocol: parts[7],
								address: addressPort,
								source: 'system_process',
							});
						}
					}
				});
			}
		} catch (lsofError) {
			// If both netstat and lsof fail, return empty results
		}
	}

	// Remove duplicates and sort by port
	const uniqueResults = [];
	const seenPorts = new Set();

	results.forEach((result) => {
		const key = `${result.port}_${result.pid}`;
		if (!seenPorts.has(key)) {
			seenPorts.add(key);
			uniqueResults.push(result);
		}
	});

	return uniqueResults.sort((a, b) => a.port - b.port);
}

// Function to show all process ports dialog
async function showAllProcessPortsDialog() {
	// Show scanning progress
	const progressDialog = showScanProgress();

	// Scan all system processes
	const allProcessPorts = scanAllProcessPorts();

	// Close progress dialog
	progressDialog.kill();
	await new Promise((resolve) => setTimeout(resolve, 500));

	const menuItems = [];

	// First, add PM2 processes (from our existing data)
	if (portData.summary.length > 0) {
		menuItems.push('pm2_header');
		menuItems.push('📦 PM2 PROCESSES');

		portData.summary.forEach((portInfo, index) => {
			menuItems.push(`pm2_${index + 1}`);
			const names = Array.from(portInfo.names).join(', ') || 'Unknown';
			const displayText = `Port ${portInfo.port
				.toString()
				.padStart(5)} - ${names}`;
			menuItems.push(displayText.substring(0, 70));
		});

		// Add separator
		menuItems.push('separator');
		menuItems.push('─'.repeat(50));
	}

	// Then add all system processes
	menuItems.push('all_header');
	menuItems.push('🖥️  ALL SYSTEM PROCESSES');

	allProcessPorts.forEach((processInfo, index) => {
		menuItems.push(`all_${index + 1}`);
		const displayText = `Port ${processInfo.port.toString().padStart(5)} - ${
			processInfo.processName
		} (PID: ${processInfo.pid})`;
		menuItems.push(displayText.substring(0, 70));
	});

	// Add control items
	const controlStart = portData.summary.length + allProcessPorts.length + 4; // Account for headers and separator
	menuItems.push(`control_1`);
	menuItems.push('🔄 Refresh Scan');
	menuItems.push(`control_2`);
	menuItems.push('📊 Show Summary');

	// Get terminal size and calculate responsive dimensions
	const terminalSize = getTerminalSize();
	const dialogSize = getResponsiveDialogSize(terminalSize, 'details');

	const totalItems = Math.floor(menuItems.length / 2);

	const dialogArgs = [
		'--title',
		'All Process Ports - System Wide Port Usage',
		'--ok-label',
		'View Detail',
		'--extra-button',
		'--extra-label',
		'Port of PM2 process',
		'--cancel-label',
		'Search Port',
		'--help-button',
		'--help-label',
		'Exit',
		'--menu',
		`Found ${allProcessPorts.length} system processes and ${portData.summary.length} PM2 processes using ports:`,
		dialogSize.height.toString(),
		dialogSize.width.toString(),
		totalItems.toString(),
		...menuItems,
	];

	const dialogProcess = spawn('dialog', dialogArgs, {
		stdio: ['inherit', 'inherit', 'pipe'],
	});

	let dialogOutput = '';
	dialogProcess.stderr.on('data', (data) => {
		dialogOutput += data.toString();
	});

	return new Promise((resolve) => {
		dialogProcess.on('close', async (code) => {
			if (code === 0 && dialogOutput.trim()) {
				// OK button pressed ("View Detail")
				const choice = dialogOutput.trim();

				if (choice.startsWith('pm2_')) {
					// PM2 port selected
					const pm2Index = parseInt(choice.replace('pm2_', '')) - 1;
					if (pm2Index >= 0 && pm2Index < portData.summary.length) {
						const portInfo = portData.summary[pm2Index];
						const detailResult = await showPortDetails(portInfo);
						if (detailResult === 'refresh') {
							resolve('refresh');
						} else {
							resolve('continue');
						}
					} else {
						resolve('continue');
					}
				} else if (choice.startsWith('all_')) {
					// System process selected
					const allIndex = parseInt(choice.replace('all_', '')) - 1;
					if (allIndex >= 0 && allIndex < allProcessPorts.length) {
						const processInfo = allProcessPorts[allIndex];
						await showSystemProcessDetails(processInfo);
					}
					resolve('continue');
				} else if (choice.startsWith('control_')) {
					const controlChoice = parseInt(choice.replace('control_', ''));
					switch (controlChoice) {
						case 1: // Refresh
							resolve('refresh');
							break;
						case 2: // Summary
							resolve('summary');
							break;
						default:
							resolve('continue');
					}
				} else {
					resolve('continue');
				}
			} else if (code === 1) {
				// Cancel button pressed ("Search Port")
				resolve('search_port');
			} else if (code === 2) {
				// Help button pressed ("Exit")
				resolve('exit');
			} else if (code === 3) {
				// Extra button pressed ("Port of PM2 process")
				resolve('show_pm2_ports');
			} else {
				// ESC pressed
				resolve('exit');
			}
		});
	});
}

// Function to show port search dialog
async function showPortSearchDialog() {
	// Get terminal size and calculate responsive dimensions
	const terminalSize = getTerminalSize();
	const dialogSize = getResponsiveDialogSize(terminalSize, 'default');

	const dialogArgs = [
		'--title',
		'Port Search',
		'--inputbox',
		'Enter port number to search for:\n\n(This will check if the port is being used by any process)',
		'10',
		Math.min(dialogSize.width, 60).toString(),
		'',
	];

	const dialogProcess = spawn('dialog', dialogArgs, {
		stdio: ['inherit', 'inherit', 'pipe'],
	});

	let dialogOutput = '';
	dialogProcess.stderr.on('data', (data) => {
		dialogOutput += data.toString();
	});

	return new Promise((resolve) => {
		dialogProcess.on('close', async (code) => {
			if (code === 0 && dialogOutput.trim()) {
				const portNumber = dialogOutput.trim();

				// Validate port number
				const port = parseInt(portNumber);
				if (isNaN(port) || port < 1 || port > 65535) {
					// Show error message
					const errorArgs = [
						'--title',
						'Invalid Port',
						'--msgbox',
						`Invalid port number: ${portNumber}\n\nPort number must be between 1 and 65535.`,
						'8',
						'50',
					];

					const errorProcess = spawn('dialog', errorArgs, {
						stdio: 'inherit',
					});

					errorProcess.on('close', () => {
						resolve('continue');
					});
				} else {
					// Search for the port
					const searchResult = await searchPortAndShowResults(port);
					if (searchResult === 'search_again') {
						// Recursively call search dialog again
						const nextResult = await showPortSearchDialog();
						resolve(nextResult);
					} else {
						resolve('continue');
					}
				}
			} else {
				// User cancelled
				resolve('continue');
			}
		});
	});
}

// Function to search for a specific port
function searchSpecificPort(portNumber) {
	const results = {
		pm2Processes: [],
		systemProcesses: [],
		available: true,
	};

	// Search in PM2 processes
	portData.summary.forEach((portInfo) => {
		if (parseInt(portInfo.port) === portNumber) {
			results.pm2Processes.push(portInfo);
			results.available = false;
		}
	});

	// Search in system processes
	try {
		// Use netstat to check if port is being used
		const netstatOutput = execSync(
			`netstat -tulpn 2>/dev/null | grep ":${portNumber} "`,
			{ encoding: 'utf8' }
		).trim();

		if (netstatOutput) {
			const lines = netstatOutput.split('\n');

			lines.forEach((line) => {
				const parts = line.trim().split(/\s+/);
				if (parts.length >= 7) {
					const processInfo = parts[6];
					const protocol = parts[0];
					const address = parts[3];

					// Extract PID and process name
					const processMatch = processInfo.match(/^(\d+)\/(.+)$/);
					if (processMatch) {
						const pid = processMatch[1];
						const processName = processMatch[2];

						// Check if this is not already in PM2 processes
						const isInPM2 = results.pm2Processes.some((pm2) =>
							pm2.sources.some(
								(source) => source.pid && source.pid.toString() === pid
							)
						);

						if (!isInPM2) {
							results.systemProcesses.push({
								port: portNumber,
								pid: parseInt(pid),
								processName: processName,
								protocol: protocol,
								address: address,
								source: 'system_process',
							});
						}

						results.available = false;
					}
				}
			});
		}
	} catch (error) {
		// Try lsof as fallback
		try {
			const lsofOutput = execSync(`lsof -i :${portNumber} -P -n`, {
				encoding: 'utf8',
			}).trim();

			if (lsofOutput) {
				const lines = lsofOutput.split('\n').slice(1); // Skip header

				lines.forEach((line) => {
					const parts = line.trim().split(/\s+/);
					if (parts.length >= 9) {
						const processName = parts[0];
						const pid = parts[1];
						const protocol = parts[7];
						const addressPort = parts[8];

						// Check if this is not already in PM2 processes
						const isInPM2 = results.pm2Processes.some((pm2) =>
							pm2.sources.some(
								(source) => source.pid && source.pid.toString() === pid
							)
						);

						if (!isInPM2) {
							results.systemProcesses.push({
								port: portNumber,
								pid: parseInt(pid),
								processName: processName,
								protocol: protocol,
								address: addressPort,
								source: 'system_process',
							});
						}

						results.available = false;
					}
				});
			}
		} catch (lsofError) {
			// If both fail, we'll assume port might be available
		}
	}

	return results;
}

// Function to show port search results
async function searchPortAndShowResults(portNumber) {
	// Show searching progress
	const progressArgs = [
		'--title',
		'Searching',
		'--infobox',
		`Searching for port ${portNumber}...\n\nPlease wait...`,
		'6',
		'40',
	];

	const progressProcess = spawn('dialog', progressArgs, {
		stdio: 'inherit',
	});

	// Perform search
	const searchResults = searchSpecificPort(portNumber);

	// Close progress dialog
	progressProcess.kill();
	await new Promise((resolve) => setTimeout(resolve, 300));

	// Prepare results text
	let resultText = `Port ${portNumber} Search Results:\n\n`;

	if (searchResults.available) {
		resultText += `✅ Port ${portNumber} appears to be AVAILABLE\n`;
		resultText += `No processes found using this port.\n\n`;
		resultText += `You can likely use this port for your application.`;
	} else {
		resultText += `❌ Port ${portNumber} is BEING USED\n\n`;

		// Show PM2 processes using this port
		if (searchResults.pm2Processes.length > 0) {
			resultText += `📦 PM2 Processes:\n`;
			searchResults.pm2Processes.forEach((pm2Process) => {
				const names = Array.from(pm2Process.names).join(', ');
				const namespaces = Array.from(pm2Process.namespaces).join('/');
				resultText += `• ${names} (NS: ${namespaces})\n`;
			});
			resultText += '\n';
		}

		// Show system processes using this port
		if (searchResults.systemProcesses.length > 0) {
			resultText += `🖥️  System Processes:\n`;
			searchResults.systemProcesses.forEach((sysProcess) => {
				resultText += `• ${sysProcess.processName} (PID: ${sysProcess.pid})\n`;
				resultText += `  Protocol: ${sysProcess.protocol}, Address: ${sysProcess.address}\n`;
			});
			resultText += '\n';
		}

		resultText += `⚠️ You cannot use this port until these processes are stopped.`;
	}

	// Get terminal size and calculate responsive dimensions
	const terminalSize = getTerminalSize();
	const dialogSize = getResponsiveDialogSize(terminalSize, 'details');

	const dialogArgs = [
		'--title',
		`Port ${portNumber} Search Results`,
		'--yes-label',
		'Back',
		'--no-label',
		'Search again',
		'--yesno',
		resultText,
		Math.min(dialogSize.height, 20).toString(),
		Math.min(dialogSize.width, 80).toString(),
	];

	const dialogProcess = spawn('dialog', dialogArgs, {
		stdio: 'inherit',
	});

	return new Promise((resolve) => {
		dialogProcess.on('close', (code) => {
			if (code === 0) {
				// "Back" button pressed
				resolve('back');
			} else if (code === 1) {
				// "Search again" button pressed
				resolve('search_again');
			} else {
				// ESC or other exit
				resolve('back');
			}
		});
	});
}

// Function to show system process details
function showSystemProcessDetails(processInfo) {
	let detailText = ``;

	detailText += `Process: ${processInfo.processName}\n`;
	detailText += `Port: ${processInfo.port}\n`;
	detailText += `PID: ${processInfo.pid}\n`;
	detailText += `Protocol: ${processInfo.protocol}\n`;
	detailText += `Address: ${processInfo.address}\n\n`;

	// Try to get additional process information
	try {
		const psOutput = execSync(
			`ps -p ${processInfo.pid} -o pid,ppid,user,pcpu,pmem,vsz,rss,cmd --no-headers`,
			{ encoding: 'utf8' }
		).trim();

		if (psOutput) {
			const parts = psOutput.split(/\s+/);
			if (parts.length >= 8) {
				detailText += `Process Details:\n`;
				detailText += `• Parent PID: ${parts[1]}\n`;
				detailText += `• User: ${parts[2]}\n`;
				detailText += `• CPU: ${parts[3]}%\n`;
				detailText += `• Memory: ${parts[4]}% (${Math.round(
					parseInt(parts[6]) / 1024
				)}MB)\n`;
				detailText += `• Virtual: ${Math.round(parseInt(parts[5]) / 1024)}MB\n`;
				detailText += `• Command: ${parts.slice(7).join(' ')}\n`;
			}
		}
	} catch (error) {
		detailText += `Process Details: Unable to retrieve additional information\n`;
	}

	// Get terminal size and calculate responsive dimensions
	const terminalSize = getTerminalSize();
	const dialogSize = getResponsiveDialogSize(terminalSize, 'details');

	const dialogArgs = [
		'--title',
		`System Process ${processInfo.processName} (Port ${processInfo.port})`,
		'--msgbox',
		detailText,
		dialogSize.height.toString(),
		dialogSize.width.toString(),
	];

	const dialogProcess = spawn('dialog', dialogArgs, {
		stdio: 'inherit',
	});

	return new Promise((resolve) => {
		dialogProcess.on('close', () => {
			resolve();
		});
	});
}

// Function to show scanning progress
function showScanProgress() {
	// Get terminal size and calculate responsive dimensions
	const terminalSize = getTerminalSize();
	const dialogSize = getResponsiveDialogSize(terminalSize, 'default');

	const dialogArgs = [
		'--title',
		'PM2 Port Manager',
		'--infobox',
		'Scanning for port usage...\n\n• Checking running Node.js processes\n• Loading ecosystem.config.js files\n• Reading .env files\n• Querying PM2 processes\n• Scanning all system processes\n\nPlease wait...',
		Math.min(dialogSize.height, 14).toString(),
		Math.min(dialogSize.width, 60).toString(),
	];

	const dialogProcess = spawn('dialog', dialogArgs, {
		stdio: 'inherit',
	});

	return dialogProcess;
}

// Function to show summary statistics
function showSummaryDialog() {
	const stats = {
		totalPorts: portData.summary.length,
		conflicts: portData.summary.filter((p) => p.conflicts).length,
		ecosystemPorts: portData.ecosystemPorts.length,
		envPorts: portData.envFilePorts.length,
		runningProcesses: portData.runningProcesses.length,
		pm2Processes: portData.pm2Processes.length,
	};

	let summaryText = `Port Usage Summary:\n\n`;
	summaryText += `Total Unique Ports: ${stats.totalPorts}\n`;
	summaryText += `Port Conflicts: ${stats.conflicts}\n\n`;
	summaryText += `Sources Found:\n`;
	summaryText += `• Ecosystem Config: ${stats.ecosystemPorts} ports\n`;
	summaryText += `• .env Files: ${stats.envPorts} ports\n`;
	summaryText += `• Running Processes: ${stats.runningProcesses} ports\n`;
	summaryText += `• PM2 Processes: ${stats.pm2Processes} ports\n\n`;

	if (stats.conflicts > 0) {
		summaryText += `⚠️ Warning: ${stats.conflicts} port conflicts detected!\n`;
		summaryText += `Multiple projects may be trying to use the same ports.`;
	} else {
		summaryText += `✅ No port conflicts detected.`;
	}

	// Get terminal size and calculate responsive dimensions
	const terminalSize = getTerminalSize();
	const dialogSize = getResponsiveDialogSize(terminalSize, 'default');

	const dialogArgs = [
		'--title',
		'Port Usage Summary',
		'--msgbox',
		summaryText,
		dialogSize.height.toString(),
		dialogSize.width.toString(),
	];

	const dialogProcess = spawn('dialog', dialogArgs, {
		stdio: 'inherit',
	});

	return new Promise((resolve) => {
		dialogProcess.on('close', () => {
			resolve();
		});
	});
}

// Function to perform complete port scan
async function performPortScan() {
	console.log(`${colors.dim}Scanning for port usage...${colors.reset}`);

	// Show progress dialog
	const progressDialog = showScanProgress();

	// Perform all scans
	portData.runningProcesses = await scanRunningNodeProcesses();
	portData.ecosystemPorts = scanEcosystemPorts();
	portData.envFilePorts = scanEnvFiles();
	portData.pm2Processes = scanPM2Processes();

	// Create summary
	portData.summary = createPortSummary(
		portData.runningProcesses,
		portData.ecosystemPorts,
		portData.envFilePorts,
		portData.pm2Processes
	);

	// Close progress dialog
	progressDialog.kill();

	// Small delay to ensure dialog closes
	await new Promise((resolve) => setTimeout(resolve, 500));
}

// Function to parse command line arguments
function parseCliArguments() {
	const args = process.argv.slice(2);

	if (args.length === 0) {
		return { mode: 'interactive' };
	}

	// Check for help flags
	if (args[0] === '--help' || args[0] === '-h') {
		return { mode: 'help' };
	}

	// Check for direct port number (./pm2-port.js 3000)
	if (args.length === 1 && /^\d+$/.test(args[0])) {
		return {
			mode: 'port_details',
			port: parseInt(args[0]),
		};
	}

	// Check for search flag (./pm2-port.js --search 3000 or -s 3000)
	if ((args[0] === '--search' || args[0] === '-s') && args.length === 2) {
		if (/^\d+$/.test(args[1])) {
			return {
				mode: 'search_port',
				port: parseInt(args[1]),
			};
		}
	}

	// Check for switch flag (./pm2-port.js --switch 3000 2000 or -sw 3000 2000)
	if ((args[0] === '--switch' || args[0] === '-sw') && args.length === 3) {
		if (/^\d+$/.test(args[1]) && /^\d+$/.test(args[2])) {
			return {
				mode: 'switch_port',
				oldPort: parseInt(args[1]),
				newPort: parseInt(args[2]),
			};
		}
	}

	// Invalid arguments
	return { mode: 'invalid' };
}

// CLI mode: Show port details and exit
async function cliPortDetails(port) {
	console.log(
		`${colors.bold}${colors.brightCyan}🔍 Port ${port} Details${colors.reset}`
	);
	console.log(`${colors.dim}Scanning for port information...${colors.reset}`);

	// Perform port scan
	await performPortScan();

	// Find the port in our data
	const portInfo = portData.summary.find(
		(info) => parseInt(info.port) === port
	);

	if (!portInfo) {
		await showInfoDialog(
			'Port Not Found',
			`Port ${port} is not currently in use by any PM2 processes or detected running processes.\n\nThe port appears to be available.`
		);
		console.log(
			`${colors.dim}Port ${port} not found in active processes.${colors.reset}`
		);
		clearScreen();
		process.exit(0);
	}

	// Show port details dialog
	await showPortDetails(portInfo);

	console.log(`${colors.dim}Port details displayed.${colors.reset}`);
	clearScreen();
	process.exit(0);
}

// CLI mode: Search for specific port and show results
async function cliSearchPort(port) {
	console.log(
		`${colors.bold}${colors.brightCyan}🔍 Searching Port ${port}${colors.reset}`
	);
	console.log(`${colors.dim}Checking port availability...${colors.reset}`);

	// Perform port scan
	await performPortScan();

	// Search for the port
	const searchResults = searchSpecificPort(port);

	// Show search results
	const result = await searchPortAndShowResults(port);

	if (result === 'search_again') {
		// User chose "Search again" - continue in interactive mode
		console.log(`${colors.dim}Switching to interactive mode...${colors.reset}`);

		// Main dialog loop for interactive mode
		let action = 'search_port';
		let currentView = 'pm2';

		while (action !== 'exit') {
			switch (action) {
				case 'refresh':
					await performPortScan();
					action = 'continue';
					break;
				case 'summary':
					await showSummaryDialog();
					action = 'continue';
					break;
				case 'show_all_process_ports':
					currentView = 'all';
					action = 'continue';
					break;
				case 'show_pm2_ports':
					currentView = 'pm2';
					action = 'continue';
					break;
				case 'search_port':
					action = await showPortSearchDialog();
					break;
				case 'continue':
				default:
					if (currentView === 'all') {
						action = await showAllProcessPortsDialog();
					} else {
						action = await showMainDialog();
					}
					break;
			}
		}

		console.log(`${colors.dim}Exiting PM2 Port Manager...${colors.reset}`);
		clearScreen();
		process.exit(0);
	} else {
		// User chose to exit or closed dialog
		console.log(`${colors.dim}Search completed.${colors.reset}`);
		clearScreen();
		process.exit(0);
	}
}

// CLI mode: Switch ports directly
async function cliSwitchPort(oldPort, newPort) {
	console.log(
		`${colors.bold}${colors.brightCyan}🔄 Port Switch: ${oldPort} → ${newPort}${colors.reset}`
	);
	console.log(
		`${colors.dim}Validating ports and PM2 services...${colors.reset}`
	);

	// Perform port scan
	await performPortScan();

	// Step 1: Validate oldPort is a valid PM2 service
	const portInfo = portData.summary.find(
		(info) => parseInt(info.port) === oldPort
	);

	if (!portInfo) {
		await showErrorDialog(
			'Invalid Source Port',
			`Port ${oldPort} is not found in any active PM2 processes.\n\nPlease specify a port that is currently used by a PM2 service.`
		);
		console.log(
			`${colors.red}Error: Port ${oldPort} not found in PM2 processes.${colors.reset}`
		);
		clearScreen();
		process.exit(1);
	}

	// Check if it's actually a PM2 process
	const pm2ProcessInfo = await getPM2ProcessInfo(portInfo);
	if (!pm2ProcessInfo) {
		await showErrorDialog(
			'Not a PM2 Service',
			`Port ${oldPort} is not associated with a PM2 managed process.\n\nThis tool can only switch ports for PM2 services.`
		);
		console.log(
			`${colors.red}Error: Port ${oldPort} is not a PM2 service.${colors.reset}`
		);
		clearScreen();
		process.exit(1);
	}

	console.log(
		`${colors.green}✅ Found PM2 service: ID ${pm2ProcessInfo.id} - "${pm2ProcessInfo.name}"${colors.reset}`
	);

	// Step 2: Check if newPort is available
	const newPortResults = searchSpecificPort(newPort);

	if (!newPortResults.available) {
		const usedBy = [];
		if (newPortResults.pm2Processes.length > 0) {
			usedBy.push(`${newPortResults.pm2Processes.length} PM2 process(es)`);
		}
		if (newPortResults.systemProcesses.length > 0) {
			usedBy.push(
				`${newPortResults.systemProcesses.length} system process(es)`
			);
		}

		await showErrorDialog(
			'Target Port Not Available',
			`Port ${newPort} is already in use by: ${usedBy.join(
				', '
			)}\n\nPlease choose a different target port.`
		);
		console.log(
			`${colors.red}Error: Port ${newPort} is already in use.${colors.reset}`
		);
		clearScreen();
		process.exit(1);
	}

	console.log(`${colors.green}✅ Port ${newPort} is available.${colors.reset}`);

	// Step 3: Show confirmation dialog
	const confirmationMessage =
		`🔄 Port Change Confirmation\n\n` +
		`Source: Port ${oldPort} (PM2 ID ${pm2ProcessInfo.id} - "${pm2ProcessInfo.name}")\n` +
		`Target: Port ${newPort} (Available)\n\n` +
		`This will:\n` +
		`• Stop PM2 process ${pm2ProcessInfo.id}\n` +
		`• Update configuration files (ecosystem.config.js, .env)\n` +
		`• Update Nginx configurations (if found)\n` +
		`• Rebuild the project\n` +
		`• Restart PM2 with new port\n\n` +
		`Do you want to continue with the port change?`;

	const confirmed = await showConfirmDialog(
		'Confirm Port Switch',
		confirmationMessage
	);

	if (confirmed) {
		console.log(`${colors.dim}Starting port change workflow...${colors.reset}`);
		// Proceed with port change workflow
		try {
			const workflowResult = await performPortChangeWorkflow(
				portInfo,
				newPort,
				pm2ProcessInfo
			);
			if (workflowResult.success) {
				console.log(
					`${colors.green}🎉 Port change completed successfully!${colors.reset}`
				);
			} else {
				console.log(
					`${colors.yellow}⚠️ Port change completed with some issues.${colors.reset}`
				);
			}
			clearScreen();
			process.exit(workflowResult.success ? 0 : 1);
		} catch (error) {
			console.log(
				`${colors.red}❌ Port change failed: ${error.message}${colors.reset}`
			);
			clearScreen();
			process.exit(1);
		}
	} else {
		console.log(`${colors.dim}Port change cancelled by user.${colors.reset}`);
		clearScreen();
		process.exit(0);
	}
}

// Main execution function
async function main() {
	if (!isDialogAvailable()) {
		console.log(
			`${colors.red}Error: 'dialog' utility not found.${colors.reset}`
		);
		console.log(
			`${colors.yellow}Please install dialog: sudo apt-get install dialog${colors.reset}`
		);
		process.exit(1);
	}

	// Parse CLI arguments
	const cliArgs = parseCliArguments();

	// Handle CLI modes
	switch (cliArgs.mode) {
		case 'help':
			showUsage();
			process.exit(0);
			break;

		case 'port_details':
			return await cliPortDetails(cliArgs.port);

		case 'search_port':
			return await cliSearchPort(cliArgs.port);

		case 'switch_port':
			return await cliSwitchPort(cliArgs.oldPort, cliArgs.newPort);

		case 'invalid':
			console.log(`${colors.red}Invalid arguments.${colors.reset}`);
			showUsage();
			process.exit(1);
			break;

		case 'interactive':
		default:
			// Continue with interactive mode
			break;
	}

	console.log(
		`${colors.bold}${colors.brightCyan}🔌 PM2 Port Manager${colors.reset}`
	);
	console.log(`${colors.dim}Initializing port scanner...${colors.reset}`);

	// Initial scan
	await performPortScan();

	// Main dialog loop
	let action = 'continue';
	let currentView = 'pm2'; // 'pm2' or 'all'

	while (action !== 'exit') {
		switch (action) {
			case 'refresh':
				await performPortScan();
				action = 'continue';
				break;
			case 'summary':
				await showSummaryDialog();
				action = 'continue';
				break;
			case 'show_all_process_ports':
				currentView = 'all';
				action = 'continue';
				break;
			case 'show_pm2_ports':
				currentView = 'pm2';
				action = 'continue';
				break;
			case 'search_port':
				action = await showPortSearchDialog();
				break;
			case 'continue':
			default:
				if (currentView === 'all') {
					action = await showAllProcessPortsDialog();
				} else {
					action = await showMainDialog();
				}
				break;
		}
	}

	console.log(`${colors.dim}Exiting PM2 Port Manager...${colors.reset}`);
}

// Handle Ctrl+C gracefully
process.on('SIGINT', () => {
	console.log('');
	console.log(`${colors.dim}Exiting PM2 Port Manager...${colors.reset}`);
	process.exit(0);
});

// Start the application
main().catch((error) => {
	console.error(`${colors.red}Error: ${error.message}${colors.reset}`);
	process.exit(1);
});
