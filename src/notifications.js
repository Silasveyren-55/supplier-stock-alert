/**
 * Notifications Module
 * 
 * Handles sending notifications via webhooks (Slack, Discord, etc.)
 * when ads are paused or enabled due to stock changes.
 */

import { log } from 'crawlee';

/**
 * Notification Manager class
 */
export class NotificationManager {
    constructor(config) {
        this.webhookUrl = config.webhookUrl;
        this.enabled = config.enabled && !!config.webhookUrl;
    }
    
    /**
     * Send a notification via webhook
     * @param {Object} payload - The notification payload
     */
    async send(payload) {
        if (!this.enabled) {
            log.debug('Notifications disabled, skipping');
            return;
        }
        
        try {
            const response = await fetch(this.webhookUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(payload)
            });
            
            if (!response.ok) {
                log.warning(`Webhook request failed: ${response.status} ${response.statusText}`);
            } else {
                log.info('Notification sent successfully');
            }
        } catch (error) {
            log.error(`Failed to send notification: ${error.message}`);
        }
    }
    
    /**
     * Send a Slack-formatted notification
     * @param {Object} summary - Run summary object
     */
    async sendSlackNotification(summary) {
        const blocks = [
            {
                type: 'header',
                text: {
                    type: 'plain_text',
                    text: '📦 Supplier Stock Alert Report',
                    emoji: true
                }
            },
            {
                type: 'section',
                fields: [
                    {
                        type: 'mrkdwn',
                        text: `*Products Checked:*\n${summary.totalProducts}`
                    },
                    {
                        type: 'mrkdwn',
                        text: `*Run Time:*\n${summary.runTime}`
                    }
                ]
            }
        ];
        
        // Add paused ads section if any
        if (summary.pausedAds && summary.pausedAds.length > 0) {
            blocks.push({
                type: 'section',
                text: {
                    type: 'mrkdwn',
                    text: `*⏸️ Ads Paused (${summary.pausedAds.length}):*\n${summary.pausedAds.map(a => `• ${a.sku}: Stock ${a.stock} (threshold: ${a.threshold})`).join('\n')}`
                }
            });
        }
        
        // Add enabled ads section if any
        if (summary.enabledAds && summary.enabledAds.length > 0) {
            blocks.push({
                type: 'section',
                text: {
                    type: 'mrkdwn',
                    text: `*▶️ Ads Enabled (${summary.enabledAds.length}):*\n${summary.enabledAds.map(a => `• ${a.sku}: Stock ${a.stock}`).join('\n')}`
                }
            });
        }
        
        // Add errors section if any
        if (summary.errors && summary.errors.length > 0) {
            blocks.push({
                type: 'section',
                text: {
                    type: 'mrkdwn',
                    text: `*⚠️ Errors (${summary.errors.length}):*\n${summary.errors.map(e => `• ${e.sku}: ${e.reason}`).join('\n')}`
                }
            });
        }
        
        // Add footer
        blocks.push({
            type: 'context',
            elements: [
                {
                    type: 'mrkdwn',
                    text: `Run completed at ${new Date().toISOString()}`
                }
            ]
        });
        
        await this.send({ blocks });
    }
    
    /**
     * Send a Discord-formatted notification
     * @param {Object} summary - Run summary object
     */
    async sendDiscordNotification(summary) {
        const embed = {
            title: '📦 Supplier Stock Alert Report',
            color: summary.errors?.length > 0 ? 0xff9900 : 0x00ff00,
            fields: [
                {
                    name: 'Products Checked',
                    value: summary.totalProducts.toString(),
                    inline: true
                },
                {
                    name: 'Run Time',
                    value: summary.runTime,
                    inline: true
                }
            ],
            timestamp: new Date().toISOString()
        };
        
        if (summary.pausedAds?.length > 0) {
            embed.fields.push({
                name: `⏸️ Ads Paused (${summary.pausedAds.length})`,
                value: summary.pausedAds.map(a => `• ${a.sku}: Stock ${a.stock}`).join('\n').substring(0, 1024)
            });
        }
        
        if (summary.enabledAds?.length > 0) {
            embed.fields.push({
                name: `▶️ Ads Enabled (${summary.enabledAds.length})`,
                value: summary.enabledAds.map(a => `• ${a.sku}: Stock ${a.stock}`).join('\n').substring(0, 1024)
            });
        }
        
        if (summary.errors?.length > 0) {
            embed.fields.push({
                name: `⚠️ Errors (${summary.errors.length})`,
                value: summary.errors.map(e => `• ${e.sku}: ${e.reason}`).join('\n').substring(0, 1024)
            });
        }
        
        await this.send({ embeds: [embed] });
    }
    
    /**
     * Send a generic notification (auto-detects format based on webhook URL)
     * @param {Object} summary - Run summary object
     */
    async sendNotification(summary) {
        if (!this.enabled) return;
        
        // Detect webhook type and send appropriate format
        if (this.webhookUrl.includes('slack.com')) {
            await this.sendSlackNotification(summary);
        } else if (this.webhookUrl.includes('discord.com')) {
            await this.sendDiscordNotification(summary);
        } else {
            // Generic webhook format
            await this.send({
                event: 'stock_alert_run_complete',
                summary,
                timestamp: new Date().toISOString()
            });
        }
    }
}

/**
 * Create a notification manager instance
 * @param {Object} config - Configuration with webhookUrl and enabled flag
 * @returns {NotificationManager} - Notification manager instance
 */
export function createNotificationManager(config) {
    return new NotificationManager(config);
}

export default {
    NotificationManager,
    createNotificationManager
};
