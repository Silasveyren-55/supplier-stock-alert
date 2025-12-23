# Supplier Stock Alert Actor - Research Notes

## Project Overview
Build an Apify Actor that monitors supplier inventory every 15 minutes and auto-pauses Google Ads SKUs when stock falls below 5 units.

**Problem Solved**: E-commerce stores losing money on ad spend for out-of-stock products
**Expected Result**: 100% reduction in wasted ad spend, 23% improvement in ROAS

## Tech Stack
1. **Apify Platform** - Actor hosting and scheduling
2. **Cheerio/CheerioCrawler** - Fast HTML scraping for inventory checks
3. **Google Ads API** - Pause/enable ads programmatically
4. **Key-Value Store** - State persistence between runs
5. **Apify Scheduler** - 15-minute interval runs

## Key Research Findings

### Apify Actor Development
- Use `Actor.init()` and `Actor.exit()` for lifecycle management
- Input schema defined in `.actor/actor.json` or `INPUT_SCHEMA.json`
- Key-Value Store for state persistence:
  - `Actor.getValue('key')` - read data
  - `Actor.setValue('key', value)` - write data
  - Named stores persist indefinitely
  - Default stores expire after 7 days
- CheerioCrawler for fast HTTP-based scraping

### CheerioCrawler Pattern
```javascript
import { CheerioCrawler, log } from 'crawlee';

const crawler = new CheerioCrawler({
    minConcurrency: 10,
    maxConcurrency: 50,
    maxRequestRetries: 1,
    requestHandlerTimeoutSecs: 30,
    async requestHandler({ request, $ }) {
        // Extract data using Cheerio selectors
        const stockCount = $('selector').text();
    },
});
```

### Google Ads API (Node.js)
- Use unofficial but well-maintained `google-ads-api` npm package (v21.0.1)
- Authentication requires:
  - client_id
  - client_secret
  - developer_token
  - refresh_token
  - customer_id

#### Pausing Ads
```javascript
import { GoogleAdsApi, enums, ResourceNames } from 'google-ads-api';

const client = new GoogleAdsApi({
    client_id: '<CLIENT-ID>',
    client_secret: '<CLIENT-SECRET>',
    developer_token: '<DEVELOPER-TOKEN>',
});

const customer = client.Customer({
    customer_id: '1234567890',
    refresh_token: '<REFRESH-TOKEN>',
});

// To pause an ad group ad
const operations = [{
    entity: 'ad_group_ad',
    operation: 'update',
    resource: {
        resource_name: ResourceNames.adGroupAd(customerId, adGroupId, adId),
        status: enums.AdGroupAdStatus.PAUSED,
    },
}];

await customer.mutateResources(operations);
```

### State Management Strategy
Store in Key-Value Store:
- Last check timestamp
- Product SKU -> Ad mapping
- Current stock levels
- Paused ads list (to re-enable when stock recovers)

### Input Schema Requirements
1. **Supplier URLs** - List of product pages to monitor
2. **Stock Threshold** - Default 5 units
3. **Google Ads Credentials**
   - client_id
   - client_secret
   - developer_token
   - refresh_token
   - customer_id
4. **SKU to Ad Mapping** - JSON mapping product SKUs to Google Ads IDs
5. **Stock Selector** - CSS selector for stock element
6. **Notification Settings** (optional)

### Architecture Design
1. **Input Validation** - Validate all credentials and configurations
2. **Inventory Scraping** - Use CheerioCrawler to check all product URLs
3. **Stock Analysis** - Compare current stock to threshold
4. **State Comparison** - Check previous state to avoid redundant API calls
5. **Google Ads Updates** - Pause/enable ads based on stock changes
6. **State Persistence** - Save current state for next run
7. **Reporting** - Generate summary of actions taken

### Apify Scheduler
- Supports cron expressions
- Can run every 15 minutes: `*/15 * * * *`
- Configured via Apify Console or API

## File Structure
```
supplier-stock-alert/
├── .actor/
│   ├── actor.json
│   └── Dockerfile
├── src/
│   ├── main.js
│   ├── inventory-checker.js
│   ├── google-ads-manager.js
│   ├── state-manager.js
│   └── utils.js
├── INPUT_SCHEMA.json
├── package.json
└── README.md
```
