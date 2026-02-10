const express = require('express');
const cors = require('cors');

const app = express();

// Simple CORS configuration
app.use(cors({
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json());

// Test endpoint
app.post('/api/v1/auth/login', (req, res) => {
    console.log('Login request received:', req.body);
    const { email, password } = req.body;
    
    // Accept multiple test credentials
    const validCredentials = [
        { email: 'admin@example.com', password: 'AdminPassword123' },
        { email: 'admin@gmail.com', password: '12345678' }
    ];
    
    const isValid = validCredentials.some(cred => 
        cred.email === email && cred.password === password
    );
    
    if (isValid) {
        res.json({
            success: true,
            token: 'test_token_' + Date.now(),
            user: {
                id: 'admin_1',
                email: email,
                name: 'أحمد المدير',
                role: 'admin'
            }
        });
    } else {
        res.status(401).json({
            success: false,
            message: 'بيانات الاعتماد غير صحيحة'
        });
    }
});

// Health check
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', message: 'CORS test server running' });
});

const PORT = 3000;
app.listen(PORT, () => {
    console.log(`CORS test server running on http://localhost:${PORT}`);
    console.log('Try accessing http://localhost:3000/api/health to test');
});
