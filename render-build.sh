#!/bin/bash

# Render build script for Shein Assistant Backend
echo "🚀 Starting Render build process..."

# Install dependencies
echo "📦 Installing dependencies..."
npm install

# Set Puppeteer environment variables
export PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=false
export PUPPETEER_CACHE_DIR=/opt/render/.cache/puppeteer

# Create cache directory
echo "📁 Creating Puppeteer cache directory..."
mkdir -p /opt/render/.cache/puppeteer

# Install Chrome with specific version
echo "🌐 Installing Chrome for Puppeteer..."
echo "Cache directory: $PUPPETEER_CACHE_DIR"

# Try to install Chrome
if npx puppeteer browsers install chrome --verbose; then
    echo "✅ Chrome installed successfully!"
    # List what was installed
    echo "📋 Checking installed browsers..."
    npx puppeteer browsers list || echo "Could not list browsers"
else
    echo "❌ Chrome installation failed"
    # Try alternative installation
    echo "🔄 Trying alternative Chrome installation..."
    npm run install-chrome || echo "Alternative installation also failed"
fi

# Build TypeScript
echo "🔨 Building TypeScript..."
npm run build

echo "✅ Build completed successfully!"
