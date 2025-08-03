# PM2 DevOps Utilities Suite

A comprehensive collection of PM2 wrapper utilities designed for DevOps workflows, providing enhanced process management, ecosystem configuration editing, intelligent port management, and robust synchronization capabilities.

## 🚀 Overview

This suite provides five powerful utilities that extend PM2's functionality:

- **pm2-status.js** - Enhanced PM2 status viewer with interactive shell *(supports interactive mode)*
- **pm2-config.js** - Ecosystem configuration editor with TUI support *(command-line tool)*
- **pm2-which.js** - Detailed process information and project analysis *(command-line tool)*
- **pm2-reload.js** - Ecosystem synchronization and reload management *(supports interactive mode)*
- **pm2-port.js** - Comprehensive port scanning and management *(command-line tool)*

**Note**: Only `pm2-status.js` and `pm2-reload.js` support interactive shell modes and shell switching. The other utilities are command-line tools that execute and exit.

### 🔀 Interactive vs Command-Line Modes

#### Interactive Utilities
- **pm2-status.js** - Full interactive shell with file operations, navigation, and PM2 management
- **pm2-reload.js** - Interactive sync and reload management with command prompt

#### Command-Line Utilities  
- **pm2-config.js** - TUI-based ecosystem editor (runs dialog interface, then exits)
- **pm2-which.js** - Process information tool (shows output, then exits)
- **pm2-port.js** - Port management tool (dialog interface for port operations, then exits)

## 📦 Installation & Alias Setup

The utilities are designed to work through a PM2 alias wrapper that intercepts specific commands:

```bash
# Create the PM2 alias script at /usr/local/bin/pm2
sudo nano /usr/local/bin/pm2
```

```bash
#!/bin/bash

if [ "$1" = "status" ]; then
    /usr/local/bin/pm2-status.js "${@:2}"
elif [ "$1" = "startOrReload" ]; then
    /usr/local/bin/pm2-reload.js "${@:2}"
elif [ "$1" = "sync" ]; then
    /usr/local/bin/pm2-reload.js "${@:2}"
elif [ "$1" = "config" ]; then
    /usr/local/bin/pm2-config.js "${@:2}"
elif [ "$1" = "port" ]; then
    /usr/local/bin/pm2-port.js "${@:2}"
elif [ "$1" = "which" ]; then
    /usr/local/bin/pm2-which.js "${@:2}"
elif [ "$1" = "where" ]; then
    /usr/local/bin/pm2-which.js "${@:2}"
elif [ "$1" = "locate" ]; then
    /usr/local/bin/pm2-which.js "${@:2}"
else
    # Call the real pm2 from its actual location
    $(which -a pm2 | grep -v /usr/local/bin/pm2 | head -1) "$@"
fi
```

```bash
# Make executable
sudo chmod +x /usr/local/bin/pm2

# Copy utility scripts to /usr/local/bin/ and make executable
sudo cp pm2-*.js /usr/local/bin/
sudo chmod +x /usr/local/bin/pm2-*.js
```

## 🔧 Dependencies

Some utilities require additional system dependencies:

```bash
# For Dialog TUI interfaces (pm2-config.js, pm2-port.js)
sudo apt-get install dialog  # Ubuntu/Debian
sudo yum install dialog      # CentOS/RHEL
brew install dialog          # macOS

# For enhanced functionality
npm install -g inquirer      # Optional: For enhanced interactive prompts
```

---

## 📊 pm2-status.js - Enhanced Status Viewer

An advanced PM2 status viewer with responsive layouts, interactive navigation, and integrated file operations.

### Usage

```bash
# Via alias (recommended)
pm2 status [options]

# Direct execution
pm2-status.js [options]
```

### Command Line Options

| Option | Description |
|--------|-------------|
| `--interactive`, `-i` | Launch interactive management mode |
| `--full` | Show all available columns |
| `--compact` | Show minimal columns for narrow terminals |
| `--list-cwd` | Show process commands and navigation hints |
| `--sort <column>` | Sort by column (id, name, status, cpu, memory, etc.) |
| `--no-suggestions` | Hide usage suggestions |

### Interface Screenshots

#### Main Status Table View
![PM2 Status Table](.github/screenshots/pm2-status/Screenshot%202025-08-03%20171550.png)

*The main status interface showing:*
- **Responsive Design**: Automatically detects terminal width (217 chars) and shows optimal columns (14/14)
- **Name Prefix Groups**: Intelligent categorization (Middleware: 3 items, Module: 5 items, App: 3 items, Service: 7 items)  
- **Comprehensive Table**: All process details including id, name, namespace, status, port, cpu, memory, pid, uptime, mode, restarts, version, user, and watching status
- **Multi-Environment Support**: Processes across different namespaces (dev, staging)
- **Usage Hints**: Helpful suggestions for next actions

#### Interactive Help Menu
![Interactive Help](.github/screenshots/pm2-status/Screenshot%202025-08-03%20171748.png)

*Interactive PM2 Management Mode with organized command sections:*
- **PM2 Process Management**: Process control, logs, port manager, config editor
- **Navigation & File Operations**: Directory navigation, file manipulation
- **Git Integration**: Full git command support
- **System Commands**: System utilities and shell switching
- **Tips & Usage**: Contextual help and best practices

#### Contextual Navigation
![Navigation Context](.github/screenshots/pm2-status/Screenshot%202025-08-03%20171906.png)

*Smart process directory navigation:*
- **Process Context Switching**: `cd 10` navigates to process 10's working directory
- **Dynamic Shell Prompt**: Shows current PM2 context (Process 10 - App: Conspact)
- **Directory Intelligence**: Automatically changes to process-specific paths
- **Context Awareness**: Shell prompt updates to reflect current process context

### Interactive Mode Features

When launched with `--interactive`, provides a full shell environment with organized command categories:

#### 📋 PM2 Process Management
- `help/h` - Show this help menu
- `status/stat/list` - Show PM2 status table  
- `i <id>` - Show PM2 info for process ID
- `w/which <id|path>` - Show detailed PM2 process information
- `f [id]` - Flush logs (all or specific ID)
- `l <id>` - Show recent logs for process ID
- `lr <id>` - Show real-time logs (interactive)
- `r <id>` - Reload/restart process ID
- `s <id>` - Start process ID
- `st <id>` - Stop process ID  
- `d <id>` - Delete process ID
- `save` - Save PM2 configuration
- `p/port` - Launch PM2 Port Manager (interactive port scanner)
- `c/config [--dialog|--tui|--ui]` - Interactive ecosystem.config.js editor (inquirer/dialog/basic)

#### 🗂️ Navigation & File Operations  
- `cd [id|path]` - Navigate to PM2 process dir, path, or original dir (no args)
- `ls [id|path]` - List current/process/path directory
- `pwd` - Show current working directory
- `nano <file>` - Edit file with nano (notepad on Windows)
- `cp <src> <dst>` - Copy files/directories
- `mv <src> <dst>` - Move/rename files/directories
- `rm [-r] [-f] <file>` - Remove files/directories
- `mkdir <dir>` - Create directories
- `touch <file>` - Create files or update timestamps

#### 🔄 Git Integration
- `git/g <args>` - Execute git commands with all arguments

#### ⚙️ System Commands
- `cls/clear` - Clear screen
- `test-deps` - Check system dependencies and tools
- `switch-shell/ss` - Interactive shell mode selection menu
- `q` - Quit interactive mode

### Tips & Features

Based on the interactive help system shown in the screenshots:

#### 💡 **Navigation Tips**
- **Process Navigation**: `cd <id>` goes to PM2 process dir, `cd` alone returns to original execution dir
- **Path Support**: Support relative paths like `cd 0/src` or `ls ../logs`  
- **PM2 Paths**: mkdir/touch/cd support PM2 IDs (e.g., `mkdir 0/logs`, `touch 1/config.json`)
- **File Operations**: All paths resolved relative to current directory context

#### 🔧 **Command Features**
- **rm flags**: `-r` for recursive, `-f` for force (no confirmation)
- **Tab Completion**: Press TAB to see options. cd shows only directories
- **Git Integration**: Use `git` or `g` to run git commands with full interactive support

#### 📊 **Display Features**  
- **Responsive Design**: Automatically detects terminal width and adjusts columns
- **Name Prefix Groups**: Intelligent categorization of processes by type
- **Multi-Environment**: Support for different namespaces (dev, staging, production)
- **Context Awareness**: Shell prompt updates to show current PM2 process context

---

## ⚙️ pm2-config.js - Ecosystem Configuration Editor

A powerful ecosystem.config.js editor with multiple UI modes including dialog-based TUI, inquirer prompts, and basic console interface.

### Usage

```bash
# Via alias (recommended)
pm2 config [options] [config_path]

# Direct execution
pm2-config.js [options] [config_path]
```

### Command Line Options

| Option | Description |
|--------|-------------|
| `--dialog` | Use dialog-based TUI interface (requires dialog) |
| `--tui` | Force dialog TUI mode |
| `--ui` | Force dialog TUI mode |
| `--inquirer` | Use inquirer-based prompts |
| `--basic` | Use basic console interface |
| `<config_path>` | Specify custom ecosystem config file path |

### Interface Screenshots

#### Main App Selection Interface
![App Selection](.github/screenshots/pm2-config/Screenshot%202025-08-03%20172007.png)

*Main ecosystem config editor showing:*
- **App Discovery**: Found 18 apps automatically scanned from ecosystem.config.js
- **App Listing**: Shows app names with instances and namespace information (dev)
- **Navigation**: Select app using arrow keys and choose action
- **Action Buttons**: Edit (modify selected app), Create (add new app), Exit, Save

#### Property Editing Dialog
![Edit App Name](.github/screenshots/pm2-config/Screenshot%202025-08-03%20172020.png)

*Individual property editing with:*
- **Field-specific Editing**: Direct modification of app properties
- **Current Value Display**: Shows existing values for easy editing
- **Input Validation**: Real-time validation of configuration values
- **Simple Navigation**: OK/Cancel options for each property

#### App Property Menu
![Property Selection](.github/screenshots/pm2-config/Screenshot%202025-08-03%20172029.png)

*Complete property editing menu offering:*
- **App Name**: Edit application identifier
- **Script Path**: Modify entry point script
- **Working Directory**: Set execution directory
- **Instances**: Configure instance count
- **Execution Mode**: Set fork_mode or cluster mode
- **Namespace**: Assign environment namespace
- **Node Environment**: Configure development/production
- **Metadata**: Optional fields for documentation

#### Add New Application Form
![Add New App](.github/screenshots/pm2-config/Screenshot%202025-08-03%20172117.png)

*Comprehensive new application creation with:*
- **Required Fields**: App Name, Script Path, Working Directory
- **Advanced Options**: Instances, Execution Mode, Namespace
- **Environment Settings**: Node Environment configuration
- **Metadata Fields**: Name, Type, Used By, Base URL for documentation
- **Form Validation**: Real-time validation of all inputs

#### Generated Configuration
![Generated Config](.github/screenshots/pm2-config/Screenshot%202025-08-03%20172147.png)

*Final ecosystem.config.js output showing:*
- **JSON Structure**: Properly formatted PM2 configuration
- **Metadata Comments**: Inline documentation for apps
- **Environment Variables**: Configured environment settings
- **Multiple Apps**: Support for complex multi-app configurations

### Features

#### Multi-Interface Support
1. **Dialog TUI Mode** (requires `dialog` package)
   - Full terminal UI with menus and forms as shown in screenshots
   - Mouse and keyboard navigation
   - Visual app selection and editing with custom buttons

2. **Inquirer Mode** (requires `inquirer` package)
   - Interactive prompts with validation
   - Autocomplete and selection lists
   - Enhanced user experience

3. **Basic Mode** (fallback)
   - Simple console-based interface
   - Works without additional dependencies
   - Keyboard input only

#### Configuration Management
- **App Discovery**: Automatically scans for ecosystem.config.js files
- **App Editing**: Modify all PM2 app properties (name, script, port, env, etc.)
- **App Creation**: Add new applications with comprehensive metadata
- **Validation**: Real-time validation of configuration values
- **Backup**: Automatic backup before modifications
- **Metadata Support**: Comments and documentation fields

### Example Usage

```bash
# Launch with auto-detected interface
pm2 config

# Force dialog TUI mode (as shown in screenshots)
pm2 config --dialog

# Edit specific config file
pm2 config /path/to/custom/ecosystem.config.js --tui
```

---

## 🔍 pm2-which.js - Process Information & Analysis

Detailed PM2 process information tool with comprehensive project analysis, git integration, and flexible output formats.

### Usage

```bash
# Via alias (recommended)
pm2 which [search_term] [options]
pm2 where [search_term] [options]  # alias
pm2 locate [search_term] [options] # alias

# Direct execution
pm2-which.js [search_term] [options]
```

### Command Line Options

| Option | Description |
|--------|-------------|
| `<id>` | Direct PM2 ID lookup (e.g., 0, 1, 2) |
| `<path>` | Path search with fuzzy matching |
| `<name>` | PM2 process name search |
| `--namespace <ns>` | Filter by namespace |
| `--json` | Output in JSON format |
| `--extract <path>` | Extract specific data using dot notation |
| `--fast` | Skip expensive operations for faster execution |
| `--help` | Show help information |

### Interface Screenshot

#### Detailed Process Analysis
![PM2 Which Output](.github/screenshots/pm2-which/Screenshot%202025-08-03%20172930.png)

*Comprehensive process information display for `pm2 which 10`:*
- **Code Conspact**: Visual header showing the application being analyzed
- **PM2 Section**: Complete process details (ID: 10, Name: App: Conspact, Status: online, Port: 9000, Namespace: staging, PID: 44288, Uptime: 5h, CPU: 0.3%, Memory: 161MB)
- **Project Section**: Smart analysis showing project type (Node.js), dependencies (29 packages including dotenv, cors, prisma, jest), file structure analysis
- **Files Analysis**: Detailed breakdown including .env (3.19 kB), package.json (649.07 MB), directories (public, dist, node_modules)
- **Directory Section**: Path (/var/www/staging/conspact), size (548.78 MB), file/folder counts (439 files, 62 folders), timestamps
- **Git Integration**: Repository info (liteBE), GitHub URL, branch (staging), commit details (279dev), author info, comprehensive git statistics

### Output Sections

Each process displays information in organized sections:

#### PM2 Section
- Process ID, name, status, namespace
- PID, port, uptime, CPU, memory usage
- Restart count and error information

#### Project Section  
- Smart project type detection
- Package.json analysis
- Dependency information
- File structure overview

#### Directory Section
- Working directory path
- Build directory detection
- Size calculations
- File/folder counts and timestamps

#### Git Section
- Repository information
- Branch details and commit info
- Statistics and remote information

### Example Usage

```bash
# Show details for PM2 process ID 0
pm2 which 0

# Find processes in specific directory
pm2 which /var/www/projectA

# Search by process name
pm2 which myapp

# Show all processes in 'dev' namespace
pm2 which --namespace dev

# JSON output for automation
pm2 which 0 --json

# Extract specific data
pm2 which 0 --json --extract "pm2.name"
pm2 which 0 --json --extract "project.dependencies"
pm2 which 0 --json --extract "git.branch"
```

### Performance Modes

| Mode | Execution Time | Use Case |
|------|----------------|----------|
| **Full Detail** | 3-6s | Complete analysis with all data |
| **Section Optimized** | <1.5s | Specific section extraction |
| **Ultra-Fast** | <500ms | PM2 field extractions only |
| **Fast Mode** | 2-3s | Explicitly enabled with `--fast` |

### Real-World Example Output

Based on the actual interface shown in the screenshot:

```bash
pm2 which 10
```

**Output (as shown in screenshot):**

```
Code Conspact

PM2
─────────────────────────────────────────────────────
ID                     10
Name                   App: Conspact  
Status                 online
Port                   9000
Namespace              staging
PID                    44288
Uptime                 5h
CPU                    0.3%
Memory                 161mb

Project
─────────────────────────────────────────────────────
Name                   starter
Size                   1.04 MB
Type                   Node.js
Categories             Backend, RESTful APIs, Database
Packages               dotenv@16.0.0, prisma@5.6.0, jest@29.5.0,
                       typescript@5.1.3, @types/node@20.3.1, eslint@8.42.0, +23
                       more

Files (.env)           3.19 kB → /var/www/staging/conspact/.env
Files (package.json)   3.19 kB → /var/www/staging/conspact/package.json
Directory (build/dist) 597 kB → /var/www/staging/conspact/public
Directory (uploads)    649.07 MB → /var/www/staging/conspact/public
Directory (node_modules) 39.62 MB → /var/www/staging/conspact/node_modules

Directory
─────────────────────────────────────────────────────
Path                   /var/www/staging/conspact
Size                   548.78 MB
Files                  439
Folders                62
Date Created           9 months ago
Last Modified          4 days ago

Git
─────────────────────────────────────────────────────
Repository Title       liteBE
Repository URL          git@github.com:PrecisionPartner/liteBE.git
Repository CI/CD        GitHub Actions (1 workflow: main.yml)
Branch                  staging
Commit                  279dev
Commit Message          Merge pull request #73 from PrecisionPartner/dev
Author                  AzzamyDev
Date                    10 weeks ago
Total Commits           418
Total Branches          5
List Branches           0.1.0, 0.1.0-staging, 0.1.1, 0.1.1-staging, 0.1.2

Use --help for usage information
```

---

## 🔄 pm2-reload.js - Ecosystem Synchronization

Ecosystem configuration synchronization and reload management tool that compares ecosystem.config.js files with running PM2 processes.

### Usage

```bash
# Via alias (recommended)
pm2 sync [config_path] [--sync]
pm2 startOrReload [config_path] [--sync]

# Direct execution
pm2-reload.js [config_path] [--sync]
```

### Command Line Options

| Option | Description |
|--------|-------------|
| `<config_path>` | Specify ecosystem config file path |
| `--sync` | Automatically sync new apps after analysis |
| `--help`, `-h` | Show help information |

### Interface Screenshots

#### Main PM2 Reload Helper Interface
![PM2 Reload Helper](.github/screenshots/pm2-reload/Screenshot%202025-08-03%20172327.png)

*Complete ecosystem synchronization interface showing:*
- **Responsive Design**: Terminal width detection (120 chars) with optimized 9/14 columns
- **Name Prefix Groups**: Intelligent categorization (Middleware: 3, Module: 5, App: 3, Service: 7 items)
- **PM2 Status Table**: Complete process overview with all running applications
- **Ecosystem Analysis**: Automatic scanning for ecosystem.config.js files
- **Configuration Comparison**: Real-time analysis showing new applications vs running PM2 processes
- **Status Summary**: Online/Offline/Error/New application counts
- **Interactive Shell**: Command prompt ready for ecosystem management

#### Sync Command Execution
![Sync Execution](.github/screenshots/pm2-reload/Screenshot%202025-08-03%20172340.png)

*Real-time sync process execution:*
- **Validation Process**: "Syncing 1 new app..." with configuration validation
- **Error Handling**: Working directory validation with clear error messages
- **Smart Validation**: Prevents starting applications with configuration errors
- **Progress Feedback**: Real-time status updates during sync process
- **Error Recovery**: Graceful handling of invalid configurations

#### Interactive Help Menu
![Help Menu](.github/screenshots/pm2-reload/Screenshot%202025-08-03%20172359.png)

*Comprehensive command reference showing:*
- **Process Management**: Start, stop, reload commands with ID support
- **Sync Operations**: Add new apps from ecosystem configuration
- **Configuration Tools**: Direct access to ecosystem config editor
- **Status Commands**: Refresh comparison status with detailed options
- **Navigation**: Shell switching and detailed process information
- **System Commands**: Clear screen, help, and exit options

### Features

#### Configuration Analysis
- **Auto-Discovery**: Scans standard locations for ecosystem.config.js files
- **Comparison Engine**: Compares config definitions with running PM2 processes
- **Status Mapping**: Identifies new, running, stopped, and missing applications
- **Validation**: Validates app configurations before operations

#### Synchronization Workflow
1. **Scan**: Locate ecosystem configuration files
2. **Load**: Parse and validate configuration
3. **Compare**: Compare with current PM2 process list
4. **Analyze**: Identify differences and required actions
5. **Sync**: Add new applications to PM2 (if `--sync` flag used)

### Interactive Commands

When in interactive mode, the following commands are available:

| Command | Description |
|---------|-------------|
| `s/start <id>` | Start PM2 process by ID |
| `st/stop <id>` | Stop PM2 process by ID |
| `r/reload <id\|all>` | Reload process(es) |
| `sy/sync` | Add new apps from ecosystem config |
| `save` | Save current PM2 process list |
| `c/config` | Open ecosystem config editor |
| `stat/status [--full]` | Refresh comparison status |
| `w/which <id\|path>` | Show detailed process info |
| `switch-shell/ss` | Shell mode selection |
| `help` | Show help menu |
| `q/quit/e/exit` | Exit application |

### Real-World Usage Examples

Based on the actual interface shown in screenshots:

#### Main Interface Launch

```bash
pm2 sync
```

**Interface Output (as shown in screenshots):**

```
🔧 PM2 Reload Helper
Terminal width: 120 chars - showing 9/14 columns

Name prefix groups:
  Middleware: 3 items
  Module: 5 items  
  App: 3 items
  Service: 7 items

📊 PM2 Process Status (18 processes)
┌─────┬──────────────────┬───────────┬─────────┬─────────┬─────────┬─────────┐
│ ID  │ Name             │ Namespace │ Status  │ Port    │ CPU     │ Memory  │
├─────┼──────────────────┼───────────┼─────────┼─────────┼─────────┼─────────┤
│ 0   │ Middleware: API  │ dev       │ online  │ 2000    │ 0.1%    │ 71MB    │
│ 1   │ Middleware: Open │ dev       │ online  │ 3001    │ 0.2%    │ 96MB    │
│ ... │ ...              │ ...       │ ...     │ ...     │ ...     │ ...     │
└─────┴──────────────────┴───────────┴─────────┴─────────┴─────────┴─────────┘

Now let's proceed with ecosystem configuration analysis...

🔍 Scanning for ecosystem.config.js files...
Found ecosystem.config.js files:
1. /var/www/ecosystem.config.js ✅
Auto-config: /var/www/ecosystem.config.js
Loading ecosystem config: /var/www/ecosystem.config.js

📋 Configuration vs PM2 Status Analysis
New Applications (Not in PM2) (1):
NEW: Test App (dev) → /var/www/projectA

┌────────┬─────────┬───────┬─────┐
│ Online │ Offline │ Error │ New │
├────────┼─────────┼───────┼─────┤
│   18   │    0    │   0   │  1  │
└────────┴─────────┴───────┴─────┘

💡 New app detected! Run command 'sync' to add them to PM2
Type 'help' to see available commands, 'ss' to change shell mode
Use 'status' to refresh comparison, 'status --full' for detailed view
Use 'sync' to add new apps, 'save' to save PM2 list, 'config' to edit ecosystem.config.js

PM2 Shell | Reload |
```

#### Sync Command Execution

```bash
sync
```

**Sync Process (with validation errors):**

```
📦 Syncing 1 new app ...
Validating configurations ...
⚠️  Error: Working directory does not exist: /var/www/projectA
❌ No valid applications to start. All applications have configuration errors.
   Skipped 1 applications due to validation errors.

PM2 Shell | Reload |
```

### Auto-Sync Mode

When using `--sync` flag, the tool automatically adds new applications:

```bash
# Auto-sync after analysis
pm2 sync --sync

# With specific config file
pm2 sync /path/to/ecosystem.config.js --sync
```

---

## 🔌 pm2-port.js - Comprehensive Port Manager

Advanced port scanning and management tool that detects port usage across multiple sources and provides conflict resolution workflows.

### Usage

```bash
# Via alias (recommended)
pm2 port [options]

# Direct execution
pm2-port.js [options]
```

### Command Line Options

| Option | Description |
|--------|-------------|
| `<port>` | Show details for specific port |
| `--search <port>`, `-s <port>` | Search for port usage |
| `--switch <old> <new>`, `-sw <old> <new>` | Switch PM2 port directly |
| `--help`, `-h` | Show help information |

### Interface Screenshots

#### Initial Port Scanning
![Port Scanning](.github/screenshots/pm2-port/Screenshot%202025-08-03%20172519.png)

*PM2 Port Manager initialization showing:*
- **Multi-Source Scanning**: Checking running Node.js processes, ecosystem.config.js files, .env files, PM2 processes, and system processes
- **Comprehensive Analysis**: Complete port usage discovery across all sources
- **Progress Indicators**: Real-time scanning progress with status updates

#### List Port Analysis
![List Port Analysis](.github/screenshots/pm2-port/Screenshot%202025-08-03%20172636.png)

*System-wide port usage display:*
- **17 Ports Found**: Complete port inventory across all sources
- **Color-Coded Entries**: Different colors for different services/namespaces
- **Project Details**: Port assignments with project names and namespace info
- **Action Buttons**: View Detail, Port of All processes, Search Port, Exit options

#### Port Details
![Port Details](.github/screenshots/pm2-port/Screenshot%202025-08-03%20172539.png)

*Comprehensive port information display:*
- **Project Information**: Port 2000 - Middleware: API Gateway (dev namespace)
- **Resource Usage**: CPU, memory, virtual memory, storage usage, file counts
- **Git Integration**: Branch info, commit history, and repository details
- **Source Discovery**: Shows exact sources where port was found (Process ID, .env files)

#### Port Number Input Dialog
![Edit Port](.github/screenshots/pm2-port/Screenshot%202025-08-03%20172549.png)

*Simple port change interface:*
- **Current Port Display**: Shows existing port 2000
- **New Port Input**: Enter new port number (1-65535)
- **Validation**: Real-time port number validation
- **User-Friendly**: Simple OK/Cancel interface

#### Confirmation Port Changes
![Confirmation Port Changes](.github/screenshots/pm2-port/Screenshot%202025-08-03%20172601.png)

*Detailed workflow preview before execution:*
- **Complete Workflow**: Port change from 2000 to 1000 for "Middleware: API Gateway"
- **Backup Strategy**: Ecosystem.config.js, .env files, build/dist folders, nginx configs
- **Configuration Updates**: All source files and proxy configurations
- **Service Management**: PM2 process handling and nginx service restart
- **Safety Measures**: "All changes are safely backed up before modification"

#### Progress Port Changing
![Progress Port Changing](.github/screenshots/pm2-port/Screenshot%202025-08-03%20172610.png)

*Step-by-step workflow progress:*
- **Step 1/9**: Stopping PM2 Process with real-time progress (11%)
- **Process Status**: "Middleware: API Gateway" being stopped
- **Configuration Saving**: PM2 configuration backup process
- **Progress Bar**: Visual indication of workflow completion

#### Build Script Selection
![Build Script Selection](.github/screenshots/pm2-port/Screenshot%202025-08-03%20172616.png)

*Intelligent build script detection:*
- **Project Path**: /var/www/dev/middlewares/api-gateway
- **Available Scripts**: build, start, dev, Run custom build command, Skip build step
- **Script Intelligence**: Automatically detected from package.json
- **Flexibility**: Option to run custom commands or skip building

#### Continue Rebuilding Project
![Continue Rebuilding Project](.github/screenshots/pm2-port/Screenshot%202025-08-03%20172628.png)

*Automated project rebuilding:*
- **Step 7/9**: Rebuilding Project phase
- **Build Command**: Executing "npm run build"
- **Time Estimation**: "This may take a few minutes..."
- **Progress Tracking**: 78% completion with visual progress bar

#### Workflow Summary - Port Changes
![Workflow Summary](.github/screenshots/pm2-port/Screenshot%202025-08-03%20172636.png)

*Comprehensive workflow completion report:*
- **Execution Summary**: Port changed from 2000 to 1000 in 22 seconds
- **Detailed Steps**: 9 total steps, all successful (9 ✓, 0 ✗, 1 ⚠)
- **Step-by-Step Results**: PM2 process stop, PID cleanup, configuration files, Nginx config, build backup, project build, PM2 restart
- **Report Generation**: Workflow report saved with timestamp

#### Updated Port Details (After changes)
![Updated Port Details](.github/screenshots/pm2-port/Screenshot%202025-08-03%20172707.png)

*Verification of successful port change:*
- **Port 1000 Details**: Same project now running on new port
- **Updated Information**: All details reflecting the port change
- **Resource Monitoring**: Continued tracking of CPU, memory usage
- **Source Verification**: Confirms port change across all sources

#### Nginx Configuration (Auto-pilot)
![Nginx Config](.github/screenshots/pm2-port/Screenshot%202025-08-03%20172754.png)

*Automated nginx configuration updates:*
- **Configuration Files**: Real nginx configuration showing updated port references
- **Proxy Pass Updates**: http://127.0.0.1:1000 reflecting the port change
- **Backup Integration**: Shows backup timestamps and modification tracking
- **Service Integration**: Complete nginx integration with PM2 port changes

#### Port Availability Check
![Port Search](.github/screenshots/pm2-port/Screenshot%202025-08-03%20172720.png)

*Port conflict detection:*
- **Search Results**: Port 1000 is BEING USED
- **PM2 Processes**: Shows "Middleware: API Gateway (NS: dev)"
- **Conflict Warning**: "You cannot use this port until these processes are stopped"
- **User Guidance**: Clear feedback on port availability

#### System-Wide Port Analysis
![All Processes](.github/screenshots/pm2-port/Screenshot%202025-08-03%20172730.png)

*Complete system port usage overview:*
- **PM2 Processes**: 17 PM2 processes with detailed port assignments
- **System Processes**: Additional system processes using ports
- **Process Details**: PM2 IDs, port numbers, service names, namespaces
- **Comprehensive View**: Both PM2-managed and system processes in one interface

### Scanning Sources

The port manager scans multiple sources for comprehensive port analysis as shown in the scanning screenshot:

#### 1. Running Node.js Processes
- System process scanning via `netstat`/`lsof`
- PID to port mapping with process details
- Real-time process resource usage monitoring

#### 2. Ecosystem Configuration Files
- All `ecosystem.config.js` files in project directories
- Port definitions in app configurations with namespace support
- Environment variable port settings across multiple environments

#### 3. Environment Files (.env)
- Comprehensive `.env` file scanning in project directories
- Detects PORT, SERVER_PORT, APP_PORT variables
- Multiple port variable patterns with validation

#### 4. PM2 Process Registry
- Complete PM2 process list with detailed metadata
- Port mappings for running processes with namespace information
- Process status, resource usage, and configuration details

#### 5. System Processes
- All system processes using ports (as shown in system-wide view)
- Non-PM2 processes for complete port inventory
- Process identification and resource monitoring

#### 6. Nginx Configuration Integration
- Automatic nginx configuration file scanning
- Proxy pass port mappings and updates
- Server block analysis with backup and restore capabilities

### Features

#### Interactive Port Management
- **Comprehensive Scanning**: Multi-source port discovery as shown in screenshots
- **Conflict Detection**: Identifies when multiple projects use the same port with detailed conflict analysis
- **Smart Resolution**: Suggests available alternative ports with validation
- **Workflow Automation**: Complete 9-step port change workflow including:
  - PM2 process stopping with progress tracking
  - Configuration file updates (ecosystem.config.js, .env files)
  - Project rebuilding with build script selection
  - Nginx configuration updates
  - PM2 process restarting with validation
  - Comprehensive verification and reporting

#### Advanced Port Change Workflow (9 Steps)
As demonstrated in the progress screenshots:

1. **Stop PM2 Process**: Gracefully stop PM2 process with progress tracking
2. **Node.js PID Cleanup**: Clean up Node.js process identification
3. **Node.js Process Check**: Verify process termination
4. **Configuration Files**: Update ecosystem.config.js and .env files
5. **Nginx Configuration**: Update nginx proxy configurations with backup
6. **Build Backup**: Create backup of build/dist folders
7. **Project Build**: Execute intelligent build scripts (npm run build, custom commands)
8. **PM2 Restart**: Start PM2 process with new port configuration
9. **Verification**: Confirm successful port change and generate workflow report

#### Build Script Intelligence
- **Automatic Detection**: Scans package.json for available build scripts
- **Script Options**: build, start, dev, custom build commands, or skip build
- **Flexibility**: Allows custom build commands for complex projects
- **Progress Tracking**: Real-time build progress with time estimates

### Real-World Usage Examples

Based on the actual interface screenshots, here are the main usage patterns:

#### Complete Port Change Workflow

```bash
# Example: Change port 2000 to 1000 (as shown in screenshots)
pm2 port --switch 2000 1000
```

The workflow executes these steps automatically:
- **Step 1/9**: Stop PM2 Process (with progress tracking)
- **Step 2/9**: Node.js PID Cleanup (PM2 process management)
- **Step 3/9**: Node.js Process Check (verification)
- **Step 4/9**: Configuration Files (ecosystem.config.js + .env updates)
- **Step 5/9**: Nginx Configuration (proxy_pass updates with backup)
- **Step 6/9**: Build Backup (create build_bak folders with timestamps)
- **Step 7/9**: Project Build (npm run build with progress tracking)
- **Step 8/9**: PM2 Restart (restart with new port configuration)
- **Step 9/9**: Verification (confirm port change success)

#### Port Analysis Results

```bash
pm2 port 2000
```

Shows comprehensive project analysis as demonstrated in screenshots:
- **Project**: Middleware: API Gateway (dev namespace)
- **Resource Usage**: CPU 0.1%, Memory 1.2% (71MB), Virtual 1031MB
- **Git Info**: Branch 1.0-staging, commit 10 months ago
- **File System**: 25 files, 8 directories, 99 MB storage
- **Sources Found**: Process ID 44217, .env files with port definitions

#### System-Wide Port Overview

```bash
pm2 port
```

Displays complete port inventory (17 ports found in example):
- **PM2 Processes**: Color-coded by namespace (dev, staging)
- **System Processes**: nginx, systemd-resolve, cupsd, node processes
- **Port Details**: 1000-9200 range with project assignments
- **Quick Actions**: View Detail, Search Port, Show All Processes

#### Port Conflict Detection

```bash
pm2 port --search 1000
```

Results show:
- **Status**: ❌ Port 1000 is BEING USED
- **PM2 Processes**: Middleware: API Gateway (NS: dev)
- **Warning**: "You cannot use this port until these processes are stopped"
- **Actions**: Back, Search again options

### Port Change Example (Real Workflow from Screenshots)

```bash
pm2 port --switch 2000 1000
```

**Actual workflow execution as shown in screenshots:**

```
🔄 Port Change Workflow: 2000 → 1000 (Middleware: API Gateway)

Total execution time: 22 seconds
Total steps: 9
Successful: 9 ✓   Failed: 0 ✗   Skipped: 1 ⚠

Detailed Step Results:
1. Stop PM2 Process: ✓ SUCCESS
   └─ Stopped PM2 ID 0 - "Middleware: API Gateway"
2. Node.js PID Cleanup (PM2): ✓ SUCCESS
   └─ No Node.js PID found in PM2 data
3. Node.js Process Check: ✓ SUCCESS
   └─ Killed process PID 44217
4. Configuration Files: ✓ SUCCESS
   a. .env
5. Nginx Configuration: ✓ SUCCESS
   └─ Updated 1 configuration files
   a. api-dev.konstruksi.ai (1 edits)
   └─ Line 27: Updated port reference
6. Build Backup: ✓ SUCCESS
   └─ Created: build_bak-175421676558
7. Project Build: ✓ SUCCESS
   └─ Command: npm run build
   └─ Output: build
8. PM2 Restart: ✓ SUCCESS

Report Workflow: /var/www/0_workflow-port-changes.175421676549.md
```

**Key Features Demonstrated:**
- **Nginx Integration**: Automatic proxy_pass updates
- **Build Intelligence**: Automatic npm run build execution
- **Backup Safety**: Timestamped backups before changes
- **Progress Tracking**: Real-time progress bars and time estimates
- **Comprehensive Reporting**: Detailed workflow reports saved

### CLI Mode Examples

Based on the actual interface shown in screenshots:

```bash
# Interactive mode (default) - Shows main port overview
pm2 port
# → Displays 17 ports found with PM2 and system processes
# → Options: View Detail, Port of All processes, Search Port, Exit

# Show detailed port information (as demonstrated)
pm2 port 2000
# → Shows: Project info, resource usage, git details, source analysis
# → Actions: OK, Edit Port

# Check if port is available (conflict detection)
pm2 port --search 1000
# → Result: "Port 1000 is BEING USED" with conflict details
# → Shows: PM2 processes using the port, warning messages

# Switch port with complete workflow (9-step process)
pm2 port --switch 2000 1000
# → Executes: 9-step automated workflow with progress tracking
# → Includes: PM2 management, config updates, nginx integration, building
# → Generates: Comprehensive workflow report with timestamps
```

**Interface Features:**
- **Dialog-based TUI**: All interactions use dialog interface (requires `dialog` package)
- **Progress Tracking**: Real-time progress bars for long operations
- **Intelligent Workflows**: Automatic detection of build scripts and configuration files
- **Safety Features**: Comprehensive backups before any modifications
- **Reporting**: Detailed workflow reports saved to files

---

## 🛠️ Advanced Features

### Shell Mode Switching

Only `pm2-status.js` and `pm2-reload.js` support shell mode switching for seamless workflow transitions:

```bash
# Available in interactive modes (pm2-status.js and pm2-reload.js only)
switch-shell
ss

# Shows available shell modes:
# 1. PM2 Status - Advanced process management
# 2. PM2 Reload - Ecosystem sync and management
```

**Note**: `pm2-config.js`, `pm2-which.js`, and `pm2-port.js` are command-line tools and do not support interactive shell modes or shell switching.

### System Dependencies Check

Built-in dependency verification (available in interactive modes only):

```bash
# In pm2-status.js or pm2-reload.js interactive modes
test-deps
```

Checks for:
- Node.js and npm
- PM2 installation
- Dialog utility (for TUI modes)
- Inquirer package (for enhanced prompts)
- Git availability
- System tools (nano, cd, ls, pwd, etc.)

### Integration Workflows

#### Complete DevOps Workflow Example

```bash
# 1. Check current PM2 status (supports interactive mode)
pm2 status --interactive

# 2. In interactive mode, navigate to project and check details
cd 0
pm2 which 0

# 3. Exit interactive mode and edit ecosystem configuration (command-line tool)
exit
pm2 config --dialog

# 4. Sync new configuration (supports interactive mode)
pm2 sync --sync

# 5. Check for port conflicts (command-line tool)
pm2 port

# 6. Switch problematic port (command-line tool)
pm2 port --switch 3000 3001

# 7. Verify everything is working
pm2 status
```

#### Automated Port Management

```bash
# Scan all ports and show conflicts
pm2 port

# Quick port availability check
pm2 port --search 8080

# Automated port switching
pm2 port --switch 5000 5001
```

#### Configuration Management

```bash
# Launch ecosystem editor (command-line TUI tool)
pm2 config --tui

# Compare and sync configurations (can be interactive)
pm2 sync /path/to/ecosystem.config.js --sync

# Check detailed process information (command-line tool)
pm2 which myapp --json --extract "project"
```

## 🎯 Use Cases

### 1. DevOps Port Management
- Scan for port conflicts across development environment
- Automate port changes during deployment
- Monitor port usage across multiple projects

### 2. Ecosystem Configuration Management
- Edit PM2 configurations with visual interfaces
- Sync configurations across environments
- Validate and backup configurations

### 3. Process Monitoring & Analysis
- Detailed process information gathering
- Project structure analysis
- Git integration for development workflows

### 4. Interactive Process Management (pm2-status.js and pm2-reload.js only)
- File operations within PM2 process contexts
- Git commands in project directories  
- System administration with PM2 integration
- Shell mode switching between utilities

## 📝 Tips & Best Practices

### Performance Optimization
- Use `--fast` flag for quick operations
- Leverage JSON output with `--extract` for automation
- Use section-optimized extraction for specific data needs

### Configuration Management
- Keep ecosystem.config.js files in version control
- Use the sync feature to maintain consistency
- Backup configurations before major changes

### Port Management
- Regularly scan for port conflicts
- Use systematic port ranges for different services
- Document port assignments in your team

### Interactive Workflows (pm2-status.js and pm2-reload.js only)
- Use tab completion for command efficiency in interactive modes
- Leverage shell switching between pm2-status and pm2-reload
- Take advantage of contextual navigation (cd to PM2 processes)

## 🔍 Troubleshooting

### Common Issues

#### Dialog Not Found
```bash
# Install dialog utility
sudo apt-get install dialog  # Ubuntu/Debian
sudo yum install dialog      # CentOS/RHEL
brew install dialog          # macOS
```

#### Permission Errors
```bash
# Ensure scripts are executable
sudo chmod +x /usr/local/bin/pm2-*.js

# Check PM2 alias permissions
sudo chmod +x /usr/local/bin/pm2
```

#### Port Scanning Issues
- Ensure proper permissions for network scanning
- On some systems, may require sudo for complete port information
- Check firewall settings if network scanning fails

### Debug Mode

Most utilities support verbose output:

```bash
# Enable debug logging (where available)
DEBUG=pm2-helper pm2 port
```

## 📚 API & Automation

### JSON Output Integration

All utilities support JSON output for automation:

```bash
# Get all process data
pm2 which --json

# Extract specific fields
pm2 which 0 --json --extract "pm2.name"

# Process information for automation
pm2 which myapp --json --extract "project.dependencies" | jq '.production | length'
```

### Shell Integration

```bash
# Use in shell scripts
PM2_STATUS=$(pm2 which 0 --json --extract "pm2.status")
if [ "$PM2_STATUS" = "online" ]; then
    echo "Process is running"
fi

# Port availability check
if pm2 port --search 8080 | grep -q "available"; then
    echo "Port 8080 is available"
fi
```

---

## 🤝 Contributing

This PM2 utility suite is designed to be extensible and customizable for various DevOps workflows. Each utility can be used independently or as part of the integrated suite.

For issues, feature requests, or contributions, please refer to the project repository documentation.

## 📄 License

These utilities are provided as-is for DevOps and system administration purposes. Please ensure compliance with your organization's software policies and PM2's licensing terms.