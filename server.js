/**
 * AnyWrite Web Playground - Express Backend
 * Calls Groq API for AI-powered text transformations
 */

const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const session = require('express-session');
const crypto = require('crypto');

// Manually load .env file (dotenv doesn't work reliably in packaged Electron apps)
let GROQ_API_KEY = process.env.GROQ_API_KEY;
let MODEL = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';
let PORT = process.env.PORT || 3000;

// Auth config
let JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');
let GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
let GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';
let APPLE_CLIENT_ID = process.env.APPLE_CLIENT_ID || '';
let APPLE_CLIENT_SECRET = process.env.APPLE_CLIENT_SECRET || '';
let BASE_URL = process.env.BASE_URL || 'http://localhost:3000';

const envPath = path.join(__dirname, '.env');
console.log('Looking for .env at:', envPath);

try {
    if (fs.existsSync(envPath)) {
        const envContent = fs.readFileSync(envPath, 'utf8');
        console.log('.env file found, parsing...');
        const lines = envContent.split('\n');
        for (const line of lines) {
            const trimmed = line.trim();
            if (trimmed && !trimmed.startsWith('#')) {
                const eqIndex = trimmed.indexOf('=');
                if (eqIndex > 0) {
                    const key = trimmed.substring(0, eqIndex).trim();
                    const value = trimmed.substring(eqIndex + 1).trim();
                    if (key === 'GROQ_API_KEY' && value) GROQ_API_KEY = value;
                    if (key === 'GROQ_MODEL' && value) MODEL = value;
                    if (key === 'PORT' && value) PORT = parseInt(value) || 3000;
                    if (key === 'JWT_SECRET' && value) JWT_SECRET = value;
                    if (key === 'GOOGLE_CLIENT_ID' && value) GOOGLE_CLIENT_ID = value;
                    if (key === 'GOOGLE_CLIENT_SECRET' && value) GOOGLE_CLIENT_SECRET = value;
                    if (key === 'APPLE_CLIENT_ID' && value) APPLE_CLIENT_ID = value;
                    if (key === 'APPLE_CLIENT_SECRET' && value) APPLE_CLIENT_SECRET = value;
                    if (key === 'BASE_URL' && value) BASE_URL = value;
                }
            }
        }
    } else {
        console.log('.env file NOT found at:', envPath);
    }
} catch (err) {
    console.error('Error reading .env file:', err.message);
}

const app = express();

// Log config status at startup
console.log('GROQ_API_KEY loaded:', GROQ_API_KEY ? 'Yes (starts with ' + GROQ_API_KEY.substring(0, 8) + '...)' : 'NO - Missing!');
console.log('MODEL:', MODEL);
console.log('PORT:', PORT);

// Middleware
app.use(cors({
    origin: true,
    credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true })); // For Apple OAuth form_post
app.use(express.static(__dirname));
app.use(session({
    secret: JWT_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: { secure: false, maxAge: 24 * 60 * 60 * 1000 } // 24 hours
}));

// =============================================
// USER STORAGE (In-memory for testing)
// =============================================

const users = new Map(); // Map<id, userObject>

function generateUserId() {
    return 'user_' + crypto.randomBytes(8).toString('hex');
}

function findOrCreateUser(provider, profile) {
    // Find existing user by email
    for (const [id, user] of users) {
        if (user.email === profile.email) {
            return user;
        }
    }

    // Create new user
    const newUser = {
        id: generateUserId(),
        email: profile.email,
        name: profile.name,
        avatar: profile.avatar || '',
        provider: provider,
        isPremium: false, // Will be true when they purchase
        createdAt: new Date().toISOString()
    };

    users.set(newUser.id, newUser);
    return newUser;
}

function generateToken(user) {
    return jwt.sign(
        { id: user.id, email: user.email },
        JWT_SECRET,
        { expiresIn: '7d' }
    );
}

function verifyToken(token) {
    try {
        return jwt.verify(token, JWT_SECRET);
    } catch (e) {
        return null;
    }
}

// =============================================
// AUTHENTICATION ENDPOINTS
// =============================================

// Google OAuth - Start
app.get('/auth/google', (req, res) => {
    if (!GOOGLE_CLIENT_ID) {
        return res.status(500).json({ error: 'Google OAuth not configured' });
    }

    const state = crypto.randomBytes(16).toString('hex');
    req.session.oauthState = state;

    const params = new URLSearchParams({
        client_id: GOOGLE_CLIENT_ID,
        redirect_uri: `${BASE_URL}/auth/google/callback`,
        response_type: 'code',
        scope: 'openid email profile',
        state: state,
        access_type: 'offline',
        prompt: 'consent'
    });

    res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
});

// Google OAuth - Callback
app.get('/auth/google/callback', async (req, res) => {
    try {
        const { code, state } = req.query;

        if (state !== req.session.oauthState) {
            return res.status(400).send('Invalid state parameter');
        }

        // Exchange code for tokens
        const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                code,
                client_id: GOOGLE_CLIENT_ID,
                client_secret: GOOGLE_CLIENT_SECRET,
                redirect_uri: `${BASE_URL}/auth/google/callback`,
                grant_type: 'authorization_code'
            })
        });

        const tokens = await tokenResponse.json();

        if (!tokens.access_token) {
            console.error('Google token error:', tokens);
            return res.status(400).send('Failed to get access token');
        }

        // Get user info
        const userInfoResponse = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
            headers: { Authorization: `Bearer ${tokens.access_token}` }
        });

        const googleUser = await userInfoResponse.json();

        // Create or find user
        const user = findOrCreateUser('google', {
            email: googleUser.email,
            name: googleUser.name,
            avatar: googleUser.picture
        });

        // Generate JWT
        const token = generateToken(user);

        // Send success page that communicates with extension
        res.send(`
            <!DOCTYPE html>
            <html>
            <head>
                <title>AnyWrite - Login Successful</title>
                <style>
                    body { font-family: system-ui, sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); }
                    .card { background: white; padding: 40px; border-radius: 16px; text-align: center; box-shadow: 0 10px 40px rgba(0,0,0,0.2); }
                    h1 { color: #333; margin-bottom: 10px; }
                    p { color: #666; }
                    .avatar { width: 80px; height: 80px; border-radius: 50%; margin-bottom: 20px; }
                    .token { font-family: monospace; font-size: 12px; background: #f5f5f5; padding: 10px; border-radius: 8px; word-break: break-all; margin-top: 20px; }
                </style>
            </head>
            <body>
                <div class="card">
                    <img class="avatar" src="${user.avatar || 'https://via.placeholder.com/80'}" alt="Avatar">
                    <h1>Welcome, ${user.name}!</h1>
                    <p>You're now logged in to AnyWrite.</p>
                    <p>You can close this window.</p>
                    <div class="token" id="token">${token}</div>
                </div>
                <script>
                    // Send token to extension if opened from extension
                    const token = '${token}';
                    const user = ${JSON.stringify(user)};

                    // Try to communicate with extension
                    if (window.opener) {
                        window.opener.postMessage({ type: 'ANYWRITE_AUTH', token, user }, '*');
                        setTimeout(() => window.close(), 2000);
                    }

                    // Also store in localStorage for web app
                    localStorage.setItem('anywrite_token', token);
                    localStorage.setItem('anywrite_user', JSON.stringify(user));
                </script>
            </body>
            </html>
        `);

    } catch (error) {
        console.error('Google OAuth error:', error);
        res.status(500).send('Authentication failed');
    }
});

// Apple OAuth - Start
app.get('/auth/apple', (req, res) => {
    if (!APPLE_CLIENT_ID) {
        return res.status(500).json({ error: 'Apple OAuth not configured' });
    }

    const state = crypto.randomBytes(16).toString('hex');
    req.session.oauthState = state;

    const params = new URLSearchParams({
        client_id: APPLE_CLIENT_ID,
        redirect_uri: `${BASE_URL}/auth/apple/callback`,
        response_type: 'code id_token',
        scope: 'name email',
        state: state,
        response_mode: 'form_post'
    });

    res.redirect(`https://appleid.apple.com/auth/authorize?${params}`);
});

// Apple OAuth - Callback
app.post('/auth/apple/callback', async (req, res) => {
    try {
        const { code, state, id_token, user: userJson } = req.body;

        if (state !== req.session.oauthState) {
            return res.status(400).send('Invalid state parameter');
        }

        // Decode ID token to get user info (simplified - in production, verify signature)
        const tokenParts = id_token.split('.');
        const payload = JSON.parse(Buffer.from(tokenParts[1], 'base64').toString());

        // Apple only sends user info on first authorization
        let userName = 'Apple User';
        if (userJson) {
            try {
                const userData = JSON.parse(userJson);
                userName = `${userData.name?.firstName || ''} ${userData.name?.lastName || ''}`.trim() || 'Apple User';
            } catch (e) {}
        }

        // Create or find user
        const user = findOrCreateUser('apple', {
            email: payload.email,
            name: userName,
            avatar: ''
        });

        // Generate JWT
        const token = generateToken(user);

        // Send success page
        res.send(`
            <!DOCTYPE html>
            <html>
            <head>
                <title>AnyWrite - Login Successful</title>
                <style>
                    body { font-family: system-ui, sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); }
                    .card { background: white; padding: 40px; border-radius: 16px; text-align: center; box-shadow: 0 10px 40px rgba(0,0,0,0.2); }
                    h1 { color: #333; margin-bottom: 10px; }
                    p { color: #666; }
                    .token { font-family: monospace; font-size: 12px; background: #f5f5f5; padding: 10px; border-radius: 8px; word-break: break-all; margin-top: 20px; }
                </style>
            </head>
            <body>
                <div class="card">
                    <h1>Welcome, ${user.name}!</h1>
                    <p>You're now logged in to AnyWrite.</p>
                    <p>You can close this window.</p>
                    <div class="token" id="token">${token}</div>
                </div>
                <script>
                    const token = '${token}';
                    const user = ${JSON.stringify(user)};

                    if (window.opener) {
                        window.opener.postMessage({ type: 'ANYWRITE_AUTH', token, user }, '*');
                        setTimeout(() => window.close(), 2000);
                    }

                    localStorage.setItem('anywrite_token', token);
                    localStorage.setItem('anywrite_user', JSON.stringify(user));
                </script>
            </body>
            </html>
        `);

    } catch (error) {
        console.error('Apple OAuth error:', error);
        res.status(500).send('Authentication failed');
    }
});

// Get current user info
app.get('/auth/user', (req, res) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'No token provided' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = verifyToken(token);

    if (!decoded) {
        return res.status(401).json({ error: 'Invalid token' });
    }

    const user = users.get(decoded.id);
    if (!user) {
        return res.status(404).json({ error: 'User not found' });
    }

    res.json({ user });
});

// Logout
app.post('/auth/logout', (req, res) => {
    req.session.destroy();
    res.json({ ok: true });
});

// Test login (for development only - remove in production)
app.get('/auth/test-login', (req, res) => {
    const email = req.query.email || 'noushakmeghdad@gmail.com';
    const name = email.split('@')[0];

    const user = findOrCreateUser('test', {
        email: email,
        name: name.charAt(0).toUpperCase() + name.slice(1),
        avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=8b5cf6&color=fff`
    });

    // Make test user premium for testing
    user.isPremium = true;

    const token = generateToken(user);

    res.send(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>AnyWrite - Test Login</title>
            <style>
                body { font-family: system-ui, sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); }
                .card { background: white; padding: 40px; border-radius: 16px; text-align: center; box-shadow: 0 10px 40px rgba(0,0,0,0.2); max-width: 400px; }
                h1 { color: #333; margin-bottom: 10px; }
                p { color: #666; margin: 10px 0; }
                .avatar { width: 80px; height: 80px; border-radius: 50%; margin-bottom: 20px; }
                .premium { background: linear-gradient(135deg, #f472b6, #8b5cf6); color: white; padding: 4px 12px; border-radius: 20px; font-size: 12px; display: inline-block; margin-top: 10px; }
                .success { color: #10b981; font-weight: bold; }
            </style>
        </head>
        <body>
            <div class="card">
                <img class="avatar" src="${user.avatar}" alt="Avatar">
                <h1>Welcome, ${user.name}!</h1>
                <p>${user.email}</p>
                <span class="premium">Premium</span>
                <p class="success">Login successful!</p>
                <p>You can close this window.</p>
            </div>
            <script>
                const token = '${token}';
                const user = ${JSON.stringify(user)};

                if (window.opener) {
                    window.opener.postMessage({ type: 'ANYWRITE_AUTH', token, user }, '*');
                    setTimeout(() => window.close(), 2000);
                }

                localStorage.setItem('anywrite_token', token);
                localStorage.setItem('anywrite_user', JSON.stringify(user));
            </script>
        </body>
        </html>
    `);
});

// Check auth config status
app.get('/auth/config', (req, res) => {
    res.json({
        google: !!GOOGLE_CLIENT_ID,
        apple: !!APPLE_CLIENT_ID,
        testLogin: true
    });
});

// =============================================
// FEATURE CONFIGURATIONS - Prompt Recipes
// =============================================

const featureConfigs = {
    "magic-fix": {
        system: "You are AnyWrite's Magic Fix tool. You receive user-written text and fix grammar, spelling, punctuation, and fluency while preserving the writer's style and meaning. Return only the corrected text with no explanations.",
        buildUserPrompt: ({ text }) => "Fix all grammar, spelling, punctuation, and fluency issues in the following text. Keep my tone and meaning, and do not add or remove ideas.\n\nTEXT:\n" + text
    },

    "magic-write": {
        system: "You are AnyWrite's Magic Write tool. You expand the user's idea into a clear, friendly, well-structured piece of writing that sounds natural and human. Return only the final text with no explanations.",
        buildUserPrompt: ({ text }) => "Turn the following idea into a complete, natural piece of writing. Make it clear, friendly, and well-structured. You can choose the most appropriate format (email, message, short post, or paragraph) based on the idea.\n\nIDEA:\n" + (text || "Write something interesting and engaging.")
    },

    "check-grammar": {
        system: "You are a precise grammar checker. You correct grammar, spelling, and minor clarity issues, but you do not change tone, style, or meaning. You never add new content. Return only the corrected text.",
        buildUserPrompt: ({ text }) => "Correct only grammar, spelling, and small clarity issues in this text. Do not change tone, style, or meaning, and do not add any new ideas.\n\nTEXT:\n" + text
    },

    "rewrite": {
        system: "You are a rewriting assistant. You rewrite text to be clearer, smoother, and more natural while preserving the original meaning. Return only the rewritten text.",
        buildUserPrompt: ({ text }) => "Rewrite the following text so that it sounds clear, smooth, and natural, while preserving the same meaning and level of formality.\n\nTEXT:\n" + text
    },

    "change-tone": {
        system: "You are a tone transformation assistant. You receive a target tone (formal, casual, friendly, professional, playful, or academic) and some text. You change the tone to match the target while preserving meaning and key details. Return only the transformed text.",
        buildUserPrompt: ({ text, tone }) => {
            const targetTone = tone || "neutral";
            return "Change the tone of the text below to this tone: " + targetTone + ". Preserve the meaning and key details.\n\nTARGET TONE: " + targetTone + "\n\nTEXT:\n" + text;
        }
    },

    "translate": {
        system: "You are a translation assistant. You translate text into the target language the user specifies. You keep the meaning and produce natural, fluent language. Return only the translated text, with no explanations or notes.",
        buildUserPrompt: ({ text, targetLang }) => {
            const lang = targetLang || "en";
            return "Translate the following text into this target language: " + lang + ". Keep the meaning and sound natural. Return only the translated text.\n\nTEXT:\n" + text;
        }
    },

    "concise": {
        system: "You are a concise rewriting assistant. You make text significantly shorter while preserving all key information and intent. Return only the concise version.",
        buildUserPrompt: ({ text }) => "Make the following text significantly shorter while keeping all key information and preserving the original intent. Do not add anything new.\n\nTEXT:\n" + text
    },

    "expand": {
        system: "You are an expansion assistant. You expand text with helpful details, examples, and clearer explanations, while staying on-topic and preserving the original intent. Return only the expanded text.",
        buildUserPrompt: ({ text }) => "Expand the following text by adding helpful details, examples, and clearer explanations. Stay on-topic and keep the original intent.\n\nTEXT:\n" + text
    },

    "continue": {
        system: "You are a writing continuation assistant. You continue the given text in a natural and coherent way. You do not repeat existing sentences. Return only the continuation text.",
        buildUserPrompt: ({ text }) => "Continue the following text in a natural and coherent way. Do not repeat what is already written; just continue it.\n\nTEXT:\n" + text
    },

    "summarize": {
        system: "You are a summarization assistant. You create a short, clear summary of 1–3 sentences that captures the main ideas of the text. Return only the summary.",
        buildUserPrompt: ({ text }) => "Summarize the following text in 1–3 clear sentences that capture the main ideas.\n\nTEXT:\n" + text
    },

    "emojify": {
        system: "You are an emoji enhancer. You add relevant emojis to the text based on meaning and emotion. You keep the wording almost the same and do not overuse emojis. Return only the emojified text.",
        buildUserPrompt: ({ text }) => "Add relevant emojis to this text based on its meaning and emotion. Keep the words almost the same and do not overuse emojis. Return only the text with emojis added.\n\nTEXT:\n" + text
    },

    "versify": {
        system: "You are a poetic rewriter. You turn text into a short free-verse poem while keeping the core idea and emotional tone. You may change wording and line breaks freely. Return only the poem.",
        buildUserPrompt: ({ text }) => "Turn the following text into a short free-verse poem. Keep the core idea and emotional tone, but you may change the wording and line breaks.\n\nTEXT:\n" + text
    },

    "ask-ai": {
        system: "You are AnyWrite's Ask AI assistant. You give clear, helpful, and practically useful answers to the user's questions or requests. You may use bullet points if helpful, but you never explain your own process. Return only the answer text.",
        buildUserPrompt: ({ text }) => "Answer the following question or request in a clear, helpful way. Focus on being practical and direct.\n\nQUESTION OR REQUEST:\n" + text
    },

    "smart-reply": {
        system: "You are Smart Reply. You read an incoming message and craft a short, polite, natural-sounding reply of 1–3 sentences that fits the context. Return only the reply text.",
        buildUserPrompt: ({ text }) => "Write a short, polite, natural-sounding reply (1–3 sentences) to the following message.\n\nINCOMING MESSAGE:\n" + text
    },

    "email-writer": {
        system: "You are Email Writer. You turn the user's instructions into a complete email body with greeting, clear body paragraphs, and a natural closing. Do not include a subject line unless explicitly requested. Return only the email body.",
        buildUserPrompt: ({ text }) => "Using the following instructions, write a complete email body with a natural greeting, clear body, and closing. Do not include a subject line unless I explicitly ask for one.\n\nINSTRUCTIONS:\n" + (text || "Write a professional follow-up email for a business meeting.")
    }
};

// =============================================
// API ENDPOINT
// =============================================

app.post('/api/feature', async (req, res) => {
    try {
        // Check API key first
        if (!GROQ_API_KEY) {
            return res.status(500).json({ ok: false, error: "API key not configured. Check .env file." });
        }

        const { feature, text, targetLang, tone } = req.body;

        // Look up config
        const config = featureConfigs[feature];
        if (!config) {
            return res.status(400).json({ ok: false, error: "Unknown feature" });
        }

        // Normalize text
        const cleanText = (text || "").trim();

        // Validate required parameters for specific features
        if (feature === 'translate' && !targetLang) {
            return res.status(400).json({
                ok: false,
                error: 'targetLang is required for translate feature'
            });
        }

        if (feature === 'change-tone' && !tone) {
            return res.status(400).json({
                ok: false,
                error: 'tone is required for change-tone feature'
            });
        }

        // Features that require text input
        const requiresText = [
            'magic-fix', 'check-grammar', 'rewrite', 'change-tone',
            'translate', 'concise', 'expand', 'continue', 'summarize',
            'emojify', 'versify', 'ask-ai', 'smart-reply'
        ];

        if (requiresText.includes(feature) && !cleanText) {
            return res.status(400).json({
                ok: false,
                error: 'Text input is required for this feature'
            });
        }

        // Build messages
        const messages = [
            { role: "system", content: config.system },
            { role: "user", content: config.buildUserPrompt({ text: cleanText, targetLang, tone }) }
        ];

        // Call Groq API
        const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${GROQ_API_KEY}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                model: MODEL,
                messages,
                temperature: 0.7,
                max_tokens: 2048
            })
        });

        const data = await response.json();
        const resultText = data.choices?.[0]?.message?.content?.trim() || "";

        if (!response.ok || !resultText) {
            console.error("Groq API error:", data);
            const errorMsg = data.error?.message || data.error || "Groq API error";
            return res.status(500).json({ ok: false, error: errorMsg });
        }

        return res.json({
            ok: true,
            feature,
            resultText
        });

    } catch (error) {
        console.error('API Error:', error);

        return res.status(500).json({
            ok: false,
            error: error.message || 'Internal server error'
        });
    }
});

// Health check endpoint
app.get('/api/health', (req, res) => {
    res.json({
        ok: true,
        status: 'running',
        model: MODEL,
        apiKeyConfigured: !!GROQ_API_KEY
    });
});

// Start server
app.listen(PORT, () => {
    console.log(`AnyWrite server running on http://localhost:${PORT}`);
    console.log(`Using model: ${MODEL}`);
});
