require('dotenv').config();
const parentLinkService = require('./src/services/parentLink.service');

const PARENT_ID = '5744630c-3a74-4025-847f-eb52e64117e7';
const CHILD_ID = '285b859c-a998-4a2f-9318-606f526c81bb'; // Sarah

async function run() {
    try {
        console.log('--- TEST 1: getParentHome ---');
        console.log(`Calling getParentHome for parent ${PARENT_ID} switching to child ${CHILD_ID}...`);
        const homeData = await parentLinkService.getParentHome(PARENT_ID, 'en', CHILD_ID);
        console.log('Success! Active Child:', homeData.active_child?.name);

        console.log('\n--- TEST 2: getChildQuizHistory ---');
        const historyData = await parentLinkService.getChildQuizHistory(PARENT_ID, CHILD_ID);
        console.log('Success! Found attempts:', historyData.statistics?.total_attempts);

        console.log('\n--- TEST 3: getChildReports ---');
        const reportsData = await parentLinkService.getChildReports(PARENT_ID, CHILD_ID);
        console.log('Success! Report Summary:', JSON.stringify(reportsData.summary));

        console.log('\n--- TEST 4: getChildUpcomingExams ---');
        const examsData = await parentLinkService.getChildUpcomingExams(PARENT_ID, CHILD_ID);
        console.log('Success! Upcoming Exams:', examsData.count);

    } catch (error) {
        console.error('FATAL ERROR:', error);
        if (error.stack) console.error(error.stack);
    }
    process.exit(0);
}

run();
