require('dotenv').config();
const { supabaseAdmin } = require('./src/config/supabase');

const STUDENT_IDS = [
    '689d9f79-7f2b-47e5-9c12-00e100727fd6', // Abdo
    '25e0f093-d2ff-4573-97ac-95a4081d8515'  // Mazn
];

async function checkLinks() {
    console.log('Checking parent links for students...');

    const { data: links, error } = await supabaseAdmin
        .from('parent_links')
        .select('*')
        .in('student_user_id', STUDENT_IDS);

    if (error) {
        console.error('Error fetching links:', error);
        return;
    }

    if (links.length === 0) {
        console.log('No parent links found for these students. They are free to test linkage.');
    } else {
        console.log('Found existing links:', links);
        links.forEach(link => {
            console.log(`Student ${link.student_user_id} is linked to Parent ${link.parent_user_id}`);
        });
    }
}

checkLinks();
