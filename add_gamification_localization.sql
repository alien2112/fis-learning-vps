-- =====================================================
-- Add Localization Support to Gamification Tables
-- Run this in Supabase SQL Editor
-- =====================================================

-- ============================================
-- 1. Add localization columns to achievements table
-- ============================================
ALTER TABLE achievements 
ADD COLUMN IF NOT EXISTS name_ar VARCHAR(255),
ADD COLUMN IF NOT EXISTS description_ar TEXT;

-- ============================================
-- 2. Add localization columns to badges table
-- ============================================
ALTER TABLE badges 
ADD COLUMN IF NOT EXISTS name_ar VARCHAR(255),
ADD COLUMN IF NOT EXISTS description_ar TEXT;

-- ============================================
-- 3. Add localization columns to notification_templates table
-- ============================================
ALTER TABLE notification_templates 
ADD COLUMN IF NOT EXISTS name_ar VARCHAR(100),
ADD COLUMN IF NOT EXISTS subject_ar TEXT,
ADD COLUMN IF NOT EXISTS body_ar TEXT;

-- ============================================
-- 4. Add level names localization (if levels table exists)
-- ============================================
DO $$
BEGIN
    -- Check if levels table exists and add localization
    IF EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_name = 'levels' 
        AND table_schema = 'public'
    ) THEN
        ALTER TABLE levels 
        ADD COLUMN IF NOT EXISTS name_ar VARCHAR(255),
        ADD COLUMN IF NOT EXISTS description_ar TEXT;
        RAISE NOTICE 'Added localization to levels table';
    END IF;
END $$;

-- ============================================
-- 5. Update existing achievements with Arabic translations
-- ============================================
UPDATE achievements SET 
    name_ar = CASE 
        WHEN name = 'First Quiz' THEN 'الاختبار الأول'
        WHEN name = 'Quiz Master' THEN 'خبير الاختبارات'
        WHEN name = 'AI Explorer' THEN 'مستكشف الذكاء الاصطناعي'
        WHEN name = 'Study Streak' THEN 'سلسلة الدراسة'
        WHEN name = 'Perfect Score' THEN 'درجة كاملة'
        ELSE name
    END,
    description_ar = CASE 
        WHEN description = 'Complete your first quiz' THEN 'أكمل أول اختبار لك'
        WHEN description = 'Complete 50 quizzes' THEN 'أكمل 50 اختبار'
        WHEN description = 'Ask AI 20 questions' THEN 'اسأل الذكاء الاصطناعي 20 سؤال'
        WHEN description = 'Study 7 days in a row' THEN 'ادرس 7 أيام متتالية'
        WHEN description = 'Get a perfect score on a quiz' THEN 'احصل على درجة كاملة في اختبار'
        ELSE description
    END
WHERE name_ar IS NULL;

-- ============================================
-- 6. Update existing badges with Arabic translations
-- ============================================
UPDATE badges SET 
    name_ar = CASE 
        WHEN name = 'Day Streak 7' THEN 'سلسلة 7 أيام'
        WHEN name = 'Day Streak 14' THEN 'سلسلة 14 يوم'
        WHEN name = 'Day Streak 30' THEN 'سلسلة 30 يوم'
        WHEN name = 'Day Streak 60' THEN 'سلسلة 60 يوم'
        WHEN name = 'Quiz Master' THEN 'خبير الاختبارات'
        WHEN name = 'Quiz Expert' THEN 'خبير الاختبارات المتقدم'
        WHEN name = 'Quiz Legend' THEN 'أسطورة الاختبارات'
        WHEN name = 'AI Explorer' THEN 'مستكشف الذكاء الاصطناعي'
        WHEN name = 'AI Enthusiast' THEN 'متحمس الذكاء الاصطناعي'
        WHEN name = 'AI Master' THEN 'خبير الذكاء الاصطناعي'
        WHEN name = 'Bookworm' THEN 'دودة الكتب'
        WHEN name = 'Library Builder' THEN 'باني المكتبة'
        WHEN name = 'Knowledge Curator' THEN 'منسق المعرفة'
        WHEN name = 'Perfect Score' THEN 'درجة كاملة'
        WHEN name = 'Perfect Streak 5' THEN 'سلسلة كاملة 5'
        WHEN name = 'Perfect Streak 20' THEN 'سلسلة كاملة 20'
        ELSE name
    END,
    description_ar = CASE 
        WHEN description = 'Study 7 days in a row' THEN 'ادرس 7 أيام متتالية'
        WHEN description = 'Study 14 days in a row' THEN 'ادرس 14 يوم متتالي'
        WHEN description = 'Study 30 days in a row' THEN 'ادرس 30 يوم متتالي'
        WHEN description = 'Study 60 days in a row' THEN 'ادرس 60 يوم متتالي'
        WHEN description = 'Complete 10 quizzes' THEN 'أكمل 10 اختبارات'
        WHEN description = 'Complete 50 quizzes' THEN 'أكمل 50 اختبار'
        WHEN description = 'Complete 100 quizzes' THEN 'أكمل 100 اختبار'
        WHEN description = 'Ask AI 20 questions' THEN 'اسأل الذكاء الاصطناعي 20 سؤال'
        WHEN description = 'Ask AI 100 questions' THEN 'اسأل الذكاء الاصطناعي 100 سؤال'
        WHEN description = 'Ask AI 500 questions' THEN 'اسأل الذكاء الاصطناعي 500 سؤال'
        WHEN description = 'Upload 5 study materials' THEN 'ارفع 5 مواد دراسية'
        WHEN description = 'Upload 20 study materials' THEN 'ارفع 20 مادة دراسية'
        WHEN description = 'Upload 50 study materials' THEN 'ارفع 50 مادة دراسية'
        WHEN description = 'Get a perfect score on a quiz' THEN 'احصل على درجة كاملة في اختبار'
        WHEN description = 'Get 5 perfect scores' THEN 'احصل على 5 درجات كاملة'
        WHEN description = 'Get 20 perfect scores' THEN 'احصل على 20 درجة كاملة'
        ELSE description
    END
WHERE name_ar IS NULL;

-- ============================================
-- 7. Update notification templates with Arabic translations
-- ============================================
UPDATE notification_templates SET 
    name_ar = CASE 
        WHEN name = 'Achievement Unlocked' THEN 'تم فتح الإنجاز'
        WHEN name = 'Badge Earned' THEN 'حصلت على شارة'
        WHEN name = 'Level Up' THEN 'ترقية مستوى'
        WHEN name = 'Streak Milestone' THEN 'معلم سلسلة'
        WHEN name = 'Points Awarded' THEN 'منح نقاط'
        ELSE name
    END,
    subject_ar = CASE 
        WHEN subject = 'New Achievement!' THEN 'إنجاز جديد!'
        WHEN subject = 'Badge Unlocked!' THEN 'تم فتح شارة!'
        WHEN subject = 'Level Up!' THEN 'ترقية مستوى!'
        WHEN subject = 'Streak Milestone!' THEN 'معلم سلسلة!'
        ELSE subject
    END,
    body_ar = CASE 
        WHEN body LIKE '%Congratulations%' THEN 'تهانينا! لقد حققت إنجازًا جديدًا.'
        WHEN body LIKE '%You''ve earned%' THEN 'لقد حصلت على شارة جديدة!'
        WHEN body LIKE '%You''ve reached%' THEN 'لقد وصلت إلى مستوى جديد!'
        WHEN body LIKE '%amazing streak%' THEN 'سلسلة مذهلة!'
        WHEN body LIKE '%You''ve earned%' THEN 'لقد حصلت على نقاط!'
        ELSE body
    END
WHERE name_ar IS NULL;

-- ============================================
-- 8. Create indexes for better performance
-- ============================================
CREATE INDEX IF NOT EXISTS idx_achievements_name_ar ON achievements(name_ar);
CREATE INDEX IF NOT EXISTS idx_badges_name_ar ON badges(name_ar);
CREATE INDEX IF NOT EXISTS idx_notification_templates_key_ar ON notification_templates(key, name_ar);

-- ============================================
-- 9. Add RLS policies for localized data
-- ============================================
ALTER TABLE achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE badges ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Achievements are publicly readable" ON achievements FOR SELECT USING (true);
CREATE POLICY "Badges are publicly readable" ON badges FOR SELECT USING (true);

-- ============================================
-- 10. Refresh schema cache
-- ============================================
NOTIFY pgrst, 'reload schema';

-- ============================================
-- 11. Verify the changes
-- ============================================
SELECT 'achievements' as table_name, column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'achievements' AND table_schema = 'public' AND column_name LIKE '%_ar'
ORDER BY column_name;

SELECT 'badges' as table_name, column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'badges' AND table_schema = 'public' AND column_name LIKE '%_ar'
ORDER BY column_name;

SELECT 'notification_templates' as table_name, column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'notification_templates' AND table_schema = 'public' AND column_name LIKE '%_ar'
ORDER BY column_name;
