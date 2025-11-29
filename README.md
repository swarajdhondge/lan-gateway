# LAN Gateway

Share your local dev servers across WiFi without internet exposure.

## Purpose

Access your `localhost` services from any device on your WiFi network via HTTPS. Perfect for testing your web apps on mobile devices, tablets, or other computers on your local network.

## Features

- ✅ **Flexible Service Management** - Share 1 or multiple services (frontend, backend, database, etc.)
- ✅ **Optional Auto-Start** - Automatically start your services or start them manually
- ✅ **Smart Port Management** - Auto-increment if ports are busy
- ✅ **Health Checks** - Verify services are ready before proxying
- ✅ **HTTPS Support** - Self-signed certificates for secure connections
- ✅ **WebSocket Support** - Full WebSocket proxying
        },
        "backend": {
            "enabled": true,
            "url": "http://localhost:3000",
            "path": "/api"
        }
    }
}
```

### 3. Start Your Services

**Option A: Manual Start** (if no `startCommand` in config)
```bash
# Terminal 1: Start your frontend
cd my-app/frontend
npm run dev

# Terminal 2: Start your backend
cd my-app/backend
| `gatewayPort` | number | 9000 | Port for the gateway (auto-increments if busy) |
| `hostname` | string | - | Optional mDNS hostname (e.g., "my-app" → "my-app.local") |
| `healthCheckTimeout` | number | 10 | Seconds to wait for services to be ready |
| `verbosity` | string | "normal" | Logging level: "quiet", "normal", or "verbose" |

### Service Configuration

Each service in the `services` object can have:

| Field | Required | Description |
|-------|----------|-------------|
| `enabled` | Yes | Set to `true` to enable this service |
| `url` | Yes | The localhost URL of your service |
| `path` | Yes | The path prefix for routing (e.g., "/", "/api") |
| `startCommand` | No | Command to start the service (e.g., "npm run dev") |
| `workingDirectory` | No | Directory to run the command in |

### Verbosity Levels

- **`quiet`** - Only show errors and final access URLs
- **`normal`** - Show startup progress, errors, and access URLs (recommended)
- **`verbose`** - Show everything including service outputs and all requests

## Configuration Examples

### Minimal (Manual Start)

```json
{
    "gatewayPort": 9000,
    "services": {
        "frontend": {
            "enabled": true,
            "url": "http://localhost:5173",
            "path": "/"
        }
    }
}
```

Start your frontend manually, then run the gateway.

### Fullstack with Auto-Start

```json
{
    "gatewayPort": 9000,
    "hostname": "my-app",
    "healthCheckTimeout": 15,
    "verbosity": "verbose",
    "services": {
        "frontend": {
            "enabled": true,
            "url": "http://localhost:5173",
            "path": "/",
            "startCommand": "npm run dev",
            "workingDirectory": "D:/Projects/MyApp/frontend"
        },
        "backend": {
            "enabled": true,
            "url": "http://localhost:3000",
            "path": "/api",
            "startCommand": "npm run dev",
            "workingDirectory": "D:/Projects/MyApp/backend"
        }
    }
}
```

Gateway will start both services automatically!

### Multiple Services

```json
{
    "gatewayPort": 9000,
    "services": {
        "frontend": {
            "enabled": true,
            "url": "http://localhost:5173",
            "path": "/"
        },
        "backend": {
            "enabled": true,
            "url": "http://localhost:3000",
            "path": "/api"
        },
        "database": {
            "enabled": true,
            "url": "http://localhost:8080",
            "path": "/db"
        },
        "graphql": {
            "enabled": false,
            "url": "http://localhost:4000",
            "path": "/graphql"
        }
    }
}
```

## Frontend Setup

Your frontend must use **relative URLs** for API calls to work through the gateway:

```typescript
// In your API client (e.g., src/services/api.ts)
const API_URL = import.meta.env.VITE_API_URL || '/api';

// Then use it:
fetch(`${API_URL}/users`)
```

**For local dev**, create `.env.development`:
```
VITE_API_URL=http://localhost:3000/api
```

This ensures:
- **Local dev**: Calls `localhost:3000/api` directly
- **Via gateway**: Calls `/api` (proxied to backend)

## How It Works

1. **Configuration Loading** - Reads `proxy-config.json` and validates settings
2. **Port Check** - Verifies gateway port is available (auto-increments if busy)
3. **Service Health Checks** - Checks if service URLs are responding
4. **Auto-Start** (optional) - Starts services with `startCommand` if not running
5. **Gateway Start** - Creates HTTPS proxy server on your LAN
6. **Request Routing** - Routes requests to appropriate services based on path
7. **Live Logging** - Shows all requests and service outputs in one terminal

## Troubleshooting

### Service Not Starting

**Error:** `❌ [frontend] Health check timeout after 10s`

**Solutions:**
- Increase `healthCheckTimeout` in config
- Check if the `startCommand` is correct
- Verify `workingDirectory` exists and is correct
- Start the service manually and check for errors

### Port Already in Use

**Error:** `❌ Port 9000 is already in use!`

**Solutions:**
- Gateway will auto-increment to 9001, 9002, etc.
- Check the output for the actual port being used
- Or change `gatewayPort` in config to a different port

### Cannot Access from Other Devices

**Solutions:**
- Make sure both devices are on the same WiFi network
- Check your firewall settings (allow Node.js through firewall)
- Try using the IP address instead of hostname
- On Windows, you may need to run as Administrator

### Service Outputs Not Showing

**Solution:**
- Set `verbosity: "verbose"` in config to see all service outputs

## Important Notes

### SSL Certificates
The gateway creates a `.gateway-cert/` directory with persistent SSL certificates.

**Add to your .gitignore:**
```gitignore
.gateway-cert/
```

**Why?**
- Browser remembers your "Proceed" choice
- No security warning on refresh
- Only click "Proceed" once per device

### Auto-Cleanup
- Gateway automatically closes all ports when stopped (Ctrl+C)
- All child processes are terminated gracefully
- No manual cleanup needed

---

## Files

- `index.js` - Gateway server with all features
- `proxy-config.json` - Configuration file
- `start.ps1` - Simple launcher script (Windows)
- `verify-proxy.ps1` - Verification script to test routes
- `.gateway-cert/` - Auto-generated SSL certificates (add to .gitignore)
- `examples/` - Example configurations
  - `minimal-config.json` - Simple single service
  - `fullstack-autostart.json` - Full auto-start setup

## Important: SSL Certificates

The gateway automatically creates a `.gateway-cert/` directory with persistent SSL certificates.

**Why?**
- ✅ Browser remembers your "Proceed" choice
- ✅ No security warning on page refresh
- ✅ Only click "Proceed" once per device

**Add to your .gitignore:**
```gitignore
.gateway-cert/
```

This directory is auto-generated and should not be committed to version control.

## Notes

- HTTPS uses self-signed certificates (you'll see a browser warning)
- Gateway binds to `0.0.0.0` (all network interfaces)
- Supports WebSocket proxying automatically
- All child processes are cleaned up on Ctrl+C
- mDNS requires Bonjour/Avahi (built-in on macOS, install on Windows/Linux)

## License

MIT
