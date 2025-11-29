# Publishing LAN Gateway to Git & NPM

## ✅ Pre-Publish Checklist

- [x] Package name available: `lan-gateway`
- [x] package.json updated with author info
- [x] LICENSE file (MIT)
- [x] .gitignore configured
- [x] .npmignore configured
- [x] Multi-app gateway working
- [x] CLI commands working

## 📋 Step-by-Step Publishing

### 1. Initialize Git Repository

```bash
cd D:\Projects\LocalDeploy
git init
git add .
git commit -m "Initial commit: Multi-app LAN Gateway v1.0.0"
```

### 2. Create GitHub Repository

1. Go to https://github.com/new
2. Repository name: `lan-gateway`
3. Description: "Share your localhost services over WiFi - Multi-app HTTPS gateway"
4. **DO NOT** initialize with README (you already have one)
5. Click "Create repository"

### 3. Push to GitHub

```bash
git branch -M main
git remote add origin https://github.com/swarajdhondge/lan-gateway.git
git push -u origin main
```

### 4. Publish to NPM

```bash
# Login to NPM (if not already)
npm login

# Dry run (see what will be published)
npm publish --dry-run

# Actually publish
npm publish
```

### 5. Verify Publication

```bash
# Install globally from NPM
npm install -g lan-gateway

# Test it
lan-gateway --version
lan-gateway init
```

## 🎉 Done!

Your package is now live at:
- **NPM**: https://www.npmjs.com/package/lan-gateway
- **GitHub**: https://github.com/swarajdhondge/lan-gateway

## 📝 Future Updates

When you make changes:

1. **Update version** in package.json:
   - Bug fixes: `1.0.0` → `1.0.1`
   - New features: `1.0.0` → `1.1.0`
   - Breaking changes: `1.0.0` → `2.0.0`

2. **Commit and push to GitHub:**
   ```bash
   git add .
   git commit -m "Description of changes"
   git push
   ```

3. **Publish to NPM:**
   ```bash
   npm publish
   ```

## 🔒 Your Email is Private

Your email is NOT in the package - only your name "Swaraj Dhondge" is public.
