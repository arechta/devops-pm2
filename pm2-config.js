#!/usr/bin/env node

// Standalone dialog helper for PM2 config editing - complete dialog interface
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

// Parse command line arguments
const args = process.argv.slice(2);
let navigationState = {};

// Handle different invocation modes
if (args.length === 1 && args[0].startsWith('{')) {
	// Called from main script with JSON navigation state
	navigationState = JSON.parse(args[0]);
} else {
	// Called directly with command line arguments
	const useDialog =
		args.includes('--dialog') ||
		args.includes('--tui') ||
		args.includes('--ui');

	if (!useDialog && args.length > 0 && !args[0].startsWith('-')) {
		console.log('PM2 Dialog Config Editor');
		console.log('Usage: node pm2-dialog-helper.js [--dialog|--tui|--ui]');
		console.log('   or: config --dialog    (from PM2 interactive mode)');
		process.exit(1);
	}

	// Default navigation state for direct invocation
	navigationState = {
		currentDirectory: process.cwd(),
		isInPM2Context: false,
	};
}

// Scan for ecosystem configs (minimal version)
function scanEcosystemConfigs() {
	const possiblePaths = [
		'/var/www/ecosystem.config.js',
		path.join(path.dirname(require.main.filename), 'ecosystem.config.js'),
		'/home/root/.pm2/ecosystem.config.js',
	];

	if (navigationState.currentDirectory) {
		possiblePaths.push(
			path.join(navigationState.currentDirectory, 'ecosystem.config.js')
		);
	}

	return possiblePaths.filter((configPath) => fs.existsSync(configPath));
}

// Parse metadata comments from config file
function parseMetadataComments(configPath) {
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

// Load config with metadata
function loadEcosystemConfig(configPath) {
	try {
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
		return null;
	}
}

// Save config
function saveEcosystemConfig(configPath, config) {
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

		fs.writeFileSync(configPath, configContent);
		return true;
	} catch (error) {
		return false;
	}
}

// Show main menu for config editing with custom buttons
function showMainMenu(config, configPath) {
	const menuItems = [];

	// Only add app items (no action items mixed in)
	config.apps.forEach((app, index) => {
		menuItems.push((index + 1).toString());
		const appName = app.name || 'Unknown';
		const namespace = app.namespace || 'default';
		const instances = app.instances || 1;
		// Remove port display - ports managed via .env files and nginx configs
		const displayText =
			`${appName} (Instances: ${instances}, NS: ${namespace})`.substring(0, 70);
		menuItems.push(displayText);
	});

	const menuHeight = Math.min(15, config.apps.length + 3);
	const totalItems = config.apps.length;

	// Create dialog with custom buttons
	const dialogArgs = [
		'--title',
		`Editing: ${path.basename(configPath)}`,
		'--ok-label',
		'Edit', // Exit code 0
		'--cancel-label',
		'Exit', // Exit code 1
		'--extra-button', // Exit code 3
		'--extra-label',
		'Create',
		'--help-button', // Exit code 2
		'--help-label',
		'Save',
		'--menu',
		`Found ${config.apps.length} apps. Select app and choose action:`,
		menuHeight.toString(),
		'85',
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

	dialogProcess.on('close', (code) => {
		const selectedApp = dialogOutput.trim()
			? parseInt(dialogOutput.trim())
			: null;

		switch (code) {
			case 0: // Edit button pressed
				if (selectedApp && selectedApp <= config.apps.length) {
					editAppDialog(
						config.apps[selectedApp - 1],
						config,
						configPath,
						() => {
							showMainMenu(config, configPath);
						}
					);
				} else {
					const msgProcess = spawn(
						'dialog',
						[
							'--title',
							'Error',
							'--msgbox',
							'Please select an app first!',
							'6',
							'40',
						],
						{
							stdio: 'inherit',
						}
					);
					msgProcess.on('close', () => {
						showMainMenu(config, configPath);
					});
				}
				break;

			case 1: // Exit button pressed
				const confirmProcess = spawn(
					'dialog',
					[
						'--title',
						'Confirm',
						'--yesno',
						'Exit without saving changes?',
						'6',
						'50',
					],
					{
						stdio: 'inherit',
					}
				);
				confirmProcess.on('close', (confirmCode) => {
					if (confirmCode === 0) {
						process.exit(0);
					} else {
						showMainMenu(config, configPath);
					}
				});
				break;

			case 2: // Save button pressed
				if (saveEcosystemConfig(configPath, config)) {
					const msgProcess = spawn(
						'dialog',
						[
							'--title',
							'Success',
							'--msgbox',
							'Configuration saved successfully!\n\nContinuing editing...',
							'6',
							'50',
						],
						{
							stdio: 'inherit',
						}
					);
					msgProcess.on('close', () => {
						showMainMenu(config, configPath);
					});
				} else {
					const msgProcess = spawn(
						'dialog',
						[
							'--title',
							'Error',
							'--msgbox',
							'Failed to save configuration!',
							'6',
							'40',
						],
						{
							stdio: 'inherit',
						}
					);
					msgProcess.on('close', () => {
						showMainMenu(config, configPath);
					});
				}
				break;

			case 3: // Create button pressed
				addNewAppDialog(config, configPath, () => {
					showMainMenu(config, configPath);
				});
				break;

			default: // ESC or other
				process.exit(0);
				break;
		}
	});

	dialogProcess.on('error', (error) => {
		process.exit(1);
	});
}

// Edit individual app using dialog
function editAppDialog(app, config, configPath, returnCallback) {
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
		{ key: 'name', label: 'App Name', value: app.name || '' },
		{ key: 'script', label: 'Script Path', value: app.script || '' },
		{ key: 'cwd', label: 'Working Directory', value: app.cwd || '' },
		{
			key: 'instances',
			label: 'Instances',
			value: app.instances?.toString() || '1',
		},
		{
			key: 'exec_mode',
			label: 'Execution Mode',
			value: app.exec_mode || 'fork_mode',
		},
		{ key: 'namespace', label: 'Namespace', value: app.namespace || 'dev' },
		{
			key: 'env.NODE_ENV',
			label: 'Node Environment',
			value: app.env?.NODE_ENV || 'development',
		},

		// Metadata fields (optional) - at bottom
		{
			key: '_metadata.name',
			label: 'Metadata Name (Optional)',
			value: app._metadata.name || '',
			isMetadata: true,
		},
		{
			key: '_metadata.type',
			label: 'Metadata Type (Optional)',
			value: app._metadata.type || '',
			isMetadata: true,
		},
		{
			key: '_metadata.usedBy',
			label: 'Metadata Used By (comma-sep)',
			value: app._metadata.usedBy || '',
			isMetadata: true,
		},
		{
			key: '_metadata.baseUrl',
			label: 'Metadata Base URL (Optional)',
			value: app._metadata.baseUrl || '',
			isMetadata: true,
		},
	];

	function showAppEditMenu() {
		const menuItems = [];

		// Add property items
		editableProps.forEach((prop, index) => {
			menuItems.push((index + 1).toString());
			menuItems.push(`Edit ${prop.label}: ${prop.value || 'N/A'}`);
		});

		// Add control items
		menuItems.push((editableProps.length + 1).toString());
		menuItems.push('Save & Return');
		menuItems.push((editableProps.length + 2).toString());
		menuItems.push('Return Without Saving');

		const menuHeight = Math.min(15, editableProps.length + 5);
		const totalItems = editableProps.length + 2;

		const dialogArgs = [
			'--title',
			`Editing App: ${app.name}`,
			'--cancel-label',
			'Back to Main Menu',
			'--menu',
			'Select property to edit:',
			menuHeight.toString(),
			'80',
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

		dialogProcess.on('close', (code) => {
			if (
				code === 0 &&
				dialogOutput.trim() &&
				!isNaN(parseInt(dialogOutput.trim()))
			) {
				const choice = parseInt(dialogOutput.trim());

				if (choice <= editableProps.length) {
					// Edit specific property
					const prop = editableProps[choice - 1];
					editPropertyDialog(prop, app, showAppEditMenu);
				} else if (choice === editableProps.length + 1) {
					// Save & Return
					returnCallback();
				} else if (choice === editableProps.length + 2) {
					// Return without saving
					returnCallback();
				}
			} else {
				// User cancelled
				returnCallback();
			}
		});

		dialogProcess.on('error', (error) => {
			returnCallback();
		});
	}

	function editPropertyDialog(prop, app, callback) {
		// Handle metadata properties
		if (prop.key.startsWith('_metadata.')) {
			// Show input box for metadata properties with special handling for "Used by"
			let promptText = `Enter value for ${prop.label}:`;
			if (prop.key === '_metadata.usedBy') {
				promptText = `Enter value for ${prop.label}:\n(Multiple values can be separated by commas, e.g: Enterprise, Consdoc)`;
			}

			const dialogArgs = [
				'--title',
				`Edit ${prop.label}`,
				'--inputbox',
				promptText,
				'10',
				'70',
				prop.value || '',
			];

			const dialogProcess = spawn('dialog', dialogArgs, {
				stdio: ['inherit', 'inherit', 'pipe'],
			});

			let dialogOutput = '';
			dialogProcess.stderr.on('data', (data) => {
				dialogOutput += data.toString();
			});

			dialogProcess.on('close', (code) => {
				if (code === 0) {
					const newValue = dialogOutput.trim();

					// Update metadata property
					const metadataField = prop.key.split('.')[1];
					app._metadata[metadataField] = newValue;
					prop.value = newValue;

					const msgProcess = spawn(
						'dialog',
						[
							'--title',
							'Success',
							'--msgbox',
							`Updated ${prop.label} to: ${newValue}`,
							'6',
							'50',
						],
						{
							stdio: 'inherit',
						}
					);
					msgProcess.on('close', () => {
						callback();
					});
				} else {
					callback();
				}
			});
		} else if (prop.key === 'exec_mode') {
			// Show menu for execution mode
			const dialogArgs = [
				'--title',
				`Edit ${prop.label}`,
				'--cancel-label',
				'Back',
				'--menu',
				`Select value for ${prop.label}:`,
				'10',
				'50',
				'2',
				'1',
				'fork_mode',
				'2',
				'cluster_mode',
			];

			const dialogProcess = spawn('dialog', dialogArgs, {
				stdio: ['inherit', 'inherit', 'pipe'],
			});

			let dialogOutput = '';
			dialogProcess.stderr.on('data', (data) => {
				dialogOutput += data.toString();
			});

			dialogProcess.on('close', (code) => {
				if (code === 0 && dialogOutput.trim()) {
					const choice = parseInt(dialogOutput.trim());
					const newValue = choice === 1 ? 'fork_mode' : 'cluster_mode';
					app[prop.key] = newValue;
					prop.value = newValue;

					const msgProcess = spawn(
						'dialog',
						[
							'--title',
							'Success',
							'--msgbox',
							`Updated ${prop.label} to: ${newValue}`,
							'6',
							'50',
						],
						{
							stdio: 'inherit',
						}
					);
					msgProcess.on('close', () => {
						callback();
					});
				} else {
					callback();
				}
			});
		} else if (prop.key === 'namespace') {
			// Show menu for namespace
			const dialogArgs = [
				'--title',
				`Edit ${prop.label}`,
				'--cancel-label',
				'Back',
				'--menu',
				`Select value for ${prop.label}:`,
				'11',
				'50',
				'3',
				'1',
				'dev',
				'2',
				'staging',
				'3',
				'production',
			];

			const dialogProcess = spawn('dialog', dialogArgs, {
				stdio: ['inherit', 'inherit', 'pipe'],
			});

			let dialogOutput = '';
			dialogProcess.stderr.on('data', (data) => {
				dialogOutput += data.toString();
			});

			dialogProcess.on('close', (code) => {
				if (code === 0 && dialogOutput.trim()) {
					const choice = parseInt(dialogOutput.trim());
					const values = ['dev', 'staging', 'production'];
					const newValue = values[choice - 1];
					app[prop.key] = newValue;
					prop.value = newValue;

					const msgProcess = spawn(
						'dialog',
						[
							'--title',
							'Success',
							'--msgbox',
							`Updated ${prop.label} to: ${newValue}`,
							'6',
							'50',
						],
						{
							stdio: 'inherit',
						}
					);
					msgProcess.on('close', () => {
						callback();
					});
				} else {
					callback();
				}
			});
		} else if (prop.key === 'env.NODE_ENV') {
			// Show menu for NODE_ENV
			const dialogArgs = [
				'--title',
				`Edit ${prop.label}`,
				'--cancel-label',
				'Back',
				'--menu',
				`Select value for ${prop.label}:`,
				'11',
				'50',
				'3',
				'1',
				'development',
				'2',
				'staging',
				'3',
				'production',
			];

			const dialogProcess = spawn('dialog', dialogArgs, {
				stdio: ['inherit', 'inherit', 'pipe'],
			});

			let dialogOutput = '';
			dialogProcess.stderr.on('data', (data) => {
				dialogOutput += data.toString();
			});

			dialogProcess.on('close', (code) => {
				if (code === 0 && dialogOutput.trim()) {
					const choice = parseInt(dialogOutput.trim());
					const values = ['development', 'staging', 'production'];
					const newValue = values[choice - 1];
					if (!app.env) app.env = {};
					app.env.NODE_ENV = newValue;
					prop.value = newValue;

					const msgProcess = spawn(
						'dialog',
						[
							'--title',
							'Success',
							'--msgbox',
							`Updated ${prop.label} to: ${newValue}`,
							'6',
							'50',
						],
						{
							stdio: 'inherit',
						}
					);
					msgProcess.on('close', () => {
						callback();
					});
				} else {
					callback();
				}
			});
		} else {
			// Show input box for other properties
			const dialogArgs = [
				'--title',
				`Edit ${prop.label}`,
				'--inputbox',
				`Enter new value for ${prop.label}:`,
				'8',
				'60',
				prop.value || '',
			];

			const dialogProcess = spawn('dialog', dialogArgs, {
				stdio: ['inherit', 'inherit', 'pipe'],
			});

			let dialogOutput = '';
			dialogProcess.stderr.on('data', (data) => {
				dialogOutput += data.toString();
			});

			dialogProcess.on('close', (code) => {
				if (code === 0 && dialogOutput.trim()) {
					const newValue = dialogOutput.trim();

					// Update the property
					if (prop.key.includes('.')) {
						// Handle nested properties like env.PORT
						const [parent, child] = prop.key.split('.');
						if (!app[parent]) app[parent] = {};
						app[parent][child] = isNaN(newValue)
							? newValue
							: parseInt(newValue);
					} else {
						// Handle direct properties
						app[prop.key] = isNaN(newValue) ? newValue : parseInt(newValue);
					}

					// Update the display value
					prop.value = newValue;

					const msgProcess = spawn(
						'dialog',
						[
							'--title',
							'Success',
							'--msgbox',
							`Updated ${prop.label} to: ${newValue}`,
							'6',
							'50',
						],
						{
							stdio: 'inherit',
						}
					);
					msgProcess.on('close', () => {
						callback();
					});
				} else {
					callback();
				}
			});
		}
	}

	showAppEditMenu();
}

// Add new app using dialog
function addNewAppDialog(config, configPath, returnCallback) {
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

	// Use dialog form for collecting all app data including metadata
	const dialogArgs = [
		'--title',
		'Add New PM2 Application',
		'--form',
		'Enter application details (metadata fields are optional, ports managed via .env):',
		'20',
		'85',
		'11',
		// Required app fields first
		'App Name:',
		'1',
		'1',
		'',
		'1',
		'15',
		'40',
		'0',
		'Script Path:',
		'2',
		'1',
		'',
		'2',
		'15',
		'40',
		'0',
		'Working Directory:',
		'3',
		'1',
		'',
		'3',
		'20',
		'35',
		'0',
		'Instances:',
		'4',
		'1',
		'1',
		'4',
		'12',
		'5',
		'0',
		'Execution Mode:',
		'5',
		'1',
		'fork_mode',
		'5',
		'17',
		'15',
		'0',
		'Namespace:',
		'6',
		'1',
		'dev',
		'6',
		'12',
		'15',
		'0',
		'Node Environment:',
		'7',
		'1',
		'development',
		'7',
		'19',
		'15',
		'0',
		// Metadata fields (optional) at bottom
		'Meta Name (optional):',
		'8',
		'1',
		'',
		'8',
		'22',
		'35',
		'0',
		'Meta Type (optional):',
		'9',
		'1',
		'',
		'9',
		'22',
		'35',
		'0',
		'Meta Used By (comma-sep):',
		'10',
		'1',
		'',
		'10',
		'25',
		'32',
		'0',
		'Meta Base URL (optional):',
		'11',
		'1',
		'',
		'11',
		'26',
		'31',
		'0',
	];

	const dialogProcess = spawn('dialog', dialogArgs, {
		stdio: ['inherit', 'inherit', 'pipe'],
	});

	let dialogOutput = '';
	dialogProcess.stderr.on('data', (data) => {
		dialogOutput += data.toString();
	});

	dialogProcess.on('close', (code) => {
		if (code === 0 && dialogOutput.trim()) {
			const lines = dialogOutput.trim().split('\n');

			if (lines.length >= 11) {
				// Parse required app fields first (no port field)
				newApp.name = lines[0] || '';
				newApp.script = lines[1] || '';
				newApp.cwd = lines[2] || '';

				newApp.instances = parseInt(lines[3]) || 1;
				newApp.exec_mode = lines[4] || 'fork_mode';
				newApp.namespace = lines[5] || 'dev';
				newApp.env.NODE_ENV = lines[6] || 'development';

				// Parse metadata fields (optional) from bottom
				newApp._metadata.name = lines[7] || '';
				newApp._metadata.type = lines[8] || '';
				newApp._metadata.usedBy = lines[9] || '';
				newApp._metadata.baseUrl = lines[10] || '';

				// Validate required fields
				if (!newApp.name || !newApp.script || !newApp.cwd) {
					const msgProcess = spawn(
						'dialog',
						[
							'--title',
							'Error',
							'--msgbox',
							'App Name, Script Path, and Working Directory are required!',
							'6',
							'60',
						],
						{
							stdio: 'inherit',
						}
					);
					msgProcess.on('close', () => {
						addNewAppDialog(config, configPath, returnCallback);
					});
					return;
				}

				// Add the new app
				config.apps.push(newApp);
				const msgProcess = spawn(
					'dialog',
					[
						'--title',
						'Success',
						'--msgbox',
						`New app '${newApp.name}' added successfully!`,
						'6',
						'50',
					],
					{
						stdio: 'inherit',
					}
				);
				msgProcess.on('close', () => {
					returnCallback();
				});
			} else {
				returnCallback();
			}
		} else {
			// User cancelled
			returnCallback();
		}
	});

	dialogProcess.on('error', (error) => {
		returnCallback();
	});
}

// Main execution
const availableConfigs = scanEcosystemConfigs();

if (availableConfigs.length === 0) {
	const msgProcess = spawn(
		'dialog',
		[
			'--title',
			'PM2 Config Editor',
			'--msgbox',
			'No ecosystem.config.js files found in standard locations.',
			'6',
			'50',
		],
		{
			stdio: 'inherit',
		}
	);
	msgProcess.on('close', () => {
		process.exit(0);
	});
} else if (availableConfigs.length === 1) {
	// Single config - edit directly
	const config = loadEcosystemConfig(availableConfigs[0]);
	if (!config || !config.apps || !Array.isArray(config.apps)) {
		const msgProcess = spawn(
			'dialog',
			[
				'--title',
				'Error',
				'--msgbox',
				'Invalid or empty ecosystem config file.',
				'6',
				'50',
			],
			{
				stdio: 'inherit',
			}
		);
		msgProcess.on('close', () => {
			process.exit(1);
		});
	} else {
		showMainMenu(config, availableConfigs[0]);
	}
} else {
	// Multiple configs - show selection
	const menuItems = [];
	availableConfigs.forEach((configPath, index) => {
		menuItems.push((index + 1).toString());
		const configName = path.basename(path.dirname(configPath)) || 'config';
		const safeName = configName.replace(/['"\\():\[\]]/g, '').substring(0, 20);
		const safePath = configPath.replace(/['"\\():\[\]]/g, '').substring(0, 40);
		menuItems.push(`${safeName} - ${safePath}`);
	});

	const dialogArgs = [
		'--title',
		'PM2 Config Editor',
		'--cancel-label',
		'Exit',
		'--menu',
		'Select ecosystem config to edit:',
		'15',
		'80',
		availableConfigs.length.toString(),
		...menuItems,
	];

	const configSelectProcess = spawn('dialog', dialogArgs, {
		stdio: ['inherit', 'inherit', 'pipe'],
	});

	let dialogOutput = '';
	configSelectProcess.stderr.on('data', (data) => {
		dialogOutput += data.toString();
	});

	configSelectProcess.on('close', (code) => {
		if (
			code === 0 &&
			dialogOutput.trim() &&
			!isNaN(parseInt(dialogOutput.trim()))
		) {
			const choice = parseInt(dialogOutput.trim());
			const selectedConfigPath = availableConfigs[choice - 1];
			if (selectedConfigPath) {
				const config = loadEcosystemConfig(selectedConfigPath);
				if (!config || !config.apps || !Array.isArray(config.apps)) {
					const msgProcess = spawn(
						'dialog',
						[
							'--title',
							'Error',
							'--msgbox',
							'Invalid or empty ecosystem config file.',
							'6',
							'50',
						],
						{
							stdio: 'inherit',
						}
					);
					msgProcess.on('close', () => {
						process.exit(1);
					});
				} else {
					showMainMenu(config, selectedConfigPath);
				}
			} else {
				process.exit(0);
			}
		} else {
			process.exit(code === 1 ? 0 : 1);
		}
	});

	configSelectProcess.on('error', (error) => {
		process.exit(1);
	});
}
