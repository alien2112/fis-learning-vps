const crypto = require('crypto');
const { supabaseAdmin } = require('../../config/supabase');
const logger = require('../../config/logger');

class WebhookService {
  constructor() {
    this.activeWebhooks = new Map(); // Cache for active webhooks
    this.lastCacheUpdate = 0;
    this.cacheTTL = 5 * 60 * 1000; // 5 minutes
  }

  /**
   * Trigger a webhook event
   * @param {string} eventName - Event name (e.g., 'user.created', 'ai.limit_reached')
   * @param {Object} payload - Event payload data
   * @param {Object} metadata - Additional metadata (optional)
   */
  async triggerEvent(eventName, payload, metadata = {}) {
    try {
      // Get active webhooks for this event
      const webhooks = await this.getWebhooksForEvent(eventName);

      if (webhooks.length === 0) {
        logger.debug(`No webhooks found for event: ${eventName}`);
        return { triggered: 0, results: [] };
      }

      const results = [];
      
      // Trigger each webhook in parallel
      const promises = webhooks.map(async (webhook) => {
        try {
          const result = await this.deliverWebhook(webhook, eventName, payload, metadata);
          results.push({ webhookId: webhook.id, success: true, result });
        } catch (error) {
          logger.error('Webhook delivery failed:', {
            webhookId: webhook.id,
            eventName,
            error: error.message
          });
          results.push({ webhookId: webhook.id, success: false, error: error.message });
        }
      });

      await Promise.allSettled(promises);

      logger.info(`Triggered ${webhooks.length} webhooks for event: ${eventName}`, {
        webhookIds: webhooks.map(w => w.id)
      });

      return {
        triggered: webhooks.length,
        results
      };
    } catch (error) {
      logger.error('Failed to trigger webhook event:', {
        eventName,
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Get active webhooks that subscribe to a specific event
   * @param {string} eventName - Event name
   * @returns {Promise<Array>} Array of webhook objects
   */
  async getWebhooksForEvent(eventName) {
    const now = Date.now();
    
    // Refresh cache if needed
    if (now - this.lastCacheUpdate > this.cacheTTL) {
      await this.refreshWebhookCache();
    }

    // Filter cached webhooks for this event
    const allWebhooks = Array.from(this.activeWebhooks.values());
    return allWebhooks.filter(webhook => 
      webhook.is_active && 
      webhook.events.includes(eventName)
    );
  }

  /**
   * Refresh the webhook cache from database
   */
  async refreshWebhookCache() {
    try {
      const { data, error } = await supabaseAdmin
        .from('webhooks')
        .select('*')
        .eq('is_active', true);

      if (error) throw error;

      this.activeWebhooks.clear();
      data.forEach(webhook => {
        this.activeWebhooks.set(webhook.id, webhook);
      });

      this.lastCacheUpdate = Date.now();
      logger.debug(`Refreshed webhook cache: ${data.length} active webhooks`);
    } catch (error) {
      logger.error('Failed to refresh webhook cache:', error);
    }
  }

  /**
   * Deliver a webhook to its endpoint
   * @param {Object} webhook - Webhook object
   * @param {string} eventName - Event name
   * @param {Object} payload - Event payload
   * @param {Object} metadata - Additional metadata
   * @returns {Promise<Object>} Delivery result
   */
  async deliverWebhook(webhook, eventName, payload, metadata) {
    const deliveryId = crypto.randomUUID();
    const startTime = Date.now();

    try {
      // Prepare webhook payload
      const webhookPayload = {
        id: deliveryId,
        event: eventName,
        timestamp: new Date().toISOString(),
        data: payload,
        metadata: {
          ...metadata,
          webhook_id: webhook.id,
          webhook_name: webhook.name
        }
      };

      // Generate HMAC signature
      const signature = this.generateSignature(webhook.secret_hash, webhookPayload);

      // Make HTTP request
      const response = await fetch(webhook.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'FIS-Learning-Webhooks/1.0',
          'X-FIS-Event': eventName,
          'X-FIS-Delivery-ID': deliveryId,
          'X-FIS-Signature': signature
        },
        body: JSON.stringify(webhookPayload),
        timeout: 30000 // 30 second timeout
      });

      const responseText = await response.text();
      const deliveryTime = Date.now() - startTime;

      // Log delivery attempt
      await this.logDeliveryAttempt({
        webhook_id: webhook.id,
        event: eventName,
        payload: webhookPayload,
        response_status: response.status,
        response_body: responseText,
        attempt_count: 1,
        delivered_at: new Date().toISOString()
      });

      // Update webhook last delivery
      await this.updateWebhookStats(webhook.id, response.status, deliveryTime);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${responseText}`);
      }

      return {
        deliveryId,
        status: response.status,
        deliveryTime,
        success: true
      };
    } catch (error) {
      const deliveryTime = Date.now() - startTime;
      
      // Log failed delivery
      await this.logDeliveryAttempt({
        webhook_id: webhook.id,
        event: eventName,
        payload: { error: error.message },
        response_status: 0,
        response_body: error.message,
        attempt_count: 1,
        delivered_at: new Date().toISOString()
      });

      // Handle retry logic
      await this.handleFailedDelivery(webhook, eventName, payload, metadata, error);

      throw error;
    }
  }

  /**
   * Generate HMAC signature for webhook payload
   * @param {string} secretHash - Hashed webhook secret
   * @param {Object} payload - Webhook payload
   * @returns {string} HMAC signature
   */
  generateSignature(secretHash, payload) {
    // Note: In production, you'd need to store the actual secret securely
    // This is a simplified version using the hash
    const payloadString = JSON.stringify(payload);
    return crypto
      .createHmac('sha256', secretHash)
      .update(payloadString)
      .digest('hex');
  }

  /**
   * Log webhook delivery attempt
   * @param {Object} deliveryData - Delivery attempt data
   */
  async logDeliveryAttempt(deliveryData) {
    try {
      await supabaseAdmin
        .from('webhook_deliveries')
        .insert(deliveryData);
    } catch (error) {
      logger.error('Failed to log webhook delivery:', error);
    }
  }

  /**
   * Update webhook statistics after delivery
   * @param {string} webhookId - Webhook ID
   * @param {number} statusCode - HTTP status code
   * @param {number} deliveryTime - Delivery time in milliseconds
   */
  async updateWebhookStats(webhookId, statusCode, deliveryTime) {
    try {
      const updates = {
        last_delivery_at: new Date().toISOString(),
        last_status_code: statusCode
      };

      // Increment failure count if non-2xx status
      if (statusCode < 200 || statusCode >= 300) {
        const { data: webhook } = await supabaseAdmin
          .from('webhooks')
          .select('failure_count, max_retries')
          .eq('id', webhookId)
          .single();

        if (webhook) {
          const newFailureCount = (webhook.failure_count || 0) + 1;
          updates.failure_count = newFailureCount;

          // Disable webhook if max retries exceeded
          if (newFailureCount >= (webhook.max_retries || 3)) {
            updates.is_active = false;
            logger.warn(`Webhook disabled due to too many failures: ${webhookId}`);
          }
        }
      } else {
        // Reset failure count on success
        updates.failure_count = 0;
      }

      await supabaseAdmin
        .from('webhooks')
        .update(updates)
        .eq('id', webhookId);

      // Update cache
      if (this.activeWebhooks.has(webhookId)) {
        const cached = this.activeWebhooks.get(webhookId);
        Object.assign(cached, updates);
        if (!updates.is_active) {
          this.activeWebhooks.delete(webhookId);
        }
      }
    } catch (error) {
      logger.error('Failed to update webhook stats:', error);
    }
  }

  /**
   * Handle failed webhook delivery with retry logic
   * @param {Object} webhook - Webhook object
   * @param {string} eventName - Event name
   * @param {Object} payload - Event payload
   * @param {Object} metadata - Additional metadata
   * @param {Error} error - Delivery error
   */
  async handleFailedDelivery(webhook, eventName, payload, metadata, error) {
    const { failure_count = 0, max_retries = 3 } = webhook;
    
    if (failure_count < max_retries) {
      // Schedule retry with exponential backoff
      const delay = Math.min(1000 * Math.pow(2, failure_count), 30000); // Max 30 seconds
      
      setTimeout(async () => {
        try {
          logger.info(`Retrying webhook ${webhook.id} for event ${eventName} (attempt ${failure_count + 1})`);
          await this.deliverWebhook(webhook, eventName, payload, metadata);
        } catch (retryError) {
          logger.error(`Webhook retry failed: ${retryError.message}`);
        }
      }, delay);
    } else {
      logger.error(`Webhook ${webhook.id} failed permanently after ${max_retries} retries`);
    }
  }

  /**
   * Test a webhook by sending a test event
   * @param {string} webhookId - Webhook ID
   * @returns {Promise<Object>} Test result
   */
  async testWebhook(webhookId) {
    try {
      const { data: webhook, error } = await supabaseAdmin
        .from('webhooks')
        .select('*')
        .eq('id', webhookId)
        .single();

      if (error || !webhook) {
        throw new Error('Webhook not found');
      }

      const testPayload = {
        type: 'test',
        message: 'This is a test webhook delivery',
        timestamp: new Date().toISOString()
      };

      const result = await this.deliverWebhook(webhook, 'webhook.test', testPayload, {
        test: true
      });

      return {
        success: true,
        result
      };
    } catch (error) {
      logger.error('Webhook test failed:', { webhookId, error: error.message });
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Get webhook delivery history
   * @param {string} webhookId - Webhook ID
   * @param {Object} options - Query options
   * @returns {Promise<Object>} Delivery history
   */
  async getDeliveryHistory(webhookId, options = {}) {
    const { page = 1, limit = 50, event } = options;
    const from = (page - 1) * limit;
    const to = from + limit - 1;

    let query = supabaseAdmin
      .from('webhook_deliveries')
      .select('*', { count: 'exact' })
      .eq('webhook_id', webhookId)
      .order('delivered_at', { ascending: false })
      .range(from, to);

    if (event) {
      query = query.eq('event', event);
    }

    const { data, error, count } = await query;

    if (error) throw error;

    return {
      deliveries: data || [],
      pagination: {
        page,
        limit,
        total: count || 0,
        pages: Math.ceil((count || 0) / limit)
      }
    };
  }

  /**
   * Clear webhook cache (call after webhook updates)
   */
  clearCache() {
    this.activeWebhooks.clear();
    this.lastCacheUpdate = 0;
    logger.info('Webhook cache cleared');
  }
}

module.exports = new WebhookService();
