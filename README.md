# AnyWrite Web UI

Web-based AI writing assistant accessible from any browser.

## Features

- 15+ AI-powered writing tools
- Beautiful, responsive interface
- Real-time text processing
- Light/Dark theme support

## Prerequisites

- Node.js 18+
- npm
- Groq API key

## Installation

1. Install dependencies:
```bash
npm install
```

2. Configure environment:
```bash
cp .env.example .env
```

3. Add your Groq API key to `.env`:
```
GROQ_API_KEY=your_api_key_here
```

## Running

Start the server:
```bash
npm start
```

Open http://localhost:3000 in your browser.

## Configuration

| Variable | Description | Default |
|----------|-------------|---------|
| `GROQ_API_KEY` | Your Groq API key | Required |
| `GROQ_MODEL` | AI model to use | `llama-3.3-70b-versatile` |
| `PORT` | Server port | `3000` |

## Tech Stack

- Node.js
- Express.js
- Groq SDK
- Vanilla JavaScript

## License

MIT License
