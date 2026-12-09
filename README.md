# Smart Study Planner

## Problem Statement

Students often struggle with managing study schedules efficiently. Poor time allocation, lack of prioritization, inconsistent planning, and unresolved doubts reduce productivity and increase academic stress.

There is a need for an intelligent system that not only generates optimized study schedules but also assists students in clarifying academic doubts instantly.

---

## About the Project

Smart Study Planner is an AI-powered web application that automatically generates personalized study schedules and provides AI-based doubt clarification.

Users can enter subjects, topics, deadlines, difficulty levels, and available daily study hours. The integrated AI system analyzes these inputs and generates a structured, optimized study plan.

Additionally, the platform includes an AI-powered doubt assistant that helps students clarify concepts, solve problems, and understand topics in real time.

The goal of this project is to combine productivity planning and intelligent academic assistance into a single smart learning platform.

---

## How It Solves the Problem

1. AI-Based Schedule Generation  
   Automatically distributes subjects across available days.

2. Smart Time Allocation  
   Allocates more study time to difficult or high-weightage topics.

3. AI Doubt Clarification  
   Provides instant explanations and academic assistance.

4. Reduced Manual Planning  
   Eliminates the need for students to manually create complex timetables.

5. Improved Productivity  
   Encourages structured and consistent study habits.

---

## Tech Stack

### Badges

![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![JavaScript](https://img.shields.io/badge/JavaScript-323330?style=for-the-badge&logo=javascript&logoColor=F7DF1E)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=node.js&logoColor=white)
![Express.js](https://img.shields.io/badge/Express.js-000000?style=for-the-badge)
![MongoDB](https://img.shields.io/badge/MongoDB-4EA94B?style=for-the-badge&logo=mongodb&logoColor=white)
![AI Integrated](https://img.shields.io/badge/AI-Integrated-blueviolet?style=for-the-badge)
![TailwindCSS](https://img.shields.io/badge/TailwindCSS-0F172A?style=for-the-badge&logo=tailwind-css&logoColor=38BDF8)

---

## Core Features

- AI-generated personalized study schedules
- AI-powered doubt clarification assistant
- Subject and topic management
- Deadline-based priority system
- Difficulty-based time allocation
- Study progress tracking
- Task completion marking
- Clean and responsive dashboard
- Persistent database storage

---

## AI Integration

The AI module performs two major tasks:

The backend uses Google's `@google/genai` SDK. Configure `GEMINI_API_KEY` and
`GEMINI_MODEL` in `backend/.env` using `backend/.env.example` as a template.
The key must remain server-side and must not be added to frontend environment
files.

Authenticated schedule endpoints are available under `/api/schedules`:

- `GET /api/schedules` lists the signed-in student's schedules.
- `GET /api/schedules/:id` loads one owned schedule.
- `POST /api/schedules` creates a validated manual schedule.
- `POST /api/schedules/generate` generates and saves one validated AI schedule.

### 1. Intelligent Schedule Generation
Analyzes:
- Available study hours
- Deadline proximity
- Subject difficulty
- Balanced daily workload

Generates a conflict-free and optimized study plan.

### 2. Doubt Clarification Assistant
- Provides concept explanations
- Solves academic questions
- Offers step-by-step problem guidance
- Supports continuous learning

---

## Key Highlights

- Dual AI integration (Scheduling + Doubt Assistance)
- Reduces manual planning effort
- Enhances academic productivity
- Combines time management with smart learning
- Scalable architecture for future AI enhancements

---

## Future Improvements

- Performance analytics dashboard
- AI-based performance prediction
- Reminder notifications
- Exam countdown timer
- Mobile application version
- Personalized adaptive learning model
