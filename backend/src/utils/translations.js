/**
 * Translation Utility
 * Provides localized strings for the application
 */

const { LOCALIZATION } = require('../config/constants');

// Translation strings
const translations = {
  en: {
    // Relative time
    now: 'Just now',
    minutesAgo: (count) => `${count} minute${count !== 1 ? 's' : ''} ago`,
    hoursAgo: (count) => `${count} hour${count !== 1 ? 's' : ''} ago`,
    yesterday: 'Yesterday',
    daysAgo: (count) => `${count} day${count !== 1 ? 's' : ''} ago`,
    
    // Activity types
    quiz: 'Quiz',
    test: 'Test',
    achievement: 'Achievement',
    material: 'Material',

    // Activity categories (for activity log)
    quiz_completed: 'Quiz',
    material_created: 'Material',
    achievement_earned: 'Achievement',
    study_session: 'Study',
    
    // Task status
    pending: 'Pending',
    completed: 'Completed',
    missed: 'Missed',
    
    // Task types
    reading: 'Reading',
    homework: 'Homework',
    revision: 'Revision',
    quiz_task: 'Quiz',
    exam: 'Exam',
    
    // Priority levels
    normal: 'Normal',
    high: 'High',
    urgent: 'Urgent',
    
    // Common
    dueToday: 'Due Today',
    overdue: 'Overdue',

    // Parent Link
    other: 'Other',
    today: 'Today',
    yesterday_label: 'Yesterday',
    active: 'Active',
    inactive: 'Inactive',
    streakDays: (count) => `${count} day streak!`,
    studySession: 'Study Session'
  },
  ar: {
    // Relative time
    now: 'الآن',
    minutesAgo: (count) => `منذ ${count} دقيقة${count !== 1 ? '' : ''}`,
    hoursAgo: (count) => `منذ ${count} ساعة${count !== 1 ? '' : ''}`,
    yesterday: 'أمس',
    daysAgo: (count) => `منذ ${count} يوم${count !== 1 ? '' : ''}`,
    
    // Activity types
    quiz: 'اختبار',
    test: 'امتحان',
    achievement: 'إنجاز',
    material: 'مادة',

    // Activity categories (for activity log)
    quiz_completed: 'اختبار',
    material_created: 'مادة',
    achievement_earned: 'إنجاز',
    study_session: 'دراسة',
    
    // Task status
    pending: 'قيد الانتظار',
    completed: 'مكتمل',
    missed: 'فات',
    
    // Task types
    reading: 'قراءة',
    homework: 'واجب',
    revision: 'مراجعة',
    quiz_task: 'اختبار',
    exam: 'امتحان',
    
    // Priority levels
    normal: 'عادي',
    high: 'عالي',
    urgent: 'عاجل',
    
    // Common
    dueToday: 'مستحق اليوم',
    overdue: 'متأخر',

    // Parent Link
    other: 'أخرى',
    today: 'اليوم',
    yesterday_label: 'أمس',
    active: 'نشط',
    inactive: 'غير نشط',
    streakDays: (count) => `سلسلة ${count} أيام!`,
    studySession: 'جلسة دراسة'
  }
};

/**
 * Get translation for a key
 * @param {string} locale - Locale code (en, ar)
 * @param {string} key - Translation key
 * @param {...any} args - Arguments for function translations
 * @returns {string} Translated string
 */
function t(locale, key, ...args) {
  const normalizedLocale = normalizeLocale(locale);
  const localeTranslations = translations[normalizedLocale] || translations[LOCALIZATION.DEFAULT_LOCALE];
  
  const translation = localeTranslations[key];
  
  if (!translation) {
    // Fallback to default locale
    const defaultTranslations = translations[LOCALIZATION.DEFAULT_LOCALE];
    const fallback = defaultTranslations[key];
    
    if (!fallback) {
      console.warn(`Translation missing for key: ${key} in locale: ${normalizedLocale}`);
      return key;
    }
    
    return typeof fallback === 'function' ? fallback(...args) : fallback;
  }
  
  return typeof translation === 'function' ? translation(...args) : translation;
}

/**
 * Normalize locale code
 * @param {string} locale - Locale code
 * @returns {string} Normalized locale code
 */
function normalizeLocale(locale) {
  if (!locale || typeof locale !== 'string') {
    return LOCALIZATION.DEFAULT_LOCALE;
  }
  
  const normalized = locale.toLowerCase().split('-')[0];
  
  if (LOCALIZATION.SUPPORTED_LOCALES.includes(normalized)) {
    return normalized;
  }
  
  return LOCALIZATION.DEFAULT_LOCALE;
}

/**
 * Format relative time in the specified locale
 * @param {string} locale - Locale code
 * @param {string} timestamp - ISO timestamp
 * @returns {string} Formatted relative time
 */
function formatRelativeTime(locale, timestamp) {
  if (!timestamp) return '';
  
  const normalizedLocale = normalizeLocale(locale);
  const now = new Date();
  const time = new Date(timestamp);
  const diffMs = now - time;
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);
  
  if (diffMins < 1) return t(normalizedLocale, 'now');
  if (diffMins < 60) return t(normalizedLocale, 'minutesAgo', diffMins);
  if (diffHours < 24) return t(normalizedLocale, 'hoursAgo', diffHours);
  if (diffDays === 1) return t(normalizedLocale, 'yesterday');
  if (diffDays < 7) return t(normalizedLocale, 'daysAgo', diffDays);
  
  // Format as date for older items
  if (normalizedLocale === 'ar') {
    return time.toLocaleDateString('ar-SA', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  } else {
    return time.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  }
}

/**
 * Translate task type
 * @param {string} locale - Locale code
 * @param {string} taskType - Task type (reading, homework, etc.)
 * @returns {string} Translated task type
 */
function translateTaskType(locale, taskType) {
  const normalizedLocale = normalizeLocale(locale);
  const key = taskType === 'quiz' ? 'quiz_task' : taskType;
  return t(normalizedLocale, key) || taskType;
}

/**
 * Translate task status
 * @param {string} locale - Locale code
 * @param {string} status - Task status (pending, completed, missed)
 * @returns {string} Translated status
 */
function translateTaskStatus(locale, status) {
  const normalizedLocale = normalizeLocale(locale);
  return t(normalizedLocale, status) || status;
}

/**
 * Translate priority level
 * @param {string} locale - Locale code
 * @param {number} priority - Priority level (0=normal, 1=high, 2=urgent)
 * @returns {string} Translated priority
 */
function translatePriority(locale, priority) {
  const normalizedLocale = normalizeLocale(locale);
  const priorityMap = {
    0: 'normal',
    1: 'high',
    2: 'urgent'
  };
  return t(normalizedLocale, priorityMap[priority] || 'normal');
}

/**
 * Format time from ISO timestamp
 * @param {string} locale - Locale code
 * @param {string} timestamp - ISO timestamp
 * @returns {string} Formatted time (e.g., "2:30 PM" or "14:30")
 */
function formatTime(locale, timestamp) {
  if (!timestamp) return '';

  const normalizedLocale = normalizeLocale(locale);
  const date = new Date(timestamp);

  if (normalizedLocale === 'ar') {
    return date.toLocaleTimeString('ar-SA', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  } else {
    return date.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
  }
}

/**
 * Translate activity category
 * @param {string} locale - Locale code
 * @param {string} activityType - Activity type (quiz_completed, material_created, achievement_earned)
 * @returns {string} Translated category
 */
function translateActivityCategory(locale, activityType) {
  const normalizedLocale = normalizeLocale(locale);
  return t(normalizedLocale, activityType) || activityType;
}

module.exports = {
  t,
  normalizeLocale,
  formatRelativeTime,
  formatTime,
  translateTaskType,
  translateTaskStatus,
  translatePriority,
  translateActivityCategory
};
