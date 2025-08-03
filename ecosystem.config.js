module.exports = {
	apps: [
		// ----
                // Name: API Gateway
		// Type: Middleware
                // Used by: Enterprise, Consdoc
                // Base URL: https://api-dev.konstruksi.ai
                // ----
		{
			name: 'Middleware: API Gateway',
			script: './build/index.js',
			cwd: '/var/www/dev/middlewares/api-gateway',
			instances: 1,
			exec_mode: 'fork_mode',
			namespace: 'dev', // Environment namespace
			env: {
				PORT: 2000,
				NODE_ENV: 'development',
			},
			env_production: {
				NODE_ENV: 'production',
			},
			env_development: {
				NODE_ENV: 'development',
			},
		},
		// ----
                // Name: Open AI
                // Type: Middleware
                // Used by: Enterprise, Consdoc, Conspact
                // Base URL: https://openai-api-staging.konstruksi.ai/api
                // ----
                {
                        name: 'Middleware: Open AI',
                        script: './dist/index.js',
                        cwd: '/var/www/dev/middlewares/open-ai',
                        instances: 1,
                        exec_mode: 'fork_mode',
                        namespace: 'dev', // Environment namespace
                        env: {
                                PORT: 3001,
                                NODE_ENV: 'development'
                        },
                        env_production: {
                                NODE_ENV: 'production',
                        },
                        env_development: {
                                NODE_ENV: 'development',
                        },
                },
		// ----
                // Name: Whatsapp
                // Type: Middleware
                // Used by: Consdoc, Conspact
                // Base URL: https://whatsapp-api-dev.konstruksi.ai
                // ----
                {
                        name: 'Middleware: Whatsapp',
                        script: './dist/main.js',
                        cwd: '/var/www/dev/middlewares/whatsapp',
                        instances: 1,
                        exec_mode: 'fork_mode',
                        namespace: 'dev', // Environment namespace
                        env: {
                                PORT: 5005,
                                NODE_ENV: 'development'
                        },
                        env_production: {
                                NODE_ENV: 'production',
                        },
                        env_development: {
                                NODE_ENV: 'development',
                        },
                },
		// ----
                // Name: Core
                // Type: Module
                // Used by: Enterprise
                // Base URL: https://api-dev.konstruksi.ai/core
                // ----
		{
                        name: 'Module: Core',
                        script: './dist/main.js',
                        cwd: '/var/www/dev/modules/core',
                        instances: 1,
                        exec_mode: 'fork_mode',
                        namespace: 'dev', // Environment namespace
                        env: {
                                PORT: 3000,
                                NODE_ENV: 'development',
                        },
                        env_production: {
                                NODE_ENV: 'production',
                        },
                        env_development: {
                                NODE_ENV: 'development',
                        },
                },
		// ----
                // Name: Document
                // Type: Module
                // Used by: Enterprise, Consdoc
                // Base URL: https://api-dev.konstruksi.ai/document
                // ----
                {
                        name: 'Module: Document',
                        script: './dist/main.js',
                        cwd: '/var/www/dev/modules/document',
                        instances: 1,
                        exec_mode: 'fork_mode',
                        namespace: 'dev', // Environment namespace
                        env: {
                                PORT: 4000,
                                NODE_ENV: 'development',
                        },
                        env_production: {
                                NODE_ENV: 'production',
                        },
                        env_development: {
                                NODE_ENV: 'development',
                        },
                },
		// ----
                // Name: Transmittal
                // Type: Module
                // Used by: Enterprise, Consdoc
                // Base URL: https://api-dev.konstruksi.ai/transmittal
                // ----
                {
                        name: 'Module: Transmittal',
                        script: './dist/main.js',
                        cwd: '/var/www/dev/modules/transmittal',
                        instances: 1,
                        exec_mode: 'fork_mode',
                        namespace: 'dev', // Environment namespace
                        env: {
                                PORT: 5000,
                                NODE_ENV: 'development',
                        },
                        env_production: {
                                NODE_ENV: 'production',
                        },
                        env_development: {
                                NODE_ENV: 'development',
                        },
                },
		// ----
                // Name: Inventory
                // Type: Module
                // Used by: Enterprise
                // Base URL: https://api-dev.konstruksi.ai/inventory
                // ----
		{
                        name: 'Module: Inventory',
                        script: './dist/main.js',
                        cwd: '/var/www/dev/modules/inventory',
                        instances: 1,
                        exec_mode: 'fork_mode',
                        namespace: 'dev', // Environment namespace
                        env: {
                                PORT: 6000,
                                NODE_ENV: 'development'
                        },
                        env_production: {
                                NODE_ENV: 'production',
                        },
                        env_development: {
                                NODE_ENV: 'development',
                        },
                },
		// ----
                // Name: RFI
                // Type: Module
                // Used by: Enterprise
                // Base URL: https://api-dev.konstruksi.ai/rfi
                // ----
		{
                        name: 'Module: RFI',
                        script: './dist/main.js',
                        cwd: '/var/www/dev/modules/rfi',
                        instances: 1,
                        exec_mode: 'fork_mode',
                        namespace: 'dev', // Environment namespace
                        env: {
                                PORT: 7000,
                                NODE_ENV: 'development'
                        },
                        env_production: {
                                NODE_ENV: 'production',
                        },
                        env_development: {
                                NODE_ENV: 'development',
                        },
                },
		// ----
                // Name: Conshome
                // Type: App
                // Used by: Conshome
                // Base URL: https://conshome.konstruksi.ai
                // ----
                {
                        name: 'App: Conshome',
                        script: './node_modules/next/dist/bin/next',
			args: "start -p 3101", // Serves 'dist' folder
                        cwd: '/var/www/dev/conshome/web_conshome',
                        instances: 1,
                        exec_mode: 'fork_mode',
                        namespace: 'dev', // Environment namespace
                        env: {
                                PORT: 3101,
                                NODE_ENV: 'development'
                        },
                        env_production: {
                                NODE_ENV: 'production',
                        },
                        env_development: {
                                NODE_ENV: 'development',
                        },
                },
		// ----
                // Name: Conspact
                // Type: App
                // Used by: Conspact
                // Base URL: https://api-lite-dev.konstruksi.ai
                // ----
		{
                        name: 'App: Conspact',
                        script: './dist/src/main.js',
                        cwd: '/var/www/dev/conspact',
                        instances: 1,
                        exec_mode: 'fork_mode',
                        namespace: 'dev', // Environment namespace
                        env: {
                                PORT: 9001,
                                NODE_ENV: 'development'
                        },
                        env_production: {
                                NODE_ENV: 'production',
                        },
                        env_development: {
                                NODE_ENV: 'development',
                        },
                },
		// ----
                // Name: Conspact
                // Type: App
                // Used by: Conspact
                // Base URL: https://api-lite-staging.konstruksi.ai
                // ----
                {
                        name: 'App: Conspact',
                        script: './dist/src/main.js',
                        cwd: '/var/www/staging/conspact',
                        instances: 1,
                        exec_mode: 'fork_mode',
                        namespace: 'staging', // Environment namespace
                        env: {
                                PORT: 9000,
                                NODE_ENV: 'development'
                        },
                        env_production: {
                                NODE_ENV: 'production',
                        },
                        env_development: {
                                NODE_ENV: 'development',
                        },
                },
		// ----
                // Name: Defect
                // Type: Service
                // Used by: Conspact, Defect+
                // Base URL: https://services-dev.konstruksi.ai/defacts
                // ----
                {
                        name: 'Service: Defect',
                        script: './dist/main.js',
                        cwd: '/var/www/dev/services/defect',
                        instances: 1,
                        exec_mode: 'fork_mode',
                        namespace: 'dev', // Environment namespace
                        env: {
                                PORT: 8102,
                                NODE_ENV: 'development'
                        },
                        env_production: {
                                NODE_ENV: 'production',
                        },
                        env_development: {
                                NODE_ENV: 'development',
                        },
                },
		// ----
                // Name: Defect
                // Type: Service
                // Used by: Conspact, Defect+
                // Base URL: https://services-staging.konstruksi.ai/defacts
                // ----
                {
                        name: 'Service: Defect',
                        script: './dist/main.js',
                        cwd: '/var/www/staging/services/defect',
                        instances: 1,
                        exec_mode: 'fork_mode',
                        namespace: 'staging', // Environment namespace
                        env: {
                                PORT: 9102,
                                NODE_ENV: 'development'
                        },
                        env_production: {
                                NODE_ENV: 'production',
                        },
                        env_development: {
                                NODE_ENV: 'development',
                        },
                },
		// ----
                // Name: Inventory
                // Type: Service
                // Used by: Conspact, Inventory
                // Base URL: https://services-dev.konstruksi.ai/inventory
                // ----
                {
                        name: 'Service: Inventory',
                        script: './dist/src/main.js',
                        cwd: '/var/www/dev/services/inventory',
                        instances: 1,
                        exec_mode: 'fork_mode',
                        namespace: 'dev', // Environment namespace
                        env: {
                                PORT: 8200,
                                NODE_ENV: 'development'
                        },
                        env_production: {
                                NODE_ENV: 'production',
                        },
                        env_development: {
                                NODE_ENV: 'development',
                        },
                },
		// ----
                // Name: Verification Check
                // Type: Service
                // Used by: Conspact, Verification Check
                // Base URL: https://services-dev.konstruksi.ai/verification-checks
                // ----
                {
                        name: 'Service: Verification Check',
                        script: './dist/main.js',
                        cwd: '/var/www/dev/services/verification-check',
                        instances: 1,
                        exec_mode: 'fork_mode',
                        namespace: 'dev', // Environment namespace
                        env: {
                                PORT: 8103,
                                NODE_ENV: 'development'
                        },
                        env_production: {
                                NODE_ENV: 'production',
                        },
                        env_development: {
                                NODE_ENV: 'development',
                        },
                },
		// ----
                // Name: Verification Check
                // Type: Service
                // Used by: Conspact, Verification Check
                // Base URL: https://services-staging.konstruksi.ai/verification-checks
                // ----
                {
                        name: 'Service: Verification Check',
                        script: './dist/main.js',
                        cwd: '/var/www/dev/services/verification-check',
                        instances: 1,
                        exec_mode: 'fork_mode',
                        namespace: 'staging', // Environment namespace
                        env: {
                                PORT: 9103,
                                NODE_ENV: 'development'
                        },
                        env_production: {
                                NODE_ENV: 'production',
                        },
                        env_development: {
                                NODE_ENV: 'development',
                        },
                },
		// ----
                // Name: Drive
                // Type: Service
                // Used by: Drive
                // Base URL: https://services-dev.konstruksi.ai/drive
                // ----
                {
                        name: 'Service: Drive',
                        script: './dist/index.js',
                        cwd: '/var/www/dev/services/drive',
                        instances: 1,
                        exec_mode: 'fork_mode',
                        namespace: 'dev', // Environment namespace
                        env: {
                                PORT: 8104,
                                NODE_ENV: 'development'
                        },
                        env_production: {
                                NODE_ENV: 'production',
                        },
                        env_development: {
                                NODE_ENV: 'development',
                        },
                }
	]
};
