require('dotenv').config();
const parentLinkService = require('./src/services/parentLink.service');

const PARENT_ID = '5744630c-3a74-4025-847f-eb52e64117e7';
const CHILD_ID = '285b859c-a998-4a2f-9318-606f526c81bb'; // Sarah

async function run() {
    try {
        console.log(`Calling getParentHome for parent ${PARENT_ID} switching to child ${CHILD_ID}...`);
        const data = await parentLinkService.getParentHome(PARENT_ID, 'en', CHILD_ID);
        console.log('Success!');
        console.log('Active Child:', data.active_child?.name);
    } catch (error) {
        console.error('FATAL ERROR:', error);
        if (error.stack) console.error(error.stack);
    }
    process.exit(0);
}

run();
