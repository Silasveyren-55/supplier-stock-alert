/**
 * Google Ads Manager Module
 * 
 * Handles all interactions with the Google Ads API including
 * authentication, pausing ads, and enabling ads.
 */

import { GoogleAdsApi, enums, ResourceNames } from 'google-ads-api';
import { log } from 'crawlee';

/**
 * Google Ads Manager class for managing ad group statuses
 */
export class GoogleAdsManager {
    constructor(config) {
        this.config = config;
        this.client = null;
        this.customer = null;
        this.initialized = false;
    }
    
    /**
     * Initialize the Google Ads API client
     */
    async initialize() {
        if (this.initialized) return;
        
        try {
            log.info('Initializing Google Ads API client...');
            
            this.client = new GoogleAdsApi({
                client_id: this.config.clientId,
                client_secret: this.config.clientSecret,
                developer_token: this.config.developerToken
            });
            
            const customerConfig = {
                customer_id: this.config.customerId,
                refresh_token: this.config.refreshToken
            };
            
            // Add login customer ID if using a manager account
            if (this.config.loginCustomerId) {
                customerConfig.login_customer_id = this.config.loginCustomerId;
            }
            
            this.customer = this.client.Customer(customerConfig);
            this.initialized = true;
            
            log.info('Google Ads API client initialized successfully');
        } catch (error) {
            log.error(`Failed to initialize Google Ads API: ${error.message}`);
            throw new Error(`Google Ads API initialization failed: ${error.message}`);
        }
    }
    
    /**
     * Verify the connection by fetching account info
     */
    async verifyConnection() {
        await this.initialize();
        
        try {
            const result = await this.customer.query(`
                SELECT customer.id, customer.descriptive_name
                FROM customer
                LIMIT 1
            `);
            
            if (result && result.length > 0) {
                log.info(`Connected to Google Ads account: ${result[0].customer.descriptive_name} (${result[0].customer.id})`);
                return true;
            }
            return false;
        } catch (error) {
            log.error(`Failed to verify Google Ads connection: ${error.message}`);
            throw error;
        }
    }
    
    /**
     * Get the current status of an ad group
     * @param {string} adGroupId - The ad group ID
     * @returns {Promise<Object>} - Ad group information
     */
    async getAdGroupStatus(adGroupId) {
        await this.initialize();
        
        try {
            const result = await this.customer.query(`
                SELECT 
                    ad_group.id,
                    ad_group.name,
                    ad_group.status,
                    campaign.id,
                    campaign.name
                FROM ad_group
                WHERE ad_group.id = ${adGroupId}
            `);
            
            if (result && result.length > 0) {
                return {
                    id: result[0].ad_group.id,
                    name: result[0].ad_group.name,
                    status: result[0].ad_group.status,
                    campaignId: result[0].campaign.id,
                    campaignName: result[0].campaign.name
                };
            }
            
            return null;
        } catch (error) {
            log.error(`Failed to get ad group status for ${adGroupId}: ${error.message}`);
            throw error;
        }
    }
    
    /**
     * Pause an ad group
     * @param {string} adGroupId - The ad group ID to pause
     * @returns {Promise<Object>} - Result of the operation
     */
    async pauseAdGroup(adGroupId) {
        await this.initialize();
        
        try {
            log.info(`Pausing ad group: ${adGroupId}`);
            
            const resourceName = ResourceNames.adGroup(this.config.customerId, adGroupId);
            
            const operation = {
                entity: 'ad_group',
                operation: 'update',
                resource: {
                    resource_name: resourceName,
                    status: enums.AdGroupStatus.PAUSED
                }
            };
            
            const result = await this.customer.mutateResources([operation]);
            
            log.info(`Successfully paused ad group: ${adGroupId}`);
            
            return {
                success: true,
                adGroupId,
                action: 'PAUSED',
                result
            };
        } catch (error) {
            log.error(`Failed to pause ad group ${adGroupId}: ${error.message}`);
            return {
                success: false,
                adGroupId,
                action: 'PAUSE_FAILED',
                error: error.message
            };
        }
    }
    
    /**
     * Enable an ad group
     * @param {string} adGroupId - The ad group ID to enable
     * @returns {Promise<Object>} - Result of the operation
     */
    async enableAdGroup(adGroupId) {
        await this.initialize();
        
        try {
            log.info(`Enabling ad group: ${adGroupId}`);
            
            const resourceName = ResourceNames.adGroup(this.config.customerId, adGroupId);
            
            const operation = {
                entity: 'ad_group',
                operation: 'update',
                resource: {
                    resource_name: resourceName,
                    status: enums.AdGroupStatus.ENABLED
                }
            };
            
            const result = await this.customer.mutateResources([operation]);
            
            log.info(`Successfully enabled ad group: ${adGroupId}`);
            
            return {
                success: true,
                adGroupId,
                action: 'ENABLED',
                result
            };
        } catch (error) {
            log.error(`Failed to enable ad group ${adGroupId}: ${error.message}`);
            return {
                success: false,
                adGroupId,
                action: 'ENABLE_FAILED',
                error: error.message
            };
        }
    }
    
    /**
     * Batch pause multiple ad groups
     * @param {Array<string>} adGroupIds - Array of ad group IDs to pause
     * @returns {Promise<Object>} - Results of all operations
     */
    async batchPauseAdGroups(adGroupIds) {
        await this.initialize();
        
        if (!adGroupIds || adGroupIds.length === 0) {
            return { success: true, results: [], message: 'No ad groups to pause' };
        }
        
        try {
            log.info(`Batch pausing ${adGroupIds.length} ad groups...`);
            
            const operations = adGroupIds.map(adGroupId => ({
                entity: 'ad_group',
                operation: 'update',
                resource: {
                    resource_name: ResourceNames.adGroup(this.config.customerId, adGroupId),
                    status: enums.AdGroupStatus.PAUSED
                }
            }));
            
            const result = await this.customer.mutateResources(operations);
            
            log.info(`Successfully paused ${adGroupIds.length} ad groups`);
            
            return {
                success: true,
                results: adGroupIds.map(id => ({ adGroupId: id, action: 'PAUSED' })),
                apiResult: result
            };
        } catch (error) {
            log.error(`Batch pause failed: ${error.message}`);
            
            // Fall back to individual operations
            log.info('Falling back to individual pause operations...');
            const results = [];
            for (const adGroupId of adGroupIds) {
                const result = await this.pauseAdGroup(adGroupId);
                results.push(result);
            }
            
            return {
                success: results.every(r => r.success),
                results,
                fallback: true
            };
        }
    }
    
    /**
     * Batch enable multiple ad groups
     * @param {Array<string>} adGroupIds - Array of ad group IDs to enable
     * @returns {Promise<Object>} - Results of all operations
     */
    async batchEnableAdGroups(adGroupIds) {
        await this.initialize();
        
        if (!adGroupIds || adGroupIds.length === 0) {
            return { success: true, results: [], message: 'No ad groups to enable' };
        }
        
        try {
            log.info(`Batch enabling ${adGroupIds.length} ad groups...`);
            
            const operations = adGroupIds.map(adGroupId => ({
                entity: 'ad_group',
                operation: 'update',
                resource: {
                    resource_name: ResourceNames.adGroup(this.config.customerId, adGroupId),
                    status: enums.AdGroupStatus.ENABLED
                }
            }));
            
            const result = await this.customer.mutateResources(operations);
            
            log.info(`Successfully enabled ${adGroupIds.length} ad groups`);
            
            return {
                success: true,
                results: adGroupIds.map(id => ({ adGroupId: id, action: 'ENABLED' })),
                apiResult: result
            };
        } catch (error) {
            log.error(`Batch enable failed: ${error.message}`);
            
            // Fall back to individual operations
            log.info('Falling back to individual enable operations...');
            const results = [];
            for (const adGroupId of adGroupIds) {
                const result = await this.enableAdGroup(adGroupId);
                results.push(result);
            }
            
            return {
                success: results.every(r => r.success),
                results,
                fallback: true
            };
        }
    }
    
    /**
     * Get performance metrics for ad groups
     * @param {Array<string>} adGroupIds - Array of ad group IDs
     * @param {string} dateRange - Date range (e.g., 'LAST_7_DAYS', 'LAST_30_DAYS')
     * @returns {Promise<Object>} - Performance metrics
     */
    async getAdGroupMetrics(adGroupIds, dateRange = 'LAST_30_DAYS') {
        await this.initialize();
        
        try {
            const adGroupIdList = adGroupIds.join(',');
            
            const result = await this.customer.query(`
                SELECT 
                    ad_group.id,
                    ad_group.name,
                    metrics.cost_micros,
                    metrics.clicks,
                    metrics.impressions,
                    metrics.conversions
                FROM ad_group
                WHERE ad_group.id IN (${adGroupIdList})
                AND segments.date DURING ${dateRange}
            `);
            
            return result.map(row => ({
                adGroupId: row.ad_group.id,
                name: row.ad_group.name,
                cost: row.metrics.cost_micros / 1000000, // Convert micros to dollars
                clicks: row.metrics.clicks,
                impressions: row.metrics.impressions,
                conversions: row.metrics.conversions
            }));
        } catch (error) {
            log.error(`Failed to get ad group metrics: ${error.message}`);
            return [];
        }
    }
}

/**
 * Create a mock Google Ads Manager for dry run mode
 */
export class MockGoogleAdsManager {
    constructor(config) {
        this.config = config;
        log.info('Mock Google Ads Manager initialized (Dry Run Mode)');
    }
    
    async initialize() {
        log.info('[DRY RUN] Would initialize Google Ads API client');
    }
    
    async verifyConnection() {
        log.info('[DRY RUN] Would verify Google Ads connection');
        return true;
    }
    
    async getAdGroupStatus(adGroupId) {
        log.info(`[DRY RUN] Would get status for ad group: ${adGroupId}`);
        return { id: adGroupId, status: 'ENABLED', name: 'Mock Ad Group' };
    }
    
    async pauseAdGroup(adGroupId) {
        log.info(`[DRY RUN] Would pause ad group: ${adGroupId}`);
        return { success: true, adGroupId, action: 'PAUSED (DRY RUN)' };
    }
    
    async enableAdGroup(adGroupId) {
        log.info(`[DRY RUN] Would enable ad group: ${adGroupId}`);
        return { success: true, adGroupId, action: 'ENABLED (DRY RUN)' };
    }
    
    async batchPauseAdGroups(adGroupIds) {
        log.info(`[DRY RUN] Would batch pause ${adGroupIds.length} ad groups`);
        return {
            success: true,
            results: adGroupIds.map(id => ({ adGroupId: id, action: 'PAUSED (DRY RUN)' }))
        };
    }
    
    async batchEnableAdGroups(adGroupIds) {
        log.info(`[DRY RUN] Would batch enable ${adGroupIds.length} ad groups`);
        return {
            success: true,
            results: adGroupIds.map(id => ({ adGroupId: id, action: 'ENABLED (DRY RUN)' }))
        };
    }
}

/**
 * Factory function to create the appropriate manager
 */
export function createGoogleAdsManager(config, dryRun = false) {
    if (dryRun) {
        return new MockGoogleAdsManager(config);
    }
    return new GoogleAdsManager(config);
}

export default {
    GoogleAdsManager,
    MockGoogleAdsManager,
    createGoogleAdsManager
};
