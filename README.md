# Smart Study Planner

## Problem Statement

Students often struggle with managing study schedules efficiently. Poor time allocation, lack of prioritization, inconsistent planning, and unresolved doubts reduce productivity and increase academic stress.

There is a need for an intelligent system that not only generates optimized study schedules but also helps students understand academic concepts through AI-powered assistance.

---

## About the Project

Smart Study Planner is an AI-powered web application that generates personalized study schedules and provides intelligent academic assistance through a Retrieval-Augmented Generation (RAG) pipeline.

Students can create schedules manually or use AI to generate personalized study plans. The platform also allows users to upload study materials, retrieve relevant information, clarify doubts, generate summaries, and revise concepts using AI.

The goal is to combine study planning, progress tracking, and intelligent document-based learning into a single platform.

---

## How It Solves the Problem

1. **AI-Based Schedule Generation**  
   Generates personalized study schedules based on user inputs and available study time.

2. **Smart Time Allocation**  
   Helps organize subjects and study sessions into a structured timetable.

3. **AI-Powered Doubt Clarification**  
   Uses uploaded study materials to provide context-aware answers to academic questions.

4. **Automated Revision Assistance**  
   Generates summaries, important points, and quizzes from uploaded notes.

5. **Improved Productivity**  
   Tracks study progress and encourages consistent learning habits.

---

## Tech Stack

### Badges

![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![JavaScript](https://img.shields.io/badge/JavaScript-323330?style=for-the-badge&logo=javascript&logoColor=F7DF1E)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=node.js&logoColor=white)
![Express.js](https://img.shields.io/badge/Express.js-000000?style=for-the-badge)
![MongoDB](https://img.shields.io/badge/MongoDB-4EA94B?style=for-the-badge&logo=mongodb&logoColor=white)
![Gemini API](https://img.shields.io/badge/Gemini_API-4285F4?style=for-the-badge&logo=google&logoColor=white)
![RAG](https://img.shields.io/badge/RAG-Integrated-blueviolet?style=for-the-badge)
![TailwindCSS](https://img.shields.io/badge/TailwindCSS-0F172A?style=for-the-badge&logo=tailwind-css&logoColor=38BDF8)

---

## Core Features

- AI-generated personalized study schedules
- Manual schedule creation and management
- Subject and topic organization
- Difficulty-based study planning
- Study session timer and completion tracking
- Daily study progress monitoring
- Interactive progress dashboard
- Upload and process study documents
- Context-aware question answering using RAG
- AI-generated summaries and important points
- Quiz generation for revision
- Persistent database storage

---

## AI Integration

The backend integrates Google's Gemini API using the `@google/genai` SDK to support AI-powered scheduling and document-based academic assistance.

Configure `GEMINI_API_KEY` and `GEMINI_MODEL` in `backend/.env` using `backend/.env.example` as a template. The API key must remain server-side and must not be exposed in frontend environment files.

### 1. Intelligent Schedule Generation

- Analyzes user-provided study planning inputs.
- Generates structured study schedules.
- Organizes subjects and study sessions.
- Supports AI-generated and manual scheduling workflows.

### 2. Retrieval-Augmented Generation (RAG)

Implemented a RAG pipeline to provide answers grounded in users' uploaded study materials.

**RAG Workflow:**

1. Document Upload and Text Extraction
2. Text Chunking with Overlap
3. Embedding Generation
4. Vector Storage and Indexing using MongoDB Atlas Vector Search
5. Semantic Similarity-Based Retrieval
6. Context-Aware Answer Generation using Gemini

**RAG Capabilities:**

- Context-aware question answering from uploaded notes
- Retrieval of relevant document chunks
- AI-generated summaries and important points
- Quiz generation for revision
- Grounded responses using retrieved document context

### RAG Evaluation

Evaluated retrieval performance using a dataset of 40 questions.

| Metric | Result |
|---|---:|
| Evaluation Questions | 40 |
| Precision@5 | 86.86% |
| Average Retrieval Latency | 218 ms |

The evaluation measures retrieval relevance and performance using Precision@K, retrieval latency, similarity scores, and token usage.

---

## Key Highlights

- Full-stack AI-powered study planning application
- Integrated Gemini API for AI-powered functionality
- Implemented an end-to-end RAG pipeline
- MongoDB Atlas Vector Search for semantic retrieval
- Achieved 86.86% Precision@5 across 40 evaluation questions
- Average retrieval latency of approximately 218 ms
- Combines study planning, progress tracking, and AI-assisted revision

---

## Future Improvements

- Advanced performance analytics dashboard
- AI-based performance prediction
- Automated study reminders and notifications
- Adaptive study schedule recommendations
- Enhanced retrieval and response evaluation
- Personalized learning recommendations
- Mobile application version
