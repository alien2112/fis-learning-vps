/**
 * =============================================================================
 * AI PROVIDER REGISTRY
 * =============================================================================
 *
 * Central registry for all AI providers.
 * Dynamically loads and manages provider instances.
 *
 * To add a new provider:
 *   1. Create a provider file in this directory (e.g., newprovider.provider.js)
 *   2. Add the provider ID to PROVIDER_MAP below
 *   3. Add configuration in config/models.js
 *
 * =============================================================================
 */

const logger = require('../../config/logger');
const { getProvider: getProviderConfig, getModel } = require('../config/models');

// Provider class mapping - add new providers here
const PROVIDER_MAP = {
  gemini: './gemini.provider',
  groq: './groq.provider',
  openrouter: './openrouter.provider',
  huggingface: './huggingface.provider',
  mock: './mock.provider',
};

// Cached provider instances
const providerCache = new Map();

/**
 * Lazy load a provider class
 * @param {string} providerId - Provider ID
 * @returns {Class|null} Provider class or null
 */
function loadProviderClass(providerId) {
  const modulePath = PROVIDER_MAP[providerId];

  if (!modulePath) {
    logger.warn(`Unknown provider: ${providerId}`);
    return null;
  }

  try {
    return require(modulePath);
  } catch (error) {
    logger.error(`Failed to load provider ${providerId}:`, error);
    return null;
  }
}

/**
 * Get or create a provider instance
 * @param {string} providerId - Provider ID (e.g., 'gemini', 'groq')
 * @param {Object} options - Provider options
 * @returns {Object|null} Provider instance or null
 */
function getProvider(providerId, options = {}) {
  // Check if we should use a specific model
  const modelId = options.model || options.modelId;

  // If a model is specified, get its provider
  if (modelId && !PROVIDER_MAP[providerId]) {
    const modelConfig = getModel(modelId);
    if (modelConfig) {
      providerId = modelConfig.provider;
      options.modelId = modelConfig.modelId;
    }
  }

  // Generate cache key
  const cacheKey = `${providerId}:${options.modelId || 'default'}`;

  // Return cached instance if available and no custom options
  if (providerCache.has(cacheKey) && Object.keys(options).length <= 1) {
    return providerCache.get(cacheKey);
  }

  // Load provider class
  const ProviderClass = loadProviderClass(providerId);

  if (!ProviderClass) {
    return null;
  }

  // Create new instance
  const provider = new ProviderClass(options);

  // Cache if using default options
  if (Object.keys(options).length <= 1) {
    providerCache.set(cacheKey, provider);
  }

  return provider;
}

/**
 * Get all available providers
 * @returns {Array<string>} List of available provider IDs
 */
function getAvailableProviders() {
  const available = [];

  for (const providerId of Object.keys(PROVIDER_MAP)) {
    const provider = getProvider(providerId);
    if (provider && provider.isConfigured()) {
      available.push(providerId);
    }
  }

  return available;
}

/**
 * Get all registered provider IDs
 * @returns {Array<string>} List of all provider IDs
 */
function getAllProviderIds() {
  return Object.keys(PROVIDER_MAP);
}

/**
 * Check health of all providers
 * @returns {Promise<Object>} Health status for all providers
 */
async function checkAllProvidersHealth() {
  const results = {};

  for (const providerId of Object.keys(PROVIDER_MAP)) {
    const provider = getProvider(providerId);

    if (!provider) {
      results[providerId] = {
        status: 'unavailable',
        error: 'Provider not loaded',
      };
      continue;
    }

    if (!provider.isConfigured()) {
      results[providerId] = {
        status: 'unconfigured',
        error: 'Missing API key',
      };
      continue;
    }

    try {
      results[providerId] = await provider.healthCheck();
    } catch (error) {
      results[providerId] = {
        status: 'error',
        error: error.message,
      };
    }
  }

  return results;
}

/**
 * Clear provider cache
 * @param {string} [providerId] - Optional specific provider to clear
 */
function clearCache(providerId = null) {
  if (providerId) {
    for (const [key] of providerCache) {
      if (key.startsWith(`${providerId}:`)) {
        providerCache.delete(key);
      }
    }
  } else {
    providerCache.clear();
  }
}

/**
 * Register a custom provider
 * @param {string} providerId - Provider ID
 * @param {string} modulePath - Path to provider module
 */
function registerProvider(providerId, modulePath) {
  PROVIDER_MAP[providerId] = modulePath;
  logger.info(`Registered custom provider: ${providerId}`);
}

/**
 * Unregister a provider
 * @param {string} providerId - Provider ID to remove
 */
function unregisterProvider(providerId) {
  if (PROVIDER_MAP[providerId]) {
    delete PROVIDER_MAP[providerId];
    clearCache(providerId);
    logger.info(`Unregistered provider: ${providerId}`);
  }
}

// Export base provider for extension
const BaseProvider = require('./base.provider');

module.exports = {
  getProvider,
  getAvailableProviders,
  getAllProviderIds,
  checkAllProvidersHealth,
  clearCache,
  registerProvider,
  unregisterProvider,
  BaseProvider,
  PROVIDER_MAP,
};
