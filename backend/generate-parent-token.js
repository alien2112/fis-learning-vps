require('dotenv').config();
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const { createClient } = require('@supabase/supabase-js');

// Initialize Supabase Admin client
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;
const jwtSecret = process.env.JWT_SECRET || 'your_jwt_secret_key_min_32_characters';

if (!supabaseUrl || !supabaseServiceKey) {
    console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_KEY in environment variables');
    process.exit(1);
}

const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
    auth: {
        autoRefreshToken: false,
        persistSession: false
    }
});

// Target Student ID from seed data
const STUDENT_USER_ID = '1a744116-9c2c-4eb7-a2d9-140d8b713afe';

async function generateParentToken() {
    console.log('Generating Parent Token...');

    const parentEmail = 'parent.test@fis.com';
    const username = 'testparent';
    let parentId = '99999999-9999-9999-9999-999999999999';

    // Check if username exists
    const { data: existingUser } = await supabaseAdmin
        .from('users')
        .select('id')
        .eq('username', username)
        .single();

    if (existingUser) {
        console.log(`User with username '${username}' already exists. Using ID: ${existingUser.id}`);
        parentId = existingUser.id;
    }

    // 2. Create/Update Parent in public.users
    console.log(`Ensuring parent user exists: ${parentId} (${parentEmail})`);

    const { error: upsertError } = await supabaseAdmin
        .from('users')
        .upsert({
            id: parentId,
            email: parentEmail,
            name: 'Test Parent',
            username: username,
            role: 'parent',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
        })
        .select()
        .single();

    if (upsertError) {
        console.error('Error creating/updating parent user:', upsertError);
        // If it failed and we didn't catch it before, we might just have to bail or continue with token generation if user exists
    } else {
        console.log('Parent user created/updated in public.users');
    }

    // 3. Create active link with student (optional, but useful for testing)
    // We'll create a link so the parent has a child to view
    console.log(`Linking parent to student: ${STUDENT_USER_ID}`);

    const { data: existingLink } = await supabaseAdmin
        .from('parent_links')
        .select('*')
        .eq('parent_user_id', parentId)
        .eq('student_user_id', STUDENT_USER_ID)
        .is('revoked_at', null)
        .single();

    if (!existingLink) {
        const { error: linkError } = await supabaseAdmin
            .from('parent_links')
            .insert({
                parent_user_id: parentId,
                student_user_id: STUDENT_USER_ID,
                is_active: true,
                linked_via: 'manual_test',
                is_active_child: true
            });

        if (linkError) {
            console.error('Error creating parent-student link:', linkError);
        } else {
            console.log('Parent-Student link created');
        }
    } else {
        console.log('Parent already linked to student');
    }

    // 4. Generate JWT
    // Payload matching Supabase structure
    const payload = {
        aud: 'authenticated',
        exp: Math.floor(Date.now() / 1000) + (60 * 60 * 24 * 365), // 1 year
        iat: Math.floor(Date.now() / 1000),
        iss: 'supabase',
        role: 'authenticated', // JWT role is usually 'authenticated', app logic checks public.users role
        sub: parentId,
        email: parentEmail,
        app_metadata: {
            provider: 'email',
            providers: ['email']
        },
        user_metadata: {
            role: 'parent' // Some apps use this, but our app checks DB
        }
    };

    const token = jwt.sign(payload, jwtSecret);

    console.log('\n=============================================');
    console.log('PARENT AUTH TOKEN (No Expiry Mode Enabled)');
    console.log('=============================================');
    console.log(token);
    console.log('=============================================');
    console.log(`Parent ID: ${parentId}`);
    console.log(`Email: ${parentEmail}`);
    console.log(`Linked Student ID: ${STUDENT_USER_ID}`);
    console.log('=============================================\n');
}

generateParentToken().catch(console.error);
