/**
 * AI Cost Calculator
 * Task 10: Calculate costs based on token usage and provider
 */

/**
 * Pricing per 1M tokens (as of Dec 2025)
 * Adjust these based on actual provider pricing
 */
const PRICING = {
  'openai-gpt-4': {
    input: 30.00,   // $30 per 1M input tokens
    output: 60.00   // $60 per 1M output tokens
  },
  'openai-gpt-3.5-turbo': {
    input: 0.50,    // $0.50 per 1M input tokens
    output: 1.50    // $1.50 per 1M output tokens
  },
  'gemini-1.5-pro': {
    input: 1.25,    // $1.25 per 1M input tokens
    output: 5.00    // $5.00 per 1M output tokens
  },
  'gemini-1.5-flash': {
    input: 0.075,   // $0.075 per 1M input tokens
    output: 0.30    // $0.30 per 1M output tokens
  },
  'claude-3-sonnet': {
    input: 3.00,    // $3 per 1M input tokens
    output: 15.00   // $15 per 1M output tokens
  },
  'claude-3-haiku': {
    input: 0.25,    // $0.25 per 1M input tokens
    output: 1.25    // $1.25 per 1M output tokens
  },
  'mock': {
    input: 0.00,    // Free for testing
    output: 0.00
  }
};

/**
 * Default pricing for unknown models
 */
const DEFAULT_PRICING = {
  input: 1.00,
  output: 2.00
};

/**
 * Get pricing for a specific model
 */
function getModelPricing(modelName) {
  if (!modelName) {
    return DEFAULT_PRICING;
  }

  // Normalize model name
  const normalizedName = modelName.toLowerCase().trim();

  // Try exact match first
  if (PRICING[normalizedName]) {
    return PRICING[normalizedName];
  }

  // Try partial matches
  for (const [key, pricing] of Object.entries(PRICING)) {
    if (normalizedName.includes(key) || key.includes(normalizedName)) {
      return pricing;
    }
  }

  return DEFAULT_PRICING;
}

/**
 * Calculate cost based on token usage
 * @param {number} inputTokens - Number of input tokens
 * @param {number} outputTokens - Number of output tokens
 * @param {string} modelName - Model identifier
 * @returns {object} Cost breakdown
 */
function calculateCost(inputTokens, outputTokens, modelName = 'mock') {
  const pricing = getModelPricing(modelName);

  // Calculate costs (pricing is per 1M tokens)
  const inputCost = (inputTokens / 1000000) * pricing.input;
  const outputCost = (outputTokens / 1000000) * pricing.output;
  const totalCost = inputCost + outputCost;

  return {
    inputTokens,
    outputTokens,
    totalTokens: inputTokens + outputTokens,
    inputCost: parseFloat(inputCost.toFixed(6)),
    outputCost: parseFloat(outputCost.toFixed(6)),
    totalCost: parseFloat(totalCost.toFixed(6)),
    model: modelName,
    pricing: {
      inputPerMillion: pricing.input,
      outputPerMillion: pricing.output
    }
  };
}

/**
 * Estimate tokens for text (rough approximation)
 * Rule of thumb: ~4 characters per token for English text
 */
function estimateTokens(text) {
  if (!text) return 0;
  return Math.ceil(text.length / 4);
}

/**
 * Estimate cost for a request based on text length
 */
function estimateCost(inputText, estimatedOutputLength, modelName = 'mock') {
  const inputTokens = estimateTokens(inputText);
  const outputTokens = estimateTokens('a'.repeat(estimatedOutputLength));

  return calculateCost(inputTokens, outputTokens, modelName);
}

/**
 * Calculate cost per request type
 */
const costEstimates = {
  /**
   * Estimate cost for summary generation
   */
  summary: (contentLength, summaryLength = 'medium', modelName = 'gemini-1.5-flash') => {
    const outputLengths = {
      short: 300,    // ~100 words
      medium: 900,   // ~300 words
      long: 1500     // ~500 words
    };

    const estimatedOutput = outputLengths[summaryLength] || outputLengths.medium;
    return estimateCost('a'.repeat(contentLength), estimatedOutput, modelName);
  },

  /**
   * Estimate cost for chat message
   */
  chat: (messageLength, conversationContext = 0, modelName = 'gemini-1.5-flash') => {
    // Conversation context includes previous messages
    const totalInput = messageLength + conversationContext;
    const estimatedOutput = Math.min(messageLength * 2, 2000); // Response ~2x input, max 2000 chars

    return estimateCost('a'.repeat(totalInput), estimatedOutput, modelName);
  },

  /**
   * Estimate cost for quiz generation
   */
  quiz: (questionCount, modelName = 'gemini-1.5-flash') => {
    const inputLength = 500; // Prompt length
    const outputLength = questionCount * 400; // ~400 chars per question

    return estimateCost('a'.repeat(inputLength), outputLength, modelName);
  }
};

/**
 * Format cost for display
 */
function formatCost(cost) {
  if (cost === 0) return '$0.00';
  if (cost < 0.01) return `$${cost.toFixed(6)}`;
  return `$${cost.toFixed(4)}`;
}

/**
 * Get cost breakdown for display
 */
function getCostBreakdown(costData) {
  return {
    tokens: {
      input: costData.inputTokens,
      output: costData.outputTokens,
      total: costData.totalTokens
    },
    costs: {
      input: formatCost(costData.inputCost),
      output: formatCost(costData.outputCost),
      total: formatCost(costData.totalCost)
    },
    raw: {
      input: costData.inputCost,
      output: costData.outputCost,
      total: costData.totalCost
    },
    model: costData.model,
    pricing: costData.pricing
  };
}

/**
 * Calculate total cost from request log
 */
function aggregateCosts(requests) {
  const totals = {
    totalRequests: requests.length,
    totalCost: 0,
    totalInputTokens: 0,
    totalOutputTokens: 0,
    byModel: {},
    byRequestType: {}
  };

  for (const request of requests) {
    const cost = request.estimated_cost || 0;
    const inputTokens = request.input_tokens || 0;
    const outputTokens = request.output_tokens || 0;
    const model = request.model_used || 'unknown';
    const type = request.request_type || 'unknown';

    totals.totalCost += cost;
    totals.totalInputTokens += inputTokens;
    totals.totalOutputTokens += outputTokens;

    // Aggregate by model
    if (!totals.byModel[model]) {
      totals.byModel[model] = { count: 0, cost: 0, tokens: 0 };
    }
    totals.byModel[model].count++;
    totals.byModel[model].cost += cost;
    totals.byModel[model].tokens += (inputTokens + outputTokens);

    // Aggregate by request type
    if (!totals.byRequestType[type]) {
      totals.byRequestType[type] = { count: 0, cost: 0, tokens: 0 };
    }
    totals.byRequestType[type].count++;
    totals.byRequestType[type].cost += cost;
    totals.byRequestType[type].tokens += (inputTokens + outputTokens);
  }

  // Round costs
  totals.totalCost = parseFloat(totals.totalCost.toFixed(6));
  for (const model in totals.byModel) {
    totals.byModel[model].cost = parseFloat(totals.byModel[model].cost.toFixed(6));
  }
  for (const type in totals.byRequestType) {
    totals.byRequestType[type].cost = parseFloat(totals.byRequestType[type].cost.toFixed(6));
  }

  return totals;
}

module.exports = {
  calculateCost,
  estimateTokens,
  estimateCost,
  costEstimates,
  formatCost,
  getCostBreakdown,
  aggregateCosts,
  getModelPricing,
  PRICING,
  DEFAULT_PRICING
};
