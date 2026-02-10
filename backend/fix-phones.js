require('dotenv').config();
const { supabaseAdmin } = require('./src/config/supabase');

const USERS = [
    { username: 'abdo', phone: '+201000000001' },
    { username: 'mazn', phone: '+201000000002' }
];

async function fixPhones() {
    console.log('Fixing phone numbers...');

    for (const u of USERS) {
        console.log(`Updating ${u.username}...`);

        // 1. Get ID
        const { data: user } = await supabaseAdmin
            .from('users')
            .select('id')
            .eq('username', u.username)
            .single();

        if (!user) {
            console.error(`User ${u.username} not found!`);
            continue;
        }

        // 2. Update phone_number
        const { error } = await supabaseAdmin
            .from('users')
            .update({ phone_number: u.phone })
            .eq('id', user.id);

        if (error) {
            console.error(`Error updating ${u.username}:`, error.message);
        } else {
            console.log(`Success! Updated ${u.username} with ${u.phone}`);
        }
    }
}

fixPhones();
