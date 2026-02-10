require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');
const crypto = require('crypto');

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

async function getExistingLinkCodes() {
    console.log('Fetching existing link codes...\n');

    try {
        // Get all active link requests with their details
        const { data: requests, error } = await supabaseAdmin
            .from('parent_link_requests')
            .select('*')
            .in('status', ['pending', 'expired', 'approved'])
            .order('created_at', { ascending: false })
            .limit(20);

        if (error) {
            console.error('Error fetching link requests:', error);
            return;
        }

        if (!requests || requests.length === 0) {
            console.log('No existing link codes found in the database.');
            console.log('\nYou can generate new codes by running: node generate-link-codes.js');
            return;
        }

        console.log(`Found ${requests.length} link request(s):\n`);
        console.log('==========================================');

        for (const request of requests) {
            // Get student info
            const { data: student } = await supabaseAdmin
                .from('users')
                .select('name, email, phone_number')
                .eq('id', request.student_user_id)
                .single();

            // Get parent info
            const { data: parent } = await supabaseAdmin
                .from('users')
                .select('name, email, phone_number')
                .eq('id', request.parent_user_id)
                .single();

            const now = new Date();
            const expiresAt = new Date(request.expires_at);
            const isExpired = now > expiresAt;

            console.log(`\nREQUEST CREATED: ${new Date(request.created_at).toLocaleString()}`);
            console.log(`STATUS: ${request.status}${isExpired ? ' (TIME EXPIRED)' : ''}`);
            console.log(`STUDENT: ${student?.name || 'Unknown'} (${student?.phone_number || student?.email || 'N/A'})`);
            console.log(`PARENT: ${parent?.name || 'Unknown'} (${parent?.phone_number || parent?.email || 'N/A'})`);
            console.log(`EXPIRES: ${expiresAt.toLocaleString()}`);

            console.log(`\n⚠️  NOTE: Link codes are hashed for security and cannot be retrieved.`);
            console.log('   To login, you need to generate a fresh code.');
            console.log('==========================================');
        }

        console.log('\n💡 TIP: To use existing code, parent should:');
        console.log('   1. Scan the QR code, OR');
        console.log('   2. Request a new code by having the student generate one');
        console.log('\n📱 To generate a fresh code, run: node generate-link-codes.js');

    } catch (err) {
        console.error('Error:', err);
    }

    process.exit(0);
}

getExistingLinkCodes();
