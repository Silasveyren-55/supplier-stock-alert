/**
 * Inventory Checker Module
 * 
 * Uses CheerioCrawler to scrape supplier websites and extract stock information.
 * Optimized for speed and efficiency with parallel processing.
 */

import { CheerioCrawler, log } from 'crawlee';

/**
 * Extracts stock count from text using optional regex pattern
 * @param {string} text - The text containing stock information
 * @param {string} [regex] - Optional regex pattern to extract number
 * @returns {number|null} - The extracted stock count or null if not found
 */
function extractStockFromText(text, regex) {
    if (!text) return null;
    
    // Clean the text
    const cleanText = text.trim().toLowerCase();
    
    // Use custom regex if provided (highest priority)
    if (regex) {
        try {
            const match = text.match(new RegExp(regex));
            if (match && match[1]) {
                return parseInt(match[1], 10);
            }
        } catch (e) {
            // Invalid regex, continue with other methods
        }
    }
    
    // Check for explicit out of stock indicators (before number extraction)
    const outOfStockPatterns = [
        'out of stock',
        'sold out',
        'currently unavailable',
        'not available',
        'no stock'
    ];
    
    for (const pattern of outOfStockPatterns) {
        if (cleanText.includes(pattern)) {
            return 0;
        }
    }
    
    // Try to extract any number from the text
    const numberMatch = text.match(/(\d+)/);
    if (numberMatch) {
        const num = parseInt(numberMatch[1], 10);
        // Check if it's "0 in stock" pattern
        if (num === 0 && cleanText.includes('stock')) {
            return 0;
        }
        return num;
    }
    
    // If text contains "in stock" or "available" without a number, assume it's available
    if (cleanText.includes('in stock') || cleanText.includes('available')) {
        return 999; // High number to indicate "in stock"
    }
    
    // Check for unavailable without explicit "out of stock"
    if (cleanText.includes('unavailable')) {
        return 0;
    }
    
    return null;
}

/**
 * Check inventory levels for multiple products
 * @param {Array} products - Array of product objects with url, sku, stockSelector
 * @param {Object} [proxyConfiguration] - Optional proxy configuration
 * @returns {Promise<Object>} - Object mapping SKU to stock information
 */
export async function checkInventory(products, proxyConfiguration = null) {
    const results = {};
    const errors = [];
    
    // Prepare the request list
    const requests = products.map(product => ({
        url: product.url,
        userData: {
            sku: product.sku,
            stockSelector: product.stockSelector,
            stockRegex: product.stockRegex,
            adGroupId: product.adGroupId
        }
    }));
    
    // Create the crawler
    const crawler = new CheerioCrawler({
        // Concurrency settings for optimal performance
        minConcurrency: 1,
        maxConcurrency: 10,
        
        // Retry settings
        maxRequestRetries: 3,
        
        // Timeout settings
        requestHandlerTimeoutSecs: 30,
        navigationTimeoutSecs: 30,
        
        // Proxy configuration (if provided)
        ...(proxyConfiguration && { proxyConfiguration }),
        
        // Request handler
        async requestHandler({ request, $, response }) {
            const { sku, stockSelector, stockRegex, adGroupId } = request.userData;
            
            log.info(`Checking stock for SKU: ${sku} at ${request.url}`);
            
            try {
                // Find the stock element using the CSS selector
                const stockElement = $(stockSelector);
                
                if (stockElement.length === 0) {
                    log.warning(`Stock selector "${stockSelector}" not found for SKU: ${sku}`);
                    results[sku] = {
                        sku,
                        url: request.url,
                        adGroupId,
                        stock: null,
                        error: `Stock selector not found: ${stockSelector}`,
                        timestamp: new Date().toISOString()
                    };
                    return;
                }
                
                // Get the text content
                const stockText = stockElement.text();
                
                // Also check for data attributes that might contain stock
                const dataStock = stockElement.attr('data-stock') || 
                                  stockElement.attr('data-quantity') ||
                                  stockElement.attr('data-inventory');
                
                // Extract the stock count
                let stockCount = null;
                
                if (dataStock) {
                    stockCount = parseInt(dataStock, 10);
                }
                
                if (stockCount === null || isNaN(stockCount)) {
                    stockCount = extractStockFromText(stockText, stockRegex);
                }
                
                log.info(`SKU ${sku}: Found stock text "${stockText}", extracted count: ${stockCount}`);
                
                results[sku] = {
                    sku,
                    url: request.url,
                    adGroupId,
                    stock: stockCount,
                    rawText: stockText.trim().substring(0, 100), // Store first 100 chars for debugging
                    timestamp: new Date().toISOString()
                };
                
            } catch (error) {
                log.error(`Error processing SKU ${sku}: ${error.message}`);
                results[sku] = {
                    sku,
                    url: request.url,
                    adGroupId,
                    stock: null,
                    error: error.message,
                    timestamp: new Date().toISOString()
                };
            }
        },
        
        // Failed request handler
        failedRequestHandler({ request }, error) {
            const { sku, adGroupId } = request.userData;
            log.error(`Failed to fetch ${request.url} for SKU ${sku}: ${error.message}`);
            
            results[sku] = {
                sku,
                url: request.url,
                adGroupId,
                stock: null,
                error: `Failed to fetch: ${error.message}`,
                timestamp: new Date().toISOString()
            };
            
            errors.push({
                sku,
                url: request.url,
                error: error.message
            });
        }
    });
    
    // Run the crawler
    log.info(`Starting inventory check for ${products.length} products...`);
    await crawler.run(requests);
    log.info(`Inventory check complete. Processed ${Object.keys(results).length} products.`);
    
    return {
        results,
        errors,
        summary: {
            total: products.length,
            successful: Object.values(results).filter(r => r.stock !== null).length,
            failed: Object.values(results).filter(r => r.stock === null).length
        }
    };
}

/**
 * Analyze stock levels and determine which ads need to be paused or enabled
 * @param {Object} inventoryResults - Results from checkInventory
 * @param {Object} previousState - Previous state from Key-Value Store
 * @param {number} threshold - Stock threshold for pausing ads
 * @returns {Object} - Actions to take (pause/enable) and updated state
 */
export function analyzeStockChanges(inventoryResults, previousState, threshold) {
    const actions = {
        toPause: [],
        toEnable: [],
        unchanged: [],
        errors: []
    };
    
    const newState = {
        lastRunDate: new Date().toISOString(),
        products: {}
    };
    
    for (const [sku, data] of Object.entries(inventoryResults.results)) {
        const previousProduct = previousState?.products?.[sku] || {};
        const previousStatus = previousProduct.adGroupStatus || 'UNKNOWN';
        
        // Store in new state
        newState.products[sku] = {
            stock: data.stock,
            lastChecked: data.timestamp,
            url: data.url,
            adGroupId: data.adGroupId
        };
        
        // Handle errors - don't change ad status if we couldn't get stock
        if (data.stock === null) {
            actions.errors.push({
                sku,
                adGroupId: data.adGroupId,
                reason: data.error || 'Could not determine stock level',
                previousStatus
            });
            newState.products[sku].adGroupStatus = previousStatus;
            continue;
        }
        
        // Determine if action is needed
        const shouldBePaused = data.stock < threshold;
        const currentlyPaused = previousStatus === 'PAUSED';
        
        if (shouldBePaused && !currentlyPaused) {
            // Stock is low and ad is not paused - need to pause
            actions.toPause.push({
                sku,
                adGroupId: data.adGroupId,
                stock: data.stock,
                threshold,
                reason: `Stock (${data.stock}) below threshold (${threshold})`
            });
            newState.products[sku].adGroupStatus = 'PAUSED';
        } else if (!shouldBePaused && currentlyPaused) {
            // Stock is sufficient and ad is paused - need to enable
            actions.toEnable.push({
                sku,
                adGroupId: data.adGroupId,
                stock: data.stock,
                threshold,
                reason: `Stock (${data.stock}) above threshold (${threshold})`
            });
            newState.products[sku].adGroupStatus = 'ENABLED';
        } else {
            // No change needed
            actions.unchanged.push({
                sku,
                adGroupId: data.adGroupId,
                stock: data.stock,
                status: shouldBePaused ? 'PAUSED' : 'ENABLED'
            });
            newState.products[sku].adGroupStatus = shouldBePaused ? 'PAUSED' : 'ENABLED';
        }
    }
    
    return { actions, newState };
}

export { extractStockFromText };

export default {
    checkInventory,
    analyzeStockChanges,
    extractStockFromText
};
