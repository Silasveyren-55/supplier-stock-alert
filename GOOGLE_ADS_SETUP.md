# Google Ads API Setup Guide

This guide walks you through obtaining the necessary credentials to use the Google Ads API with the Supplier Stock Alert Actor.

## Overview

You'll need four credentials:
1. **Client ID** - OAuth2 application identifier
2. **Client Secret** - OAuth2 application secret
3. **Developer Token** - Google Ads API access token
4. **Refresh Token** - Long-lived OAuth2 token for your account

## Step 1: Create a Google Cloud Project

1. Go to [Google Cloud Console](https://console.cloud.google.com)
2. Click **Select a project** → **New Project**
3. Enter a project name (e.g., "Supplier Stock Alert")
4. Click **Create**

## Step 2: Enable the Google Ads API

1. In your Google Cloud project, go to **APIs & Services** → **Library**
2. Search for "Google Ads API"
3. Click on **Google Ads API**
4. Click **Enable**

## Step 3: Create OAuth2 Credentials

1. Go to **APIs & Services** → **Credentials**
2. Click **Create Credentials** → **OAuth client ID**
3. If prompted, configure the OAuth consent screen:
   - User Type: **External** (or Internal if using Google Workspace)
   - App name: "Supplier Stock Alert"
   - User support email: Your email
   - Developer contact: Your email
   - Click **Save and Continue**
4. Back in Credentials, select:
   - Application type: **Web application**
   - Name: "Supplier Stock Alert"
   - Authorized redirect URIs: `https://developers.google.com/oauthplayground`
5. Click **Create**
6. **Save the Client ID and Client Secret** - you'll need these!

## Step 4: Get a Developer Token

1. Sign in to your [Google Ads account](https://ads.google.com)
2. Click the **Tools & Settings** icon (wrench) in the top right
3. Under **Setup**, click **API Center**
4. If you don't have a developer token:
   - Click **Apply for access**
   - Fill out the application form
   - Wait for approval (can take a few days)
5. Once approved, copy your **Developer Token**

### Developer Token Levels

| Level | Description | Limitations |
|-------|-------------|-------------|
| Test | For development | 15,000 operations/day, test accounts only |
| Basic | For production | 15,000 operations/day |
| Standard | Higher volume | 1,000,000 operations/day |

For most use cases, **Basic** access is sufficient.

## Step 5: Generate a Refresh Token

### Using OAuth Playground

1. Go to [OAuth 2.0 Playground](https://developers.google.com/oauthplayground)

2. Click the **gear icon** (⚙️) in the top right
   - Check **Use your own OAuth credentials**
   - Enter your **Client ID** and **Client Secret**
   - Click **Close**

3. In Step 1 (Select & authorize APIs):
   - Find **Google Ads API v17** (or latest version)
   - Select `https://www.googleapis.com/auth/adwords`
   - Click **Authorize APIs**

4. Sign in with the Google account that has access to your Google Ads account

5. Grant the requested permissions

6. In Step 2 (Exchange authorization code for tokens):
   - Click **Exchange authorization code for tokens**
   - **Copy the Refresh Token** - this is what you need!

### Important Notes

- The refresh token does not expire unless revoked
- Keep it secure - it provides access to your Google Ads account
- If you need to regenerate, repeat Step 5

## Step 6: Find Your Customer ID

1. Sign in to [Google Ads](https://ads.google.com)
2. Your Customer ID is displayed in the top right corner
3. It's a 10-digit number (e.g., 123-456-7890)
4. **Remove the dashes** when entering in the actor input (e.g., 1234567890)

### Manager Accounts (MCC)

If you're using a Manager Account (MCC):
- Use the **Manager Account ID** as `googleAdsLoginCustomerId`
- Use the **Client Account ID** as `googleAdsCustomerId`

## Step 7: Find Ad Group IDs

1. Sign in to [Google Ads](https://ads.google.com)
2. Navigate to **Campaigns** → Select a campaign
3. Click on **Ad groups**
4. The Ad Group ID is visible in the URL or table
5. You can also use the Google Ads API to list all ad groups:

```javascript
const adGroups = await customer.query(`
  SELECT 
    ad_group.id,
    ad_group.name,
    campaign.name
  FROM ad_group
  WHERE campaign.status = 'ENABLED'
`);
```

## Credential Summary

After completing all steps, you should have:

| Credential | Example Format | Where to Find |
|------------|----------------|---------------|
| Client ID | `123456789.apps.googleusercontent.com` | Google Cloud Console |
| Client Secret | `GOCSPX-xxxxxxxxxxxxx` | Google Cloud Console |
| Developer Token | `aBcDeFgHiJkLmNoPqRs` | Google Ads API Center |
| Refresh Token | `1//0xxxxxxxxxxxxxxxxx` | OAuth Playground |
| Customer ID | `1234567890` | Google Ads Dashboard |

## Testing Your Credentials

Before deploying, test your credentials:

1. Set `dryRun: true` in your actor input
2. Run the actor
3. Check the logs for "Google Ads API client initialized successfully"

## Troubleshooting

### "Invalid credentials" Error

- Verify Client ID and Client Secret are correct
- Ensure the refresh token was generated with the correct OAuth credentials
- Check that the Google Ads API is enabled in your Cloud project

### "Developer token not approved" Error

- Your developer token may still be pending approval
- Check the API Center in Google Ads for status

### "Customer not found" Error

- Verify the Customer ID is correct (no dashes)
- Ensure the Google account has access to the specified customer
- If using MCC, verify the login customer ID

### "Insufficient permissions" Error

- The Google account may not have sufficient access
- Check user permissions in Google Ads under **Admin** → **Access and security**

## Security Best Practices

1. **Never share credentials** publicly or in code repositories
2. **Use Apify's secret input fields** for all credentials
3. **Rotate refresh tokens** periodically
4. **Use least-privilege access** - only grant necessary permissions
5. **Monitor API usage** in Google Cloud Console

## Additional Resources

- [Google Ads API Documentation](https://developers.google.com/google-ads/api/docs/start)
- [OAuth 2.0 for Google APIs](https://developers.google.com/identity/protocols/oauth2)
- [Google Ads API Best Practices](https://developers.google.com/google-ads/api/docs/best-practices/overview)
- [API Rate Limits](https://developers.google.com/google-ads/api/docs/best-practices/quotas)

---

If you encounter issues not covered here, consult the [Google Ads API support](https://developers.google.com/google-ads/api/support) or open an issue on GitHub.
