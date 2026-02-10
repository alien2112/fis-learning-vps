require('dotenv').config();
const authService = require('./src/services/auth.service');
const { supabaseAdmin } = require('./src/config/supabase'); // Just in case we need direct access

async function createStudents() {
    console.log('Starting student creation...');

    const students = [
        {
            username: 'abdo',
            name: 'Abdo Student',
            email: 'abdo@example.com',
            password: 'password123',
            phone: '+201000000001', // Example phone
            role: 'student',
            grade: '10',
            school: 'FIS High School'
        },
        {
            username: 'mazn',
            name: 'Mazn Student',
            email: 'mazn@example.com',
            password: 'password123',
            phone: '+201000000002', // Example phone
            role: 'student',
            grade: '11',
            school: 'FIS High School'
        }
    ];

    for (const student of students) {
        try {
            console.log(`Creating student: ${student.username}...`);
            const result = await authService.register(student);
            console.log(`Successfully created student ${student.username} with ID: ${result.user.id}`);
        } catch (error) {
            console.error(`Error creating student ${student.username}:`, error.message);

            // If username already taken, we might want to skip or try login
            if (error.message.includes('Username already taken') || error.message.includes('User already registered')) {
                console.log(`Student ${student.username} already exists. Skipping.`);
            }
        }
    }

    console.log('Student creation process finished.');
    process.exit(0);
}

createStudents();
