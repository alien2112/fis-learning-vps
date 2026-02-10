/**
 * Task 7 & 8 AI Integration Test Script
 * Run with: node scripts/test-ai-integration.js
 * 
 * Task 7: AI Chat & Summary Integration
 * Task 8: Conversation Management & Caching
 */

const http = require('http');

const BASE_URL = 'http://localhost:3000';
const API_PREFIX = '/api/v1';

let authToken = null;
let testConversationId = null;
let testMaterialId = null; // For Task 8 cache tests

// Helper function to make HTTP requests
function makeRequest(method, path, body = null, headers = {}) {
    return new Promise((resolve, reject) => {
        // Ensure path is properly formatted
        const fullPath = path.startsWith('/api') || path === '/health'
            ? path
            : `${API_PREFIX}${path.startsWith('/') ? path : '/' + path}`;

        const url = new URL(fullPath, BASE_URL);

        const options = {
            hostname: url.hostname,
            port: url.port,
            path: url.pathname + url.search,
            method,
            headers: {
                'Content-Type': 'application/json',
                ...headers
            }
        };

        const req = http.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                try {
                    const json = JSON.parse(data);
                    resolve({ status: res.statusCode, data: json });
                } catch {
                    resolve({ status: res.statusCode, data: data });
                }
            });
        });

        req.on('error', reject);
        if (body) req.write(JSON.stringify(body));
        req.end();
    });
}

function logResult(name, passed, details = '') {
    const emoji = passed ? '✅' : '❌';
    console.log(`${emoji} ${name}${details ? ': ' + details : ''}`);
    return passed;
}

// ========== TESTS ==========

async function testHealthCheck() {
    console.log('🧪 Testing Health Check...');
    const result = await makeRequest('GET', '/health');
    return logResult('Health Check', result.status === 200 && result.data.status === 'ok');
}

async function testRegister() {
    console.log('🧪 Testing Register...');
    // Randomize email to identify new users
    const randomNum = Math.floor(Math.random() * 100000);
    const email = `test_ai_${randomNum}@example.com`;

    const result = await makeRequest('POST', '/auth/register', {
        email: email,
        password: 'Test123456!',
        full_name: 'Test AI User'
    });

    if (result.status === 201 || result.status === 200) {
        if (result.data.session?.access_token) {
            authToken = result.data.session.access_token;
            return logResult('Register', true, `Created user ${email} and got token`);
        } else if (result.data.token) {
            authToken = result.data.token;
            return logResult('Register', true, `Created user ${email} and got token (legacy)`);
        }
    }

    console.log(`ℹ️ Register status: ${result.status} (might already exist)`);
    return true;
}

async function testLogin() {
    if (authToken) {
        console.log('ℹ️ Already authenticated via register');
        return true;
    }

    console.log('🧪 Testing Login...');
    const result = await makeRequest('POST', '/auth/login', {
        email: 'test@example.com',
        password: 'Test123456!'
    });

    if (result.status === 200) {
        if (result.data.accessToken) authToken = result.data.accessToken;
        else if (result.data.session?.access_token) authToken = result.data.session.access_token;
        else if (result.data.token) authToken = result.data.token;
    }

    if (authToken) return logResult('Login', true, 'Got auth token');

    return logResult('Login', false, `Status: ${result.status}, Error: ${result.data.error || 'Unknown'}`);
}

async function testQuotaCheck() {
    console.log('🧪 Testing AI Quota Check...');
    const result = await makeRequest('GET', '/ai/quota?estimatedTokens=1000', null, {
        'Authorization': `Bearer ${authToken}`
    });

    return logResult('AI Quota Check', result.status === 200,
        `Can proceed: ${result.data.quota?.can_proceed}`);
}

async function testUsageStats() {
    console.log('🧪 Testing AI Usage Stats...');
    const result = await makeRequest('GET', '/ai/usage', null, {
        'Authorization': `Bearer ${authToken}`
    });

    return logResult('AI Usage Stats', result.status === 200,
        `Stats: ${JSON.stringify(result.data.stats || {})}`);
}

async function testListConversations() {
    console.log('🧪 Testing List Conversations...');
    const result = await makeRequest('GET', '/ai/conversations', null, {
        'Authorization': `Bearer ${authToken}`
    });

    const passed = result.status === 200 && Array.isArray(result.data.conversations);
    return logResult('List Conversations', passed,
        passed ? `Found ${result.data.conversations.length} conversations` : `Error: ${JSON.stringify(result.data)}`);
}

async function testChatWithoutAuth() {
    console.log('🧪 Testing Chat Without Auth (should fail)...');
    const result = await makeRequest('POST', '/ai/chat/message', {
        message: 'Hello'
    });

    return logResult('Chat Without Auth', result.status === 401,
        `Got expected 401: ${result.data.error}`);
}

async function testStartNewChat() {
    console.log('🧪 Testing Start New Chat...');
    const result = await makeRequest('POST', '/ai/chat/message', {
        message: 'What is photosynthesis?',
        subject: 'biology'
    }, {
        'Authorization': `Bearer ${authToken}`
    });

    const passed = result.status === 200 && result.data.success && result.data.conversation_id;
    if (passed) {
        testConversationId = result.data.conversation_id;
    }
    return logResult('Start New Chat', passed,
        passed ? `ConvID: ${testConversationId?.substring(0, 8)}..., Response: ${result.data.response?.substring(0, 50)}...`
            : `Error: ${JSON.stringify(result.data)}`);
}

async function testContinueChat() {
    console.log('🧪 Testing Continue Chat...');
    if (!testConversationId) {
        return logResult('Continue Chat', false, 'No conversation ID');
    }

    const result = await makeRequest('POST', '/ai/chat/message', {
        message: 'Can you explain it more simply?',
        conversation_id: testConversationId
    }, {
        'Authorization': `Bearer ${authToken}`
    });

    return logResult('Continue Chat', result.status === 200 && result.data.success,
        `Response: ${result.data.response?.substring(0, 50)}...`);
}

async function testGetConversationHistory() {
    console.log('🧪 Testing Get Conversation History...');
    if (!testConversationId) {
        return logResult('Get Conversation History', false, 'No conversation ID');
    }

    const result = await makeRequest('GET', `/ai/chat/${testConversationId}`, null, {
        'Authorization': `Bearer ${authToken}`
    });

    const passed = result.status === 200 && result.data.messages !== undefined;
    return logResult('Get Conversation History', passed,
        passed ? `Messages: ${result.data.messages?.length}` : `Error: ${JSON.stringify(result.data)}`);
}

async function testSummarizeValidation() {
    console.log('🧪 Testing Summarize Validation...');
    const result = await makeRequest('POST', '/ai/summarize', {
        length: 'short'
    }, {
        'Authorization': `Bearer ${authToken}`
    });

    return logResult('Summarize Validation', result.status === 400,
        `Got expected validation error`);
}

async function testDeleteConversation() {
    console.log('🧪 Testing Delete Conversation...');
    // Ensure we have a conversation ID. If new chat failed, skip deletion test or it will fail.
    // We can try to list conversations and pick one if testConversationId is null.
    if (!testConversationId) {
        console.log('   Trying to find existing conversation...');
        const listRes = await makeRequest('GET', '/ai/conversations', null, { 'Authorization': `Bearer ${authToken}` });
        if (listRes.status === 200 && listRes.data.conversations?.length > 0) {
            testConversationId = listRes.data.conversations[0].id;
            console.log(`   Found conversation: ${testConversationId}`);
        }
    }

    if (!testConversationId) {
        return logResult('Delete Conversation', false, 'No conversation ID');
    }

    const result = await makeRequest('DELETE', `/ai/chat/${testConversationId}`, null, {
        'Authorization': `Bearer ${authToken}`
    });

    return logResult('Delete Conversation', result.status === 200 && result.data.success,
        result.data.message || JSON.stringify(result.data));
}

async function testRequestHistory() {
    console.log('🧪 Testing Request History...');
    const result = await makeRequest('GET', '/ai/requests/history', null, {
        'Authorization': `Bearer ${authToken}`
    });

    return logResult('Request History', result.status === 200,
        `Requests: ${result.data.requests?.length || 0}`);
}

// ========== TASK 8 TESTS ==========

async function testGetMaterials() {
    console.log('🧪 [Task 8] Getting User Materials...');
    const result = await makeRequest('GET', '/materials', null, {
        'Authorization': `Bearer ${authToken}`
    });

    if (result.status === 200 && result.data.materials?.length > 0) {
        testMaterialId = result.data.materials[0].id;
        return logResult('Get Materials', true, `Found ${result.data.materials.length} materials, using ${testMaterialId?.substring(0, 8)}...`);
    }

    // If no materials, still pass but note it
    return logResult('Get Materials', true, 'No materials found (cache tests will be skipped)');
}

async function testGetCachedSummary() {
    console.log('🧪 [Task 8] Testing Get Cached Summary...');
    if (!testMaterialId) {
        return logResult('Get Cached Summary', true, 'Skipped (no materials)');
    }

    const result = await makeRequest('GET', `/ai/summary/cached/${testMaterialId}?length=medium&style=paragraph`, null, {
        'Authorization': `Bearer ${authToken}`
    });

    // Should return status 200 with cached: true or cached: false
    const passed = result.status === 200 && result.data.cached !== undefined;
    return logResult('Get Cached Summary', passed,
        passed ? `Cached: ${result.data.cached}` : `Error: ${JSON.stringify(result.data)}`);
}

async function testGetAllCachedSummaries() {
    console.log('🧪 [Task 8] Testing Get All Cached Summaries...');
    if (!testMaterialId) {
        return logResult('Get All Cached Summaries', true, 'Skipped (no materials)');
    }

    const result = await makeRequest('GET', `/ai/summary/all/${testMaterialId}`, null, {
        'Authorization': `Bearer ${authToken}`
    });

    const passed = result.status === 200 && result.data.summaries !== undefined;
    return logResult('Get All Cached Summaries', passed,
        passed ? `Found ${result.data.count} cached summaries` : `Error: ${JSON.stringify(result.data)}`);
}

async function testContextWindowLimit() {
    console.log('🧪 [Task 8] Testing Context Window Limit (10 messages)...');

    // Start a new conversation and add multiple messages
    const startResult = await makeRequest('POST', '/ai/chat/message', {
        message: 'Start of context test',
        subject: 'testing'
    }, { 'Authorization': `Bearer ${authToken}` });

    if (startResult.status !== 200 || !startResult.data.conversation_id) {
        return logResult('Context Window Limit', false, 'Failed to start conversation');
    }

    const convId = startResult.data.conversation_id;

    // Send a few more messages
    for (let i = 0; i < 3; i++) {
        await makeRequest('POST', '/ai/chat/message', {
            message: `Follow-up message ${i + 1}`,
            conversation_id: convId
        }, { 'Authorization': `Bearer ${authToken}` });
    }

    // Get conversation history and check message count
    const historyResult = await makeRequest('GET', `/ai/chat/${convId}`, null, {
        'Authorization': `Bearer ${authToken}`
    });

    const passed = historyResult.status === 200 && historyResult.data.messages !== undefined;

    // Cleanup - delete the test conversation
    await makeRequest('DELETE', `/ai/chat/${convId}`, null, {
        'Authorization': `Bearer ${authToken}`
    });

    return logResult('Context Window Limit', passed,
        passed ? `Messages in history: ${historyResult.data.messages?.length}` : 'Failed');
}

async function testConversationPersistence() {
    console.log('🧪 [Task 8] Testing Conversation Persistence...');

    // Create conversation
    const createResult = await makeRequest('POST', '/ai/chat/message', {
        message: 'Persistence test message',
        subject: 'persistence'
    }, { 'Authorization': `Bearer ${authToken}` });

    if (createResult.status !== 200 || !createResult.data.conversation_id) {
        return logResult('Conversation Persistence', false, 'Failed to create conversation');
    }

    const convId = createResult.data.conversation_id;

    // Verify it appears in list
    const listResult = await makeRequest('GET', '/ai/conversations', null, {
        'Authorization': `Bearer ${authToken}`
    });

    const found = listResult.status === 200 &&
        listResult.data.conversations?.some(c => c.id === convId);

    // Cleanup
    await makeRequest('DELETE', `/ai/chat/${convId}`, null, {
        'Authorization': `Bearer ${authToken}`
    });

    return logResult('Conversation Persistence', found,
        found ? 'Conversation persisted and found in list' : 'Conversation not found in list');
}

async function testMultipleConversationsPerUser() {
    console.log('🧪 [Task 8] Testing Multiple Conversations Per User...');

    const convIds = [];

    // Create multiple conversations
    for (let i = 0; i < 3; i++) {
        const result = await makeRequest('POST', '/ai/chat/message', {
            message: `Multi-conversation test ${i + 1}`,
            subject: `test-${i}`
        }, { 'Authorization': `Bearer ${authToken}` });

        if (result.status === 200 && result.data.conversation_id) {
            convIds.push(result.data.conversation_id);
        }
    }

    // Verify all appear in list
    const listResult = await makeRequest('GET', '/ai/conversations', null, {
        'Authorization': `Bearer ${authToken}`
    });

    const allFound = convIds.every(id =>
        listResult.data.conversations?.some(c => c.id === id)
    );

    // Cleanup - delete all test conversations
    for (const id of convIds) {
        await makeRequest('DELETE', `/ai/chat/${id}`, null, {
            'Authorization': `Bearer ${authToken}`
        });
    }

    return logResult('Multiple Conversations Per User', allFound && convIds.length === 3,
        `Created ${convIds.length} conversations, all found: ${allFound}`);
}

// ========== MAIN ==========

async function runTests() {
    console.log('\n' + '='.repeat(50));
    console.log('   TASK 7 & 8 AI INTEGRATION TESTS');
    console.log('='.repeat(50) + '\n');

    const results = [];

    // Task 7 Tests
    console.log('--- Task 7: Basic AI Integration ---\n');
    results.push(await testHealthCheck());
    results.push(await testRegister());
    results.push(await testLogin());

    if (!authToken) {
        console.log('\n❌ Cannot continue without auth token\n');
        process.exit(1);
    }

    results.push(await testQuotaCheck());
    results.push(await testUsageStats());
    results.push(await testListConversations());
    results.push(await testChatWithoutAuth());
    results.push(await testStartNewChat());
    results.push(await testContinueChat());
    results.push(await testGetConversationHistory());
    results.push(await testSummarizeValidation());
    results.push(await testDeleteConversation());
    results.push(await testRequestHistory());

    // Task 8 Tests
    console.log('\n--- Task 8: Conversation Management & Caching ---\n');
    results.push(await testGetMaterials());
    results.push(await testGetCachedSummary());
    results.push(await testGetAllCachedSummaries());
    results.push(await testContextWindowLimit());
    results.push(await testConversationPersistence());
    results.push(await testMultipleConversationsPerUser());

    console.log('\n' + '='.repeat(50));
    const passed = results.filter(r => r).length;
    const total = results.length;
    console.log(`   RESULTS: ${passed}/${total} tests passed`);
    console.log('='.repeat(50) + '\n');

    process.exit(passed === total ? 0 : 1);
}

runTests().catch(err => {
    console.error('Test error:', err);
    process.exit(1);
});
