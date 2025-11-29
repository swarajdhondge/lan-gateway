#!/usr/bin/env node

const path = require('path');
const fs = require('fs');
const chalk = require('chalk');

const command = process.argv[2];

if (command === 'init') {
  // Create proxy-config.json in current directory
  const configPath = path.join(process.cwd(), 'proxy-config.json');

  if (fs.existsSync(configPath)) {
    console.log(chalk.yellow('proxy-config.json already exists!'));
    process.exit(1);
  }

  const template = {
    apps: [
      {
        name: "my-app",
        gatewayPort: "",
        healthCheckTimeout: 10,
        verbosity: "normal",
        services: {
          "my-service": {
            enabled: true,
            url: "http://localhost:3000",
            path: "/",
            startCommand: "",
            workingDirectory: ""
          }
        }
      }
      // Uncomment to add another app:
      // {
      //     name: "app-2",
      //     gatewayPort: "",
      //     healthCheckTimeout: 10,
      //     verbosity: "normal",
      //     services: {
      //         "service-2": {
      //             enabled: true,
      //             url: "http://localhost:8080",
      //             path: "/",
      //             startCommand: "",
      //             workingDirectory: ""
      //         }
      //     }
      // }
    ]
  };

  fs.writeFileSync(configPath, JSON.stringify(template, null, 4));
  console.log(chalk.green('✓ Created proxy-config.json'));
  console.log('');
  console.log(chalk.cyan('Next steps:'));
  console.log('');
  console.log('1. Edit proxy-config.json:');
  console.log(chalk.gray('   - Change app/service names to something meaningful'));
  console.log(chalk.gray('   - Set the correct URL where your service runs'));
  console.log(chalk.gray('   - Set the path (e.g., "/" for frontend, "/api" for backend)'));
  console.log(chalk.gray('   - Leave gatewayPort empty for auto-assign (9000, 9001, etc.)'));
  console.log(chalk.gray('   - Optional: Add startCommand to auto-start your service'));
  console.log(chalk.gray('   - Optional: Set workingDirectory if using startCommand'));
  console.log('');
  console.log('2. Add to .gitignore:');
  console.log(chalk.gray('   .gateway-cert/'));
  console.log('');
  console.log('3. Start the gateway:');
  console.log(chalk.gray('   lan-gateway start'));
  console.log('');
  console.log(chalk.gray('Tip: Gateway auto-closes ports when stopped with Ctrl+C'));

} else if (command === 'start' || !command) {
  // Start the gateway
  require('../lib/gateway.js');

} else if (command === '--version' || command === '-v') {
  const pkg = require('../package.json');
  console.log(pkg.version);

} else if (command === '--help' || command === '-h') {
  console.log(`
${chalk.cyan('LAN Gateway')} - Share localhost over WiFi

${chalk.bold('Usage:')}
  lan-gateway [command]

${chalk.bold('Commands:')}
  start          Start the gateway (default)
  init           Create proxy-config.json template
  --version, -v  Show version
  --help, -h     Show this help

${chalk.bold('Examples:')}
  lan-gateway init       Create config file
  lan-gateway start      Start gateway
  lan-gateway            Start gateway (default)
`);
} else {
  console.log(chalk.red(`Unknown command: ${command}`));
  console.log(chalk.gray('Run "lan-gateway --help" for usage'));
  process.exit(1);
}
