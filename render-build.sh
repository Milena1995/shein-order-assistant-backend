#!/bin/bash

# Render build script for Shein Assistant Backend
echo "🚀 Starting Render build process..."

# Install dependencies
echo "📦 Installing dependencies..."
npm install

# Install Playwright browsers
echo "🌐 Installing Playwright browsers..."
echo "Installing Chromium for Playwright..."

# Install Chromium browser for Playwright
if npx playwright install chromium; then
    echo "✅ Playwright Chromium installed successfully!"
    # List installed browsers
    echo "📋 Checking installed browsers..."
    npx playwright install --dry-run || echo "Could not check browsers"
else
    echo "❌ Playwright browser installation failed"
    # Try alternative installation
    echo "🔄 Trying alternative browser installation..."
    npm run install-browsers || echo "Alternative installation also failed"
fi

# Build TypeScript
echo "🔨 Building TypeScript..."
npm run build

echo "✅ Build completed successfully!"