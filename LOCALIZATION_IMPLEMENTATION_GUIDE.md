# Backend API Localization - Implementation Guide

This guide shows you how to implement localization for the remaining services based on the **fully working Rewards example**.

## 🎯 What's Already Done

✅ **Foundation (Complete)**
- Translation tables created (migrations 019, 020)
- Sample Arabic translations loaded
- Locale detection middleware (`locale.middleware.js`)
- Cache service with `invalidateLocalized()` method
- Constants configuration for localization

✅ **Complete Working Example: Rewards Service & Controller**
- Demonstrates all localization patterns
- Shows cache key updates
- Implements fallback logic
- Controller passes `req.locale` correctly

---

## 📋 Remaining Services to Implement

1. **Feedback Service** (`backend/src/services/feedback.service.js`)
   - FAQ translations
   - Help article translations

2. **Calendar Service** (`backend/src/services/calendar.service.js`)
   - System event translations (user events stay as-is)

3. **Notification Service** (`backend/src/services/notification.service.js`)
   - Already partially implemented, just needs verification

---

## 🔧 Implementation Pattern (Step-by-Step)

### Step 1: Update Service Cache Keys

**Before:**
```javascript
const cacheKeys = {
  faq: (category) => `faq:category:${category || 'all'}`,
  helpArticle: (slug) => `help:article:${slug}`,
};
```

**After (with locale):**
```javascript
const cacheKeys = {
  faq: (category, locale = 'en') => `faq:lang:${locale}:category:${category || 'all'}`,
  helpArticle: (slug, locale = 'en') => `help:article:${slug}:lang:${locale}`,
};
```

### Step 2: Add Helper Functions for Localization

Copy these helper functions from `rewards.service.js`:

```javascript
const { LOCALIZATION } = require('../config/constants');

/**
 * Helper function to apply localization
 * Merges translation with fallback to English
 */
function applyLocalized(item, locale = 'en') {
  if (!item || !item.translations) {
    return item;
  }

  // Find translation for requested locale
  const translation = item.translations.find(t => t.language === locale);

  // Fallback to English if locale not found
  const fallbackTranslation = item.translations.find(t => t.language === 'en');

  return {
    ...item,
    // Apply localized fields
    question: translation?.question || fallbackTranslation?.question || item.question,
    answer: translation?.answer || fallbackTranslation?.answer || item.answer,
    translations: undefined, // Remove translations array from response
  };
}
```

### Step 3: Update Service Methods to Accept Locale

**Before:**
```javascript
async function getFAQ(options = {}) {
  const { category, page = 1, limit = 20 } = options;
  // ... query logic
}
```

**After:**
```javascript
async function getFAQ(options = {}) {
  const { locale = LOCALIZATION.DEFAULT_LOCALE, category, page = 1, limit = 20 } = options;

  const cacheKey = cacheKeys.faq(category, locale);

  try {
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      return cached;
    }

    const { data, error } = await supabaseAdmin
      .from('faq')
      .select(`
        id, slug, category, display_order, is_featured, view_count,
        translations:faq_translations(language, question, answer)
      `)
      .eq('is_active', true)
      // ... rest of query

    if (error) throw error;

    // Apply localization
    const localizedData = data.map(item => applyLocalized(item, locale));

    await cacheService.set(cacheKey, localizedData, CACHE_TTL.FAQ);

    return localizedData;
  } catch (error) {
    logger.error('Failed to get FAQ', { error: error.message, locale });
    throw error;
  }
}
```

### Step 4: Update SQL SELECT Queries

**Pattern:**
```sql
.select(`
  id, slug, -- non-localized fields
  translations:{table}_translations(language, {field1}, {field2})
`)
```

**Examples:**

**FAQ:**
```javascript
.select(`
  id, slug, category, display_order,
  translations:faq_translations(language, question, answer)
`)
```

**Help Articles:**
```javascript
.select(`
  id, slug, category,
  translations:help_article_translations(language, title, summary, content)
`)
```

**Calendar Events (system events only):**
```javascript
.select(`
  id, event_type, color, start_time, end_time,
  translations:calendar_event_translations(language, title, description)
`)
// Add filter: .eq('is_system_event', true) if you add that column
```

### Step 5: Update Cache Invalidation

When updating translations, invalidate ALL locale variants:

**Before:**
```javascript
await cacheService.del(cacheKeys.helpArticle(slug));
```

**After:**
```javascript
await cacheService.invalidateLocalized(`help:article:${slug}`);
// This deletes: help:article:{slug}:lang:en, help:article:{slug}:lang:ar
```

### Step 6: Update Controllers

**Pattern:**
```javascript
async function getFunction(req, res, next) {
  try {
    const locale = req.locale || 'en'; // Always extract locale from req
    const { page, limit, /* other params */ } = req.query;

    const result = await service.getFunction({
      locale, // Always pass locale first
      page: parseInt(page) || 1,
      limit: parseInt(limit) || 20,
      // ... other options
    });

    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}
```

---

## 📝 Specific Implementation for Each Service

### 1. Feedback Service (`feedback.service.js`)

**Functions to Update:**

#### `getFAQ(options)`
```javascript
async function getFAQ(options = {}) {
  const { locale = 'en', category, featured, search, page = 1, limit = 20 } = options;

  // Update cache key with locale
  const cacheKey = `faq:lang:${locale}:category:${category || 'all'}`;

  // ... existing logic but add translation join:
  .select(`
    id, slug, category, display_order, is_featured, view_count,
    translations:faq_translations(language, question, answer)
  `)

  // Apply localization before returning
  const localizedData = data.map(item => applyLocalizedFAQ(item, locale));

  return localizedData;
}
```

#### `getHelpArticles(options)`
```javascript
async function getHelpArticles(options = {}) {
  const { locale = 'en', category, page = 1, limit = 20 } = options;

  .select(`
    id, slug, category, display_order, view_count,
    translations:help_article_translations(language, title, summary, content)
  `)

  // Apply localization
  const localizedData = data.map(item => applyLocalizedArticle(item, locale));
}
```

#### `getHelpArticleBySlug(slug, locale)`
```javascript
async function getHelpArticleBySlug(slug, locale = 'en') {
  const cacheKey = `help:article:${slug}:lang:${locale}`;

  .select(`
    id, slug, category, created_at, updated_at,
    translations:help_article_translations(language, title, summary, content)
  `)

  // Apply localization to single item
  return applyLocalizedArticle(data, locale);
}
```

### 2. Feedback Controller (`feedback.controller.js`)

**Update these functions:**

```javascript
async function getFAQ(req, res, next) {
  const locale = req.locale || 'en';
  const { category, featured, search, page, limit } = req.query;

  const result = await feedbackService.getFAQ({
    locale,  // ADD THIS
    category,
    featured: featured === 'true',
    search,
    page: parseInt(page) || 1,
    limit: parseInt(limit) || 20,
  });

  // ... rest of logic
}

async function getHelpArticles(req, res, next) {
  const locale = req.locale || 'en';  // ADD THIS
  // ... pass locale to service
}

async function getHelpArticleBySlug(req, res, next) {
  const locale = req.locale || 'en';  // ADD THIS
  const { slug } = req.params;

  const article = await feedbackService.getHelpArticleBySlug(slug, locale);
  // ... rest
}
```

### 3. Calendar Service (`calendar.service.js`)

**Note:** Only localize system-generated events, not user-created ones.

```javascript
async function getEvents(options = {}) {
  const { userId, locale = 'en', startDate, endDate, page = 1, limit = 50 } = options;

  let query = supabaseAdmin
    .from('calendar_events')
    .select(`
      id, event_type, color, status, start_time, end_time, timezone,
      location, location_url, is_all_day,
      -- For system events, use translations
      translations:calendar_event_translations(language, title, description),
      -- For user events, use original fields
      title_original:title,
      description_original:description,
      course:courses(id, title),
      quiz:quizzes(id, title)
    `)
    .eq('user_id', userId);

  // ... filters

  // Post-process: Use translations for system events, original for user events
  const localizedData = data.map(event => {
    if (event.is_system_event) {
      // Apply localization
      return applyLocalizedEvent(event, locale);
    } else {
      // Keep user's original content
      return {
        ...event,
        title: event.title_original,
        description: event.description_original,
        translations: undefined,
      };
    }
  });

  return localizedData;
}
```

### 4. Calendar Controller (`calendar.controller.js`)

```javascript
async function getEvents(req, res, next) {
  const userId = req.user.id;
  const locale = req.locale || 'en';  // ADD THIS
  const { startDate, endDate, eventType, page, limit } = req.query;

  const result = await calendarService.getEvents({
    userId,
    locale,  // ADD THIS
    startDate,
    endDate,
    eventType,
    page: parseInt(page) || 1,
    limit: parseInt(limit) || 50,
  });

  // ... rest
}
```

---

## 🧪 Testing Your Implementation

### Manual API Testing

**1. Test with query parameter:**
```bash
curl "http://localhost:3000/api/v1/feedback/faq?lang=ar"
```

**Expected:** Arabic question/answer text

**2. Test with header:**
```bash
curl -H "Accept-Language: ar" "http://localhost:3000/api/v1/feedback/faq"
```

**3. Test fallback:**
```bash
# Request item that only has English translation
curl "http://localhost:3000/api/v1/feedback/faq/some-item?lang=ar"
```

**Expected:** English text (graceful fallback)

**4. Test cache:**
```bash
# First request (cache miss)
curl "http://localhost:3000/api/v1/feedback/faq?lang=en"

# Second request (cache hit - check logs)
curl "http://localhost:3000/api/v1/feedback/faq?lang=en"
```

**Expected:** Second request should be faster, logs show cache HIT

### Database Verification

**Check translation coverage:**
```sql
-- Check Arabic translations exist
SELECT language, COUNT(*)
FROM faq_translations
GROUP BY language;

-- Find items missing Arabic translations
SELECT f.id, f.slug, ft_en.question AS question_en
FROM faq f
LEFT JOIN faq_translations ft_en ON f.id = ft_en.faq_id AND ft_en.language = 'en'
LEFT JOIN faq_translations ft_ar ON f.id = ft_ar.faq_id AND ft_ar.language = 'ar'
WHERE ft_ar.id IS NULL;
```

### Cache Verification

```bash
# Check cache keys in Redis
redis-cli KEYS "faq:*:lang:*"
redis-cli KEYS "help:*:lang:*"

# Check specific key
redis-cli GET "faq:lang:en:category:all"
```

---

## ⚠️ Common Pitfalls to Avoid

1. **Forgetting to pass locale from controller**
   - ✅ Always: `const locale = req.locale || 'en';`

2. **Not updating cache keys**
   - ❌ Old: `faq:category:all`
   - ✅ New: `faq:lang:en:category:all`

3. **Not invalidating all locales on update**
   - ❌ `await cache.del(cacheKeys.faq(category))`
   - ✅ `await cache.invalidateLocalized(`faq:category:${category}`)`

4. **Forgetting fallback logic**
   - Always check for requested locale first, then fallback to 'en'

5. **Including translations array in response**
   - Always: `translations: undefined` to remove from final JSON

6. **Not testing fallback**
   - Test with missing translations to ensure graceful fallback

---

## 📊 Summary Checklist

For each service you implement:

- [ ] Update `cacheKeys` to include `locale` parameter
- [ ] Add `applyLocalized()` helper function
- [ ] Update service methods to accept `locale` in options
- [ ] Update SQL SELECT to join `{table}_translations`
- [ ] Apply localization before caching/returning data
- [ ] Update cache invalidation to use `invalidateLocalized()`
- [ ] Update controller to extract `req.locale`
- [ ] Pass `locale` to all service calls
- [ ] Test with `?lang=ar` and `Accept-Language` header
- [ ] Test fallback when translation missing
- [ ] Verify cache keys in Redis include `:lang:{locale}`

---

## 🎉 Next Steps

1. **Implement Feedback Service** (highest user impact)
2. **Implement Calendar Service** (moderate impact)
3. **Verify Notification Service** (already partially done)
4. **Add more translations** (expand beyond sample data)
5. **Create admin panel** for managing translations

---

## 💡 Reference: Full Rewards Implementation

See complete working example:
- **Service**: `backend/src/services/rewards.service.js`
- **Controller**: `backend/src/controllers/rewards.controller.js`

Key functions to reference:
- `applyLocalizedReward()` - Shows fallback pattern
- `applyLocalizedCategory()` - Shows nested localization
- `getCategories(locale)` - Simple localized query
- `getRewards(options)` - Complex localized query with filters
- `getUserInventory(userId, options)` - Localized nested data

---

**Good luck! 🚀 You've got a complete working pattern to follow.**
