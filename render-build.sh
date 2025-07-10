import puppeteer from 'puppeteer';
import { execSync } from 'child_process';
import { existsSync } from 'fs';

export class PuppeteerManager {
    private static instance: PuppeteerManager;
    private browser: puppeteer.Browser | null = null;

    private constructor() {}

    static getInstance(): PuppeteerManager {
        if (!PuppeteerManager.instance) {
            PuppeteerManager.instance = new PuppeteerManager();
        }
        return PuppeteerManager.instance;
    }

    private findChromeExecutable(): string | undefined {
        const possiblePaths = [
            process.env.PUPPETEER_EXECUTABLE_PATH,
            '/opt/render/.cache/puppeteer/chrome/linux-*/chrome',
            '/opt/render/.cache/puppeteer/chrome-linux64/chrome',
            '/opt/render/.cache/puppeteer/chrome',
            '/usr/bin/google-chrome-stable',
            '/usr/bin/google-chrome',
            '/usr/bin/chromium-browser',
            '/usr/bin/chromium',
        ];

        for (const path of possiblePaths) {
            if (path && existsSync(path)) {
                console.log(`✅ Found Chrome at: ${path}`);
                return path;
            }
        }

        // Try to find Chrome using find command
        try {
            const result = execSync('find /opt/render/.cache/puppeteer -name "chrome" -type f 2>/dev/null', {
                encoding: 'utf8',
                timeout: 5000
            }).trim();

            if (result) {
                const firstPath = result.split('\n')[0];
                if (existsSync(firstPath)) {
                    console.log(`✅ Found Chrome via find: ${firstPath}`);
                    return firstPath;
                }
            }
        } catch (error) {
            console.log('Could not find Chrome via find command');
        }

        return undefined;
    }

    async launchBrowser(): Promise<puppeteer.Browser> {
        if (this.browser) {
            return this.browser;
        }

        const chromeExecutable = this.findChromeExecutable();

        const launchOptions: puppeteer.LaunchOptions = {
            headless: true,
            args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-dev-shm-usage',
                '--disable-accelerated-2d-canvas',
                '--no-first-run',
                '--no-zygote',
                '--single-process',
                '--disable-gpu',
                '--disable-web-security',
                '--disable-features=VizDisplayCompositor',
                '--disable-background-networking',
                '--disable-background-timer-throttling',
                '--disable-renderer-backgrounding',
                '--disable-backgrounding-occluded-windows',
                '--disable-client-side-phishing-detection',
                '--disable-crash-reporter',
                '--disable-oopr-debug-crash-dump',
                '--no-crash-upload',
                '--disable-low-res-tiling',
                '--memory-pressure-off',
                '--max_old_space_size=4096',
                '--aggressive-cache-discard',
                '--max-unused-resource-memory-usage-percentage=5',
                '--disable-hang-monitor',
                '--disable-prompt-on-repost',
                '--disable-domain-reliability',
                '--disable-component-extensions-with-background-pages',
            ],
            timeout: 30000,
        };

        // Set executable path if found
        if (chromeExecutable) {
            launchOptions.executablePath = chromeExecutable;
        }

        try {
            console.log('🚀 Launching browser with options:', JSON.stringify(launchOptions, null, 2));
            this.browser = await puppeteer.launch(launchOptions);
            console.log('✅ Browser launched successfully');
            return this.browser;
        } catch (error) {
            console.error('❌ Browser launch failed:', error);

            // Try fallback options
            console.log('🔄 Trying fallback browser launch...');
            const fallbackOptions: puppeteer.LaunchOptions = {
                headless: true,
                args: ['--no-sandbox', '--disable-setuid-sandbox'],
                timeout: 60000,
            };

            if (chromeExecutable) {
                fallbackOptions.executablePath = chromeExecutable;
            }

            try {
                this.browser = await puppeteer.launch(fallbackOptions);
                console.log('✅ Browser launched with fallback options');
                return this.browser;
            } catch (fallbackError) {
                console.error('❌ Fallback browser launch also failed:', fallbackError);
                throw new Error(`Both primary and fallback browser launches failed. Chrome executable: ${chromeExecutable || 'not found'}`);
            }
        }
    }

    async closeBrowser(): Promise<void> {
        if (this.browser) {
            await this.browser.close();
            this.browser = null;
        }
    }

    async createPage(): Promise<puppeteer.Page> {
        const browser = await this.launchBrowser();
        const page = await browser.newPage();

        // Set viewport
        await page.setViewport({ width: 1920, height: 1080 });

        // Set user agent
        await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36');

        // Set request interception to handle resources
        await page.setRequestInterception(true);
        page.on('request', (req) => {
            if (req.resourceType() === 'image' || req.resourceType() === 'stylesheet' || req.resourceType() === 'font') {
                req.abort();
            } else {
                req.continue();
            }
        });

        return page;
    }

    async scrapeSheinCart(url: string): Promise<any> {
        const page = await this.createPage();

        try {
            console.log(`📄 Navigating to: ${url}`);
            await page.goto(url, {
                waitUntil: 'networkidle2',
                timeout: 30000
            });

            // Wait for content to load
            await page.waitForTimeout(3000);

            // Extract cart data
            const cartData = await page.evaluate(() => {
                // Add your cart scraping logic here
                return {
                    title: document.title,
                    url: window.location.href,
                    timestamp: new Date().toISOString(),
                    // Add more specific selectors for Shein cart data
                };
            });

            return cartData;

        } catch (error) {
            console.error('❌ Scraping failed:', error);
            throw error;
        } finally {
            await page.close();
        }
    }
}

// Usage example
export async function scrapeSheinCartUrl(url: string) {
    const manager = PuppeteerManager.getInstance();
    return await manager.scrapeSheinCart(url);
}

// Graceful shutdown
process.on('SIGINT', async () => {
    console.log('🛑 Shutting down gracefully...');
    const manager = PuppeteerManager.getInstance();
    await manager.closeBrowser();
    process.exit(0);
});

process.on('SIGTERM', async () => {
    console.log('🛑 Shutting down gracefully...');
    const manager = PuppeteerManager.getInstance();
    await manager.closeBrowser();
    process.exit(0);
});