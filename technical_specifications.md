# Technical Specifications: Supplier Stock Alert Actor

## 1. Introduction

This document outlines the technical specifications for the **Supplier Stock Alert Actor**, an Apify Actor designed to monitor supplier inventory levels and automatically pause or enable Google Ads campaigns based on stock availability. The primary goal of this actor is to prevent wasted ad spend on out-of-stock products, thereby improving the Return on Ad Spend (ROAS).

The actor will be built using Node.js and will leverage the Apify SDK, Cheerio for web scraping, and the `google-ads-api` library for interacting with the Google Ads API.

## 2. System Architecture

The system is designed as a modular Apify Actor that runs on a schedule. The architecture consists of several key components that interact to perform the required tasks.

![System Architecture Diagram](./architecture.png)

### 2.1. Component Overview

| Component               | Description                                                                                                                              | Technology/Tool         |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| **Apify Scheduler**     | Triggers the actor to run at a specified interval (every 15 minutes).                                                                    | Apify Platform          |
| **Supplier Stock Alert Actor** | The main application logic that orchestrates the entire process.                                                                       | Apify SDK (Node.js)     |
| **CheerioCrawler**      | A fast, lightweight web scraper used to fetch and parse HTML from supplier websites to extract inventory information.                  | Crawlee (Cheerio)       |
| **Google Ads Manager**  | A module responsible for communicating with the Google Ads API to pause or enable ad groups based on stock levels.                     | `google-ads-api` npm    |
| **State Manager**       | A module that handles the reading and writing of the actor's state to the Apify Key-Value Store, ensuring persistence between runs. | Apify SDK KeyValueStore |
| **Apify Key-Value Store** | A persistent storage solution on the Apify platform used to store the actor's state, including the last known stock levels and ad statuses. | Apify Platform          |
| **Supplier Websites**   | The external e-commerce sites where the inventory levels of products are monitored.                                                      | -                       |
| **Google Ads API**      | The external API used to manage Google Ads campaigns programmatically.                                                                   | Google Cloud            |

## 3. Data Flow

1.  The **Apify Scheduler** triggers the **Supplier Stock Alert Actor** every 15 minutes.
2.  The actor reads its configuration from the **Input Schema**, which includes supplier URLs, Google Ads credentials, and SKU-to-ad mappings.
3.  The **State Manager** retrieves the previous state from the **Apify Key-Value Store**.
4.  The **CheerioCrawler** is initiated to scrape the specified **Supplier Websites** for the current stock levels of the products.
5.  The extracted stock data is compared with the stock threshold defined in the input.
6.  The actor's logic determines which ads need to be paused (stock below threshold) or re-enabled (stock replenished).
7.  The **Google Ads Manager** sends the necessary requests to the **Google Ads API** to update the status of the corresponding ad groups.
8.  The **State Manager** updates the **Apify Key-Value Store** with the new stock levels and ad statuses.
9.  The actor logs its actions and exits.

## 4. Component Specifications

### 4.1. `main.js` (Main Actor File)

This file will contain the primary logic of the actor, orchestrating the steps outlined in the Data Flow section. It will be responsible for:

- Initializing the Apify Actor using `Actor.init()`.
- Reading and validating the input from `INPUT_SCHEMA.json`.
- Initializing the `InventoryChecker`, `GoogleAdsManager`, and `StateManager` modules.
- Executing the main workflow: fetching stock, comparing with the previous state, and updating ads.
- Handling the actor's lifecycle and exiting gracefully with `Actor.exit()`.

### 4.2. `inventory-checker.js`

This module will be responsible for scraping the supplier websites to get the inventory data.

- It will use `CheerioCrawler` for efficient, non-browser-based scraping.
- It will accept a list of URLs and a CSS selector for the stock element as input.
- It will return a structured object containing the scraped stock information for each product.

### 4.3. `google-ads-manager.js`

This module will encapsulate all interactions with the Google Ads API.

- It will use the `google-ads-api` npm package.
- It will handle authentication with the Google Ads API using the credentials provided in the input.
- It will provide methods to pause and enable ad groups by their IDs.

### 4.4. `state-manager.js`

This module will manage the actor's state using the Apify Key-Value Store.

- It will provide methods to `getState()` and `saveState()`.
- The state object will contain information such as the last known stock levels for each product and the status of each managed ad group.

## 5. Input Schema (`INPUT_SCHEMA.json`)

The actor's input will be defined by the following schema:

```json
{
  "title": "Supplier Stock Alert Actor Input",
  "type": "object",
  "schemaVersion": 1,
  "properties": {
    "supplierUrls": {
      "title": "Supplier Product URLs",
      "type": "array",
      "description": "An array of URLs for the supplier product pages to monitor.",
      "editor": "stringList"
    },
    "stockSelector": {
      "title": "Stock CSS Selector",
      "type": "string",
      "description": "The CSS selector to locate the stock count element on the product pages.",
      "editor": "string"
    },
    "stockThreshold": {
      "title": "Stock Threshold",
      "type": "integer",
      "description": "The stock level below which the corresponding Google Ads SKU should be paused.",
      "default": 5
    },
    "googleAds": {
      "title": "Google Ads API Credentials",
      "type": "object",
      "description": "Credentials for accessing the Google Ads API.",
      "properties": {
        "client_id": {
          "title": "Client ID",
          "type": "string",
          "editor": "string"
        },
        "client_secret": {
          "title": "Client Secret",
          "type": "string",
          "editor": "string"
        },
        "developer_token": {
          "title": "Developer Token",
          "type": "string",
          "editor": "string"
        },
        "refresh_token": {
          "title": "Refresh Token",
          "type": "string",
          "editor": "string"
        },
        "customer_id": {
          "title": "Customer ID",
          "type": "string",
          "editor": "string"
        }
      }
    },
    "skuAdGroupMapping": {
      "title": "SKU to Ad Group Mapping",
      "type": "string",
      "description": "A JSON string mapping product SKUs to their corresponding Google Ads Ad Group IDs.",
      "editor": "json"
    }
  },
  "required": ["supplierUrls", "stockSelector", "googleAds", "skuAdGroupMapping"]
}
```

## 6. State Management

The actor will maintain its state between runs using the Apify Key-Value Store. A single record named `ACTOR_STATE` will be used to store a JSON object with the following structure:

```json
{
  "lastRunDate": "2025-12-23T12:00:00Z",
  "products": {
    "SKU123": {
      "stock": 10,
      "adGroupStatus": "ENABLED"
    },
    "SKU456": {
      "stock": 3,
      "adGroupStatus": "PAUSED"
    }
  }
}
```

This state will be used to determine if a product's stock level or ad status has changed since the last run, minimizing unnecessary API calls.

## 7. Error Handling and Logging

- **Error Handling**: The actor will include robust error handling for network issues, scraping failures, and API errors. The `maxRequestRetries` option in `CheerioCrawler` will be used to handle transient network errors during scraping. Errors from the Google Ads API will be caught and logged.
- **Logging**: The actor will use the Apify `log` utility to provide detailed logging at different levels (DEBUG, INFO, WARNING, ERROR). This will help in monitoring the actor's execution and debugging any issues.

## 8. Deployment and Scheduling

- **Deployment**: The actor will be deployed to the Apify platform by pushing the source code to an Apify Git repository or by using the Apify CLI.
- **Scheduling**: Once deployed, the actor will be scheduled to run every 15 minutes using the Apify Scheduler. The cron expression for this schedule will be `*/15 * * * *`.

## 9. Testing Strategy

1.  **Unit Tests**: Individual modules (`inventory-checker.js`, `google-ads-manager.js`, `state-manager.js`) will be tested in isolation using a testing framework like Jest.
2.  **Integration Tests**: The actor will be tested as a whole with mock data and mock APIs to ensure that the components work together correctly.
3.  **End-to-End Tests**: The actor will be run locally against a staging environment (if available) or a limited set of real data to validate the entire workflow.
4.  **Production Monitoring**: After deployment, the actor's logs will be closely monitored to ensure it is running as expected.
