require('dotenv').config();
const { supabaseAdmin } = require('./src/config/supabase');

const USERNAMES = ['abdo', 'mazn'];

async function checkPhones() {
    const { data: users, error } = await supabaseAdmin
        .from('users')
        .select('username, phone_number')
        .in('username', USERNAMES);

    if (error) {
        console.error('Error:', error);
        return;
    }

    console.log('User Phones in DB:');
    users.forEach(u => {
        console.log(`User: ${u.username}, Phone: '${u.phone_number}'`);
        // Simulate cleaning
        const clean = u.phone_number ? u.phone_number.replace(/\D/g, '') : '';
        console.log(`Cleaned: '${clean}'`);
    });
}

checkPhones();
