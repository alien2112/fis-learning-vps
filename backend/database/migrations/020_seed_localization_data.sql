-- Migration: Seed Localization Translation Data
-- Description: Backfill English translations and add sample Arabic translations
-- This migration populates translation tables with existing data and sample Arabic content

-- ============================================================================
-- 1. BACKFILL ENGLISH TRANSLATIONS FROM REWARD CATEGORIES
-- ============================================================================

INSERT INTO reward_category_translations (category_id, language, name, description)
SELECT
  id,
  'en' AS language,
  name,
  description
FROM reward_categories
WHERE id NOT IN (
  SELECT category_id FROM reward_category_translations WHERE language = 'en'
);

-- Add Arabic translations for reward categories
INSERT INTO reward_category_translations (category_id, language, name, description)
SELECT
  id,
  'ar' AS language,
  CASE slug
    WHEN 'avatars' THEN 'الصور الرمزية'
    WHEN 'themes' THEN 'السمات'
    WHEN 'badges' THEN 'الشارات'
    WHEN 'power-ups' THEN 'التعزيزات'
    WHEN 'donations' THEN 'التبرعات'
    ELSE name
  END AS name,
  CASE slug
    WHEN 'avatars' THEN 'قم بتخصيص ملفك الشخصي بصور رمزية فريدة'
    WHEN 'themes' THEN 'خصص تجربة التعلم الخاصة بك بسمات مميزة'
    WHEN 'badges' THEN 'أظهر إنجازاتك بشارات حصرية'
    WHEN 'power-ups' THEN 'عزز تعلمك بقدرات خاصة'
    WHEN 'donations' THEN 'ادعم مبادرات التعليم'
    ELSE description
  END AS description
FROM reward_categories
WHERE id NOT IN (
  SELECT category_id FROM reward_category_translations WHERE language = 'ar'
);

-- ============================================================================
-- 2. BACKFILL ENGLISH TRANSLATIONS FROM REWARDS
-- ============================================================================

INSERT INTO reward_translations (reward_id, language, name, description)
SELECT
  id,
  'en' AS language,
  name,
  description
FROM rewards
WHERE id NOT IN (
  SELECT reward_id FROM reward_translations WHERE language = 'en'
);

-- Add Arabic translations for sample rewards
INSERT INTO reward_translations (reward_id, language, name, description)
SELECT
  id,
  'ar' AS language,
  CASE slug
    WHEN 'scholar-avatar' THEN 'صورة رمزية للعالم'
    WHEN 'robot-avatar' THEN 'صورة رمزية للروبوت'
    WHEN 'dark-theme' THEN 'السمة الداكنة'
    WHEN 'ocean-theme' THEN 'سمة المحيط'
    WHEN '2x-xp-boost' THEN 'تعزيز نقاط الخبرة 2×'
    WHEN 'streak-shield' THEN 'درع السلسلة'
    WHEN 'plant-tree' THEN 'ازرع شجرة'
    ELSE name
  END AS name,
  CASE slug
    WHEN 'scholar-avatar' THEN 'صورة رمزية مميزة للعالم'
    WHEN 'robot-avatar' THEN 'صورة رمزية لروبوت صديق'
    WHEN 'dark-theme' THEN 'سمة داكنة مريحة للعينين'
    WHEN 'ocean-theme' THEN 'سمة مستوحاة من المحيط المهدئ'
    WHEN '2x-xp-boost' THEN 'ضاعف نقاط الخبرة الخاصة بك لمدة 24 ساعة'
    WHEN 'streak-shield' THEN 'احم سلسلتك لمدة يوم واحد'
    WHEN 'plant-tree' THEN 'تبرع لزرع شجرة حقيقية'
    ELSE description
  END AS description
FROM rewards
WHERE id NOT IN (
  SELECT reward_id FROM reward_translations WHERE language = 'ar'
);

-- ============================================================================
-- 3. BACKFILL ENGLISH TRANSLATIONS FROM DAILY REWARDS
-- ============================================================================

INSERT INTO daily_reward_translations (daily_reward_id, language, description)
SELECT
  id,
  'en' AS language,
  description
FROM daily_rewards
WHERE id NOT IN (
  SELECT daily_reward_id FROM daily_reward_translations WHERE language = 'en'
);

-- Add Arabic translations for daily rewards
INSERT INTO daily_reward_translations (daily_reward_id, language, description)
SELECT
  id,
  'ar' AS language,
  CASE day_number
    WHEN 1 THEN 'اليوم 1 - مرحباً بعودتك!'
    WHEN 2 THEN 'اليوم 2 - استمر!'
    WHEN 3 THEN 'اليوم 3 - أنت في تقدم مستمر!'
    WHEN 4 THEN 'اليوم 4 - في منتصف الطريق!'
    WHEN 5 THEN 'اليوم 5 - أوشكت على الوصول!'
    WHEN 6 THEN 'اليوم 6 - يوم واحد فقط!'
    WHEN 7 THEN 'اليوم 7 - مكافأة أسبوعية!'
    ELSE description
  END AS description
FROM daily_rewards
WHERE id NOT IN (
  SELECT daily_reward_id FROM daily_reward_translations WHERE language = 'ar'
);

-- ============================================================================
-- 4. BACKFILL ENGLISH TRANSLATIONS FROM FAQ
-- ============================================================================

INSERT INTO faq_translations (faq_id, language, question, answer)
SELECT
  id,
  'en' AS language,
  question,
  answer
FROM faq
WHERE id NOT IN (
  SELECT faq_id FROM faq_translations WHERE language = 'en'
);

-- Add Arabic translations for FAQ entries
INSERT INTO faq_translations (faq_id, language, question, answer)
SELECT
  id,
  'ar' AS language,
  CASE slug
    WHEN 'reset-password' THEN 'كيف يمكنني إعادة تعيين كلمة المرور الخاصة بي؟'
    WHEN 'ai-tutor-how-it-works' THEN 'كيف يعمل المدرس الذكي (AI)؟'
    WHEN 'earn-points-badges' THEN 'كيف يمكنني كسب النقاط والشارات؟'
    WHEN 'parent-progress-viewing' THEN 'هل يمكن لوالدي رؤية تقدمي؟'
    WHEN 'create-study-plan' THEN 'كيف أقوم بإنشاء خطة دراسية؟'
    WHEN 'quiz-scores-not-showing' THEN 'لماذا لا تظهر درجات الاختبار الخاصة بي؟'
    WHEN 'upload-materials' THEN 'كيف أقوم بتحميل المواد الدراسية؟'
    ELSE question
  END AS question,
  CASE slug
    WHEN 'reset-password' THEN 'انتقل إلى الإعدادات > الحساب > تغيير كلمة المرور. أدخل كلمة المرور الحالية ثم كلمة المرور الجديدة مرتين للتأكيد.'
    WHEN 'ai-tutor-how-it-works' THEN 'يستخدم المدرس الذكي لدينا نماذج لغوية متقدمة للمساعدة في شرح المفاهيم والإجابة على الأسئلة وتقديم مساعدة تعليمية مخصصة. ببساطة اكتب سؤالك في دردشة الذكاء الاصطناعي واحصل على مساعدة فورية!'
    WHEN 'earn-points-badges' THEN 'تكسب النقاط من خلال إكمال الاختبارات والحفاظ على سلاسل الدراسة وإنهاء الدورات وتحقيق معالم التعلم. يتم منح الشارات للإنجازات الخاصة مثل أول اختبار لك وسلسلة 7 أيام والمزيد!'
    WHEN 'parent-progress-viewing' THEN 'نعم! من خلال ربط الوالدين، يمكن لوالديك عرض تقدمك التعليمي ودرجات الاختبار والإنجازات. يمكنك التحكم في ذلك من خلال الموافقة على طلبات ربط الوالدين أو رفضها في إعداداتك.'
    WHEN 'create-study-plan' THEN 'انتقل إلى خطط الدراسة > إنشاء خطة جديدة. حدد أهدافك، اختر الدورات، ودع نظامنا يساعدك في إنشاء جدول دراسي محسّن.'
    WHEN 'quiz-scores-not-showing' THEN 'تظهر درجات الاختبار بعد إكمال الاختبار وإرساله. إذا كانت الدرجات لا تزال مفقودة، حاول تحديث الصفحة أو تحقق من اتصالك بالإنترنت.'
    WHEN 'upload-materials' THEN 'انتقل إلى المواد > تحميل. يمكنك تحميل ملفات PDF والصور والمستندات. سيساعدك الذكاء الاصطناعي لدينا في تلخيص واستخراج المعلومات الرئيسية من موادك.'
    ELSE answer
  END AS answer
FROM faq
WHERE id NOT IN (
  SELECT faq_id FROM faq_translations WHERE language = 'ar'
);

-- ============================================================================
-- 5. BACKFILL ENGLISH TRANSLATIONS FROM HELP ARTICLES
-- ============================================================================

INSERT INTO help_article_translations (article_id, language, title, summary, content)
SELECT
  id,
  'en' AS language,
  title,
  summary,
  content
FROM help_articles
WHERE id NOT IN (
  SELECT article_id FROM help_article_translations WHERE language = 'en'
);

-- Note: Help articles will need manual translation as they contain longer content
-- For now, we'll add placeholders for Arabic help articles when they are created

-- ============================================================================
-- 6. SAMPLE ARABIC HELP ARTICLE (Example)
-- ============================================================================

-- Insert a sample help article if one exists with slug 'getting-started'
INSERT INTO help_article_translations (article_id, language, title, summary, content)
SELECT
  id,
  'ar' AS language,
  'دليل البدء' AS title,
  'تعلم كيفية البدء في استخدام منصتنا التعليمية' AS summary,
  'مرحباً بك في منصة FIS Learning!

هذا الدليل سيساعدك على البدء:

1. إنشاء حسابك
2. إعداد ملفك الشخصي
3. بدء أول دورة لك
4. استخدام المدرس الذكي (AI)
5. كسب النقاط والشارات

للحصول على مساعدة إضافية، يرجى زيارة قسم الأسئلة الشائعة.' AS content
FROM help_articles
WHERE slug = 'getting-started'
  AND id NOT IN (
    SELECT article_id FROM help_article_translations WHERE language = 'ar'
  )
LIMIT 1;

-- ============================================================================
-- 7. CALENDAR EVENT TRANSLATIONS (System Events Only)
-- ============================================================================

-- Note: Calendar events are mostly user-generated, but system events can be translated
-- This is a placeholder for when system events are created
-- Example: Automated reminders, scheduled maintenance notifications, etc.

-- ============================================================================
-- VERIFICATION QUERIES (For Testing)
-- ============================================================================

-- Uncomment these to verify translations were inserted correctly:

-- SELECT language, COUNT(*) FROM reward_category_translations GROUP BY language;
-- SELECT language, COUNT(*) FROM reward_translations GROUP BY language;
-- SELECT language, COUNT(*) FROM daily_reward_translations GROUP BY language;
-- SELECT language, COUNT(*) FROM faq_translations GROUP BY language;
-- SELECT language, COUNT(*) FROM help_article_translations GROUP BY language;

-- Test query: Get rewards in both languages
-- SELECT
--   r.slug,
--   rt_en.name AS name_en,
--   rt_ar.name AS name_ar
-- FROM rewards r
-- LEFT JOIN reward_translations rt_en ON r.id = rt_en.reward_id AND rt_en.language = 'en'
-- LEFT JOIN reward_translations rt_ar ON r.id = rt_ar.reward_id AND rt_ar.language = 'ar';

-- ============================================================================
-- END OF MIGRATION 020
-- ============================================================================

COMMENT ON TABLE reward_category_translations IS 'Localized reward category translations - seeded with EN + AR';
COMMENT ON TABLE reward_translations IS 'Localized reward translations - seeded with EN + AR';
COMMENT ON TABLE faq_translations IS 'Localized FAQ translations - seeded with EN + AR';
