/**
 * @deprecated DEPRECATED - NOT IN USE
 * 
 * This file contains social features (friends, groups, leaderboards, activity feed)
 * that are NOT included in the gap analysis and are considered extra/unused code.
 * 
 * These features are NOT currently connected to any routes or controllers.
 * Do not use or import this service unless the social features are officially
 * added to the project roadmap.
 * 
 * Original description: Social Service - Production-ready social features
 * 
 * Status: DEPRECATED / NOT IN GAP ANALYSIS
 * Date Deprecated: 2026-01-17
 */

const { supabaseAdmin } = require('../config/supabase');
const cacheService = require('./cache.service');
const logger = require('../config/logger');

// Cache TTLs
const CACHE_TTL = {
  LEADERBOARD: 300, // 5 minutes
  PROFILE: 600, // 10 minutes
  GROUPS: 600, // 10 minutes
  ACTIVITY: 60, // 1 minute
};

// Cache key generators
const cacheKeys = {
  leaderboard: (type, scope) => `social:leaderboard:${type}:${scope}`,
  profile: (userId) => `social:profile:${userId}`,
  friends: (userId) => `social:friends:${userId}`,
  groups: (slug) => `social:groups:${slug || 'list'}`,
  activity: (userId) => `social:activity:${userId}`,
};

// =====================================================
// FRIEND FUNCTIONS
// =====================================================

/**
 * Send friend request
 * @param {string} fromUserId - Sender user ID
 * @param {string} toUserId - Recipient user ID
 * @returns {Promise<Object>} Friend request
 */
async function sendFriendRequest(fromUserId, toUserId) {
  try {
    const { data, error } = await supabaseAdmin.rpc('send_friend_request', {
      p_from: fromUserId,
      p_to: toUserId,
    });

    if (error) {
      if (error.message.includes('Already friends')) {
        throw new Error('Already friends');
      }
      if (error.message.includes('already pending')) {
        throw new Error('Friend request already pending');
      }
      if (error.message.includes('Cannot send')) {
        throw new Error('Cannot send friend request to this user');
      }
      throw error;
    }

    await cacheService.del(cacheKeys.friends(fromUserId));
    await cacheService.del(cacheKeys.friends(toUserId));

    logger.info('Friend request sent', { from: fromUserId, to: toUserId });

    return data;
  } catch (error) {
    logger.error('Failed to send friend request', { error: error.message, fromUserId, toUserId });
    throw error;
  }
}

/**
 * Accept friend request
 * @param {string} userId - User accepting the request
 * @param {string} requestId - Friend request ID
 * @returns {Promise<Object>} Updated friendship
 */
async function acceptFriendRequest(userId, requestId) {
  try {
    const { data, error } = await supabaseAdmin.rpc('accept_friend_request', {
      p_user_id: userId,
      p_request_id: requestId,
    });

    if (error) {
      if (error.message.includes('not found')) {
        throw new Error('Friend request not found');
      }
      throw error;
    }

    await cacheService.del(cacheKeys.friends(data.user_id));
    await cacheService.del(cacheKeys.friends(data.friend_id));

    logger.info('Friend request accepted', { userId, requestId });

    return data;
  } catch (error) {
    logger.error('Failed to accept friend request', { error: error.message, userId, requestId });
    throw error;
  }
}

/**
 * Reject friend request
 * @param {string} userId - User rejecting the request
 * @param {string} requestId - Friend request ID
 * @returns {Promise<Object>} Updated friendship
 */
async function rejectFriendRequest(userId, requestId) {
  try {
    const { data, error } = await supabaseAdmin
      .from('friendships')
      .update({ status: 'rejected' })
      .eq('id', requestId)
      .eq('status', 'pending')
      .neq('initiated_by', userId)
      .or(`user_id.eq.${userId},friend_id.eq.${userId}`)
      .select()
      .single();

    if (error) throw error;

    await cacheService.del(cacheKeys.friends(data.user_id));
    await cacheService.del(cacheKeys.friends(data.friend_id));

    return data;
  } catch (error) {
    logger.error('Failed to reject friend request', { error: error.message, userId, requestId });
    throw error;
  }
}

/**
 * Remove friend
 * @param {string} userId - User ID
 * @param {string} friendId - Friend's user ID
 * @returns {Promise<void>}
 */
async function removeFriend(userId, friendId) {
  try {
    // Normalize order for lookup
    const smaller = userId < friendId ? userId : friendId;
    const larger = userId < friendId ? friendId : userId;

    const { error } = await supabaseAdmin
      .from('friendships')
      .delete()
      .eq('user_id', smaller)
      .eq('friend_id', larger)
      .eq('status', 'accepted');

    if (error) throw error;

    await cacheService.del(cacheKeys.friends(userId));
    await cacheService.del(cacheKeys.friends(friendId));

    logger.info('Friend removed', { userId, friendId });
  } catch (error) {
    logger.error('Failed to remove friend', { error: error.message, userId, friendId });
    throw error;
  }
}

/**
 * Get friends list
 * @param {string} userId - User ID
 * @param {Object} options - Query options
 * @returns {Promise<Object>} Friends list
 */
async function getFriends(userId, options = {}) {
  const { page = 1, limit = 50, status = 'accepted' } = options;

  try {
    const offset = (page - 1) * limit;

    const { data, error, count } = await supabaseAdmin
      .from('friendships')
      .select(`
        id, status, created_at, accepted_at, initiated_by,
        user_id, friend_id
      `, { count: 'exact' })
      .or(`user_id.eq.${userId},friend_id.eq.${userId}`)
      .eq('status', status)
      .order('accepted_at', { ascending: false, nullsFirst: false })
      .range(offset, offset + limit - 1);

    if (error) throw error;

    // Get friend user details
    const friendIds = (data || []).map(f =>
      f.user_id === userId ? f.friend_id : f.user_id
    );

    let friends = [];
    if (friendIds.length > 0) {
      const { data: users } = await supabaseAdmin
        .from('users')
        .select('id, name, email, avatar_url')
        .in('id', friendIds);

      const { data: profiles } = await supabaseAdmin
        .from('user_social_profiles')
        .select('user_id, display_name, online_status, last_online_at')
        .in('user_id', friendIds);

      const profileMap = new Map(profiles?.map(p => [p.user_id, p]) || []);
      const userMap = new Map(users?.map(u => [u.id, u]) || []);

      friends = (data || []).map(f => {
        const friendUserId = f.user_id === userId ? f.friend_id : f.user_id;
        const user = userMap.get(friendUserId) || {};
        const profile = profileMap.get(friendUserId) || {};

        return {
          friendship_id: f.id,
          user_id: friendUserId,
          name: profile.display_name || user.name || 'User',
          avatar_url: user.avatar_url,
          online_status: profile.online_status || 'offline',
          last_online_at: profile.last_online_at,
          is_initiator: f.initiated_by === userId,
          since: f.accepted_at || f.created_at,
        };
      });
    }

    return {
      friends,
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit),
      },
    };
  } catch (error) {
    logger.error('Failed to get friends', { error: error.message, userId });
    throw error;
  }
}

/**
 * Get pending friend requests
 * @param {string} userId - User ID
 * @returns {Promise<Object>} Pending requests
 */
async function getPendingRequests(userId) {
  try {
    // Incoming requests (sent to this user)
    const { data: incoming, error: inError } = await supabaseAdmin
      .from('friendships')
      .select('id, user_id, friend_id, initiated_by, created_at')
      .or(`user_id.eq.${userId},friend_id.eq.${userId}`)
      .eq('status', 'pending')
      .neq('initiated_by', userId);

    if (inError) throw inError;

    // Outgoing requests (sent by this user)
    const { data: outgoing, error: outError } = await supabaseAdmin
      .from('friendships')
      .select('id, user_id, friend_id, initiated_by, created_at')
      .or(`user_id.eq.${userId},friend_id.eq.${userId}`)
      .eq('status', 'pending')
      .eq('initiated_by', userId);

    if (outError) throw outError;

    // Get user details for all involved users
    const allUserIds = [
      ...incoming.map(r => r.initiated_by),
      ...outgoing.map(r => r.user_id === userId ? r.friend_id : r.user_id),
    ];

    let userMap = new Map();
    if (allUserIds.length > 0) {
      const { data: users } = await supabaseAdmin
        .from('users')
        .select('id, name, avatar_url')
        .in('id', allUserIds);

      userMap = new Map(users?.map(u => [u.id, u]) || []);
    }

    const formatRequest = (r, type) => {
      const otherUserId = type === 'incoming' ? r.initiated_by :
        (r.user_id === userId ? r.friend_id : r.user_id);
      const user = userMap.get(otherUserId) || {};

      return {
        id: r.id,
        type,
        user_id: otherUserId,
        name: user.name || 'User',
        avatar_url: user.avatar_url,
        created_at: r.created_at,
      };
    };

    return {
      incoming: incoming.map(r => formatRequest(r, 'incoming')),
      outgoing: outgoing.map(r => formatRequest(r, 'outgoing')),
    };
  } catch (error) {
    logger.error('Failed to get pending requests', { error: error.message, userId });
    throw error;
  }
}

/**
 * Block user
 * @param {string} blockerId - User blocking
 * @param {string} blockedId - User being blocked
 * @returns {Promise<Object>} Block record
 */
async function blockUser(blockerId, blockedId, reason = null) {
  try {
    // Remove any existing friendship
    const smaller = blockerId < blockedId ? blockerId : blockedId;
    const larger = blockerId < blockedId ? blockedId : blockerId;

    await supabaseAdmin
      .from('friendships')
      .delete()
      .eq('user_id', smaller)
      .eq('friend_id', larger);

    // Create block
    const { data, error } = await supabaseAdmin
      .from('user_blocks')
      .upsert({
        blocker_id: blockerId,
        blocked_id: blockedId,
        reason,
      }, { onConflict: 'blocker_id,blocked_id' })
      .select()
      .single();

    if (error) throw error;

    await cacheService.del(cacheKeys.friends(blockerId));
    await cacheService.del(cacheKeys.friends(blockedId));

    logger.info('User blocked', { blocker: blockerId, blocked: blockedId });

    return data;
  } catch (error) {
    logger.error('Failed to block user', { error: error.message, blockerId, blockedId });
    throw error;
  }
}

/**
 * Unblock user
 * @param {string} blockerId - User unblocking
 * @param {string} blockedId - User being unblocked
 * @returns {Promise<void>}
 */
async function unblockUser(blockerId, blockedId) {
  try {
    const { error } = await supabaseAdmin
      .from('user_blocks')
      .delete()
      .eq('blocker_id', blockerId)
      .eq('blocked_id', blockedId);

    if (error) throw error;

    logger.info('User unblocked', { blocker: blockerId, unblocked: blockedId });
  } catch (error) {
    logger.error('Failed to unblock user', { error: error.message, blockerId, blockedId });
    throw error;
  }
}

// =====================================================
// STUDY GROUP FUNCTIONS
// =====================================================

/**
 * Create study group
 * @param {string} userId - Creator user ID
 * @param {Object} params - Group parameters
 * @returns {Promise<Object>} Created group
 */
async function createStudyGroup(userId, params) {
  const {
    name,
    description,
    visibility = 'public',
    subject,
    gradeLevel,
    maxMembers = 50,
    tags = [],
  } = params;

  try {
    // Generate slug
    const slug = name.toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      + '-' + Date.now().toString(36);

    const { data, error } = await supabaseAdmin
      .from('study_groups')
      .insert({
        name,
        slug,
        description,
        visibility,
        subject,
        grade_level: gradeLevel,
        max_members: maxMembers,
        tags,
        owner_id: userId,
      })
      .select()
      .single();

    if (error) throw error;

    // Add owner as member
    await supabaseAdmin
      .from('study_group_members')
      .insert({
        group_id: data.id,
        user_id: userId,
        role: 'owner',
      });

    logger.info('Study group created', { groupId: data.id, owner: userId });

    return data;
  } catch (error) {
    logger.error('Failed to create study group', { error: error.message, userId });
    throw error;
  }
}

/**
 * Get study groups
 * @param {Object} options - Query options
 * @returns {Promise<Object>} Paginated groups
 */
async function getStudyGroups(options = {}) {
  const {
    subject,
    gradeLevel,
    visibility = 'public',
    search,
    page = 1,
    limit = 20,
  } = options;

  try {
    const offset = (page - 1) * limit;

    let query = supabaseAdmin
      .from('study_groups')
      .select(`
        id, name, slug, description, avatar_url, visibility,
        subject, grade_level, tags, member_count, post_count,
        is_verified, created_at,
        owner:users!owner_id(id, name, avatar_url)
      `, { count: 'exact' })
      .eq('is_active', true)
      .order('member_count', { ascending: false })
      .range(offset, offset + limit - 1);

    if (visibility) {
      query = query.eq('visibility', visibility);
    }

    if (subject) {
      query = query.eq('subject', subject);
    }

    if (gradeLevel) {
      query = query.eq('grade_level', gradeLevel);
    }

    if (search) {
      query = query.or(`name.ilike.%${search}%,description.ilike.%${search}%`);
    }

    const { data, error, count } = await query;

    if (error) throw error;

    return {
      groups: data || [],
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit),
      },
    };
  } catch (error) {
    logger.error('Failed to get study groups', { error: error.message });
    throw error;
  }
}

/**
 * Get study group by slug
 * @param {string} slug - Group slug
 * @param {string} userId - Optional user ID for membership check
 * @returns {Promise<Object>} Group details
 */
async function getStudyGroupBySlug(slug, userId = null) {
  try {
    const { data, error } = await supabaseAdmin
      .from('study_groups')
      .select(`
        *,
        owner:users!owner_id(id, name, avatar_url),
        members:study_group_members(
          id, role, joined_at,
          user:users(id, name, avatar_url)
        )
      `)
      .eq('slug', slug)
      .eq('is_active', true)
      .single();

    if (error) throw error;

    // Check membership if userId provided
    if (userId) {
      const member = data.members?.find(m => m.user?.id === userId);
      data.is_member = !!member;
      data.user_role = member?.role;
    }

    // Limit members returned in list view
    data.members = data.members?.slice(0, 10);

    return data;
  } catch (error) {
    logger.error('Failed to get study group', { error: error.message, slug });
    throw error;
  }
}

/**
 * Join study group
 * @param {string} userId - User ID
 * @param {string} groupSlug - Group slug
 * @returns {Promise<Object>} Membership
 */
async function joinStudyGroup(userId, groupSlug) {
  try {
    // Get group
    const { data: group, error: groupError } = await supabaseAdmin
      .from('study_groups')
      .select('id, visibility, max_members, member_count')
      .eq('slug', groupSlug)
      .eq('is_active', true)
      .single();

    if (groupError || !group) {
      throw new Error('Group not found');
    }

    // Check capacity
    if (group.member_count >= group.max_members) {
      throw new Error('Group is full');
    }

    // Check visibility
    if (group.visibility === 'invite_only') {
      throw new Error('This group requires an invitation');
    }

    // Check if already member
    const { data: existing } = await supabaseAdmin
      .from('study_group_members')
      .select('id')
      .eq('group_id', group.id)
      .eq('user_id', userId)
      .single();

    if (existing) {
      throw new Error('Already a member of this group');
    }

    // Join group
    const { data, error } = await supabaseAdmin
      .from('study_group_members')
      .insert({
        group_id: group.id,
        user_id: userId,
        role: 'member',
      })
      .select()
      .single();

    if (error) throw error;

    logger.info('Joined study group', { userId, groupId: group.id });

    return data;
  } catch (error) {
    logger.error('Failed to join study group', { error: error.message, userId, groupSlug });
    throw error;
  }
}

/**
 * Leave study group
 * @param {string} userId - User ID
 * @param {string} groupSlug - Group slug
 * @returns {Promise<void>}
 */
async function leaveStudyGroup(userId, groupSlug) {
  try {
    const { data: group } = await supabaseAdmin
      .from('study_groups')
      .select('id, owner_id')
      .eq('slug', groupSlug)
      .single();

    if (!group) {
      throw new Error('Group not found');
    }

    if (group.owner_id === userId) {
      throw new Error('Owner cannot leave. Transfer ownership or delete the group.');
    }

    const { error } = await supabaseAdmin
      .from('study_group_members')
      .delete()
      .eq('group_id', group.id)
      .eq('user_id', userId);

    if (error) throw error;

    logger.info('Left study group', { userId, groupId: group.id });
  } catch (error) {
    logger.error('Failed to leave study group', { error: error.message, userId, groupSlug });
    throw error;
  }
}

/**
 * Get user's groups
 * @param {string} userId - User ID
 * @returns {Promise<Array>} User's groups
 */
async function getUserGroups(userId) {
  try {
    const { data, error } = await supabaseAdmin
      .from('study_group_members')
      .select(`
        id, role, joined_at,
        group:study_groups(
          id, name, slug, avatar_url, member_count, visibility
        )
      `)
      .eq('user_id', userId)
      .order('joined_at', { ascending: false });

    if (error) throw error;

    return data || [];
  } catch (error) {
    logger.error('Failed to get user groups', { error: error.message, userId });
    throw error;
  }
}

// =====================================================
// LEADERBOARD FUNCTIONS
// =====================================================

/**
 * Get leaderboard
 * @param {string} type - Leaderboard type
 * @param {Object} options - Query options
 * @returns {Promise<Object>} Leaderboard data
 */
async function getLeaderboard(type, options = {}) {
  const { scope = 'global', scopeId = null, limit = 100, userId = null } = options;
  const cacheKey = cacheKeys.leaderboard(type, `${scope}:${scopeId}`);

  try {
    const cached = await cacheService.get(cacheKey);
    if (cached && !userId) {
      return JSON.parse(cached);
    }

    const { data, error } = await supabaseAdmin.rpc('get_leaderboard', {
      p_type: type,
      p_scope: scope,
      p_scope_id: scopeId,
      p_limit: limit,
      p_user_id: userId,
    });

    if (error) throw error;

    const result = {
      type,
      scope,
      entries: data || [],
    };

    // Find user's position if they're on the leaderboard
    if (userId) {
      const userEntry = data?.find(e => e.is_current_user);
      result.user_rank = userEntry?.rank || null;
    }

    if (!userId) {
      await cacheService.set(cacheKey, JSON.stringify(result), CACHE_TTL.LEADERBOARD);
    }

    return result;
  } catch (error) {
    logger.error('Failed to get leaderboard', { error: error.message, type });
    throw error;
  }
}

/**
 * Get user's leaderboard positions
 * @param {string} userId - User ID
 * @returns {Promise<Object>} User's positions on various leaderboards
 */
async function getUserLeaderboardPositions(userId) {
  try {
    const types = ['points_weekly', 'points_monthly', 'points_all_time', 'streak_current'];

    const positions = await Promise.all(
      types.map(async (type) => {
        const leaderboard = await getLeaderboard(type, { userId, limit: 1 });
        return {
          type,
          rank: leaderboard.user_rank,
        };
      })
    );

    return positions.reduce((acc, p) => {
      acc[p.type] = p.rank;
      return acc;
    }, {});
  } catch (error) {
    logger.error('Failed to get user leaderboard positions', { error: error.message, userId });
    throw error;
  }
}

// =====================================================
// ACTIVITY FEED FUNCTIONS
// =====================================================

/**
 * Get activity feed
 * @param {string} userId - User ID
 * @param {Object} options - Query options
 * @returns {Promise<Object>} Activity feed
 */
async function getActivityFeed(userId, options = {}) {
  const { type = 'following', activityType, page = 1, limit = 20 } = options;

  try {
    const offset = (page - 1) * limit;

    let query = supabaseAdmin
      .from('social_activities')
      .select(`
        id, activity_type, title, description, reference_type, reference_id,
        like_count, comment_count, share_count, metadata, created_at,
        user:users!user_id(id, name, avatar_url)
      `, { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (type === 'following') {
      // Get activities from friends
      const { data: friendships } = await supabaseAdmin
        .from('friendships')
        .select('user_id, friend_id')
        .or(`user_id.eq.${userId},friend_id.eq.${userId}`)
        .eq('status', 'accepted');

      const friendIds = (friendships || []).map(f =>
        f.user_id === userId ? f.friend_id : f.user_id
      );
      friendIds.push(userId); // Include own activities

      query = query.in('user_id', friendIds).eq('is_public', true);
    } else if (type === 'global') {
      query = query.eq('is_public', true);
    } else if (type === 'own') {
      query = query.eq('user_id', userId);
    }

    if (activityType) {
      query = query.eq('activity_type', activityType);
    }

    const { data, error, count } = await query;

    if (error) throw error;

    // Check if user has liked each activity
    const activityIds = (data || []).map(a => a.id);
    let likedMap = new Map();

    if (activityIds.length > 0) {
      const { data: likes } = await supabaseAdmin
        .from('activity_likes')
        .select('activity_id')
        .eq('user_id', userId)
        .in('activity_id', activityIds);

      likedMap = new Map(likes?.map(l => [l.activity_id, true]) || []);
    }

    const activities = (data || []).map(a => ({
      ...a,
      is_liked: likedMap.has(a.id),
    }));

    return {
      activities,
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit),
      },
    };
  } catch (error) {
    logger.error('Failed to get activity feed', { error: error.message, userId });
    throw error;
  }
}

/**
 * Like activity
 * @param {string} userId - User ID
 * @param {string} activityId - Activity ID
 * @returns {Promise<Object>} Like result
 */
async function likeActivity(userId, activityId) {
  try {
    const { data, error } = await supabaseAdmin
      .from('activity_likes')
      .insert({
        activity_id: activityId,
        user_id: userId,
      })
      .select()
      .single();

    if (error) {
      if (error.code === '23505') {
        throw new Error('Already liked');
      }
      throw error;
    }

    return data;
  } catch (error) {
    logger.error('Failed to like activity', { error: error.message, userId, activityId });
    throw error;
  }
}

/**
 * Unlike activity
 * @param {string} userId - User ID
 * @param {string} activityId - Activity ID
 * @returns {Promise<void>}
 */
async function unlikeActivity(userId, activityId) {
  try {
    const { error } = await supabaseAdmin
      .from('activity_likes')
      .delete()
      .eq('activity_id', activityId)
      .eq('user_id', userId);

    if (error) throw error;
  } catch (error) {
    logger.error('Failed to unlike activity', { error: error.message, userId, activityId });
    throw error;
  }
}

/**
 * Add comment to activity
 * @param {string} userId - User ID
 * @param {string} activityId - Activity ID
 * @param {string} content - Comment content
 * @param {string} parentId - Optional parent comment ID for replies
 * @returns {Promise<Object>} Created comment
 */
async function addComment(userId, activityId, content, parentId = null) {
  try {
    const { data, error } = await supabaseAdmin
      .from('activity_comments')
      .insert({
        activity_id: activityId,
        user_id: userId,
        content,
        parent_id: parentId,
      })
      .select(`
        *,
        user:users!user_id(id, name, avatar_url)
      `)
      .single();

    if (error) throw error;

    return data;
  } catch (error) {
    logger.error('Failed to add comment', { error: error.message, userId, activityId });
    throw error;
  }
}

/**
 * Get activity comments
 * @param {string} activityId - Activity ID
 * @param {Object} options - Query options
 * @returns {Promise<Object>} Comments
 */
async function getActivityComments(activityId, options = {}) {
  const { page = 1, limit = 20 } = options;

  try {
    const offset = (page - 1) * limit;

    const { data, error, count } = await supabaseAdmin
      .from('activity_comments')
      .select(`
        id, content, parent_id, created_at,
        user:users!user_id(id, name, avatar_url)
      `, { count: 'exact' })
      .eq('activity_id', activityId)
      .is('parent_id', null) // Top-level comments only
      .order('created_at', { ascending: true })
      .range(offset, offset + limit - 1);

    if (error) throw error;

    // Get replies for each comment
    const commentIds = (data || []).map(c => c.id);
    let repliesMap = new Map();

    if (commentIds.length > 0) {
      const { data: replies } = await supabaseAdmin
        .from('activity_comments')
        .select(`
          id, content, parent_id, created_at,
          user:users!user_id(id, name, avatar_url)
        `)
        .in('parent_id', commentIds)
        .order('created_at', { ascending: true });

      for (const reply of replies || []) {
        if (!repliesMap.has(reply.parent_id)) {
          repliesMap.set(reply.parent_id, []);
        }
        repliesMap.get(reply.parent_id).push(reply);
      }
    }

    const comments = (data || []).map(c => ({
      ...c,
      replies: repliesMap.get(c.id) || [],
    }));

    return {
      comments,
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit),
      },
    };
  } catch (error) {
    logger.error('Failed to get activity comments', { error: error.message, activityId });
    throw error;
  }
}

// =====================================================
// SOCIAL PROFILE FUNCTIONS
// =====================================================

/**
 * Get or create social profile
 * @param {string} userId - User ID
 * @returns {Promise<Object>} Social profile
 */
async function getSocialProfile(userId) {
  try {
    const { data, error } = await supabaseAdmin.rpc('get_or_create_social_profile', {
      p_user_id: userId,
    });

    if (error) throw error;

    return data;
  } catch (error) {
    logger.error('Failed to get social profile', { error: error.message, userId });
    throw error;
  }
}

/**
 * Update social profile
 * @param {string} userId - User ID
 * @param {Object} updates - Profile updates
 * @returns {Promise<Object>} Updated profile
 */
async function updateSocialProfile(userId, updates) {
  const {
    displayName,
    bio,
    showOnlineStatus,
    showActivityFeed,
    allowFriendRequests,
    allowGroupInvites,
    showLeaderboard,
  } = updates;

  try {
    const updateData = {};
    if (displayName !== undefined) updateData.display_name = displayName;
    if (bio !== undefined) updateData.bio = bio;
    if (showOnlineStatus !== undefined) updateData.show_online_status = showOnlineStatus;
    if (showActivityFeed !== undefined) updateData.show_activity_feed = showActivityFeed;
    if (allowFriendRequests !== undefined) updateData.allow_friend_requests = allowFriendRequests;
    if (allowGroupInvites !== undefined) updateData.allow_group_invites = allowGroupInvites;
    if (showLeaderboard !== undefined) updateData.show_leaderboard = showLeaderboard;

    const { data, error } = await supabaseAdmin
      .from('user_social_profiles')
      .update(updateData)
      .eq('user_id', userId)
      .select()
      .single();

    if (error) throw error;

    await cacheService.del(cacheKeys.profile(userId));

    return data;
  } catch (error) {
    logger.error('Failed to update social profile', { error: error.message, userId });
    throw error;
  }
}

/**
 * Update online status
 * @param {string} userId - User ID
 * @param {string} status - Online status
 * @returns {Promise<void>}
 */
async function updateOnlineStatus(userId, status) {
  try {
    await supabaseAdmin
      .from('user_social_profiles')
      .update({
        online_status: status,
        last_online_at: new Date().toISOString(),
      })
      .eq('user_id', userId);
  } catch (error) {
    logger.error('Failed to update online status', { error: error.message, userId });
    // Don't throw - this is not critical
  }
}

/**
 * Create activity (for other services to use)
 * @param {string} userId - User ID
 * @param {string} type - Activity type
 * @param {string} title - Activity title
 * @param {Object} options - Additional options
 * @returns {Promise<Object>} Created activity
 */
async function createActivity(userId, type, title, options = {}) {
  const { description, referenceType, referenceId, metadata = {} } = options;

  try {
    const { data, error } = await supabaseAdmin.rpc('create_activity', {
      p_user_id: userId,
      p_type: type,
      p_title: title,
      p_description: description,
      p_reference_type: referenceType,
      p_reference_id: referenceId,
      p_metadata: metadata,
    });

    if (error) throw error;

    return data;
  } catch (error) {
    logger.error('Failed to create activity', { error: error.message, userId, type });
    throw error;
  }
}

// =====================================================
// DEPRECATED EXPORTS - DO NOT USE
// These functions are NOT in the gap analysis and are unused.
// =====================================================
module.exports = {
  // Friends (DEPRECATED)
  sendFriendRequest,
  acceptFriendRequest,
  rejectFriendRequest,
  removeFriend,
  getFriends,
  getPendingRequests,
  blockUser,
  unblockUser,

  // Groups
  createStudyGroup,
  getStudyGroups,
  getStudyGroupBySlug,
  joinStudyGroup,
  leaveStudyGroup,
  getUserGroups,

  // Leaderboards
  getLeaderboard,
  getUserLeaderboardPositions,

  // Activity Feed
  getActivityFeed,
  likeActivity,
  unlikeActivity,
  addComment,
  getActivityComments,

  // Social Profile
  getSocialProfile,
  updateSocialProfile,
  updateOnlineStatus,
  createActivity,
};
