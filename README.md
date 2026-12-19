# ARROW AI

**Your intelligent AI assistant, built for everyday productivity.**

ARROW AI is a full-stack AI chatbot built with Next.js, FastAPI, Google Gemini, and Firebase Authentication. It provides an interactive chat experience with persistent conversation history, PDF question answering, and image understanding.

## Features

- **AI Chat:** Get responses powered by Google Gemini.
- **Google Authentication:** Secure sign-in and sign-out using Firebase.
- **Chat History:** Save, reopen, rename, pin, and delete conversations.
- **PDF Support:** Upload multiple PDFs and ask questions about their contents.
- **Image Understanding:** Upload images and ask questions about them.
- **3D Interface:** Interactive rotating Earth visual with a dark, orange-themed UI.
- **Responsive Design:** Works across desktop and mobile devices.
- **User Data Protection:** Conversations are associated with authenticated users.

## Tech Stack

| Area | Technology |
|---|---|
| Frontend | Next.js, React, TypeScript |
| Styling | Tailwind CSS |
| 3D Graphics | Three.js, React Three Fiber |
| Backend | Python, FastAPI |
| AI Model | Google Gemini |
| Authentication | Firebase Authentication |
| Database | SQLite, SQLAlchemy |
| PDF Processing | pypdf |

## Project Structure

```text
apna gpt/
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   └── models.py
│   ├── requirements.txt
│   └── .env
├── frontend/
│   ├── app/
│   ├── public/
│   └── package.json
├── .gitignore
└── README.md
```

## Run Locally

### 1. Clone the repository

```bash
git clone https://github.com/aryandhamanii/arrow-ai.git
cd arrow-ai
```

### 2. Start the backend

Create and activate a Python virtual environment, then install dependencies:

```bash
cd backend
python -m venv .venv
```

Windows PowerShell:

```powershell
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Configure your backend environment variables and Firebase Admin credentials.

Start the backend from the project root:

```powershell
cd ..
python -m uvicorn app.main:app --reload --app-dir backend
```

Backend: `http://127.0.0.1:8000`

API documentation: `http://127.0.0.1:8000/docs`

### 3. Start the frontend

Open another terminal:

```bash
cd frontend
npm install
npm run dev
```

Frontend: `http://localhost:3000`

Configure the Firebase frontend settings and backend API URL using your local environment variables.

## Security

- API keys and credentials must be stored in environment variables.
- Firebase service account credentials must never be committed to GitHub.
- Local database files and environment files are excluded through `.gitignore`.

## Future Improvements

- Retrieval-Augmented Generation (RAG)
- AI agent capabilities
- More advanced productivity tools

## Author

**Aryan Dhamani**

GitHub: [@aryandhamanii](https://github.com/aryandhamanii)

---

*ARROW AI — Think. Ask. Explore.*