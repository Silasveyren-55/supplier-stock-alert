# Deployment Guide

This guide walks you through deploying the Supplier Stock Alert Actor to the Apify platform.

## Prerequisites

1. **Apify Account**: Create an account at [apify.com](https://apify.com)
2. **Apify CLI**: Install the Apify CLI globally:
   ```bash
   npm install -g apify-cli
   ```
3. **Google Ads API Credentials**: You'll need:
   - Client ID (from Google Cloud Console)
   - Client Secret (from Google Cloud Console)
   - Developer Token (from Google Ads API Center)
   - Refresh Token (generated via OAuth2 flow)
   - Customer ID (your Google Ads account ID)

## Step 1: Login to Apify

```bash
apify login
```

Follow the prompts to authenticate with your Apify account.

## Step 2: Initialize the Actor

If you haven't already, navigate to the project directory:

```bash
cd supplier-stock-alert
```

## Step 3: Push to Apify

Deploy the actor to your Apify account:

```bash
apify push
```

This will:
1. Build the Docker image
2. Upload the actor to Apify
3. Create a new actor in your account (or update an existing one)

## Step 4: Configure the Actor

1. Go to [Apify Console](https://console.apify.com)
2. Navigate to **Actors** → **supplier-stock-alert**
3. Click on the **Input** tab
4. Configure your input parameters:

### Required Configuration

```json
{
  "products": [
    {
      "sku": "YOUR-SKU-001",
      "url": "https://your-supplier.com/product/001",
      "stockSelector": ".stock-quantity",
      "adGroupId": "YOUR_AD_GROUP_ID"
    }
  ],
  "stockThreshold": 5,
  "googleAdsClientId": "YOUR_CLIENT_ID.apps.googleusercontent.com",
  "googleAdsClientSecret": "YOUR_CLIENT_SECRET",
  "googleAdsDeveloperToken": "YOUR_DEVELOPER_TOKEN",
  "googleAdsRefreshToken": "YOUR_REFRESH_TOKEN",
  "googleAdsCustomerId": "1234567890"
}
```

## Step 5: Test the Actor

1. Click **Start** to run the actor manually
2. Enable **Dry Run** mode for initial testing
3. Check the logs for any errors
4. Verify the output in the **Dataset** tab

## Step 6: Set Up Scheduling

1. Go to the **Schedules** tab
2. Click **Create new schedule**
3. Configure the schedule:
   - **Name**: `Stock Check - Every 15 Minutes`
   - **Cron expression**: `*/15 * * * *`
   - **Timezone**: Select your timezone
4. Click **Save**

## Step 7: Configure Notifications (Optional)

### Slack Integration

1. Create a Slack webhook:
   - Go to [Slack API](https://api.slack.com/apps)
   - Create a new app or use an existing one
   - Enable **Incoming Webhooks**
   - Create a webhook URL

2. Add the webhook URL to your actor input:
   ```json
   {
     "enableNotifications": true,
     "webhookUrl": "https://hooks.slack.com/services/YOUR/WEBHOOK/URL"
   }
   ```

### Discord Integration

1. Create a Discord webhook:
   - Go to your Discord server settings
   - Navigate to **Integrations** → **Webhooks**
   - Create a new webhook and copy the URL

2. Add the webhook URL to your actor input

## Step 8: Monitor Performance

### Apify Console

- **Runs**: View execution history, logs, and statistics
- **Storage**: Check the Key-Value Store for state data
- **Datasets**: Review run summaries and product details

### Recommended Monitoring

1. Set up Apify email notifications for failed runs
2. Monitor the webhook notifications for real-time alerts
3. Periodically review the run statistics for optimization

## Troubleshooting

### Build Failures

If the build fails, check:
- `package.json` for correct dependencies
- `Dockerfile` for proper configuration
- Node.js version compatibility

### Runtime Errors

Common issues:
1. **Invalid credentials**: Verify all Google Ads credentials
2. **Selector not found**: Test CSS selectors on the supplier website
3. **Rate limiting**: Reduce product count or increase schedule interval

### Getting Help

- [Apify Documentation](https://docs.apify.com)
- [Apify Discord](https://discord.gg/apify)
- [GitHub Issues](https://github.com/your-repo/issues)

## Updating the Actor

To update your deployed actor:

1. Make changes to the code locally
2. Test locally with `npm start`
3. Push updates: `apify push`

The actor will automatically use the new version on the next scheduled run.

## Cost Optimization

### Apify Platform Costs

- **Compute Units**: Based on memory and runtime
- **Storage**: Key-Value Store and Dataset usage
- **Proxy**: If using Apify proxy

### Recommendations

1. Start with minimal memory (256MB)
2. Optimize product count per run
3. Use efficient CSS selectors
4. Enable caching where possible

## Security Best Practices

1. **Never commit credentials** to version control
2. Use Apify's **Secret Input** fields for sensitive data
3. Rotate refresh tokens periodically
4. Monitor for unauthorized access

---

For additional support, contact the Apify team or open an issue on GitHub.
