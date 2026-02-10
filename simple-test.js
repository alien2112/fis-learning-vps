const express = require('express');
const cors = require('cors');

const app = express();

// Most permissive CORS
app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', '*');
    res.header('Access-Control-Allow-Headers', '*');
    console.log(`${req.method} ${req.path} - Origin: ${req.headers.origin}`);
    if (req.method === 'OPTIONS') {
        res.sendStatus(200);
        return;
    }
    next();
});

app.use(express.json());

app.post('/api/v1/auth/login', (req, res) => {
    console.log('Login request:', req.body);
    res.json({
        success: true,
        token: 'test_token',
        user: { id: '1', email: 'admin@gmail.com', name: 'Admin', role: 'admin' }
    });
});

app.get('/test', (req, res) => {
    res.json({ message: 'Server is working!', time: new Date() });
});

const PORT = 3001;
app.listen(PORT, () => {
    console.log(`Simple test server running on http://localhost:${PORT}`);
    console.log('Try: http://localhost:3001/test');
});
