#!/usr/bin/env node

/**
 * Test Script: AI Assessment API Endpoints
 *
 * Tests all assessment-related endpoints:
 * 1. GET /api/v1/ai/quiz/list
 * 2. GET /api/v1/ai/quiz/:quizId
 * 3. POST /api/v1/ai/quiz/:quizId/start
 * 4. POST /api/v1/ai/quiz/attempt/:attemptId/answer
 * 5. POST /api/v1/ai/quiz/attempt/:attemptId/submit
 * 6. GET /api/v1/ai/quiz/attempt/:attemptId/results
 * 7. GET /api/v1/ai/quiz/history
 *
 * Usage: node test-assessment-api.js [authToken] [baseUrl]
 */

const http = require('http');
const https = require('https');

const args = process.argv.slice(2);
const authToken = args[0] || process.env.TEST_TOKEN || 'your-auth-token-here';
const baseUrl = 'http://192.168.2.184:3000';

// Try to read token from file if not provided
let finalToken = authToken;
if (authToken === 'your-auth-token-here') {
  try {
    const fs = require('fs');
    const tokenFromFile = fs.readFileSync(__dirname + '/token.txt', 'utf8').trim();
    if (tokenFromFile) finalToken = tokenFromFile;
  } catch (e) {
    // Ignore file read errors
  }
}

// Colors for terminal output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
};

function log(section, message, data = null) {
  const timestamp = new Date().toISOString();
  console.log(`${colors.cyan}[${timestamp}]${colors.reset} ${colors.bright}[${section}]${colors.reset} ${message}`);
  if (data) {
    console.log(JSON.stringify(data, null, 2));
  }
}

function success(message) {
  console.log(`${colors.green}✓${colors.reset} ${message}`);
}

function error(message) {
  console.log(`${colors.red}✗${colors.reset} ${message}`);
}

function warning(message) {
  console.log(`${colors.yellow}⚠${colors.reset} ${message}`);
}

console.log(`
${colors.bright}${colors.magenta}╔════════════════════════════════════════════════════════════╗
║               Assessment API Test Suite                      ║
╚════════════════════════════════════════════════════════════╝${colors.reset}
`);
console.log(`Base URL: ${colors.blue}${baseUrl}${colors.reset}`);
console.log(`Auth Token: ${colors.blue}${finalToken.substring(0, 20)}...${colors.reset}\n`);

// Store test data across requests
const testState = {
  quizId: null,
  attemptId: null,
  questionId: null,
  optionId: null,
  quizzes: [],
};

// Helper function to make HTTP requests
function makeRequest(method, path, data = null, customToken = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(baseUrl + path);
    const isHttps = url.protocol === 'https:';
    const client = isHttps ? https : http;

    const options = {
      hostname: url.hostname,
      port: url.port || (isHttps ? 443 : 80),
      path: url.pathname + url.search,
      method: method,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${customToken || finalToken}`,
      },
    };

    const req = client.request(options, (res) => {
      let responseData = '';

      res.on('data', (chunk) => {
        responseData += chunk;
      });

      res.on('end', () => {
        try {
          const parsed = JSON.parse(responseData);
          resolve({ status: res.statusCode, data: parsed });
        } catch (e) {
          resolve({ status: res.statusCode, data: responseData, raw: true });
        }
      });
    });

    req.on('error', (err) => {
      reject(err);
    });

    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Request timeout'));
    });

    req.setTimeout(30000);

    if (data) {
      req.write(JSON.stringify(data));
    }

    req.end();
  });
}

// Test 1: List Available Quizzes
async function testListQuizzes() {
  log('TEST 1', 'List Available Assessments');
  console.log(`Endpoint: GET /api/v1/ai/quiz/list?difficulty=medium&page=1&limit=20\n`);

  try {
    const response = await makeRequest(
      'GET',
      '/api/v1/ai/quiz/list?difficulty=medium&page=1&limit=20'
    );

    log('RESPONSE', `Status: ${response.status}`);

    if (response.status === 200 && response.data.quizzes) {
      success('List assessments endpoint working');
      console.log(`Found ${response.data.quizzes.length} assessments`);

      if (response.data.pagination) {
        console.log(`Pagination: Page ${response.data.pagination.page} of ${response.data.pagination.total_pages}`);
      }

      // Store first quiz for subsequent tests
      if (response.data.quizzes.length > 0) {
        testState.quizzes = response.data.quizzes;
        testState.quizId = response.data.quizzes[0].id;
        log('INFO', `Using assessment ID for further tests: ${testState.quizId}`);
      }

      return true;
    } else if (response.status === 200 && Array.isArray(response.data)) {
      success('List assessments endpoint working (array format)');
      if (response.data.length > 0) {
        testState.quizzes = response.data;
        testState.quizId = response.data[0].id;
        log('INFO', `Using assessment ID for further tests: ${testState.quizId}`);
      }
      return true;
    } else if (response.status === 401) {
      error('Authentication failed - check your token');
      console.log('Response:', response.data);
      return false;
    } else {
      warning(`Unexpected response: ${JSON.stringify(response.data).substring(0, 200)}`);
      return false;
    }
  } catch (err) {
    error(`Request failed: ${err.message}`);
    return false;
  }
}

// Test 2: Get Quiz Details
async function testGetQuizDetails() {
  log('TEST 2', 'Get Assessment Details');

  if (!testState.quizId) {
    warning('No assessment ID available from previous test, skipping...');
    return null;
  }

  console.log(`Endpoint: GET /api/v1/ai/quiz/${testState.quizId}?includeAnswers=true\n`);

  try {
    const response = await makeRequest(
      'GET',
      `/api/v1/ai/quiz/${testState.quizId}?includeAnswers=true`
    );

    log('RESPONSE', `Status: ${response.status}`);

    if (response.status === 200 && response.data.quiz) {
      success('Get assessment details endpoint working');
      const quiz = response.data.quiz;
      console.log(`Assessment: ${quiz.title}`);
      console.log(`Questions: ${quiz.questions?.length || 0}`);

      // Store question info for answer submission
      if (quiz.questions && quiz.questions.length > 0) {
        const firstQuestion = quiz.questions[0];
        testState.questionId = firstQuestion.id;
        if (firstQuestion.options && firstQuestion.options.length > 0) {
          const correctOption = firstQuestion.options.find(o => o.is_correct) || firstQuestion.options[0];
          testState.optionId = correctOption.id;
        }
        log('INFO', `Using question ID: ${testState.questionId}, option ID: ${testState.optionId}`);
      }

      return true;
    } else if (response.status === 404) {
      warning('Assessment not found');
      return false;
    } else {
      warning(`Unexpected response: ${JSON.stringify(response.data).substring(0, 200)}`);
      return false;
    }
  } catch (err) {
    error(`Request failed: ${err.message}`);
    return false;
  }
}

// Test 3: Start Quiz Attempt
async function testStartQuizAttempt() {
  log('TEST 3', 'Start Assessment Attempt');

  if (!testState.quizId) {
    warning('No assessment ID available, skipping...');
    return null;
  }

  console.log(`Endpoint: POST /api/v1/ai/quiz/${testState.quizId}/start\n`);

  try {
    const response = await makeRequest(
      'POST',
      `/api/v1/ai/quiz/${testState.quizId}/start`
    );

    log('RESPONSE', `Status: ${response.status}`);

    if (response.status === 200 && response.data.attempt) {
      success('Start assessment attempt endpoint working');
      testState.attemptId = response.data.attempt.id;
      log('INFO', `Attempt started with ID: ${testState.attemptId}`);
      console.log(`Status: ${response.data.attempt.status}`);
      return true;
    } else if (response.status === 400 && response.data.message?.includes('already has an active attempt')) {
      warning('User already has an active attempt for this assessment');
      return 'existing';
    } else if (response.status === 401) {
      error('Authentication failed');
      return false;
    } else {
      warning(`Unexpected response: ${JSON.stringify(response.data).substring(0, 200)}`);
      return false;
    }
  } catch (err) {
    error(`Request failed: ${err.message}`);
    return false;
  }
}

// Test 4: Submit Answer
async function testSubmitAnswer() {
  log('TEST 4', 'Submit Answer');

  if (!testState.attemptId) {
    warning('No attempt ID available, skipping...');
    return null;
  }

  if (!testState.questionId || !testState.optionId) {
    warning('No question/option IDs available, skipping...');
    return null;
  }

  console.log(`Endpoint: POST /api/v1/ai/quiz/attempt/${testState.attemptId}/answer`);
  console.log(`Request Body: { questionId: "${testState.questionId}", optionId: "${testState.optionId}" }\n`);

  try {
    const response = await makeRequest(
      'POST',
      `/api/v1/ai/quiz/attempt/${testState.attemptId}/answer`,
      {
        questionId: testState.questionId,
        optionId: testState.optionId
      }
    );

    log('RESPONSE', `Status: ${response.status}`);

    if (response.status === 200 && response.data.answer) {
      success('Submit answer endpoint working');
      console.log(`Answer recorded: ${response.data.answer.is_correct ? 'CORRECT' : 'INCORRECT'}`);
      console.log(`Points earned: ${response.data.answer.points_earned}`);
      return true;
    } else if (response.status === 400) {
      warning(`Bad request: ${response.data.message || response.data.error}`);
      return false;
    } else if (response.status === 404) {
      warning('Attempt or question not found');
      return false;
    } else {
      warning(`Unexpected response: ${JSON.stringify(response.data).substring(0, 200)}`);
      return false;
    }
  } catch (err) {
    error(`Request failed: ${err.message}`);
    return false;
  }
}

// Test 5: Submit/Finalize Quiz
async function testSubmitQuiz() {
  log('TEST 5', 'Submit/Finalize Assessment');

  if (!testState.attemptId) {
    warning('No attempt ID available, skipping...');
    return null;
  }

  console.log(`Endpoint: POST /api/v1/ai/quiz/attempt/${testState.attemptId}/submit\n`);

  try {
    const response = await makeRequest(
      'POST',
      `/api/v1/ai/quiz/attempt/${testState.attemptId}/submit`
    );

    log('RESPONSE', `Status: ${response.status}`);

    if (response.status === 200 && response.data.result) {
      success('Submit assessment endpoint working');
      const result = response.data.result;
      console.log(`\n${colors.bright}Assessment Results:${colors.reset}`);
      console.log(`Score: ${result.score}/${result.max_score} (${result.percentage}%)`);
      console.log(`Points: ${result.points_earned}/${result.total_points}`);
      console.log(`Passed: ${result.is_passed ? colors.green + 'YES' : colors.red + 'NO'}${colors.reset}`);
      console.log(`Time spent: ${result.time_spent_seconds}s`);
      return true;
    } else if (response.status === 400) {
      warning(`Cannot submit: ${response.data.message || response.data.error}`);
      return false;
    } else if (response.status === 404) {
      warning('Attempt not found');
      return false;
    } else {
      warning(`Unexpected response: ${JSON.stringify(response.data).substring(0, 200)}`);
      return false;
    }
  } catch (err) {
    error(`Request failed: ${err.message}`);
    return false;
  }
}

// Test 6: View Results
async function testViewResults() {
  log('TEST 6', 'View Results');

  if (!testState.attemptId) {
    warning('No attempt ID available, skipping...');
    return null;
  }

  console.log(`Endpoint: GET /api/v1/ai/quiz/attempt/${testState.attemptId}/results?includeCorrectAnswers=true\n`);

  try {
    const response = await makeRequest(
      'GET',
      `/api/v1/ai/quiz/attempt/${testState.attemptId}/results?includeCorrectAnswers=true`
    );

    log('RESPONSE', `Status: ${response.status}`);

    if (response.status === 200 && response.data.results) {
      success('View results endpoint working');
      const results = response.data.results;
      console.log(`\n${colors.bright}Detailed Results:${colors.reset}`);
      console.log(`Status: ${results.status}`);
      console.log(`Score: ${results.score}%`);
      console.log(`Points: ${results.pointsEarned}/${results.totalPoints}`);
      console.log(`Time: ${results.timeSpent}s`);

      if (results.answers && results.answers.length > 0) {
        console.log(`\n${colors.bright}Answers (${results.answers.length}):${colors.reset}`);
        results.answers.slice(0, 3).forEach((answer, idx) => {
          console.log(`  ${idx + 1}. ${answer.questionText?.substring(0, 50)}...`);
          console.log(`     Selected: ${answer.selectedOptionText || answer.selectedOptionId}`);
          console.log(`     Correct: ${answer.isCorrect ? colors.green + '✓' : colors.red + '✗'}${colors.reset}`);
        });
      }

      return true;
    } else if (response.status === 404) {
      warning('Results not found');
      return false;
    } else {
      warning(`Unexpected response: ${JSON.stringify(response.data).substring(0, 200)}`);
      return false;
    }
  } catch (err) {
    error(`Request failed: ${err.message}`);
    return false;
  }
}

// Test 7: Quiz History
async function testQuizHistory() {
  log('TEST 7', 'Assessment History');
  console.log(`Endpoint: GET /api/v1/ai/quiz/history?page=1&limit=20\n`);

  try {
    const response = await makeRequest(
      'GET',
      '/api/v1/ai/quiz/history?page=1&limit=20'
    );

    log('RESPONSE', `Status: ${response.status}`);

    if (response.status === 200 && response.data.history) {
      success('Assessment history endpoint working');
      const history = response.data.history;

      if (history.attempts && history.attempts.length > 0) {
        console.log(`\n${colors.bright}Assessment History (${history.attempts.length} attempts):${colors.reset}`);
        history.attempts.slice(0, 5).forEach((attempt, idx) => {
          console.log(`  ${idx + 1}. ${attempt.quiz_title || 'Unknown Assessment'}`);
          console.log(`     Status: ${attempt.status}, Score: ${attempt.score}%`);
          if (attempt.completed_at) {
            console.log(`     Completed: ${new Date(attempt.completed_at).toLocaleDateString()}`);
          }
        });
      } else {
        console.log('No assessment attempts found in history');
      }

      if (history.pagination) {
        console.log(`\nPagination: Page ${history.pagination.page}, Total: ${history.pagination.total}`);
      }

      return true;
    } else if (response.status === 200 && Array.isArray(response.data)) {
      success('Assessment history endpoint working (array format)');
      console.log(`Found ${response.data.length} history entries`);
      return true;
    } else {
      warning(`Unexpected response: ${JSON.stringify(response.data).substring(0, 200)}`);
      return false;
    }
  } catch (err) {
    error(`Request failed: ${err.message}`);
    return false;
  }
}

// Bonus: Get Attempt Details (GET /ai/quiz/attempt/:attemptId)
async function testGetAttemptDetails() {
  log('BONUS', 'Get Attempt Details');

  if (!testState.attemptId) {
    warning('No attempt ID available, skipping...');
    return null;
  }

  console.log(`Endpoint: GET /api/v1/ai/quiz/attempt/${testState.attemptId}\n`);

  try {
    const response = await makeRequest(
      'GET',
      `/api/v1/ai/quiz/attempt/${testState.attemptId}`
    );

    log('RESPONSE', `Status: ${response.status}`);

    if (response.status === 200 && response.data.attempt) {
      success('Get attempt details endpoint working');
      const attempt = response.data.attempt;
      console.log(`Attempt ID: ${attempt.id}`);
      console.log(`Status: ${attempt.status}`);
      console.log(`Answers: ${attempt.answers?.length || 0}`);
      return true;
    } else {
      warning(`Unexpected response: ${JSON.stringify(response.data).substring(0, 200)}`);
      return false;
    }
  } catch (err) {
    error(`Request failed: ${err.message}`);
    return false;
  }
}

// Run all tests
async function runTests() {
  console.log(`${colors.bright}Starting Assessment API Tests...${colors.reset}\n`);

  const results = {
    'List Assessments': await testListQuizzes(),
    'Get Assessment Details': await testGetQuizDetails(),
    'Start Assessment Attempt': await testStartQuizAttempt(),
    'Submit Answer': await testSubmitAnswer(),
    'Submit Assessment': await testSubmitQuiz(),
    'View Results': await testViewResults(),
    'Assessment History': await testQuizHistory(),
    'Get Attempt Details': await testGetAttemptDetails(),
  };

  // Summary
  console.log(`\n${colors.bright}${colors.magenta}╔════════════════════════════════════════════════════════════╗
║                      Test Summary                          ║
╚════════════════════════════════════════════════════════════╝${colors.reset}\n`);

  let passed = 0;
  let failed = 0;
  let skipped = 0;

  for (const [testName, result] of Object.entries(results)) {
    if (result === true) {
      success(`${testName}`);
      passed++;
    } else if (result === false) {
      error(`${testName}`);
      failed++;
    } else {
      warning(`${testName} (skipped)`);
      skipped++;
    }
  }

  console.log(`\n${colors.bright}Results:${colors.reset}`);
  console.log(`  ${colors.green}Passed:${colors.reset} ${passed}`);
  console.log(`  ${colors.red}Failed:${colors.reset} ${failed}`);
  console.log(`  ${colors.yellow}Skipped:${colors.reset} ${skipped}`);
  console.log(`  ${colors.blue}Total:${colors.reset} ${Object.keys(results).length}`);

  if (failed === 0) {
    console.log(`\n${colors.green}${colors.bright}All tests completed!${colors.reset}\n`);
    process.exit(0);
  } else {
    console.log(`\n${colors.red}${colors.bright}Some tests failed.${colors.reset}\n`);
    process.exit(1);
  }
}

// Handle uncaught errors
process.on('unhandledRejection', (err) => {
  console.error('Unhandled rejection:', err);
  process.exit(1);
});

// Run tests
runTests().catch((err) => {
  console.error('Test suite error:', err);
  process.exit(1);
});
