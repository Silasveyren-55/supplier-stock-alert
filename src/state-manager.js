/**
 * State Manager Module
 * 
 * Handles persistence of actor state using Apify Key-Value Store.
 * Maintains stock levels, ad statuses, and run history between executions.
 */

import { Actor, log } from 'apify';

const STATE_KEY = 'ACTOR_STATE';
const HISTORY_KEY = 'RUN_HISTORY';
const MAX_HISTORY_ENTRIES = 100;

/**
 * State Manager class for handling actor state persistence
 */
export class StateManager {
    constructor(storeName = null) {
        this.storeName = storeName;
        this.store = null;
        this.initialized = false;
    }
    
    /**
     * Initialize the Key-Value Store
     */
    async initialize() {
        if (this.initialized) return;
        
        try {
            if (this.storeName) {
                // Open a named store (persists indefinitely)
                this.store = await Actor.openKeyValueStore(this.storeName);
                log.info(`Opened named Key-Value Store: ${this.storeName}`);
            } else {
                // Use the default store (expires after 7 days)
                this.store = await Actor.openKeyValueStore();
                log.info('Using default Key-Value Store');
            }
            
            this.initialized = true;
        } catch (error) {
            log.error(`Failed to initialize Key-Value Store: ${error.message}`);
            throw error;
        }
    }
    
    /**
     * Get the current state from the store
     * @returns {Promise<Object>} - The current state or default state if none exists
     */
    async getState() {
        await this.initialize();
        
        try {
            const state = await this.store.getValue(STATE_KEY);
            
            if (state) {
                log.info(`Loaded state from store. Last run: ${state.lastRunDate}`);
                return state;
            }
            
            log.info('No existing state found, returning default state');
            return this.getDefaultState();
        } catch (error) {
            log.error(`Failed to get state: ${error.message}`);
            return this.getDefaultState();
        }
    }
    
    /**
     * Save the current state to the store
     * @param {Object} state - The state to save
     */
    async saveState(state) {
        await this.initialize();
        
        try {
            // Ensure the state has required fields
            const stateToSave = {
                ...state,
                lastRunDate: new Date().toISOString(),
                version: '1.0.0'
            };
            
            await this.store.setValue(STATE_KEY, stateToSave);
            log.info('State saved successfully');
        } catch (error) {
            log.error(`Failed to save state: ${error.message}`);
            throw error;
        }
    }
    
    /**
     * Get the default state structure
     * @returns {Object} - Default state object
     */
    getDefaultState() {
        return {
            lastRunDate: null,
            products: {},
            version: '1.0.0'
        };
    }
    
    /**
     * Update a single product's state
     * @param {string} sku - Product SKU
     * @param {Object} productState - Product state data
     */
    async updateProductState(sku, productState) {
        const state = await this.getState();
        state.products[sku] = {
            ...state.products[sku],
            ...productState,
            lastUpdated: new Date().toISOString()
        };
        await this.saveState(state);
    }
    
    /**
     * Get a single product's state
     * @param {string} sku - Product SKU
     * @returns {Promise<Object|null>} - Product state or null
     */
    async getProductState(sku) {
        const state = await this.getState();
        return state.products[sku] || null;
    }
    
    /**
     * Add a run to the history
     * @param {Object} runSummary - Summary of the run
     */
    async addRunToHistory(runSummary) {
        await this.initialize();
        
        try {
            let history = await this.store.getValue(HISTORY_KEY) || [];
            
            // Add new entry
            history.unshift({
                ...runSummary,
                timestamp: new Date().toISOString()
            });
            
            // Keep only the last N entries
            if (history.length > MAX_HISTORY_ENTRIES) {
                history = history.slice(0, MAX_HISTORY_ENTRIES);
            }
            
            await this.store.setValue(HISTORY_KEY, history);
            log.info('Run added to history');
        } catch (error) {
            log.error(`Failed to add run to history: ${error.message}`);
        }
    }
    
    /**
     * Get the run history
     * @param {number} limit - Maximum number of entries to return
     * @returns {Promise<Array>} - Array of run summaries
     */
    async getRunHistory(limit = 10) {
        await this.initialize();
        
        try {
            const history = await this.store.getValue(HISTORY_KEY) || [];
            return history.slice(0, limit);
        } catch (error) {
            log.error(`Failed to get run history: ${error.message}`);
            return [];
        }
    }
    
    /**
     * Clear all state (use with caution)
     */
    async clearState() {
        await this.initialize();
        
        try {
            await this.store.setValue(STATE_KEY, null);
            log.info('State cleared');
        } catch (error) {
            log.error(`Failed to clear state: ${error.message}`);
            throw error;
        }
    }
    
    /**
     * Export the current state for backup
     * @returns {Promise<Object>} - Full state export
     */
    async exportState() {
        await this.initialize();
        
        const state = await this.getState();
        const history = await this.getRunHistory(MAX_HISTORY_ENTRIES);
        
        return {
            state,
            history,
            exportedAt: new Date().toISOString()
        };
    }
    
    /**
     * Import state from a backup
     * @param {Object} backup - Backup object containing state and history
     */
    async importState(backup) {
        await this.initialize();
        
        if (backup.state) {
            await this.saveState(backup.state);
        }
        
        if (backup.history) {
            await this.store.setValue(HISTORY_KEY, backup.history);
        }
        
        log.info('State imported successfully');
    }
    
    /**
     * Get statistics about the current state
     * @returns {Promise<Object>} - State statistics
     */
    async getStatistics() {
        const state = await this.getState();
        const products = Object.values(state.products || {});
        
        return {
            totalProducts: products.length,
            pausedAds: products.filter(p => p.adGroupStatus === 'PAUSED').length,
            enabledAds: products.filter(p => p.adGroupStatus === 'ENABLED').length,
            lowStockProducts: products.filter(p => p.stock !== null && p.stock < 5).length,
            lastRunDate: state.lastRunDate
        };
    }
}

/**
 * Create a state manager instance
 * @param {string} storeName - Optional name for a persistent store
 * @returns {StateManager} - State manager instance
 */
export function createStateManager(storeName = null) {
    return new StateManager(storeName);
}

export default {
    StateManager,
    createStateManager
};
