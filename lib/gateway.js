const https = require('https');
const httpProxy = require('http-proxy');
const chalk = require('chalk');
const fs = require('fs');
const path = require('path');
const selfsigned = require('selfsigned');
const { detect: detectPort } = require('detect-port');
const spawn = require('cross-spawn');
const axios = require('axios');

// ============================================================================
// CONFIGURATION
// ============================================================================

const CONFIG_PATH = path.join(process.cwd(), 'proxy-config.json');
let config;

try {
    const rawConfig = fs.readFileSync(CONFIG_PATH, 'utf8');
    config = JSON.parse(rawConfig);
} catch (err) {
    console.error(chalk.red('❌ Config Error: Failed to load proxy-config.json'));
    console.error(chalk.gray(`   → ${err.message}`));
    console.error(chalk.yellow('   → Make sure proxy-config.json exists and is valid JSON'));
    process.exit(1);
}

// Validate config structure
if (!config.apps || !Array.isArray(config.apps)) {
    console.error(chalk.red('❌ Config Error: "apps" array is required'));
    console.error(chalk.yellow('   → Config must have an "apps" array with at least one app'));
    process.exit(1);
}

if (config.apps.length === 0) {
    console.error(chalk.red('❌ Config Error: No apps defined'));
    console.error(chalk.yellow('   → Add at least one app in the "apps" array'));
    process.exit(1);
}

// Validate each app
config.apps.forEach((app, index) => {
    if (!app.name) {
        console.error(chalk.red(`❌ Config Error: App at index ${index} is missing "name"`));
        process.exit(1);
    }
    if (!app.services || Object.keys(app.services).length === 0) {
        console.error(chalk.red(`❌ Config Error: App "${app.name}" has no services`));
        process.exit(1);
    }
});

// Check for duplicate app names
const appNames = config.apps.map(app => app.name);
const duplicates = appNames.filter((name, index) => appNames.indexOf(name) !== index);
if (duplicates.length > 0) {
    console.error(chalk.red(`❌ Config Error: Duplicate app names: ${duplicates.join(', ')}`));
    process.exit(1);
}

// ============================================================================
// PORT ASSIGNMENT
// ============================================================================

function assignPorts(apps) {
    let nextAutoPort = 9000;
    const assignedPorts = new Set();

    return apps.map(app => {
        let port;

        if (app.gatewayPort && app.gatewayPort !== "") {
            // Use specified port
            port = parseInt(app.gatewayPort);
            if (isNaN(port) || port < 1 || port > 65535) {
                console.error(chalk.red(`❌ Invalid port for app "${app.name}": ${app.gatewayPort}`));
                process.exit(1);
            }
        } else {
            // Auto-assign port
            while (assignedPorts.has(nextAutoPort)) {
                nextAutoPort++;
            }
            port = nextAutoPort;
            nextAutoPort++;
        }

        // Check for conflicts
        if (assignedPorts.has(port)) {
            console.error(chalk.red(`❌ Port conflict: ${port} is assigned to multiple apps`));
            process.exit(1);
        }

        assignedPorts.add(port);
        return { ...app, assignedPort: port };
    });
}

const appsWithPorts = assignPorts(config.apps);

// ============================================================================
// LOGGING
// ============================================================================

function createLogger(appName, verbosity) {
    const prefix = `[Gateway:${appName}]`;

    return {
        quiet: (msg) => {
            if (verbosity === 'quiet') console.log(msg);
        },
        normal: (msg) => {
            if (verbosity === 'normal' || verbosity === 'verbose') console.log(msg);
        },
        verbose: (msg) => {
            if (verbosity === 'verbose') console.log(msg);
        },
        error: (msg) => {
            console.error(msg);
        },
        prefix
    };
}

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

async function findAvailablePort(startPort) {
    // Use detect-port to find next available port if startPort is busy
    const availablePort = await detectPort(startPort);
    return availablePort;
}

async function checkHealth(url, timeout = 10) {
    const startTime = Date.now();
    const retryInterval = 2000;
    const timeoutMs = timeout * 1000;

    while (Date.now() - startTime < timeoutMs) {
        try {
            await axios.get(url, { timeout: 3000, validateStatus: () => true });
            return true;
        } catch (err) {
            await new Promise(resolve => setTimeout(resolve, retryInterval));
        }
    }

    return false;
}

function getServiceColor(index) {
    const colors = ['blue', 'green', 'magenta', 'cyan', 'yellow'];
    return colors[index % colors.length];
}

// ============================================================================
// SERVICE MANAGEMENT
// ============================================================================

const childProcesses = [];

function startService(serviceName, service, color, log) {
    return new Promise((resolve) => {
        const { startCommand, workingDirectory } = service;

        if (!startCommand) {
            resolve(false);
            return;
        }

        if (!workingDirectory) {
            log.error(chalk.red(`   ❌ Service "${serviceName}" has startCommand but no workingDirectory`));
            resolve(false);
            return;
        }

        if (!fs.existsSync(workingDirectory)) {
            log.error(chalk.red(`   ❌ Working directory does not exist: ${workingDirectory}`));
            resolve(false);
            return;
        }

        // Parse the command and spawn the child process
        const parts = startCommand.split(' ');
        const cmd = parts[0];
        const args = parts.slice(1);

        const child = spawn(cmd, args, {
            cwd: workingDirectory,
            stdio: ['ignore', 'pipe', 'pipe'],
            shell: true
        });

        childProcesses.push({ name: serviceName, process: child });

        child.stdout.on('data', (data) => {
            log.verbose(chalk[color](`   [${serviceName}] ${data.toString().trim()}`));
        });

        child.stderr.on('data', (data) => {
            log.verbose(chalk[color](`   [${serviceName}] ${data.toString().trim()}`));
        });

        child.on('error', (err) => {
            log.error(chalk.red(`   ❌ [${serviceName}] Process error: ${err.message}`));
        });

        child.on('exit', (code) => {
            if (code !== 0 && code !== null) {
                log.error(chalk.red(`   ❌ [${serviceName}] Process exited with code ${code}`));
            }
        });

        log.normal(chalk[color](`   [${serviceName}] ⏳ Waiting for service to be ready...`));
        resolve(true);
    });
}

async function ensureServiceReady(serviceName, service, color, log, healthCheckTimeout) {
    const { url } = service;

    const isRunning = await checkHealth(url, 2);
    if (isRunning) {
        log.normal(chalk[color](`   [${serviceName}] ✅ Already running at ${url}`));
        return true;
    }

    const started = await startService(serviceName, service, color, log);
    if (!started) {
        if (service.startCommand) {
            log.error(chalk.red(`   ❌ [${serviceName}] Failed to start`));
            return false;
        } else {
            log.normal(chalk.yellow(`   ⚠️  [${serviceName}] Not running at ${url}`));
            log.normal(chalk.yellow(`       Please start it manually or add startCommand to config`));
            return false;
        }
    }

    const isHealthy = await checkHealth(url, healthCheckTimeout);
    if (isHealthy) {
        log.normal(chalk[color](`   [${serviceName}] ✅ Ready at ${url}`));
        return true;
    } else {
        log.error(chalk.red(`   ❌ [${serviceName}] Health check timeout after ${healthCheckTimeout}s`));
        log.error(chalk.yellow(`       Service may still be starting. Check the logs above.`));
        return false;
    }
}

// ============================================================================
// GATEWAY SERVER (PER APP)
// ============================================================================

async function startGatewayForApp(app) {
    const verbosity = app.verbosity || 'normal';
    const healthCheckTimeout = app.healthCheckTimeout || 10;
    const log = createLogger(app.name, verbosity);

    const enabledServices = Object.entries(app.services).filter(([_, svc]) => svc.enabled);

    if (enabledServices.length === 0) {
        log.error(chalk.red(`${log.prefix} No services enabled`));
        return false;
    }

    log.normal(chalk.cyan(`${log.prefix} Starting...`));
    log.normal('');
    log.normal(chalk.cyan(`${log.prefix} Configuration:`));
    log.normal(`${log.prefix}   Port: ${app.assignedPort}${app.gatewayPort ? '' : ' (auto-assigned)'}`);
    log.normal(`${log.prefix}   Services: ${enabledServices.length} enabled`);
    log.normal(`${log.prefix}   Verbosity: ${verbosity}`);
    log.normal('');

    const actualPort = await findAvailablePort(app.assignedPort);
    if (actualPort !== app.assignedPort) {
        log.normal(chalk.yellow(`${log.prefix} Port ${app.assignedPort} busy, using ${actualPort}`));
    }

    log.normal(chalk.cyan(`${log.prefix} Starting services...`));
    log.normal('');

    const serviceResults = {};
    for (let i = 0; i < enabledServices.length; i++) {
        const [serviceName, service] = enabledServices[i];
        const color = getServiceColor(i);
        const ready = await ensureServiceReady(serviceName, service, color, log, healthCheckTimeout);
        serviceResults[serviceName] = ready;
        log.normal('');
    }

    log.normal(chalk.gray('━'.repeat(60)));

    const readyServices = Object.entries(serviceResults).filter(([_, ready]) => ready);
    if (readyServices.length === 0) {
        log.error(chalk.red(`${log.prefix} No services are ready. Cannot start gateway.`));
        return false;
    }

    log.normal(chalk.green(`${log.prefix} ${readyServices.length}/${enabledServices.length} services ready`));
    log.normal('');

    const proxy = httpProxy.createProxyServer({ secure: false });

    proxy.on('error', (err, req, res) => {
        log.verbose(chalk.red(`${log.prefix} Proxy error on ${req.url}: ${err.message}`));
        if (!res.headersSent) {
            res.writeHead(502, { 'Content-Type': 'text/plain' });
            res.end('Bad Gateway: Could not connect to target service.');
        }
    });

    const certDir = path.join(process.cwd(), '.gateway-cert');
    const certPath = path.join(certDir, 'cert.pem');
    const keyPath = path.join(certDir, 'key.pem');

    let sslOptions;

    if (fs.existsSync(certPath) && fs.existsSync(keyPath)) {
        log.verbose(chalk.gray(`${log.prefix} Using existing SSL certificate...`));
        sslOptions = {
            key: fs.readFileSync(keyPath, 'utf8'),
            cert: fs.readFileSync(certPath, 'utf8')
        };
    } else {
        log.verbose(chalk.gray(`${log.prefix} Generating new SSL certificate...`));
        const attrs = [{ name: 'commonName', value: 'localhost' }];
        const pems = selfsigned.generate(attrs, { days: 365 });

        if (!fs.existsSync(certDir)) {
            fs.mkdirSync(certDir, { recursive: true });
        }

        fs.writeFileSync(keyPath, pems.private);
        fs.writeFileSync(certPath, pems.cert);

        sslOptions = {
            key: pems.private,
            cert: pems.cert
        };

        log.verbose(chalk.green(`${log.prefix} ✅ Certificate saved to .gateway-cert/`));
    }

    const os = require('os');
    const interfaces = os.networkInterfaces();
    const lanIps = [];

    for (const name of Object.keys(interfaces)) {
        for (const iface of interfaces[name]) {
            if (iface.family === 'IPv4' && !iface.internal) {
                lanIps.push({ ip: iface.address, adapter: name });
            }
        }
    }

    if (lanIps.length === 0) {
        lanIps.push({ ip: '127.0.0.1', adapter: 'localhost' });
    }

    const server = https.createServer(sslOptions, (req, res) => {
        const sortedServices = enabledServices
            .filter(([name, _]) => serviceResults[name])
            .sort((a, b) => b[1].path.length - a[1].path.length);

        const match = sortedServices.find(([_, svc]) => req.url.startsWith(svc.path));

        if (!match) {
            res.statusCode = 404;
            res.end('Not Found: No matching route configured.');
            return;
        }

        const [serviceName, service] = match;
        const time = new Date().toLocaleTimeString();
        log.verbose(`[${chalk.gray(time)}] ${chalk.blue(req.method)} ${req.url} → ${chalk.yellow(service.url)}`);

        proxy.web(req, res, {
            target: service.url,
            changeOrigin: true,
            ws: true
        });
    });

    server.on('upgrade', (req, socket, head) => {
        const sortedServices = enabledServices
            .filter(([name, _]) => serviceResults[name])
            .sort((a, b) => b[1].path.length - a[1].path.length);

        const match = sortedServices.find(([_, svc]) => req.url.startsWith(svc.path));

        if (match) {
            const [_, service] = match;
            proxy.ws(req, socket, head, {
                target: service.url,
                changeOrigin: true
            });
        } else {
            socket.destroy();
        }
    });

    return new Promise((resolve) => {
        server.listen(actualPort, '0.0.0.0', () => {
            log.normal(chalk.green(`${log.prefix} Gateway started successfully`));
            log.normal('');

            log.normal(chalk.cyan(`${log.prefix} Routes:`));
            enabledServices
                .filter(([name, _]) => serviceResults[name])
                .forEach(([name, service]) => {
                    log.normal(`${log.prefix}   ${service.path.padEnd(15)} -> ${name} (${service.url})`);
                });

            log.normal('');
            log.normal(chalk.cyan(`${log.prefix} Access URLs:`));
            lanIps.forEach(({ ip, adapter }) => {
                log.normal(chalk.green(`${log.prefix}   https://${ip}:${actualPort}`) + chalk.gray(` (${adapter})`));
            });

            log.normal('');
            log.normal(chalk.gray(`${log.prefix} Note: Accept security warning on first visit`));
            log.normal('');

            resolve(true);
        });

        server.on('error', (e) => {
            if (e.code === 'EADDRINUSE') {
                log.error(chalk.red(`${log.prefix} ❌ Port ${actualPort} is already in use!`));
            } else {
                log.error(chalk.red(`${log.prefix} ❌ Error starting gateway: ${e.message}`));
            }
            resolve(false);
        });
    });
}

// ============================================================================
// MULTI-GATEWAY STARTUP
// ============================================================================

async function startAllGateways() {
    console.log(chalk.cyan('╔════════════════════════════════════════════════════════════╗'));
    console.log(chalk.cyan('║') + chalk.bold('              LAN Gateway - Multi-App Mode                  ') + chalk.cyan('║'));
    console.log(chalk.cyan('╚════════════════════════════════════════════════════════════╝'));
    console.log('');

    const results = [];

    for (const app of appsWithPorts) {
        const success = await startGatewayForApp(app);
        results.push({ name: app.name, success, port: app.assignedPort });
    }

    console.log(chalk.gray('═'.repeat(60)));
    console.log('');
    console.log(chalk.cyan('[Gateway] Summary:'));

    results.forEach(({ name, success, port }) => {
        if (success) {
            console.log(chalk.green(`   ✅ ${name} → https://0.0.0.0:${port}`));
        } else {
            console.log(chalk.red(`   ❌ ${name} failed to start`));
        }
    });

    console.log('');
    console.log(chalk.yellow('[Gateway] Press Ctrl+C to stop all services'));
    console.log('');
}

// ============================================================================

function cleanup() {
    console.log('');
    console.log(chalk.yellow('[Gateway] 🛑 Shutting down gracefully...'));
    console.log('');

    if (childProcesses.length > 0) {
        console.log(chalk.cyan('[Gateway] Stopping services...'));
        childProcesses.forEach(({ name, process }) => {
            try {
                process.kill();
                console.log(chalk.green(`[Gateway]    ✅ [${name}] Stopped`));
            } catch (err) {
                console.log(chalk.yellow(`[Gateway]    ⚠️  [${name}] ${err.message}`));
            }
        });
    }

    console.log('');
    console.log(chalk.green('[Gateway] 👋 All services stopped. Goodbye!'));
    process.exit(0);
}

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);

// ============================================================================
// START
// ============================================================================

startAllGateways().catch(err => {
    console.error(chalk.red('[Gateway] ❌ Fatal Error:'));
    console.error(chalk.red(`   ${err.message}`));
    cleanup();
});