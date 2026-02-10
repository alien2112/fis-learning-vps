/**
 * =============================================================================
 * AI MODEL CONFIGURATION
 * =============================================================================
 *
 * Central configuration for all AI models and providers.
 * To add/remove models, simply edit this file.
 *
 * Model properties:
 *   - id: Unique identifier (used in API calls)
 *   - name: Human-readable display name
 *   - provider: Provider ID (gemini, groq, openrouter, huggingface)
 *   - modelId: Provider-specific model identifier
 *   - icon: Emoji icon for UI
 *   - cost: Price tier (free, cheap, moderate, expensive)
 *   - speed: Response speed (fastest, very-fast, fast, medium, slow)
 *   - quality: Quality rating 1-5
 *   - contextWindow: Max context tokens
 *   - enabled: Whether the model is available for use
 *   - capabilities: What the model can do
 *
 * =============================================================================
 */

const modelConfig = {
  // ===========================================================================
  // PROVIDER CONFIGURATIONS
  // ===========================================================================
  providers: {
    gemini: {
      id: 'gemini',
      name: 'Google Gemini',
      enabled: !!process.env.GEMINI_API_KEY,
      apiKeyEnv: 'GEMINI_API_KEY',
      description: 'Google\'s advanced AI models',
      website: 'https://ai.google.dev/',
    },
    groq: {
      id: 'groq',
      name: 'Groq',
      enabled: !!process.env.GROQ_API_KEY,
      apiKeyEnv: 'GROQ_API_KEY',
      description: 'Ultra-fast inference for open models',
      website: 'https://groq.com/',
    },
    openrouter: {
      id: 'openrouter',
      name: 'OpenRouter',
      enabled: !!process.env.OPENROUTER_API_KEY,
      apiKeyEnv: 'OPENROUTER_API_KEY',
      description: 'Unified API for multiple AI providers',
      website: 'https://openrouter.ai/',
    },
    huggingface: {
      id: 'huggingface',
      name: 'HuggingFace',
      enabled: !!process.env.HF_API_KEY,
      apiKeyEnv: 'HF_API_KEY',
      description: 'Open-source model hosting',
      website: 'https://huggingface.co/',
    },
    mock: {
      id: 'mock',
      name: 'Mock Provider',
      enabled: true, // Always enabled for testing
      apiKeyEnv: null,
      description: 'Testing provider with mock responses',
      website: null,
    },
  },

  // ===========================================================================
  // MODEL CONFIGURATIONS
  // ===========================================================================
  models: {
    // =========================================================================
    // GOOGLE GEMINI MODELS
    // =========================================================================
    'gemini-2.0-flash': {
      id: 'gemini-2.0-flash',
      name: 'Gemini 2.0 Flash',
      provider: 'gemini',
      modelId: 'gemini-2.0-flash-exp',
      icon: '⚡',
      cost: 'cheap',
      speed: 'fastest',
      quality: 5,
      contextWindow: 1000000,
      enabled: true,
      capabilities: ['qa', 'summarize', 'explain', 'chat', 'code'],
      description: 'Latest and fastest Gemini model with excellent quality',
    },
    'gemini-1.5-flash': {
      id: 'gemini-1.5-flash',
      name: 'Gemini 1.5 Flash',
      provider: 'gemini',
      modelId: 'gemini-1.5-flash',
      icon: '💨',
      cost: 'cheap',
      speed: 'very-fast',
      quality: 4,
      contextWindow: 1000000,
      enabled: true,
      capabilities: ['qa', 'summarize', 'explain', 'chat', 'code'],
      description: 'Fast and efficient for most tasks',
    },
    'gemini-1.5-pro': {
      id: 'gemini-1.5-pro',
      name: 'Gemini 1.5 Pro',
      provider: 'gemini',
      modelId: 'gemini-1.5-pro',
      icon: '🌟',
      cost: 'moderate',
      speed: 'medium',
      quality: 5,
      contextWindow: 2000000,
      enabled: true,
      capabilities: ['qa', 'summarize', 'explain', 'chat', 'code', 'analysis'],
      description: 'Most capable Gemini model for complex tasks',
    },

    // =========================================================================
    // GROQ MODELS (Ultra-fast inference)
    // =========================================================================
    'llama-3.3-70b-versatile': {
      id: 'llama-3.3-70b-versatile',
      name: 'Llama 3.3 70B Versatile',
      provider: 'groq',
      modelId: 'llama-3.3-70b-versatile',
      icon: '🦙',
      cost: 'free',
      speed: 'very-fast',
      quality: 5,
      contextWindow: 128000,
      enabled: true,
      capabilities: ['qa', 'summarize', 'explain', 'chat', 'code'],
      description: 'Most capable Llama model with excellent reasoning',
    },
    'llama-3.1-8b-instant': {
      id: 'llama-3.1-8b-instant',
      name: 'Llama 3.1 8B Instant',
      provider: 'groq',
      modelId: 'llama-3.1-8b-instant',
      icon: '⚡',
      cost: 'free',
      speed: 'fastest',
      quality: 4,
      contextWindow: 128000,
      enabled: true,
      capabilities: ['qa', 'summarize', 'explain', 'chat'],
      description: 'Fastest model for quick responses',
    },
    'llama-3.1-70b-versatile': {
      id: 'llama-3.1-70b-versatile',
      name: 'Llama 3.1 70B Versatile',
      provider: 'groq',
      modelId: 'llama-3.1-70b-versatile',
      icon: '🦙',
      cost: 'free',
      speed: 'fast',
      quality: 5,
      contextWindow: 128000,
      enabled: true,
      capabilities: ['qa', 'summarize', 'explain', 'chat', 'code'],
      description: 'Powerful 70B model for complex tasks',
    },
    'gemma2-9b-it': {
      id: 'gemma2-9b-it',
      name: 'Gemma 2 9B',
      provider: 'groq',
      modelId: 'gemma2-9b-it',
      icon: '💎',
      cost: 'free',
      speed: 'very-fast',
      quality: 4,
      contextWindow: 8192,
      enabled: true,
      capabilities: ['qa', 'summarize', 'explain', 'chat'],
      description: 'Google\'s efficient open model',
    },
    'mixtral-8x7b-32768': {
      id: 'mixtral-8x7b-32768',
      name: 'Mixtral 8x7B',
      provider: 'groq',
      modelId: 'mixtral-8x7b-32768',
      icon: '🎭',
      cost: 'free',
      speed: 'fast',
      quality: 4,
      contextWindow: 32768,
      enabled: true,
      capabilities: ['qa', 'summarize', 'explain', 'chat', 'code'],
      description: 'Mixture-of-experts model from Mistral',
    },

    // =========================================================================
    // OPENROUTER MODELS
    // =========================================================================
    'llama-3.3-70b-or': {
      id: 'llama-3.3-70b-or',
      name: 'Llama 3.3 70B (OpenRouter)',
      provider: 'openrouter',
      modelId: 'meta-llama/llama-3.3-70b-instruct:free',
      icon: '🦙',
      cost: 'free',
      speed: 'fast',
      quality: 5,
      contextWindow: 128000,
      enabled: true,
      capabilities: ['qa', 'summarize', 'explain', 'chat', 'code'],
      description: 'Meta\'s Llama 3.3 70B via OpenRouter free tier',
    },
    'step-3.5-flash': {
      id: 'step-3.5-flash',
      name: 'Step 3.5 Flash',
      provider: 'openrouter',
      modelId: 'stepfun/step-3.5-flash:free',
      icon: '⚡',
      cost: 'free',
      speed: 'very-fast',
      quality: 4,
      contextWindow: 131072,
      enabled: true,
      capabilities: ['qa', 'summarize', 'explain', 'chat', 'code'],
      description: 'StepFun\'s fast reasoning model via OpenRouter',
    },
    'nemotron-nano': {
      id: 'nemotron-nano',
      name: 'Nemotron Nano 30B',
      provider: 'openrouter',
      modelId: 'nvidia/nemotron-3-nano-30b-a3b:free',
      icon: '🟢',
      cost: 'free',
      speed: 'fast',
      quality: 4,
      contextWindow: 131072,
      enabled: true,
      capabilities: ['qa', 'summarize', 'explain', 'chat', 'code'],
      description: 'NVIDIA\'s efficient nano model via OpenRouter',
    },

    // =========================================================================
    // HUGGINGFACE MODELS
    // =========================================================================
    'llama-3.1-8b-hf': {
      id: 'llama-3.1-8b-hf',
      name: 'Llama 3.1 8B (HuggingFace)',
      provider: 'huggingface',
      modelId: 'meta-llama/Llama-3.1-8B-Instruct',
      icon: '🤗',
      cost: 'free',
      speed: 'medium',
      quality: 4,
      contextWindow: 128000,
      enabled: true,
      capabilities: ['qa', 'summarize', 'explain', 'chat'],
      description: 'Meta Llama 3.1 8B via HuggingFace Router',
    },

    // =========================================================================
    // MOCK MODEL (for testing)
    // =========================================================================
    'mock': {
      id: 'mock',
      name: 'Mock Model',
      provider: 'mock',
      modelId: 'mock',
      icon: '🧪',
      cost: 'free',
      speed: 'fastest',
      quality: 1,
      contextWindow: 4096,
      enabled: true,
      capabilities: ['qa', 'summarize', 'explain', 'chat'],
      description: 'Mock model for testing without API calls',
    },
  },
};

/**
 * Get models by provider
 * @param {string} providerId - Provider ID
 * @returns {Array} List of model configurations
 */
function getModelsByProvider(providerId) {
  return Object.values(modelConfig.models).filter(
    model => model.provider === providerId && model.enabled
  );
}

/**
 * Get all enabled providers
 * @returns {Array<string>} List of enabled provider IDs
 */
function getEnabledProviders() {
  return Object.entries(modelConfig.providers)
    .filter(([_, config]) => config.enabled)
    .map(([id]) => id);
}

/**
 * Get model by ID
 * @param {string} modelId - Model ID
 * @returns {Object|null} Model configuration or null
 */
function getModel(modelId) {
  return modelConfig.models[modelId] || null;
}

/**
 * Get default model for a provider
 * @param {string} providerId - Provider ID
 * @returns {Object|null} Default model configuration
 */
function getDefaultModel(providerId) {
  const models = getModelsByProvider(providerId);
  return models.length > 0 ? models[0] : null;
}

/**
 * Get all models matching a capability
 * @param {string} capability - Capability to filter by (e.g., 'code', 'summarize')
 * @returns {Array} List of model configurations
 */
function getModelsByCapability(capability) {
  return Object.values(modelConfig.models).filter(
    model => model.enabled && model.capabilities.includes(capability)
  );
}

/**
 * Get provider configuration
 * @param {string} providerId - Provider ID
 * @returns {Object|null} Provider configuration
 */
function getProvider(providerId) {
  return modelConfig.providers[providerId] || null;
}

module.exports = {
  modelConfig,
  getModelsByProvider,
  getEnabledProviders,
  getModel,
  getDefaultModel,
  getModelsByCapability,
  getProvider,
};
