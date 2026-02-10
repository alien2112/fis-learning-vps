/**
 * Generate Complete Postman Collection for FIS Learning API
 * Run with: node generate-postman-collection.js
 */

const fs = require('fs');
const path = require('path');

const collection = {
  info: {
    _postman_id: "fis-learning-complete-v1",
    name: "FIS Learning - Complete API",
    description: "Complete API collection for FIS Learning Platform including all endpoints",
    schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"
  },
  auth: {
    type: "bearer",
    bearer: [{
      key: "token",
      value: "{{auth_token}}",
      type: "string"
    }]
  },
  variable: [
    { key: "base_url", value: "http://localhost:3000/api/v1" },
    { key: "auth_token", value: "" },
    { key: "user_id", value: "" },
    { key: "material_id", value: "" },
    { key: "course_id", value: "" },
    { key: "quiz_id", value: "" },
    { key: "conversation_id", value: "" }
  ],
  item: []
};

// Helper to create request
const req = (name, method, url, body = null, description = "") => ({
  name,
  request: {
    method,
    header: [{ key: "Content-Type", value: "application/json" }],
    ...(body && { body: { mode: "raw", raw: JSON.stringify(body, null, 2) } }),
    url: { raw: `{{base_url}}${url}`, host: ["{{base_url}}"], path: url.substring(1).split('/') },
    description
  },
  response: []
});

// 1. AUTHENTICATION
collection.item.push({
  name: "1. Authentication",
  item: [
    req("Register", "POST", "/auth/register", {
      email: "student@example.com",
      password: "Password123!",
      name: "John Doe",
      role: "student",
      username: "johndoe",
      phone: "+1234567890"
    }, "Register a new user account"),

    {
      ...req("Login", "POST", "/auth/login", {
        email: "student@example.com",
        password: "Password123!"
      }, "Login and get access token"),
      event: [{
        listen: "test",
        script: {
          exec: [
            "if (pm.response.code === 200) {",
            "    const response = pm.response.json();",
            "    pm.collectionVariables.set('auth_token', response.session.access_token);",
            "    pm.collectionVariables.set('user_id', response.user.id);",
            "    console.log('✓ Logged in successfully');",
            "}"
          ]
        }
      }]
    },

    req("Get Current User", "GET", "/auth/me", null, "Get authenticated user details"),
    req("Logout", "POST", "/auth/logout", null, "Logout and invalidate session"),
    req("Refresh Token", "POST", "/auth/refresh", { refresh_token: "YOUR_REFRESH_TOKEN" }),
    req("Forgot Password", "POST", "/auth/forgot-password", { email: "student@example.com" }),
    req("Reset Password", "POST", "/auth/reset-password", {
      token: "RESET_TOKEN",
      password: "NewPassword123!"
    }),
    req("Update Password", "PUT", "/auth/password", {
      current_password: "Password123!",
      new_password: "NewPassword123!"
    })
  ]
});

// 2. MATERIALS
collection.item.push({
  name: "2. Materials",
  item: [
    {
      name: "Upload Material",
      request: {
        method: "POST",
        header: [],
        body: {
          mode: "formdata",
          formdata: [
            { key: "file", type: "file", src: [] },
            { key: "title", value: "My Study Material" },
            { key: "description", value: "Important notes for exam" }
          ]
        },
        url: "{{base_url}}/materials/upload"
      },
      event: [{
        listen: "test",
        script: {
          exec: [
            "if (pm.response.code === 201) {",
            "    const response = pm.response.json();",
            "    pm.collectionVariables.set('material_id', response.material.id);",
            "}"
          ]
        }
      }]
    },
    req("Get All Materials", "GET", "/materials?page=1&limit=20"),
    req("Get Material by ID", "GET", "/materials/{{material_id}}"),
    req("Get Storage Stats", "GET", "/materials/stats"),
    req("Search Materials", "GET", "/materials/search?q=physics"),
    req("Get Materials by Type", "GET", "/materials/type/application%2Fpdf"),
    req("Update Material", "PATCH", "/materials/{{material_id}}", {
      title: "Updated Title",
      description: "Updated description"
    }),
    req("Delete Material", "DELETE", "/materials/{{material_id}}")
  ]
});

// 3. PROFILE
collection.item.push({
  name: "3. Profile",
  item: [
    req("Get Profile", "GET", "/profile"),
    req("Update Profile", "PUT", "/profile", {
      name: "John Doe",
      username: "johndoe",
      phone: "+1234567890",
      language: "en"
    }),
    req("Update Student Profile", "PUT", "/profile/student", {
      school_name: "Example High School",
      grade: "Grade 12",
      track: "Science",
      study_hours_goal: 4
    }),
    req("Log Daily Status", "POST", "/profile/daily-status", {
      mood: "great",
      energy_level: 5,
      readiness: 4,
      notes: "Feeling prepared for exam"
    }),
    req("Get Statistics", "GET", "/profile/statistics")
  ]
});

// 4. COURSES
collection.item.push({
  name: "4. Courses",
  item: [
    {
      ...req("Create Course", "POST", "/courses", {
        title: "Physics 101",
        description: "Introduction to Physics",
        category: "high_school",
        color: "#6366f1",
        icon: "🔬"
      }),
      event: [{
        listen: "test",
        script: {
          exec: [
            "if (pm.response.code === 201) {",
            "    pm.collectionVariables.set('course_id', pm.response.json().course.id);",
            "}"
          ]
        }
      }]
    },
    req("Get All Courses", "GET", "/courses"),
    req("Get Course by ID", "GET", "/courses/{{course_id}}"),
    req("Get Course Stats", "GET", "/courses/stats"),
    req("Search Courses", "GET", "/courses/search?q=physics"),
    req("Update Course", "PATCH", "/courses/{{course_id}}", {
      title: "Advanced Physics",
      description: "Updated description"
    }),
    req("Delete Course", "DELETE", "/courses/{{course_id}}"),
    req("Archive Course", "POST", "/courses/{{course_id}}/archive"),
    req("Unarchive Course", "POST", "/courses/{{course_id}}/unarchive"),
    req("Attach Material to Course", "POST", "/courses/{{course_id}}/materials", {
      materialId: "{{material_id}}"
    }),
    req("Get Course Materials", "GET", "/courses/{{course_id}}/materials"),
    req("Detach Material from Course", "DELETE", "/courses/{{course_id}}/materials/{{material_id}}")
  ]
});

// 5. QUIZZES
collection.item.push({
  name: "5. Quizzes",
  item: [
    {
      ...req("Create Quiz", "POST", "/quizzes", {
        title: "Physics Quiz 1",
        description: "Test your physics knowledge",
        subject: "Physics",
        difficulty: "medium",
        durationMinutes: 30,
        passingScore: 70,
        maxAttempts: 3,
        status: "published"
      }),
      event: [{
        listen: "test",
        script: {
          exec: [
            "if (pm.response.code === 201) {",
            "    pm.collectionVariables.set('quiz_id', pm.response.json().quiz.id);",
            "}"
          ]
        }
      }]
    },
    req("Get All Quizzes", "GET", "/quizzes"),
    req("Get Quiz by ID", "GET", "/quizzes/{{quiz_id}}"),
    req("Generate Quiz with AI", "POST", "/quizzes/generate", {
      topic: "Newton's Laws of Motion",
      difficulty: "medium",
      questionCount: 10,
      subject: "Physics"
    }),
    req("Get User Attempts", "GET", "/quizzes/attempts"),
    req("Update Quiz", "PATCH", "/quizzes/{{quiz_id}}", {
      title: "Updated Quiz Title"
    }),
    req("Delete Quiz", "DELETE", "/quizzes/{{quiz_id}}"),
    req("Add Question to Quiz", "POST", "/quizzes/{{quiz_id}}/questions", {
      questionType: "mcq",
      questionText: "What is the SI unit of force?",
      points: 10,
      orderNumber: 1,
      options: [
        { optionText: "Newton", isCorrect: true },
        { optionText: "Joule", isCorrect: false },
        { optionText: "Watt", isCorrect: false },
        { optionText: "Pascal", isCorrect: false }
      ]
    }),
    req("Start Quiz", "POST", "/quizzes/{{quiz_id}}/start")
  ]
});

// 6. STUDY PLANS
collection.item.push({
  name: "6. Study Plans",
  item: [
    req("Create Study Plan", "POST", "/study-plans", {
      title: "Exam Preparation",
      description: "2-week study plan",
      startDate: "2025-01-01",
      endDate: "2025-01-14"
    }),
    req("Get All Study Plans", "GET", "/study-plans"),
    req("Get Active Study Plan", "GET", "/study-plans/active"),
    req("Get Study Plan Stats", "GET", "/study-plans/stats"),
    req("Update Study Plan", "PATCH", "/study-plans/PLAN_ID", {
      title: "Updated Plan"
    }),
    req("Delete Study Plan", "DELETE", "/study-plans/PLAN_ID")
  ]
});

// 7. GAMIFICATION
collection.item.push({
  name: "7. Gamification",
  item: [
    req("Get Gamification Summary", "GET", "/gamification/summary"),
    req("Get Points Balance", "GET", "/gamification/balance"),
    req("Get Points History", "GET", "/gamification/points/history"),
    req("Get Streak Info", "GET", "/gamification/streak"),
    req("Update Streak", "POST", "/gamification/streak/update"),
    req("Get All Achievements", "GET", "/gamification/achievements"),
    req("Get User Achievements", "GET", "/gamification/achievements/user"),
    req("Check New Achievements", "POST", "/gamification/achievements/check"),
    req("Get Leaderboard", "GET", "/gamification/leaderboard"),
    req("Get User Rank", "GET", "/gamification/rank"),
    req("Award Daily Bonus", "POST", "/gamification/daily-bonus")
  ]
});

// 8. PARENT-STUDENT LINKING
collection.item.push({
  name: "8. Parent-Student Linking",
  item: [
    req("Request Link (Parent)", "POST", "/parents/request-link", {
      student_email: "student@example.com",
      message: "Hi, I'm your parent. Please approve this link."
    }),
    req("Get Pending Requests (Student)", "GET", "/parents/link-requests"),
    req("Confirm Link In-App (Student)", "POST", "/parents/confirm-inapp", {
      request_id: "REQUEST_UUID"
    }),
    req("Reject Link Request (Student)", "POST", "/parents/reject-request", {
      request_id: "REQUEST_UUID",
      reason: "I don't recognize this email"
    }),
    req("Generate QR Code (Student)", "POST", "/parents/qr/generate"),
    req("Confirm via QR (Parent)", "POST", "/parents/confirm-qr", {
      qr_data: "QR_PAYLOAD_STRING"
    }),
    req("Get Linked Children (Parent)", "GET", "/parents/children"),
    req("Unlink Child (Parent)", "POST", "/parents/unlink", {
      student_id: "STUDENT_UUID"
    })
  ]
});

// 9. AI FEATURES
collection.item.push({
  name: "9. AI Features",
  item: [
    {
      name: "9.1 AI Summaries & Chat",
      item: [
        req("Summarize Material", "POST", "/ai/summarize", {
          material_id: "{{material_id}}",
          length: "medium",
          style: "bullet",
          subject: "Physics"
        }),
        {
          ...req("Chat with AI", "POST", "/ai/chat/message", {
            message: "Explain Newton's first law of motion",
            material_id: "{{material_id}}",
            subject: "Physics"
          }),
          event: [{
            listen: "test",
            script: {
              exec: [
                "if (pm.response.code === 200) {",
                "    const response = pm.response.json();",
                "    if (response.conversation_id) {",
                "        pm.collectionVariables.set('conversation_id', response.conversation_id);",
                "    }",
                "}"
              ]
            }
          }]
        },
        req("Get Conversation History", "GET", "/ai/chat/{{conversation_id}}"),
        req("List All Conversations", "GET", "/ai/conversations"),
        req("Delete Conversation", "DELETE", "/ai/chat/{{conversation_id}}")
      ]
    },
    {
      name: "9.2 AI Cache Management",
      item: [
        req("Get Cached Summary", "GET", "/ai/summary/cached/{{material_id}}?length=medium"),
        req("Get All Cached Summaries", "GET", "/ai/summary/all/{{material_id}}"),
        req("Invalidate Summary Cache", "DELETE", "/ai/summary/cache/{{material_id}}")
      ]
    },
    {
      name: "9.3 Rate Limiting & Cost Tracking",
      item: [
        req("Get Rate Limit Status", "GET", "/ai/rate-limit/status"),
        req("Get Cost Status", "GET", "/ai/cost/status"),
        req("Get Usage Summary", "GET", "/ai/usage/summary")
      ]
    },
    {
      name: "9.4 Legacy AI Endpoints",
      item: [
        req("Generate Quiz (AI)", "POST", "/ai/quiz/generate", {
          topic: "Thermodynamics",
          difficulty: "medium",
          questionCount: 10
        }),
        req("Generate Questions (AI)", "POST", "/ai/questions/generate", {
          topic: "Electricity",
          questionCount: 5,
          difficulty: "hard",
          questionType: "mcq"
        }),
        req("Generate Study Plan (AI)", "POST", "/ai/study-plan/generate", {
          goals: "Prepare for physics final exam",
          duration: 2,
          subjects: ["Physics", "Mathematics"],
          level: "advanced"
        }),
        req("Summarize Content (AI)", "POST", "/ai/content/summarize", {
          content: "Long text content here...",
          maxLength: 300
        }),
        req("Chat Completion (AI)", "POST", "/ai/chat", {
          messages: [
            { role: "user", content: "Explain quantum mechanics" }
          ],
          temperature: 0.7,
          maxTokens: 500
        }),
        req("Get AI Request History", "GET", "/ai/requests/history?page=1&limit=20"),
        req("Get AI Usage Stats", "GET", "/ai/usage"),
        req("Check AI Quota", "GET", "/ai/quota?estimatedTokens=1000")
      ]
    }
  ]
});

// 10. HEALTH & UTILITY
collection.item.push({
  name: "10. Health & Utility",
  item: [
    req("Health Check", "GET", "/health")
  ]
});

// Write collection to file
const outputPath = path.join(__dirname, 'postman', 'FIS_Learning_Complete.postman_collection.json');
fs.writeFileSync(outputPath, JSON.stringify(collection, null, 2));

// Create environment file
const environment = {
  name: "FIS Learning - Local",
  values: [
    { key: "base_url", value: "http://localhost:3000/api/v1", enabled: true },
    { key: "auth_token", value: "", enabled: true },
    { key: "user_id", value: "", enabled: true },
    { key: "material_id", value: "", enabled: true },
    { key: "course_id", value: "", enabled: true },
    { key: "quiz_id", value: "", enabled: true },
    { key: "conversation_id", value: "", enabled: true }
  ]
};

const envPath = path.join(__dirname, 'postman', 'FIS_Learning_Local.postman_environment.json');
fs.writeFileSync(envPath, JSON.stringify(environment, null, 2));

console.log('✅ Postman collection created:', outputPath);
console.log('✅ Postman environment created:', envPath);
console.log('\n📦 Import both files into Postman to get started!');
console.log('\n🔑 Steps:');
console.log('1. Import the collection and environment');
console.log('2. Select "FIS Learning - Local" environment');
console.log('3. Run the "Login" request to set auth_token automatically');
console.log('4. All other requests will use the auth token automatically');
