require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

// Initialize Supabase Admin client
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
    console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_KEY');
    process.exit(1);
}

const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
    auth: {
        autoRefreshToken: false,
        persistSession: false
    }
});

const PARENT_ID = '5744630c-3a74-4025-847f-eb52e64117e7';
const STUDENT_ID = '1a744116-9c2c-4eb7-a2d9-140d8b713afe';

async function seedParentScenario() {
    try {
        console.log('Seeding data for Parent Scenario...');

        // 1. Ensure Link Exists
        console.log('Verifying Link...');
        const { data: link } = await supabaseAdmin
            .from('parent_links')
            .select('*')
            .eq('parent_user_id', PARENT_ID)
            .eq('student_user_id', STUDENT_ID)
            .single();

        if (!link) {
            console.log('Creating missing link...');
            await supabaseAdmin.from('parent_links').insert({
                parent_user_id: PARENT_ID,
                student_user_id: STUDENT_ID,
                is_active: true,
                is_active_child: true,
                linked_via: 'seed',
                can_view_progress: true,
                can_view_quizzes: true
            });
        } else {
            await supabaseAdmin.from('parent_links').update({
                can_view_progress: true,
                can_view_quizzes: true,
                is_active_child: true
            }).eq('link_id', link.link_id);
        }

        // 2. Fetch or Create Courses
        let { data: courses } = await supabaseAdmin.from('courses').select('id, title').eq('user_id', STUDENT_ID);

        if (!courses || courses.length === 0) {
            const newCourses = [
                { user_id: STUDENT_ID, title: 'Mathematics', color: '#FF5733', description: 'Math Course', category: 'General' },
                { user_id: STUDENT_ID, title: 'Physics', color: '#33FF57', description: 'Physics Course', category: 'General' },
                { user_id: STUDENT_ID, title: 'History', color: '#3357FF', description: 'History Course', category: 'General' }
            ];
            const { data: created, error: courseError } = await supabaseAdmin.from('courses').insert(newCourses).select();
            if (courseError) {
                console.error('Error creating courses:', courseError);
                return;
            }
            courses = created;
        }

        // 3. Create Quizzes
        console.log('Creating Quizzes...');
        let activeQuizzes = [];
        try {
            const quizzesData = courses.map(c => ({
                user_id: STUDENT_ID,
                course_id: c.id,
                title: `${c.title} Unit Test ${Math.floor(Math.random() * 1000)}`,
                description: 'Unit test',
                difficulty: 'medium',
                duration_minutes: 45,
                status: 'published'
            }));

            const { data: quizzes, error: quizError } = await supabaseAdmin.from('quizzes').insert(quizzesData).select();

            if (quizError) {
                // If error, try fetching
                const { data: existing } = await supabaseAdmin.from('quizzes').select('*').eq('user_id', STUDENT_ID).limit(3);
                if (existing) activeQuizzes = existing;
            } else {
                activeQuizzes = quizzes || [];
            }
        } catch (e) {
            console.error('Exception creating quizzes:', e.message);
        }


        // 4. Create Multiple Quiz Attempts (for Reports Data)
        console.log('Creating Quiz Attempts for Reports...');
        if (activeQuizzes.length > 0) {
            try {
                // Delete existing attempts to avoid duplicates
                await supabaseAdmin
                    .from('quiz_attempts')
                    .delete()
                    .eq('user_id', STUDENT_ID);

                const now = new Date();
                const attempts = [];

                // Mathematics quizzes (95% average - الكيمياء in your UI)
                for (let i = 0; i < 7; i++) {
                    attempts.push({
                        user_id: STUDENT_ID,
                        quiz_id: activeQuizzes[0].id,
                        percentage: 90 + Math.floor(Math.random() * 10), // 90-99%
                        status: 'completed',
                        completed_at: new Date(now.getTime() - i * 24 * 60 * 60 * 1000).toISOString(),
                        score: 90 + Math.floor(Math.random() * 10),
                        attempt_number: i + 1,
                        total_questions: 10,
                        total_points: 100,
                        points_earned: 90 + Math.floor(Math.random() * 10)
                    });
                }

                // Physics quizzes (88% average - الفيزياء)
                if (activeQuizzes.length > 1) {
                    for (let i = 0; i < 6; i++) {
                        attempts.push({
                            user_id: STUDENT_ID,
                            quiz_id: activeQuizzes[1].id,
                            percentage: 85 + Math.floor(Math.random() * 8), // 85-92%
                            status: 'completed',
                            completed_at: new Date(now.getTime() - i * 2 * 24 * 60 * 60 * 1000).toISOString(),
                            score: 85 + Math.floor(Math.random() * 8),
                            attempt_number: i + 1,
                            total_questions: 10,
                            total_points: 100,
                            points_earned: 85 + Math.floor(Math.random() * 8)
                        });
                    }
                }

                // History/English quizzes (92% average - الرياضيات in your UI)
                if (activeQuizzes.length > 2) {
                    for (let i = 0; i < 8; i++) {
                        attempts.push({
                            user_id: STUDENT_ID,
                            quiz_id: activeQuizzes[2].id,
                            percentage: 88 + Math.floor(Math.random() * 8), // 88-95%
                            status: 'completed',
                            completed_at: new Date(now.getTime() - i * 1.5 * 24 * 60 * 60 * 1000).toISOString(),
                            score: 88 + Math.floor(Math.random() * 8),
                            attempt_number: i + 1,
                            total_questions: 10,
                            total_points: 100,
                            points_earned: 88 + Math.floor(Math.random() * 8)
                        });
                    }
                }

                // Create additional course for "الإنجليزية" (78% average)
                const { data: englishCourse } = await supabaseAdmin
                    .from('courses')
                    .insert({
                        user_id: STUDENT_ID,
                        title: 'English',
                        color: '#9C27B0',
                        description: 'English Language',
                        category: 'General'
                    })
                    .select()
                    .single();

                if (englishCourse) {
                    const { data: englishQuiz } = await supabaseAdmin
                        .from('quizzes')
                        .insert({
                            user_id: STUDENT_ID,
                            course_id: englishCourse.id,
                            title: 'English Grammar Quiz',
                            description: 'Grammar test',
                            difficulty: 'medium',
                            duration_minutes: 30,
                            status: 'published'
                        })
                        .select()
                        .single();

                    if (englishQuiz) {
                        for (let i = 0; i < 5; i++) {
                            attempts.push({
                                user_id: STUDENT_ID,
                                quiz_id: englishQuiz.id,
                                percentage: 75 + Math.floor(Math.random() * 8), // 75-82%
                                status: 'completed',
                                completed_at: new Date(now.getTime() - i * 3 * 24 * 60 * 60 * 1000).toISOString(),
                                score: 75 + Math.floor(Math.random() * 8),
                                attempt_number: i + 1,
                                total_questions: 10,
                                total_points: 100,
                                points_earned: 75 + Math.floor(Math.random() * 8)
                            });
                        }
                    }
                }

                const { error: attemptError } = await supabaseAdmin.from('quiz_attempts').insert(attempts);
                if (!attemptError) {
                    console.log(`Created ${attempts.length} quiz attempts successfully`);
                } else {
                    console.error('Error creating quiz attempts:', attemptError);
                }
            } catch (e) {
                console.error('Exception creating attempts:', e.message);
            }
        }

        // 5. Create Study Sessions (for study time tracking)
        console.log('Creating Study Sessions...');
        try {
            // Delete existing sessions
            await supabaseAdmin
                .from('sessions')
                .delete()
                .eq('user_id', STUDENT_ID);

            const now = new Date();
            const sessions = [];

            // Create sessions for the past week (total ~42 hours)
            for (let i = 0; i < 28; i++) {
                sessions.push({
                    user_id: STUDENT_ID,
                    session_type: 'study',
                    duration_minutes: 60 + Math.floor(Math.random() * 90), // 60-150 min sessions
                    created_at: new Date(now.getTime() - i * 6 * 60 * 60 * 1000).toISOString(), // Every 6 hours
                    course_id: courses[i % courses.length]?.id
                });
            }

            const { error: sessionError } = await supabaseAdmin.from('sessions').insert(sessions);
            if (!sessionError) {
                console.log(`Created ${sessions.length} study sessions`);
            }
        } catch (e) {
            console.error('Exception creating sessions:', e.message);
        }

        // 6. Create/Update User Points and Streak
        console.log('Creating User Points and Streak...');
        try {
            await supabaseAdmin
                .from('user_points')
                .upsert({
                    user_id: STUDENT_ID,
                    total_points: 2450,
                    level: 5,
                    current_level_points: 450,
                    points_to_next_level: 550
                });

            await supabaseAdmin
                .from('user_streaks')
                .upsert({
                    user_id: STUDENT_ID,
                    current_streak: 10,
                    longest_streak: 15,
                    last_activity_date: new Date().toISOString().split('T')[0]
                });

            console.log('Created user points and streak');
        } catch (e) {
            console.error('Exception creating user stats:', e.message);
        }


        // 6. Create Calendar Events (Today's Schedule + Upcoming Exams)
        console.log('Creating Calendar Events...');
        try {
            const now = new Date();
            const today = new Date('2026-01-31'); // Today's date for testing

            // Delete existing events for this student to avoid duplicates
            await supabaseAdmin
                .from('calendar_events')
                .delete()
                .eq('user_id', STUDENT_ID);

            const calendarEvents = [
                // TODAY'S EVENTS (2026-01-31)
                {
                    user_id: STUDENT_ID,
                    title: 'الرياضيات دراسة', // Mathematics Study
                    description: 'Study session for algebra',
                    event_type: 'study_session',
                    start_time: '2026-01-31T09:00:00Z',
                    end_time: '2026-01-31T10:30:00Z',
                    all_day: false,
                    status: 'scheduled',
                    course_id: courses[0]?.id // Mathematics
                },
                {
                    user_id: STUDENT_ID,
                    title: 'الفيزياء اختبار', // Physics Quiz
                    description: 'Chapter 2 quiz',
                    event_type: 'quiz_scheduled',
                    start_time: '2026-01-31T11:00:00Z',
                    end_time: '2026-01-31T11:45:00Z',
                    all_day: false,
                    status: 'scheduled',
                    course_id: courses[1]?.id // Physics
                },
                {
                    user_id: STUDENT_ID,
                    title: 'Review الكيمياء', // Chemistry Review
                    description: 'Review periodic table',
                    event_type: 'revision',
                    start_time: '2026-01-31T14:00:00Z',
                    end_time: '2026-01-31T15:00:00Z',
                    all_day: false,
                    status: 'scheduled',
                    course_id: courses[0]?.id
                },
                {
                    user_id: STUDENT_ID,
                    title: 'مقالة إنجليزية', // English Essay
                    description: 'Complete essay assignment',
                    event_type: 'assignment_due',
                    start_time: '2026-01-31T16:00:00Z',
                    end_time: '2026-01-31T18:00:00Z',
                    all_day: false,
                    status: 'scheduled',
                    course_id: courses[2]?.id // History/English
                },

                // UPCOMING EXAMS (الاختبارات القادمة)
                {
                    user_id: STUDENT_ID,
                    title: 'التفاضل والتكامل الأول', // Calculus First
                    description: 'Calculus midterm exam',
                    event_type: 'exam',
                    start_time: '2026-03-28T09:00:00Z',
                    end_time: '2026-03-28T11:00:00Z',
                    all_day: false,
                    status: 'scheduled',
                    course_id: courses[0]?.id
                },
                {
                    user_id: STUDENT_ID,
                    title: 'مختبر الفيزياء', // Physics Lab
                    description: 'Physics lab practical exam',
                    event_type: 'exam',
                    start_time: '2026-04-02T10:00:00Z',
                    end_time: '2026-04-02T12:00:00Z',
                    all_day: false,
                    status: 'scheduled',
                    course_id: courses[1]?.id
                },
                {
                    user_id: STUDENT_ID,
                    title: 'الكيمياء', // Chemistry
                    description: 'Chemistry final exam',
                    event_type: 'exam',
                    start_time: '2026-04-05T09:00:00Z',
                    end_time: '2026-04-05T11:30:00Z',
                    all_day: false,
                    status: 'scheduled',
                    course_id: courses[0]?.id
                },

                // Additional events for other days this week
                {
                    user_id: STUDENT_ID,
                    title: 'Physics Homework',
                    description: 'Complete chapter 3 exercises',
                    event_type: 'assignment_due',
                    start_time: '2026-02-01T15:00:00Z',
                    end_time: '2026-02-01T16:00:00Z',
                    all_day: false,
                    status: 'scheduled',
                    course_id: courses[1]?.id
                },
                {
                    user_id: STUDENT_ID,
                    title: 'History Study Session',
                    description: 'Study World War II',
                    event_type: 'study_session',
                    start_time: '2026-02-02T10:00:00Z',
                    end_time: '2026-02-02T11:30:00Z',
                    all_day: false,
                    status: 'scheduled',
                    course_id: courses[2]?.id
                }
            ];

            const { error: eventsError } = await supabaseAdmin
                .from('calendar_events')
                .insert(calendarEvents);

            if (eventsError) {
                console.error('Error creating calendar events:', eventsError);
            } else {
                console.log(`Created ${calendarEvents.length} calendar events successfully`);
            }
        } catch (e) {
            console.error('Exception creating calendar events:', e.message);
        }

        // 7. Create Second Child (Sarah)
        console.log('Creating/Linking Second Child (Sarah)...');
        try {
            const CHILD2_EMAIL = 'sarah.test@fis.com';
            // Known ID from previous run
            const child2Id = '285b859c-a998-4a2f-9318-606f526c81bb';

            console.log(`Using Sarah ID: ${child2Id}`);

            // Ensure public profile exists
            await supabaseAdmin.from('users').upsert({
                id: child2Id,
                email: CHILD2_EMAIL,
                name: 'Sarah Sample',
                role: 'student'
            });

            // Link to Parent
            const { error: linkError } = await supabaseAdmin.from('parent_links').upsert({
                parent_user_id: PARENT_ID,
                student_user_id: child2Id,
                is_active: true,
                is_active_child: false,
                linked_via: 'seed',
                can_view_progress: true,
                can_view_quizzes: true
            }, { onConflict: 'parent_user_id,student_user_id' });

            if (linkError) {
                console.error('Error linking Sarah:', linkError.message);
            } else {
                console.log('Successfully linked Sarah Sample to Parent.');

                // Dummy points to differentiate
                await supabaseAdmin.from('user_points').upsert({
                    user_id: child2Id,
                    total_points: 500,
                    level: 2
                });
            }

        } catch (e) {
            console.error('Exception creating second child:', e);
        }

        console.log('--- Data Seeding Complete ---');
        console.log('Parent should now see TWO children (Mahmoud and Sarah).');

    } catch (e) {
        console.error('Unexpected error:', e);
    }
}

seedParentScenario();
