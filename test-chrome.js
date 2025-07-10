// Simple test to verify Chrome detection works
const puppeteer = require('puppeteer');
const fs = require('fs');
const { execSync } = require('child_process');

async function testChromeDetection() {
  console.log('🔍 Testing Chrome detection...');
  
  // Test Chrome detection logic
  const possiblePaths = [
    process.env.PUPPETEER_EXECUTABLE_PATH,
    "/usr/bin/google-chrome-stable",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium-browser",
    "/usr/bin/chromium",
    "/opt/google/chrome/chrome",
    "/opt/render/.cache/puppeteer/chrome/linux-*/chrome-linux*/chrome",
  ].filter(Boolean);

  let chromeFound = false;
  
  // Try which command
  try {
    const whichChrome = execSync("which google-chrome-stable || which google-chrome || which chromium-browser || which chromium", { encoding: "utf8" }).trim();
    if (whichChrome && fs.existsSync(whichChrome)) {
      console.log(`✅ Found Chrome via 'which': ${whichChrome}`);
      chromeFound = true;
    }
  } catch (error) {
    console.log("⚠️ 'which' command failed");
  }

  // Try manual paths
  if (!chromeFound) {
    for (const path of possiblePaths) {
      try {
        if (fs.existsSync(path)) {
          console.log(`✅ Found Chrome at: ${path}`);
          chromeFound = true;
          break;
        }
      } catch (error) {
        // Continue
      }
    }
  }

  // Try Puppeteer's Chrome
  if (!chromeFound) {
    try {
      const browserFetcher = puppeteer.createBrowserFetcher();
      const revisionInfo = browserFetcher.revisionInfo(puppeteer.PUPPETEER_REVISIONS.chromium);
      if (fs.existsSync(revisionInfo.executablePath)) {
        console.log(`✅ Found Puppeteer's Chrome: ${revisionInfo.executablePath}`);
        chromeFound = true;
      }
    } catch (error) {
      console.log("⚠️ Could not locate Puppeteer's Chrome");
    }
  }

  if (!chromeFound) {
    console.log("❌ No Chrome found!");
  }

  // Test launching browser
  try {
    console.log('🚀 Testing browser launch...');
    const browser = await puppeteer.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox']
    });
    console.log('✅ Browser launched successfully!');
    await browser.close();
    console.log('✅ Browser closed successfully!');
  } catch (error) {
    console.log('❌ Browser launch failed:', error.message);
  }
}

testChromeDetection().catch(console.error);
