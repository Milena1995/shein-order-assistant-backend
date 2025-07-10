#!/bin/bash

# Render build script for Shein Assistant Backend
echo "🚀 Starting Render build process..."

# Install dependencies
echo "📦 Installing dependencies..."
npm install

# Force install Chrome via Puppeteer with retry
echo "🌐 Installing Chrome for Puppeteer..."
export PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=false
export PUPPETEER_CACHE_DIR=/opt/render/.cache/puppeteer

# Create cache directory if it doesn't exist
mkdir -p /opt/render/.cache/puppeteer

# Try multiple times to install Chrome
for i in {1..3}; do
  echo "Attempt $i: Installing Chrome..."
  if npx puppeteer browsers install chrome; then
    echo "✅ Chrome installed successfully!"
    break
  else
    echo "❌ Chrome installation attempt $i failed"
    if [ $i -eq 3 ]; then
      echo "⚠️ All Chrome installation attempts failed, will rely on bundled Chrome"
    fi
  fi
done

# Build TypeScript
echo "🔨 Building TypeScript..."
npm run build

echo "✅ Build completed successfully!"
