import axios from "axios";
import * as cheerio from "cheerio";
import puppeteer from "puppeteer";
import { Product } from "../types";

export interface ScrapingResult {
  success: boolean;
  products: Product[];
  totalUsd: number;
  error?: string;
}

export class SheinScraper {
  private static readonly USER_AGENT =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36";

  private static readonly TIMEOUT = 30000; // 30 seconds

  /**
   * Resolve Shein share links to actual cart/product URLs
   */
  private static async resolveSheinLink(shareLink: string): Promise<string> {
    try {
      console.log(`Resolving share link: ${shareLink}`);

      // Handle different types of Shein links
      if (shareLink.includes("api-shein.shein.com/h5/sharejump/appjump")) {
        // This is a share jump link, we need to follow the redirect
        try {
          const response = await axios.get(shareLink, {
            maxRedirects: 10,
            timeout: this.TIMEOUT,
            headers: {
              "User-Agent": this.USER_AGENT,
              Accept:
                "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
              "Accept-Language": "en-US,en;q=0.5",
              "Accept-Encoding": "gzip, deflate",
              Connection: "keep-alive",
              "Upgrade-Insecure-Requests": "1",
            },
            validateStatus: function (status) {
              return status >= 200 && status < 400; // Accept redirects
            },
          });

          // Check if we got redirected to a proper Shein URL
          const finalUrl =
            response.request.res?.responseUrl ||
            response.config.url ||
            shareLink;
          console.log(`Final resolved URL: ${finalUrl}`);

          if (finalUrl.includes("shein.com")) {
            return finalUrl;
          }

          // If still not a proper Shein URL, try to extract from response
          if (response.data && typeof response.data === "string") {
            // Look for redirect URLs in the HTML
            const redirectMatch = response.data.match(
              /window\.location\.href\s*=\s*["']([^"']+)["']/
            );
            if (redirectMatch && redirectMatch[1].includes("shein.com")) {
              console.log(`Found redirect in HTML: ${redirectMatch[1]}`);
              return redirectMatch[1];
            }

            // Look for meta refresh redirects
            const metaMatch = response.data.match(
              /<meta[^>]*http-equiv=["']refresh["'][^>]*content=["'][^;]*;\s*url=([^"']+)["']/i
            );
            if (metaMatch && metaMatch[1].includes("shein.com")) {
              console.log(`Found meta redirect: ${metaMatch[1]}`);
              return metaMatch[1];
            }
          }

          return finalUrl;
        } catch (redirectError: any) {
          console.error(
            `Error following redirects for ${shareLink}:`,
            redirectError.message
          );
          return shareLink;
        }
      }

      // If it's already a direct Shein URL, return as is
      if (shareLink.includes("shein.com")) {
        return shareLink;
      }

      // For other cases, try to resolve
      return shareLink;
    } catch (error: any) {
      console.error(`Error resolving link ${shareLink}:`, error.message);
      return shareLink; // Return original link if resolution fails
    }
  }

  /**
   * Extract product information from a Shein cart page
   */
  private static async scrapeCartPage(url: string): Promise<ScrapingResult> {
    let browser;
    try {
      console.log(`🔍 Scraping cart page with JavaScript execution: ${url}`);

      // Launch Puppeteer browser with more stable configuration
      browser = await puppeteer.launch({
        headless: true,
        args: [
          "--no-sandbox",
          "--disable-setuid-sandbox",
          "--disable-dev-shm-usage",
          "--disable-accelerated-2d-canvas",
          "--no-first-run",
          "--no-zygote",
          "--disable-gpu",
          "--disable-web-security",
          "--disable-features=VizDisplayCompositor",
        ],
        defaultViewport: { width: 1366, height: 768 },
      });

      const page = await browser.newPage();

      // Set user agent and configure page
      await page.setUserAgent(this.USER_AGENT);

      // Set extra headers to appear more like a real browser
      await page.setExtraHTTPHeaders({
        "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.8",
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
      });

      // Handle page errors gracefully
      page.on("error", (error) => {
        console.log("⚠️ Page error:", error.message);
      });

      page.on("pageerror", (error) => {
        console.log("⚠️ Page script error:", error.message);
      });

      // Navigate to the page with retry logic
      console.log(`📄 Loading page: ${url}`);

      let navigationSuccess = false;
      let attempts = 0;
      const maxAttempts = 3;

      while (!navigationSuccess && attempts < maxAttempts) {
        attempts++;
        try {
          console.log(`🔄 Navigation attempt ${attempts}/${maxAttempts}`);

          await page.goto(url, {
            waitUntil: "domcontentloaded",
            timeout: 30000,
          });

          navigationSuccess = true;
          console.log("✅ Page loaded successfully");
        } catch (navError: any) {
          console.log(
            `❌ Navigation attempt ${attempts} failed:`,
            navError.message
          );

          if (attempts === maxAttempts) {
            throw new Error(
              `Failed to load page after ${maxAttempts} attempts: ${navError.message}`
            );
          }

          // Wait before retry
          await new Promise((resolve) => setTimeout(resolve, 2000));
        }
      }

      // Wait for JavaScript to execute and content to load
      console.log(`⏳ Waiting for content to load...`);
      await new Promise((resolve) => setTimeout(resolve, 8000));

      // Try to wait for cart content specifically
      try {
        await page.waitForSelector(
          ".csl-cart-list, .bsc-cart-item, .cart-item, .empty-cart, .no-items",
          { timeout: 15000 }
        );
        console.log("✅ Cart content detected");
      } catch (error) {
        console.log(
          "⚠️ No cart content detected within timeout, proceeding anyway"
        );
      }

      // Get the page content after JavaScript execution
      const content = await page.content();
      const $ = cheerio.load(content);
      const products: Product[] = [];
      let totalUsd = 0;

      // Log page title for debugging
      const pageTitle = $("title").text().trim();
      console.log(`📋 Page title: "${pageTitle}"`);

      // Check if page contains cart-related content
      const bodyText = $("body").text().toLowerCase();
      const hasCartKeywords = [
        "cart",
        "panier",
        "shopping",
        "checkout",
        "commande",
      ].some((keyword) => bodyText.includes(keyword));
      console.log(`🛒 Page contains cart keywords: ${hasCartKeywords}`);

      // Log some of the page content for debugging
      console.log(`📝 Page content preview: ${bodyText.substring(0, 500)}...`);

      // Try different selectors for cart items (prioritizing Shein-specific classes)
      const cartSelectors = [
        ".csl-cart-list .csl-cart-item", // Main Shein cart container and items
        ".bsc-cart-item", // Individual cart item class
        ".csl-cart-item", // Alternative cart item class
        ".bsc-cart-item-main", // Cart item main content
        ".cart-item",
        ".shopping-cart-item",
        ".cart-product",
        '[data-testid="cart-item"]',
        ".product-item",
        ".item",
        ".goods-item",
        ".product-card",
        '[class*="cart"]',
        '[class*="item"]',
        '[class*="product"]',
        '[class*="bsc-cart"]',
        '[class*="csl-cart"]',
      ];

      let foundItems = false;
      console.log(`🔎 Trying ${cartSelectors.length} different selectors...`);

      for (const selector of cartSelectors) {
        const items = $(selector);
        if (items.length > 0) {
          foundItems = true;
          console.log(
            `Found ${items.length} items using selector: ${selector}`
          );

          items.each((index, element) => {
            const $item = $(element);

            // Extract product name (Shein-specific selectors first)
            const nameSelectors = [
              ".bsc-cart-item-goods-title__slot-left", // Exact Shein title class
              ".bsc-cart-item-main__info .title", // Shein info section title
              ".bsc-cart-item-main__info", // Shein info section
              ".bsc-cart-item-main .title", // Shein cart item title
              ".bsc-cart-item-main h3", // Shein cart item heading
              ".bsc-cart-item-main h4", // Shein cart item heading
              ".csl-cart-item .title", // Alternative Shein title
              ".product-name",
              ".item-name",
              ".title",
              ".name",
              "h1",
              "h2",
              "h3",
              "h4",
              "h5",
              '[data-testid="product-name"]',
              '[class*="name"]',
              '[class*="title"]',
              '[class*="product-title"]',
            ];

            let productName = "";
            for (const nameSelector of nameSelectors) {
              productName = $item.find(nameSelector).text().trim();
              if (productName) break;
            }

            // Extract price (Shein-specific selectors first)
            const priceSelectors = [
              ".bsc-cart-item-goods-price__top", // Exact Shein price class
              ".bsc-cart-item-main .price", // Shein cart item price
              ".bsc-cart-item .price", // Alternative Shein price
              ".csl-cart-item .price", // Alternative Shein price
              ".price",
              ".product-price",
              ".item-price",
              ".cost",
              ".amount",
              ".money",
              ".value",
              '[data-testid="price"]',
              '[class*="price"]',
              '[class*="cost"]',
              '[class*="amount"]',
              '[class*="money"]',
            ];

            let priceText = "";
            for (const priceSelector of priceSelectors) {
              priceText = $item.find(priceSelector).text().trim();
              if (priceText) break;
            }

            // Extract quantity
            const quantitySelectors = [
              ".quantity input",
              ".qty input",
              '[data-testid="quantity"]',
              ".amount-input",
            ];

            let quantity = 1;
            for (const qtySelector of quantitySelectors) {
              const qtyValue =
                $item.find(qtySelector).val() || $item.find(qtySelector).text();
              if (qtyValue) {
                quantity = parseInt(qtyValue.toString()) || 1;
                break;
              }
            }

            if (productName && priceText) {
              // Parse price (remove currency symbols and extract number)
              const priceMatch = priceText.match(/[\d.,]+/);
              const price = priceMatch
                ? parseFloat(priceMatch[0].replace(",", "."))
                : 0;

              products.push({
                name: productName,
                price: `$${price.toFixed(2)}`,
                quantity: quantity,
                rawPrice: priceText,
              });

              totalUsd += price * quantity;
            }
          });
          break; // Stop after finding items with the first working selector
        }
      }

      if (!foundItems) {
        console.log(
          `❌ No cart items found with any selector. Trying alternative approaches...`
        );

        // Try to extract from JSON data in script tags
        const scriptTags = $("script");
        console.log(
          `🔍 Found ${scriptTags.length} script tags, checking for cart data...`
        );

        scriptTags.each((index, element) => {
          const scriptContent = $(element).html();
          if (
            scriptContent &&
            scriptContent.includes("cart") &&
            scriptContent.includes("product")
          ) {
            try {
              console.log(
                `📜 Script tag ${index + 1} contains cart/product keywords`
              );

              // Look for JSON data containing cart information
              const jsonMatch = scriptContent.match(
                /window\.__INITIAL_STATE__\s*=\s*({.*?});/
              );
              if (jsonMatch) {
                const data = JSON.parse(jsonMatch[1]);
                console.log("✅ Found potential cart data in script tag");
                console.log(`📊 Data keys: ${Object.keys(data).join(", ")}`);
              }

              // Look for other common patterns
              const patterns = [
                /cartData\s*[:=]\s*({.*?})/,
                /products\s*[:=]\s*(\[.*?\])/,
                /items\s*[:=]\s*(\[.*?\])/,
              ];

              for (const pattern of patterns) {
                const match = scriptContent.match(pattern);
                if (match) {
                  console.log(
                    `🎯 Found potential data with pattern: ${pattern.source}`
                  );
                }
              }
            } catch (e) {
              console.log(`❌ Error parsing script tag ${index + 1}: ${e}`);
            }
          }
        });

        // Check if this might be a login/auth page
        const loginKeywords = [
          "login",
          "sign in",
          "connexion",
          "authentification",
        ];
        const hasLoginKeywords = loginKeywords.some((keyword) =>
          bodyText.includes(keyword)
        );
        if (hasLoginKeywords) {
          console.log(`🔐 Page appears to require authentication`);
        }

        // Check if this might be an error page
        const errorKeywords = [
          "error",
          "not found",
          "404",
          "erreur",
          "introuvable",
        ];
        const hasErrorKeywords = errorKeywords.some((keyword) =>
          bodyText.includes(keyword)
        );
        if (hasErrorKeywords) {
          console.log(`❌ Page appears to be an error page`);
        }
      }

      const errorMessage = foundItems
        ? undefined
        : `No products found in cart. Page title: "${pageTitle}". Has cart keywords: ${hasCartKeywords}. Content preview: ${bodyText.substring(
            0,
            200
          )}...`;

      return {
        success: products.length > 0,
        products,
        totalUsd: Math.round(totalUsd * 100) / 100, // Round to 2 decimal places
        error: errorMessage,
      };
    } catch (error: any) {
      console.error(`❌ Error scraping cart page ${url}:`, error.message);

      // Provide more specific error messages
      let errorMessage = `Failed to scrape cart: ${error.message}`;

      if (error.message.includes("frame was detached")) {
        errorMessage =
          "La page s'est fermée de manière inattendue. Cela peut être dû à une redirection ou à un problème de réseau.";
      } else if (error.message.includes("Navigation timeout")) {
        errorMessage =
          "La page met trop de temps à charger. Vérifiez votre connexion internet.";
      } else if (error.message.includes("net::ERR_")) {
        errorMessage =
          "Erreur de réseau. Vérifiez votre connexion internet et réessayez.";
      }

      return {
        success: false,
        products: [],
        totalUsd: 0,
        error: errorMessage,
      };
    } finally {
      // Clean up browser
      if (browser) {
        try {
          await browser.close();
          console.log("🔒 Browser closed");
        } catch (closeError) {
          console.error("Error closing browser:", closeError);
        }
      }
    }
  }

  /**
   * Main method to scrape a Shein cart link
   */
  static async scrapeCart(cartLink: string): Promise<ScrapingResult> {
    try {
      // First resolve the link if it's a share link
      const resolvedUrl = await this.resolveSheinLink(cartLink);
      console.log(`Resolved URL: ${resolvedUrl}`);

      // Then scrape the cart page
      return await this.scrapeCartPage(resolvedUrl);
    } catch (error: any) {
      console.error(`Error in scrapeCart for ${cartLink}:`, error.message);
      return {
        success: false,
        products: [],
        totalUsd: 0,
        error: `Failed to process cart link: ${error.message}`,
      };
    }
  }

  /**
   * Scrape multiple cart links for a client
   */
  static async scrapeMultipleCarts(
    cartLinks: string[]
  ): Promise<ScrapingResult> {
    const allProducts: Product[] = [];
    let totalUsd = 0;
    const errors: string[] = [];

    for (const link of cartLinks) {
      if (!link.trim()) continue; // Skip empty links

      const result = await this.scrapeCart(link);

      if (result.success) {
        allProducts.push(...result.products);
        totalUsd += result.totalUsd;
      } else if (result.error) {
        errors.push(`${link}: ${result.error}`);
      }

      // Add a small delay between requests to be respectful
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }

    return {
      success: allProducts.length > 0,
      products: allProducts,
      totalUsd: Math.round(totalUsd * 100) / 100,
      error: errors.length > 0 ? errors.join("; ") : undefined,
    };
  }
}
