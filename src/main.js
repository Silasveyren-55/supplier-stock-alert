/**
 * Supplier Stock Alert Actor
 * 
 * Main entry point for the Apify Actor that monitors supplier inventory
 * and automatically pauses/enables Google Ads based on stock levels.
 * 
 * Problem: E-commerce stores losing money on ad spend for out-of-stock products
 * Solution: Monitor inventory every 15 minutes and auto-pause ads when stock < threshold
 * Result: 100% reduction in wasted ad spend, improved ROAS
 */

import { Actor, log } from 'apify';
import { checkInventory, analyzeStockChanges } from './inventory-checker.js';
import { createGoogleAdsManager } from './google-ads-manager.js';
import { createStateManager } from './state-manager.js';
import { createNotificationManager } from './notifications.js';

// Initialize the Apify Actor
await Actor.init();

// Track execution time
const startTime = Date.now();

try {
    // Get input from the Actor
    const input = await Actor.getInput();
    
    // Validate required input
    if (!input) {
        throw new Error('No input provided. Please configure the actor input.');
    }
    
    const {
        products = [],
        stockThreshold = 5,
        googleAdsClientId,
        googleAdsClientSecret,
        googleAdsDeveloperToken,
        googleAdsRefreshToken,
        googleAdsCustomerId,
        googleAdsLoginCustomerId,
        enableNotifications = true,
        webhookUrl,
        dryRun = false,
        proxyConfiguration
    } = input;
    
    // Validate products
    if (!products || products.length === 0) {
        throw new Error('No products configured. Please add at least one product to monitor.');
    }
    
    log.info('='.repeat(60));
    log.info('SUPPLIER STOCK ALERT ACTOR');
    log.info('='.repeat(60));
    log.info(`Products to monitor: ${products.length}`);
    log.info(`Stock threshold: ${stockThreshold}`);
    log.info(`Dry run mode: ${dryRun}`);
    log.info('='.repeat(60));
    
    // Initialize managers
    const stateManager = createStateManager('supplier-stock-state');
    
    const googleAdsConfig = {
        clientId: googleAdsClientId,
        clientSecret: googleAdsClientSecret,
        developerToken: googleAdsDeveloperToken,
        refreshToken: googleAdsRefreshToken,
        customerId: googleAdsCustomerId,
        loginCustomerId: googleAdsLoginCustomerId
    };
    
    const googleAdsManager = createGoogleAdsManager(googleAdsConfig, dryRun);
    
    const notificationManager = createNotificationManager({
        enabled: enableNotifications,
        webhookUrl
    });
    
    // Step 1: Get previous state
    log.info('Step 1: Loading previous state...');
    const previousState = await stateManager.getState();
    log.info(`Previous state loaded. ${Object.keys(previousState.products || {}).length} products in state.`);
    
    // Step 2: Check inventory levels
    log.info('Step 2: Checking inventory levels...');
    const inventoryResults = await checkInventory(products, proxyConfiguration);
    log.info(`Inventory check complete. Success: ${inventoryResults.summary.successful}, Failed: ${inventoryResults.summary.failed}`);
    
    // Step 3: Analyze stock changes
    log.info('Step 3: Analyzing stock changes...');
    const { actions, newState } = analyzeStockChanges(inventoryResults, previousState, stockThreshold);
    
    log.info(`Analysis complete:`);
    log.info(`  - Ads to pause: ${actions.toPause.length}`);
    log.info(`  - Ads to enable: ${actions.toEnable.length}`);
    log.info(`  - Unchanged: ${actions.unchanged.length}`);
    log.info(`  - Errors: ${actions.errors.length}`);
    
    // Step 4: Update Google Ads
    log.info('Step 4: Updating Google Ads...');
    
    let pauseResults = { success: true, results: [] };
    let enableResults = { success: true, results: [] };
    
    // Verify Google Ads connection if we have ads to update
    if (actions.toPause.length > 0 || actions.toEnable.length > 0) {
        try {
            await googleAdsManager.verifyConnection();
        } catch (error) {
            log.error(`Google Ads connection failed: ${error.message}`);
            if (!dryRun) {
                throw new Error(`Cannot update ads: Google Ads connection failed - ${error.message}`);
            }
        }
    }
    
    // Pause ads for low stock products
    if (actions.toPause.length > 0) {
        const adGroupIds = actions.toPause.map(a => a.adGroupId);
        pauseResults = await googleAdsManager.batchPauseAdGroups(adGroupIds);
        
        for (const action of actions.toPause) {
            log.info(`PAUSED: ${action.sku} - ${action.reason}`);
        }
    }
    
    // Enable ads for restocked products
    if (actions.toEnable.length > 0) {
        const adGroupIds = actions.toEnable.map(a => a.adGroupId);
        enableResults = await googleAdsManager.batchEnableAdGroups(adGroupIds);
        
        for (const action of actions.toEnable) {
            log.info(`ENABLED: ${action.sku} - ${action.reason}`);
        }
    }
    
    // Step 5: Save new state
    log.info('Step 5: Saving state...');
    await stateManager.saveState(newState);
    
    // Calculate run time
    const runTime = ((Date.now() - startTime) / 1000).toFixed(2);
    
    // Step 6: Create run summary
    const runSummary = {
        runTime: `${runTime}s`,
        totalProducts: products.length,
        stockThreshold,
        dryRun,
        inventory: {
            successful: inventoryResults.summary.successful,
            failed: inventoryResults.summary.failed
        },
        pausedAds: actions.toPause,
        enabledAds: actions.toEnable,
        unchangedAds: actions.unchanged.length,
        errors: actions.errors,
        googleAdsResults: {
            pauseSuccess: pauseResults.success,
            enableSuccess: enableResults.success
        }
    };
    
    // Add to run history
    await stateManager.addRunToHistory(runSummary);
    
    // Step 7: Send notifications
    log.info('Step 7: Sending notifications...');
    await notificationManager.sendNotification(runSummary);
    
    // Step 8: Output results
    log.info('='.repeat(60));
    log.info('RUN SUMMARY');
    log.info('='.repeat(60));
    log.info(`Run time: ${runTime}s`);
    log.info(`Products checked: ${products.length}`);
    log.info(`Ads paused: ${actions.toPause.length}`);
    log.info(`Ads enabled: ${actions.toEnable.length}`);
    log.info(`Errors: ${actions.errors.length}`);
    log.info('='.repeat(60));
    
    // Save output to dataset for reporting
    await Actor.pushData({
        runId: Actor.getEnv().actorRunId,
        timestamp: new Date().toISOString(),
        ...runSummary,
        productDetails: Object.entries(newState.products).map(([sku, data]) => ({
            sku,
            ...data
        }))
    });
    
    // Set output
    await Actor.setValue('OUTPUT', {
        success: true,
        summary: runSummary,
        message: `Processed ${products.length} products. Paused ${actions.toPause.length} ads, enabled ${actions.toEnable.length} ads.`
    });
    
    log.info('Actor completed successfully!');
    
} catch (error) {
    log.error(`Actor failed: ${error.message}`);
    log.error(error.stack);
    
    // Set error output
    await Actor.setValue('OUTPUT', {
        success: false,
        error: error.message,
        stack: error.stack
    });
    
    throw error;
} finally {
    // Exit the Actor
    await Actor.exit();
}
