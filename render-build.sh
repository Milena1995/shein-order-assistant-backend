#!/bin/bash

# Render build script for Shein Assistant Backend
echo "🚀 Starting Render build process..."

# Install dependencies
echo "📦 Installing dependencies..."
npm install

# Force install Chrome via Puppeteer - simplified approach
echo "🌐 Installing Chrome for Puppeteer..."
export PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=false

# Install Chrome with verbose output
echo "Installing Chrome with Puppeteer..."
npx puppeteer browsers install chrome --verbose || echo "⚠️ Chrome installation failed, will use default"

# Build TypeScript
echo "🔨 Building TypeScript..."
npm run build

echo "✅ Build completed successfully!"
