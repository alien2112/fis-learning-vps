require('dotenv').config();
const { supabaseAdmin } = require('./src/config/supabase');
const { v4: uuidv4 } = require('uuid');

const TARGET_USER_ID = '1a744116-9c2c-4eb7-a2d9-140d8b713afe';
const TARGET_USER_EMAIL = 'mahmoudnabeh20@gmail.com';

async function seedData() {
    console.log(`Starting seed data for user: ${TARGET_USER_ID}`);

    try {
        // 1. Ensure User Exists in Auth (mock check) & Profile
        // We assume auth.users entry exists since we have a token.
        // Check if profile exists in public.users, if not create/update it.
        const { data: userProfile, error: profileError } = await supabaseAdmin
            .from('users')
            .select('*')
            .eq('id', TARGET_USER_ID)
            .single();

        if (!userProfile) {
            console.log('User profile not found, creating...');
            await supabaseAdmin.from('users').insert({
                id: TARGET_USER_ID,
                email: TARGET_USER_EMAIL,
                name: 'Mahmoud Nabeh',
                username: 'mahmoudnabeh20',
                role: 'student',
                created_at: new Date().toISOString()
            });
        } else {
            console.log('User profile exists.');
        }

        // 2. Clear existing test data for this user to avoid duplicates?
        // Maybe better to upsert or just insert if not exists.
        // For simplicity, let's just insert new stuff.

        // 3. Create Courses
        console.log('Seeding Courses...');
        const courses = [
            {
                user_id: TARGET_USER_ID,
                title: 'Advanced Mathematics',
                description: 'Calculus, Algebra, and Trigonometry',
                category: 'high_school',
                color: '#4F46E5', // Indigo
                icon: 'calculator',
                is_archived: false
            },
            {
                user_id: TARGET_USER_ID,
                title: 'Physics 101',
                description: 'Mechanics and Thermodynamics',
                category: 'high_school',
                color: '#EF4444', // Red
                icon: 'atom',
                is_archived: false
            },
            {
                user_id: TARGET_USER_ID,
                title: 'World History',
                description: 'Ancient Civilizations to Modern Era',
                category: 'high_school',
                color: '#F59E0B', // Amber
                icon: 'globe',
                is_archived: true // One archived course
            }
        ];

        const { data: createdCourses, error: courseError } = await supabaseAdmin
            .from('courses')
            .insert(courses)
            .select();

        if (courseError) console.error('Error creating courses:', courseError);
        else console.log(`Created ${createdCourses.length} courses.`);

        const mathCourse = createdCourses.find(c => c.title === 'Advanced Mathematics');
        const physicsCourse = createdCourses.find(c => c.title === 'Physics 101');

        // 4. Create Study Plan
        console.log('Seeding Study Plan...');
        const startDate = new Date().toISOString().split('T')[0];
        const endDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]; // +30 days

        const { data: studyPlan, error: planError } = await supabaseAdmin
            .from('study_plans')
            .insert({
                user_id: TARGET_USER_ID,
                title: 'Final Exams Preparation',
                description: 'Intensive study schedule for upcoming finals',
                start_date: startDate,
                end_date: endDate,
                is_active: true
            })
            .select()
            .single();

        if (planError) console.error('Error creating study plan:', planError);
        else console.log(`Created study plan: ${studyPlan.title}`);

        // 5. Create Study Tasks
        if (studyPlan) {
            console.log('Seeding Study Tasks...');
            const tasks = [
                {
                    user_id: TARGET_USER_ID,
                    plan_id: studyPlan.id,
                    course_id: mathCourse?.id,
                    title: 'Review Calculus Chapter 1',
                    task_type: 'revision',
                    status: 'completed',
                    task_date: startDate,
                    duration: 60,
                    priority: 1
                },
                {
                    user_id: TARGET_USER_ID,
                    plan_id: studyPlan.id,
                    course_id: physicsCourse?.id,
                    title: 'Physics Lab Report',
                    task_type: 'homework',
                    status: 'pending',
                    task_date: startDate,
                    duration: 90,
                    priority: 2
                },
                {
                    user_id: TARGET_USER_ID,
                    plan_id: studyPlan.id,
                    course_id: mathCourse?.id,
                    title: 'Solve Practice Problems',
                    task_type: 'quiz',
                    status: 'pending',
                    task_date: new Date(Date.now() + 86400000).toISOString().split('T')[0], // Tomorrow
                    duration: 45,
                    priority: 1
                }
            ];

            const { error: taskError } = await supabaseAdmin.from('study_tasks').insert(tasks);
            if (taskError) console.error('Error creating tasks:', taskError);
            else console.log(`Created ${tasks.length} tasks.`);
        }

        // 6. Create Quizzes & Attempts
        if (mathCourse) {
            console.log('Seeding Quiz...');
            const { data: quiz, error: quizError } = await supabaseAdmin
                .from('quizzes')
                .insert({
                    user_id: TARGET_USER_ID,
                    course_id: mathCourse.id,
                    title: 'Calculus Midterm',
                    description: 'Midterm assessment covering limits and derivatives',
                    difficulty: 'medium',
                    duration_minutes: 60,
                    status: 'published',
                    published_at: new Date().toISOString()
                })
                .select()
                .single();

            if (quiz) {
                // Create an attempt
                await supabaseAdmin.from('quiz_attempts').insert({
                    quiz_id: quiz.id,
                    user_id: TARGET_USER_ID,
                    attempt_number: 1,
                    status: 'graded',
                    started_at: new Date(Date.now() - 86400000).toISOString(),
                    submitted_at: new Date(Date.now() - 86400000 + 3000000).toISOString(),
                    score: 85.5,
                    points_earned: 85,
                    passed: true
                });
                console.log('Created quiz and attempt.');
            }
        }

        // 7. Gamification - User Streaks
        console.log('Seeding Streaks...');
        await supabaseAdmin
            .from('user_streaks')
            .upsert({
                user_id: TARGET_USER_ID,
                current_streak: 5,
                longest_streak: 12,
                total_points_earned: 1250,
                level: 3,
                last_activity_date: new Date().toISOString().split('T')[0]
            });

        // 8. Gamification - Badges/Achievements
        // Need to fetch achievement IDs first
        const { data: achievements } = await supabaseAdmin
            .from('achievements')
            .select('id, name')
            .limit(3);

        if (achievements && achievements.length > 0) {
            console.log('Seeding User Achievements...');
            const userAchievements = achievements.map(ach => ({
                user_id: TARGET_USER_ID,
                achievement_id: ach.id,
                unlocked_at: new Date().toISOString(),
                notified: false
            }));

            const { error: uaError } = await supabaseAdmin
                .from('user_achievements')
                .upsert(userAchievements, { onConflict: 'user_id, achievement_id' }); // Avoid duplicates

            if (uaError && uaError.code !== '23505') console.error('Error seeding achievements:', uaError);
        }

        // 9. Daily Logs (Activity Heatmap)
        console.log('Seeding Daily Logs...');
        // We check if table exists first (it was in home_endpoint_support migrations)
        // Assuming table name 'daily_logs'
        const logs = [];
        for (let i = 0; i < 7; i++) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            logs.push({
                user_id: TARGET_USER_ID,
                log_date: d.toISOString().split('T')[0],
                study_minutes: Math.floor(Math.random() * 120) + 30, // 30-150 mins
                mood: ['happy', 'neutral', 'stressed'][Math.floor(Math.random() * 3)],
                energy_level: Math.floor(Math.random() * 5) + 1
            });
        }

        // Attempt insert, might fail if table doesn't exist yet (depends if user ran migration 022)
        // We'll wrap in try/catch safely
        try {
            const { error: logsError } = await supabaseAdmin.from('daily_logs').upsert(logs, { onConflict: 'user_id, log_date' });
            if (logsError) console.error('Error seeding daily logs (table might not exist yet):', logsError.message);
            else console.log(`Seeded ${logs.length} daily logs.`);
        } catch (e) {
            console.warn('Skipping daily_logs seeding');
        }

        // 10. Notifications
        console.log('Seeding Notifications...');
        const notifications = [
            {
                user_id: TARGET_USER_ID,
                title: 'Welcome!',
                message: 'Welcome to FIS Learning Platform.',
                type: 'system',
                is_read: true,
                created_at: new Date(Date.now() - 7 * 86400000).toISOString()
            },
            {
                user_id: TARGET_USER_ID,
                title: 'Study Reminder',
                message: 'You have a pending task: Physics Lab Report',
                type: 'study',
                is_read: false,
                created_at: new Date().toISOString()
            }
        ];

        const { error: notifError } = await supabaseAdmin.from('notifications').insert(notifications);
        if (notifError) console.error('Error seeding notifications:', notifError);
        else console.log(`Seeded ${notifications.length} notifications.`);

        console.log('--- Seeding completed successfully ---');

    } catch (error) {
        console.error('Fatal error during seeding:', error);
    }
}

seedData();
