/**
 * Rewards Service
 * Production-ready virtual shop and rewards management with localization support
 */

const { supabaseAdmin } = require('../config/supabase');
const cacheService = require('./cache.service');
const logger = require('../config/logger');
const { LOCALIZATION } = require('../config/constants');

// Cache TTLs
const CACHE_TTL = {
  CATEGORIES: 3600, // 1 hour
  REWARDS: 1800, // 30 minutes
  DAILY_REWARDS: 3600, // 1 hour
  OFFERS: 300, // 5 minutes
  USER_STATS: 60, // 1 minute
};

// Cache key generators (now with locale support)
const cacheKeys = {
  categories: (locale = 'en') => `rewards:categories:lang:${locale}`,
  rewards: (categorySlug, locale = 'en') => `rewards:items:${categorySlug || 'all'}:lang:${locale}`,
  reward: (slug, locale = 'en') => `rewards:item:${slug}:lang:${locale}`,
  dailyRewards: (locale = 'en') => `rewards:daily:lang:${locale}`,
  offers: (locale = 'en') => `rewards:offers:lang:${locale}`,
  userStats: (userId) => `rewards:stats:${userId}`, // User stats not localized
  userInventory: (userId, locale = 'en') => `rewards:inventory:${userId}:lang:${locale}`,
};

/**
 * Helper function to apply localization to category data
 * Merges translation with fallback to English
 */
function applyLocalizedCategory(category, locale = 'en') {
  if (!category || !category.translations) {
    return category;
  }

  // Find translation for requested locale
  const translation = category.translations.find(t => t.language === locale);

  // Fallback to English if locale not found
  const fallbackTranslation = category.translations.find(t => t.language === 'en');

  return {
    ...category,
    name: translation?.name || fallbackTranslation?.name || category.name,
    description: translation?.description || fallbackTranslation?.description || category.description,
    translations: undefined, // Remove translations array from response
  };
}

/**
 * Helper function to apply localization to reward data
 * Merges translation with fallback to English
 */
function applyLocalizedReward(reward, locale = 'en') {
  if (!reward || !reward.translations) {
    return reward;
  }

  // Find translation for requested locale
  const translation = reward.translations.find(t => t.language === locale);

  // Fallback to English if locale not found
  const fallbackTranslation = reward.translations.find(t => t.language === 'en');

  // Apply category localization if present
  if (reward.category && Array.isArray(reward.category)) {
    reward.category = reward.category[0]; // Flatten array
  }
  if (reward.category) {
    reward.category = applyLocalizedCategory(reward.category, locale);
  }

  return {
    ...reward,
    name: translation?.name || fallbackTranslation?.name || reward.name,
    description: translation?.description || fallbackTranslation?.description || reward.description,
    translations: undefined, // Remove translations array from response
  };
}

/**
 * Get reward categories
 * @param {string} locale - Language code (en, ar)
 * @returns {Promise<Array>} Categories
 */
async function getCategories(locale = LOCALIZATION.DEFAULT_LOCALE) {
  const cacheKey = cacheKeys.categories(locale);

  try {
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      return cached;
    }

    const { data, error } = await supabaseAdmin
      .from('reward_categories')
      .select(`
        id, slug, icon, color, display_order,
        translations:reward_category_translations(language, name, description)
      `)
      .eq('is_active', true)
      .order('display_order', { ascending: true });

    if (error) throw error;

    // Apply localization to each category
    const localizedData = data.map(cat => applyLocalizedCategory(cat, locale));

    await cacheService.set(cacheKey, localizedData, CACHE_TTL.CATEGORIES);

    return localizedData;
  } catch (error) {
    logger.error('Failed to get reward categories', { error: error.message, locale });
    throw error;
  }
}

/**
 * Get rewards (shop items)
 * @param {Object} options - Query options (includes locale)
 * @returns {Promise<Object>} Paginated rewards
 */
async function getRewards(options = {}) {
  const {
    locale = LOCALIZATION.DEFAULT_LOCALE,
    categorySlug,
    type,
    rarity,
    featured,
    minPoints,
    maxPoints,
    page = 1,
    limit = 20,
    sortBy = 'display_order',
    sortOrder = 'asc',
  } = options;

  try {
    const offset = (page - 1) * limit;

    let query = supabaseAdmin
      .from('rewards')
      .select(`
        id, slug, type, rarity,
        points_cost, original_cost, image_url, preview_url,
        icon, color, is_featured, is_limited, stock_quantity,
        max_per_user, available_from, available_until,
        min_level, total_purchases,
        translations:reward_translations(language, name, description),
        category:reward_categories(
          id, slug, icon,
          translations:reward_category_translations(language, name)
        )
      `, { count: 'exact' })
      .eq('is_active', true)
      .range(offset, offset + limit - 1);

    // Apply filters
    if (categorySlug) {
      const { data: cat } = await supabaseAdmin
        .from('reward_categories')
        .select('id')
        .eq('slug', categorySlug)
        .single();
      if (cat) {
        query = query.eq('category_id', cat.id);
      }
    }

    if (type) {
      query = query.eq('type', type);
    }

    if (rarity) {
      query = query.eq('rarity', rarity);
    }

    if (featured) {
      query = query.eq('is_featured', true);
    }

    if (minPoints !== undefined) {
      query = query.gte('points_cost', minPoints);
    }

    if (maxPoints !== undefined) {
      query = query.lte('points_cost', maxPoints);
    }

    // Apply availability filter
    const now = new Date().toISOString();
    query = query
      .or(`available_from.is.null,available_from.lte.${now}`)
      .or(`available_until.is.null,available_until.gt.${now}`);

    // Apply sorting
    const validSortFields = ['display_order', 'points_cost', 'total_purchases', 'created_at'];
    const sortField = validSortFields.includes(sortBy) ? sortBy : 'display_order';
    query = query.order(sortField, { ascending: sortOrder === 'asc' });

    const { data, error, count } = await query;

    if (error) throw error;

    // Apply localization to each reward
    const localizedData = data.map(reward => applyLocalizedReward(reward, locale));

    return {
      rewards: localizedData || [],
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit),
      },
    };
  } catch (error) {
    logger.error('Failed to get rewards', { error: error.message, locale });
    throw error;
  }
}

/**
 * Get reward by slug
 * @param {string} slug - Reward slug
 * @param {Object} options - Options including userId and locale
 * @returns {Promise<Object>} Reward details
 */
async function getRewardBySlug(slug, options = {}) {
  const { userId = null, locale = LOCALIZATION.DEFAULT_LOCALE } = options;

  const cacheKey = userId ? null : cacheKeys.reward(slug, locale); // Don't cache user-specific data

  try {
    if (cacheKey) {
      const cached = await cacheService.get(cacheKey);
      if (cached) {
        return cached;
      }
    }

    const { data, error } = await supabaseAdmin
      .from('rewards')
      .select(`
        *,
        translations:reward_translations(language, name, description),
        category:reward_categories(
          id, slug, icon, color,
          translations:reward_category_translations(language, name)
        )
      `)
      .eq('slug', slug)
      .eq('is_active', true)
      .single();

    if (error) throw error;

    // Apply localization
    const localizedReward = applyLocalizedReward(data, locale);

    // Check user ownership if userId provided
    if (userId) {
      const { data: owned } = await supabaseAdmin
        .from('user_inventory')
        .select('id, is_equipped')
        .eq('user_id', userId)
        .eq('reward_id', data.id)
        .eq('is_active', true)
        .single();

      localizedReward.owned = !!owned;
      localizedReward.equipped = owned?.is_equipped || false;
    }

    // Cache if not user-specific
    if (cacheKey) {
      await cacheService.set(cacheKey, localizedReward, CACHE_TTL.REWARDS);
    }

    return localizedReward;
  } catch (error) {
    logger.error('Failed to get reward by slug', { error: error.message, slug, locale });
    throw error;
  }
}

/**
 * Get user's points balance
 * @param {string} userId - User ID
 * @returns {Promise<number>} Points balance
 */
async function getPointsBalance(userId) {
  try {
    const { data, error } = await supabaseAdmin.rpc('get_user_points_balance', {
      p_user_id: userId,
    });

    if (error) throw error;

    return data || 0;
  } catch (error) {
    logger.error('Failed to get points balance', { error: error.message, userId });
    throw error;
  }
}

/**
 * Get points transaction history
 * @param {string} userId - User ID
 * @param {Object} options - Query options
 * @returns {Promise<Object>} Paginated transactions
 */
async function getTransactionHistory(userId, options = {}) {
  const { page = 1, limit = 20, type, startDate, endDate } = options;

  try {
    const offset = (page - 1) * limit;

    let query = supabaseAdmin
      .from('points_transactions')
      .select('*', { count: 'exact' })
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (type) {
      query = query.eq('type', type);
    }

    if (startDate) {
      query = query.gte('created_at', startDate);
    }

    if (endDate) {
      query = query.lte('created_at', endDate);
    }

    const { data, error, count } = await query;

    if (error) throw error;

    return {
      transactions: data || [],
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit),
      },
    };
  } catch (error) {
    logger.error('Failed to get transaction history', { error: error.message, userId });
    throw error;
  }
}

/**
 * Purchase a reward
 * @param {string} userId - User ID
 * @param {string} rewardSlug - Reward slug
 * @returns {Promise<Object>} Purchase result
 */
async function purchaseReward(userId, rewardSlug) {
  try {
    // Get reward by slug first
    const { data: reward, error: rewardError } = await supabaseAdmin
      .from('rewards')
      .select('id, name, points_cost')
      .eq('slug', rewardSlug)
      .eq('is_active', true)
      .single();

    if (rewardError || !reward) {
      throw new Error('Reward not found');
    }

    // Use the database function to handle purchase atomically
    const { data, error } = await supabaseAdmin.rpc('purchase_reward', {
      p_user_id: userId,
      p_reward_id: reward.id,
    });

    if (error) {
      // Handle specific error messages
      if (error.message.includes('Insufficient points')) {
        throw new Error('Insufficient points balance');
      }
      if (error.message.includes('Maximum purchases')) {
        throw new Error('Maximum purchases reached for this reward');
      }
      if (error.message.includes('out of stock')) {
        throw new Error('Reward is out of stock');
      }
      throw error;
    }

    // Invalidate caches for ALL locales (user might view in different language)
    await Promise.all([
      cacheService.del(cacheKeys.userStats(userId)),
      cacheService.invalidateLocalized(`rewards:inventory:${userId}`),
      cacheService.invalidateLocalized(`rewards:item:${rewardSlug}`),
    ]);

    logger.info('Reward purchased', {
      userId,
      rewardId: reward.id,
      rewardName: reward.name,
      pointsSpent: reward.points_cost,
    });

    return {
      purchase: data,
      reward: {
        id: reward.id,
        name: reward.name,
        points_cost: reward.points_cost,
      },
    };
  } catch (error) {
    logger.error('Failed to purchase reward', { error: error.message, userId, rewardSlug });
    throw error;
  }
}

/**
 * Get user's inventory
 * @param {string} userId - User ID
 * @param {Object} options - Query options (includes locale)
 * @returns {Promise<Object>} User inventory
 */
async function getUserInventory(userId, options = {}) {
  const { locale = LOCALIZATION.DEFAULT_LOCALE, type, equipped, page = 1, limit = 50 } = options;

  try {
    const offset = (page - 1) * limit;

    let query = supabaseAdmin
      .from('user_inventory')
      .select(`
        id, is_equipped, is_active, uses_remaining, expires_at, acquired_at, equipped_at,
        reward:rewards(
          id, slug, type, rarity,
          image_url, preview_url, icon, color,
          translations:reward_translations(language, name, description),
          category:reward_categories(
            id, slug,
            translations:reward_category_translations(language, name)
          )
        )
      `, { count: 'exact' })
      .eq('user_id', userId)
      .eq('is_active', true)
      .order('acquired_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (type) {
      query = query.eq('reward.type', type);
    }

    if (equipped !== undefined) {
      query = query.eq('is_equipped', equipped);
    }

    const { data, error, count } = await query;

    if (error) throw error;

    // Apply localization to rewards in inventory
    const localizedData = data.map(item => ({
      ...item,
      reward: item.reward ? applyLocalizedReward(item.reward, locale) : null,
    }));

    return {
      items: localizedData || [],
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit),
      },
    };
  } catch (error) {
    logger.error('Failed to get user inventory', { error: error.message, userId, locale });
    throw error;
  }
}

/**
 * Equip/unequip an item
 * @param {string} userId - User ID
 * @param {string} inventoryId - Inventory item ID
 * @param {boolean} equip - Whether to equip or unequip
 * @returns {Promise<Object>} Updated inventory item
 */
async function toggleEquipItem(userId, inventoryId, equip) {
  try {
    // Get the item and its type
    const { data: item, error: itemError } = await supabaseAdmin
      .from('user_inventory')
      .select('id, reward:rewards(id, type)')
      .eq('id', inventoryId)
      .eq('user_id', userId)
      .single();

    if (itemError || !item) {
      throw new Error('Item not found');
    }

    // If equipping, unequip other items of the same type
    if (equip) {
      await supabaseAdmin
        .from('user_inventory')
        .update({ is_equipped: false, equipped_at: null })
        .eq('user_id', userId)
        .eq('is_equipped', true)
        .neq('id', inventoryId)
        .in('reward_id',
          supabaseAdmin
            .from('rewards')
            .select('id')
            .eq('type', item.reward.type)
        );
    }

    // Update the target item
    const { data, error } = await supabaseAdmin
      .from('user_inventory')
      .update({
        is_equipped: equip,
        equipped_at: equip ? new Date().toISOString() : null,
      })
      .eq('id', inventoryId)
      .eq('user_id', userId)
      .select()
      .single();

    if (error) throw error;

    // Invalidate inventory cache for all locales
    await cacheService.invalidateLocalized(`rewards:inventory:${userId}`);

    return data;
  } catch (error) {
    logger.error('Failed to toggle equip item', { error: error.message, userId, inventoryId });
    throw error;
  }
}

/**
 * Claim daily reward
 * @param {string} userId - User ID
 * @returns {Promise<Object>} Claim result
 */
async function claimDailyReward(userId) {
  try {
    const { data, error } = await supabaseAdmin.rpc('claim_daily_reward', {
      p_user_id: userId,
    });

    if (error) {
      if (error.message.includes('already claimed')) {
        throw new Error('Daily reward already claimed today');
      }
      throw error;
    }

    await cacheService.del(cacheKeys.userStats(userId));

    logger.info('Daily reward claimed', {
      userId,
      dayNumber: data.day_number,
      pointsClaimed: data.points_claimed,
      streak: data.current_streak,
    });

    return data;
  } catch (error) {
    logger.error('Failed to claim daily reward', { error: error.message, userId });
    throw error;
  }
}

/**
 * Get daily reward status
 * @param {string} userId - User ID
 * @param {string} locale - Language code
 * @returns {Promise<Object>} Daily reward status
 */
async function getDailyRewardStatus(userId, locale = LOCALIZATION.DEFAULT_LOCALE) {
  try {
    // Get last claim
    const { data: lastClaim } = await supabaseAdmin
      .from('user_daily_claims')
      .select('*')
      .eq('user_id', userId)
      .order('claimed_at', { ascending: false })
      .limit(1)
      .single();

    // Get daily rewards config with translations
    const { data: dailyRewards } = await supabaseAdmin
      .from('daily_rewards')
      .select(`
        id, day_number, points_reward, bonus_reward_id, icon, streak_multiplier, created_at,
        translations:daily_reward_translations(language, description)
      `)
      .order('day_number', { ascending: true });

    const today = new Date().toISOString().split('T')[0];
    const claimedToday = lastClaim && lastClaim.claimed_at.split('T')[0] === today;

    let currentStreak = 0;
    let nextDay = 1;

    if (lastClaim) {
      const lastClaimDate = new Date(lastClaim.claimed_at.split('T')[0]);
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);

      if (claimedToday) {
        currentStreak = lastClaim.current_streak;
        nextDay = lastClaim.day_number;
      } else if (lastClaimDate.toISOString().split('T')[0] === yesterday.toISOString().split('T')[0]) {
        currentStreak = lastClaim.current_streak;
        nextDay = ((lastClaim.day_number) % (dailyRewards?.length || 7)) + 1;
      } else {
        // Streak broken
        currentStreak = 0;
        nextDay = 1;
      }
    }

    // Apply localization to daily rewards
    const localizedDailyRewards = dailyRewards?.map(reward => {
      const translation = reward.translations?.find(t => t.language === locale);
      const fallback = reward.translations?.find(t => t.language === 'en');

      return {
        ...reward,
        description: translation?.description || fallback?.description || reward.description,
        translations: undefined,
      };
    });

    const nextReward = localizedDailyRewards?.find(r => r.day_number === nextDay);

    return {
      can_claim: !claimedToday,
      claimed_today: claimedToday,
      current_streak: currentStreak,
      next_day: nextDay,
      next_reward: nextReward,
      daily_rewards: localizedDailyRewards,
      last_claim: lastClaim,
    };
  } catch (error) {
    logger.error('Failed to get daily reward status', { error: error.message, userId, locale });
    throw error;
  }
}

/**
 * Redeem a code
 * @param {string} userId - User ID
 * @param {string} code - Redemption code
 * @returns {Promise<Object>} Redemption result
 */
async function redeemCode(userId, code) {
  try {
    const { data, error } = await supabaseAdmin.rpc('redeem_code', {
      p_user_id: userId,
      p_code: code,
    });

    if (error) {
      if (error.message.includes('Invalid or expired')) {
        throw new Error('Invalid or expired code');
      }
      if (error.message.includes('already redeemed')) {
        throw new Error('You have already redeemed this code');
      }
      if (error.message.includes('maximum redemptions')) {
        throw new Error('Code has reached maximum redemptions');
      }
      throw error;
    }

    await cacheService.del(cacheKeys.userStats(userId));

    logger.info('Code redeemed', {
      userId,
      codeId: data.code_id,
      pointsReceived: data.points_received,
    });

    return data;
  } catch (error) {
    logger.error('Failed to redeem code', { error: error.message, userId, code });
    throw error;
  }
}

/**
 * Get active special offers
 * @param {string} locale - Language code
 * @returns {Promise<Array>} Active offers
 */
async function getSpecialOffers(locale = LOCALIZATION.DEFAULT_LOCALE) {
  const cacheKey = cacheKeys.offers(locale);

  try {
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      return cached;
    }

    const now = new Date().toISOString();

    const { data, error } = await supabaseAdmin
      .from('special_offers')
      .select(`
        id, name, description, banner_url,
        discount_percentage, bonus_points,
        reward_ids, category_ids,
        starts_at, ends_at, max_redemptions, redemptions_count
      `)
      .eq('is_active', true)
      .lte('starts_at', now)
      .gt('ends_at', now)
      .order('ends_at', { ascending: true });

    if (error) throw error;

    // Note: special_offers doesn't have translation table yet
    // This is where you'd add localization when needed

    await cacheService.set(cacheKey, data, CACHE_TTL.OFFERS);

    return data || [];
  } catch (error) {
    logger.error('Failed to get special offers', { error: error.message, locale });
    throw error;
  }
}

/**
 * Get user's shop statistics
 * @param {string} userId - User ID
 * @returns {Promise<Object>} Shop stats
 */
async function getShopStats(userId) {
  const cacheKey = cacheKeys.userStats(userId);

  try {
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      return cached;
    }

    const { data, error } = await supabaseAdmin.rpc('get_shop_stats', {
      p_user_id: userId,
    });

    if (error) throw error;

    const stats = data?.[0] || {
      total_points: 0,
      total_spent: 0,
      total_earned: 0,
      items_owned: 0,
      current_streak: 0,
      last_daily_claim: null,
    };

    await cacheService.set(cacheKey, stats, CACHE_TTL.USER_STATS);

    return stats;
  } catch (error) {
    logger.error('Failed to get shop stats', { error: error.message, userId });
    throw error;
  }
}

/**
 * Get featured rewards
 * @param {Object} options - Options including limit and locale
 * @returns {Promise<Array>} Featured rewards
 */
async function getFeaturedRewards(options = {}) {
  const { limit = 6, locale = LOCALIZATION.DEFAULT_LOCALE } = options;

  try {
    const { data, error } = await supabaseAdmin
      .from('rewards')
      .select(`
        id, slug, type, rarity,
        points_cost, image_url, icon, color,
        translations:reward_translations(language, name, description),
        category:reward_categories(
          id, slug,
          translations:reward_category_translations(language, name)
        )
      `)
      .eq('is_active', true)
      .eq('is_featured', true)
      .order('total_purchases', { ascending: false })
      .limit(limit);

    if (error) throw error;

    // Apply localization
    const localizedData = data.map(reward => applyLocalizedReward(reward, locale));

    return localizedData || [];
  } catch (error) {
    logger.error('Failed to get featured rewards', { error: error.message, locale });
    throw error;
  }
}

/**
 * Add points to user (for other services to use)
 * @param {string} userId - User ID
 * @param {string} type - Transaction type
 * @param {number} amount - Points amount
 * @param {Object} options - Additional options
 * @returns {Promise<Object>} Transaction result
 */
async function addPoints(userId, type, amount, options = {}) {
  const { referenceType, referenceId, description, metadata = {} } = options;

  try {
    const { data, error } = await supabaseAdmin.rpc('add_points_transaction', {
      p_user_id: userId,
      p_type: type,
      p_amount: amount,
      p_reference_type: referenceType,
      p_reference_id: referenceId,
      p_description: description,
      p_metadata: metadata,
    });

    if (error) throw error;

    await cacheService.del(cacheKeys.userStats(userId));

    logger.info('Points added', {
      userId,
      type,
      amount,
      newBalance: data.balance_after,
    });

    return data;
  } catch (error) {
    logger.error('Failed to add points', { error: error.message, userId, type, amount });
    throw error;
  }
}

module.exports = {
  getCategories,
  getRewards,
  getRewardBySlug,
  getPointsBalance,
  getTransactionHistory,
  purchaseReward,
  getUserInventory,
  toggleEquipItem,
  claimDailyReward,
  getDailyRewardStatus,
  redeemCode,
  getSpecialOffers,
  getShopStats,
  getFeaturedRewards,
  addPoints,
};
