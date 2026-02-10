/**
 * AI Endpoint Validation Middleware
 * Task 9: Input Validation for AI Services
 */

const { supabaseAdmin } = require('../config/supabase');
const {
  MaterialNotFoundError,
  MaterialAccessDeniedError,
  ConversationNotFoundError,
  ConversationAccessDeniedError,
  MessageTooLongError,
  InvalidInputError
} = require('../utils/errors');

/**
 * Normalize material_id / material_ids into a unified array on req.body.material_ids
 */
function normalizeMaterialIds(req, res, next) {
  const { material_id, material_ids } = req.body;

  if (material_ids && Array.isArray(material_ids) && material_ids.length > 0) {
    // Already an array — deduplicate
    req.body.material_ids = [...new Set(material_ids)];
  } else if (material_id) {
    req.body.material_ids = [material_id];
  }
  // If neither is present, leave material_ids undefined (optional for some endpoints)

  next();
}

/**
 * Validate that material(s) exist and user has access
 * Supports both single material_id and material_ids array
 */
async function validateMaterialAccess(req, res, next) {
  try {
    const userId = req.user.id;
    const materialIds = req.body.material_ids || (req.params.materialId ? [req.params.materialId] : null);

    if (!materialIds || materialIds.length === 0) {
      // Material IDs are optional in some endpoints, skip validation
      return next();
    }

    // Fetch all materials in one query
    const { data: materials, error } = await supabaseAdmin
      .from('materials')
      .select('id, user_id, title, file_path')
      .in('id', materialIds);

    if (error) {
      throw new MaterialNotFoundError(materialIds[0]);
    }

    // Check all requested materials were found
    const foundIds = new Set(materials.map(m => m.id));
    for (const id of materialIds) {
      if (!foundIds.has(id)) {
        throw new MaterialNotFoundError(id);
      }
    }

    // Check ownership for each material
    for (const material of materials) {
      if (material.user_id !== userId) {
        throw new MaterialAccessDeniedError(material.id);
      }
    }

    // Attach materials to request for use in controller
    req.materials = materials;

    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Validate that conversation exists and belongs to user
 */
async function validateConversationAccess(req, res, next) {
  try {
    const userId = req.user.id;
    const conversationId = req.body.conversation_id || req.params.conversationId;

    if (!conversationId) {
      // Conversation ID is optional when creating new conversation
      return next();
    }

    // Check if conversation exists and user has access
    const { data: conversation, error } = await supabaseAdmin
      .from('ai_conversations')
      .select('id, user_id, title, material_id, is_archived')
      .eq('id', conversationId)
      .single();

    if (error || !conversation) {
      throw new ConversationNotFoundError(conversationId);
    }

    // Check ownership
    if (conversation.user_id !== userId) {
      throw new ConversationAccessDeniedError(conversationId);
    }

    // Attach conversation to request for use in controller
    req.conversation = conversation;

    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Validate message length
 */
function validateMessageLength(maxLength = 2000) {
  return (req, res, next) => {
    try {
      const message = req.body.message;

      if (!message) {
        // Let express-validator handle required field validation
        return next();
      }

      if (message.length > maxLength) {
        throw new MessageTooLongError(message.length, maxLength);
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

/**
 * Validate content length for summarization
 */
function validateContentLength(minLength = 100, maxLength = 50000) {
  return (req, res, next) => {
    try {
      const content = req.body.content;

      if (!content) {
        return next();
      }

      if (content.length < minLength) {
        throw new InvalidInputError(
          'content',
          `Content must be at least ${minLength} characters`,
          { current_length: content.length, min_length: minLength }
        );
      }

      if (content.length > maxLength) {
        throw new InvalidInputError(
          'content',
          `Content must not exceed ${maxLength} characters`,
          { current_length: content.length, max_length: maxLength }
        );
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

/**
 * Validate summary options
 */
function validateSummaryOptions(req, res, next) {
  try {
    const { length, style } = req.body;

    const validLengths = ['short', 'medium', 'long'];
    const validStyles = ['paragraph', 'bullet'];

    if (length && !validLengths.includes(length)) {
      throw new InvalidInputError(
        'length',
        `Length must be one of: ${validLengths.join(', ')}`,
        { valid_values: validLengths }
      );
    }

    if (style && !validStyles.includes(style)) {
      throw new InvalidInputError(
        'style',
        `Style must be one of: ${validStyles.join(', ')}`,
        { valid_values: validStyles }
      );
    }

    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Validate chat options
 */
function validateChatOptions(req, res, next) {
  try {
    const { temperature, maxTokens } = req.body;

    if (temperature !== undefined) {
      if (typeof temperature !== 'number' || temperature < 0 || temperature > 2) {
        throw new InvalidInputError(
          'temperature',
          'Temperature must be a number between 0 and 2',
          { valid_range: [0, 2] }
        );
      }
    }

    if (maxTokens !== undefined) {
      if (typeof maxTokens !== 'number' || maxTokens < 1 || maxTokens > 4000) {
        throw new InvalidInputError(
          'maxTokens',
          'Max tokens must be a number between 1 and 4000',
          { valid_range: [1, 4000] }
        );
      }
    }

    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Validate pagination parameters
 */
function validatePagination(req, res, next) {
  try {
    let { page, limit } = req.query;

    // Convert to integers
    page = parseInt(page) || 1;
    limit = parseInt(limit) || 20;

    // Validate ranges
    if (page < 1) {
      throw new InvalidInputError(
        'page',
        'Page must be greater than 0',
        { min_value: 1 }
      );
    }

    if (limit < 1 || limit > 100) {
      throw new InvalidInputError(
        'limit',
        'Limit must be between 1 and 100',
        { valid_range: [1, 100] }
      );
    }

    // Attach validated values to request
    req.pagination = { page, limit };

    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Validate UUID format
 */
function validateUUID(paramName) {
  return (req, res, next) => {
    try {
      const value = req.params[paramName] || req.body[paramName];

      if (!value) {
        return next();
      }

      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

      if (!uuidRegex.test(value)) {
        throw new InvalidInputError(
          paramName,
          'Invalid UUID format',
          { expected_format: 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx' }
        );
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

/**
 * Combined validation for AI summarize endpoint
 */
const validateSummarizeRequest = [
  normalizeMaterialIds,
  validateMaterialAccess,
  validateSummaryOptions
];

/**
 * Combined validation for AI chat endpoint
 */
const validateChatRequest = [
  validateMessageLength(2000),
  normalizeMaterialIds,
  validateUUID('conversation_id'),
  validateMaterialAccess,
  validateConversationAccess,
  validateChatOptions
];

/**
 * Combined validation for conversation history endpoint
 */
const validateConversationHistoryRequest = [
  validateUUID('conversationId'),
  validateConversationAccess,
  validatePagination
];

/**
 * Combined validation for delete conversation endpoint
 */
const validateDeleteConversationRequest = [
  validateUUID('conversationId'),
  validateConversationAccess
];

module.exports = {
  normalizeMaterialIds,
  validateMaterialAccess,
  validateConversationAccess,
  validateMessageLength,
  validateContentLength,
  validateSummaryOptions,
  validateChatOptions,
  validatePagination,
  validateUUID,
  validateSummarizeRequest,
  validateChatRequest,
  validateConversationHistoryRequest,
  validateDeleteConversationRequest
};
