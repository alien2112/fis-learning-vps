require('dotenv').config();
const parentLinkService = require('./src/services/parentLink.service');

const STUDENTS = [
    { id: '1a744116-9c2c-4eb7-a2d9-140d8b713afe', name: 'Mahmoud Sample (Test Student)' },
    { id: '689d9f79-7f2b-47e5-9c12-00e100727fd6', name: 'Abdo' },
    { id: '25e0f093-d2ff-4573-97ac-95a4081d8515', name: 'Mazn' }
];

async function generateCodes() {
    console.log('Generating link codes...');

    for (const student of STUDENTS) {
        try {
            console.log(`\nProcessing ${student.name}...`);
            const result = await parentLinkService.generateStudentQrLink({
                studentUserId: student.id,
                ipAddress: '127.0.0.1',
                userAgent: 'Manual Script'
            });

            console.log(`==========================================`);
            console.log(`STUDENT: ${student.name}`);
            console.log(`LINK CODE: ${result.link_code}`);
            console.log(`QR DATA: ${result.qr_data}`);
            console.log(`Expires in: ${result.expires_in_minutes} minutes`);
            console.log(`==========================================`);
        } catch (err) {
            console.error(`Error for ${student.name}:`, err.message);
            console.error(err);
        }
    }

    // Allow time for any async logs/flushes
    setTimeout(() => process.exit(0), 1000);
}

generateCodes();
