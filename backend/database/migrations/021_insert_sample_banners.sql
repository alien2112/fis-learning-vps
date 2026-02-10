-- =====================================================
-- SAMPLE BANNERS DATA
-- =====================================================

-- Insert sample banners for different roles
INSERT INTO banners (
  title,
  description,
  image_url,
  action_url,
  action_type,
  target_role,
  is_active,
  display_order,
  starts_at,
  ends_at,
  created_by
) VALUES 
-- Welcome banner for all users
(
  'Welcome to FIS Learning!',
  'Start your educational journey with us. Explore courses, track progress, and achieve your goals.',
  'https://picsum.photos/seed/welcome/800/400.jpg',
  null,
  'none',
  'all',
  true,
  1,
  NOW() - INTERVAL '30 days',
  NOW() + INTERVAL '90 days',
  (SELECT id FROM users WHERE role = 'admin' LIMIT 1)
),

-- New course announcement for students
(
  'New Course Available: Advanced Mathematics',
  'Master complex mathematical concepts with our new advanced course. Enroll now and get 20% off!',
  'https://picsum.photos/seed/math-course/800/400.jpg',
  '/courses/advanced-mathematics',
  'url',
  'student',
  true,
  2,
  NOW() - INTERVAL '7 days',
  NOW() + INTERVAL '30 days',
  (SELECT id FROM users WHERE role = 'admin' LIMIT 1)
),

-- Parent dashboard feature announcement
(
  'Track Your Child''s Progress',
  'New parent dashboard features! Monitor your child''s learning journey with detailed analytics and reports.',
  'https://picsum.photos/seed/parent-dashboard/800/400.jpg',
  '/parents/dashboard',
  'deeplink',
  'parent',
  true,
  1,
  NOW() - INTERVAL '14 days',
  NOW() + INTERVAL '60 days',
  (SELECT id FROM users WHERE role = 'admin' LIMIT 1)
),

-- Study reminder banner
(
  'Daily Study Challenge',
  'Complete your daily study tasks and earn bonus points! Stay consistent and reach your goals faster.',
  'https://picsum.photos/seed/study-challenge/800/400.jpg',
  '/home',
  'url',
  'student',
  true,
  3,
  NOW(),
  NOW() + INTERVAL '7 days',
  (SELECT id FROM users WHERE role = 'admin' LIMIT 1)
),

-- Teacher resources announcement
(
  'New Teaching Resources Available',
  'Access our comprehensive library of teaching materials, lesson plans, and assessment tools.',
  'https://picsum.photos/seed/teacher-resources/800/400.jpg',
  '/resources/teacher',
  'url',
  'teacher',
  true,
  1,
  NOW() - INTERVAL '21 days',
  NOW() + INTERVAL '120 days',
  (SELECT id FROM users WHERE role = 'admin' LIMIT 1)
),

-- Mobile app promotion banner
(
  'Download Our Mobile App',
  'Study on the go! Download our mobile app for iOS and Android and never miss a lesson.',
  'https://picsum.photos/seed/mobile-app/800/400.jpg',
  'https://apps.apple.com',
  'url',
  'all',
  true,
  4,
  NOW() - INTERVAL '10 days',
  NOW() + INTERVAL '45 days',
  (SELECT id FROM users WHERE role = 'admin' LIMIT 1)
),

-- Weekend study session banner
(
  'Weekend Study Sessions',
  'Join our interactive weekend study sessions. Collaborate with peers and enhance your learning experience.',
  'https://picsum.photos/seed/weekend-session/800/400.jpg',
  null,
  'modal',
  'student',
  true,
  5,
  NOW() - INTERVAL '3 days',
  NOW() + INTERVAL '4 days',
  (SELECT id FROM users WHERE role = 'admin' LIMIT 1)
),

-- Parent-teacher meeting announcement
(
  'Parent-Teacher Meetings',
  'Schedule your parent-teacher meetings to discuss your child''s progress and development.',
  'https://picsum.photos/seed/parent-meeting/800/400.jpg',
  '/meetings/schedule',
  'url',
  'parent',
  true,
  2,
  NOW() - INTERVAL '5 days',
  NOW() + INTERVAL '20 days',
  (SELECT id FROM users WHERE role = 'admin' LIMIT 1)
);

-- Update sequence for display order if needed
-- (This ensures proper ordering if you add more banners later)

-- Verify the inserts
SELECT 
  id,
  title,
  target_role,
  is_active,
  display_order,
  starts_at,
  ends_at,
  created_at
FROM banners 
ORDER BY display_order, target_role;
