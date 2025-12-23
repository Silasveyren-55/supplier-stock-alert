/**
 * Unit tests for the Inventory Checker module
 */

import { extractStockFromText, analyzeStockChanges } from './inventory-checker.js';

describe('extractStockFromText', () => {
    test('should extract numeric stock from simple text', () => {
        expect(extractStockFromText('10 in stock')).toBe(10);
        expect(extractStockFromText('Stock: 25')).toBe(25);
        expect(extractStockFromText('Only 3 left!')).toBe(3);
    });
    
    test('should return 0 for out of stock indicators', () => {
        expect(extractStockFromText('Out of Stock')).toBe(0);
        expect(extractStockFromText('Sold Out')).toBe(0);
        expect(extractStockFromText('Currently Unavailable')).toBe(0);
        expect(extractStockFromText('Not Available')).toBe(0);
    });
    
    test('should return high number for generic "in stock" text', () => {
        expect(extractStockFromText('In Stock')).toBe(999);
        expect(extractStockFromText('Available')).toBe(999);
    });
    
    test('should use custom regex when provided', () => {
        expect(extractStockFromText('Qty: 15 units', 'Qty:\\s*(\\d+)')).toBe(15);
        expect(extractStockFromText('Available: 42 items', 'Available:\\s*(\\d+)')).toBe(42);
    });
    
    test('should return null for empty or invalid text', () => {
        expect(extractStockFromText('')).toBe(null);
        expect(extractStockFromText(null)).toBe(null);
        expect(extractStockFromText('No numbers here')).toBe(null);
    });
});

describe('analyzeStockChanges', () => {
    const threshold = 5;
    
    test('should identify products that need to be paused', () => {
        const inventoryResults = {
            results: {
                'SKU001': { sku: 'SKU001', stock: 3, adGroupId: '123' }
            }
        };
        const previousState = {
            products: {
                'SKU001': { adGroupStatus: 'ENABLED' }
            }
        };
        
        const { actions } = analyzeStockChanges(inventoryResults, previousState, threshold);
        
        expect(actions.toPause.length).toBe(1);
        expect(actions.toPause[0].sku).toBe('SKU001');
    });
    
    test('should identify products that need to be enabled', () => {
        const inventoryResults = {
            results: {
                'SKU001': { sku: 'SKU001', stock: 10, adGroupId: '123' }
            }
        };
        const previousState = {
            products: {
                'SKU001': { adGroupStatus: 'PAUSED' }
            }
        };
        
        const { actions } = analyzeStockChanges(inventoryResults, previousState, threshold);
        
        expect(actions.toEnable.length).toBe(1);
        expect(actions.toEnable[0].sku).toBe('SKU001');
    });
    
    test('should not change status for unchanged products', () => {
        const inventoryResults = {
            results: {
                'SKU001': { sku: 'SKU001', stock: 10, adGroupId: '123' }
            }
        };
        const previousState = {
            products: {
                'SKU001': { adGroupStatus: 'ENABLED' }
            }
        };
        
        const { actions } = analyzeStockChanges(inventoryResults, previousState, threshold);
        
        expect(actions.unchanged.length).toBe(1);
        expect(actions.toPause.length).toBe(0);
        expect(actions.toEnable.length).toBe(0);
    });
    
    test('should handle products with null stock as errors', () => {
        const inventoryResults = {
            results: {
                'SKU001': { sku: 'SKU001', stock: null, adGroupId: '123', error: 'Selector not found' }
            }
        };
        const previousState = {
            products: {
                'SKU001': { adGroupStatus: 'ENABLED' }
            }
        };
        
        const { actions } = analyzeStockChanges(inventoryResults, previousState, threshold);
        
        expect(actions.errors.length).toBe(1);
        expect(actions.errors[0].sku).toBe('SKU001');
    });
    
    test('should handle new products without previous state', () => {
        const inventoryResults = {
            results: {
                'SKU001': { sku: 'SKU001', stock: 3, adGroupId: '123' }
            }
        };
        const previousState = { products: {} };
        
        const { actions } = analyzeStockChanges(inventoryResults, previousState, threshold);
        
        expect(actions.toPause.length).toBe(1);
    });
});

// Run tests if executed directly
if (process.argv[1].includes('inventory-checker.test.js')) {
    console.log('Running inventory checker tests...');
}
