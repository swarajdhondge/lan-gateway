# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.2] - 2025-12-08

### Fixed
- Restored automatic port fallback mechanism (was accidentally removed in 1.0.1)
- Gateway now correctly tries next available port when specified port is busy

## [1.0.1] - 2025-12-08

### Fixed
- Fixed missing `spawn()` call that prevented services from starting automatically
- Fixed missing `startAllGateways()` function that caused startup failures
- Removed duplicate `return` statement in service validation
- Simplified port detection logic for better reliability

### Changed
- Improved error messages for service startup failures
- Enhanced logging output for multi-app startup

### Documentation
- Added troubleshooting section for Windows permission issues
- Documented antivirus blocking issues (Quick Heal, etc.)

### Package
- Added `proxy-config.json` to `.npmignore` (user configs not included in package)

## [1.0.0] - 2024-11-29

### Added
- Initial release of LAN Gateway
- Multi-app support with auto-port assignment (9000, 9001, 9002...)
- HTTPS with self-signed certificates
- Auto-start services with `startCommand`
- Path-based routing within each app
- CLI commands: `init`, `start`, `--version`, `--help`
- WebSocket support for real-time apps
- Health checks before routing traffic
- Graceful shutdown with Ctrl+C

### Features
- Access localhost services from any device on WiFi
- No internet exposure (stays on local network)
- Configurable verbosity levels (quiet, normal, verbose)
- Automatic certificate generation and caching
- Support for multiple network adapters

[1.0.2]: https://github.com/swarajdhondge/lan-gateway/compare/v1.0.1...v1.0.2
[1.0.1]: https://github.com/swarajdhondge/lan-gateway/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/swarajdhondge/lan-gateway/releases/tag/v1.0.0
