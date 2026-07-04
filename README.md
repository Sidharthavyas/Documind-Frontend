# DocuMind AI Dashboard (Frontend)
### Lead Architect & Author: **Sidhartha Vyas**

Welcome to the frontend companion of **DocuMind AI**. This dashboard is built on **React 19**, **Vite 8**, and **Vanilla CSS** to deliver a responsive, clean, and interactive user experience for managing documents, testing the RAG pipeline, chatting with your document collection, and evaluating retrieval metrics.

---

## 🎨 Design Philosophy & Aesthetics

The interface is built to feel premium, modern, and dark-mode native. Key features of the visual system include:
* **Slate/Indigo Palette**: Uses rich deep grays (`#0a0f1d`) and glowing indigo accent elements to create a sleek developer-centric console.
* **Micro-Animations**: Subtle hover transitions on action buttons, loading states on spinners, and fade-in transitions between tabs.
* **Responsive Layouts**: Designed using modern Flexbox and CSS Grid components to adapt cleanly to various desktop viewport sizes.
* **Glassmorphic Accents**: Border gradients and translucent panels that emphasize depth and information hierarchy.

---

## 🚀 Key Features & UI Workspaces

The frontend is divided into four main workspaces accessible via the top navigation bar:

### 1. 📊 Configuration & Analytics Dashboard
* **Real-time Health Checker**: Verifies connection with the FastAPI backend and displays the operational status of vectors, embeds, and LLMs.
* **System Settings Monitor**: Reflects active backend configurations, including the selected LLM Provider (Gemini, OpenAI, Groq, or OpenRouter), active Embedding Model, local database storage path, active chunk limits, and whether **Intent Classification** is enabled.
* **Vector Store Metrics**: Visualizes database statistics including total chunks indexed, unique document counts, and embedding dimensions.

### 2. 📚 Document Library & Registry
* **Layout-Aware PDF Uploader**: Supports drag-and-drop or file browsing with automated local validation for size limits (up to 10MB) and formats (PDFs only).
* **Metadata Table Registry**: Showcases a rich set of extracted properties for each document:
  - **Title & Author**: Extracted directly from PDF headers/info (fallback to filename if missing).
  - **Language Badge**: Displays language badges (e.g. `en`, `de`) based on automated detection.
  - **Estimated Reading Time**: Prominently shows reading duration (in minutes) calculated at 200 words-per-minute.
  - **Keywords**: Semantic auto-extracted keyword tags.
* **Asynchronous Indexing Tracker**: Displays real-time status badges (`processing`, `indexed`, `failed`) and polls the backend until ingestion completes.
* **Selective Ingestion Deletion**: Purges documents from the registry and instantly clears associated vectors from ChromaDB.

### 3. 💬 Interactive RAG Chat
* **Context Scope Filter**: Narrow down queries by selecting specific documents, or query the entire library.
* **Retrieval Control (Top-K)**: Dynamically adjust the number of context chunks retrieved from ChromaDB (from 1 to 20) via a slider.
* **Intent Badging**: Employs an interactive badge displaying the classified query intent (e.g., `📋 summarization`, `🔍 definition`, `💬 greeting`, `⚙️ troubleshooting`) alongside the calculated classifier confidence score (%).
* **Response Metrics & Confidence**: Displays confidence percentages, total round-trip latency, and retrieval/generation durations.
* **Interactive Citations**: Renders numbered source pills for every chunk utilized.
* **Metadata Source Inspector**: Clicking any citation opens a side panel displaying the exact text chunk content, page number, database chunk index, and reranker similarity scores.

### 4. 🧪 RAGAS Quality Playground
* **Manual LLM-as-a-Judge Playground**: Allows developers to evaluate query accuracy without writing custom scripts.
* **Metrics Supported**: Faithfulness, Answer Relevancy, Context Precision, and Context Recall.
* **Context Injector**: Dynamically add and remove context chunks to verify the LLM's grounding.
* **Detailed Reports**: Renders the raw terminal report logs along with the calculated overall RAGAS Score.

---

## 📁 Directory Structure

The frontend code is structured as follows:

```
frontend/
├── public/                 # Static assets
├── src/
│   ├── assets/             # Images, SVGs, and visual files
│   ├── api.js              # Fetch requests wrapper connecting to FastAPI
│   ├── App.jsx             # Main Application hub (Routing, layout, and tabs)
│   ├── App.css             # Main stylesheet / CSS custom variables
│   ├── index.css           # Global resets and core utility classes
│   └── main.jsx            # React root mount point
├── eslint.config.js        # Linting rules configuration
├── index.html              # HTML shell template
├── package.json            # NPM project dependencies & scripts
├── vite.config.js          # Vite server config
└── README.md               # This document
```

---

## 📡 API Integration Configuration

Communication with the backend is centralized in [api.js](file:///c:/Users/DELL/OneDrive/Desktop/Ai Powered Document Assigntant/frontend/src/api.js). By default, it communicates with the local FastAPI server:

```javascript
const API_BASE_URL = 'http://localhost:8000';
```

If your backend is running on a different port or hosted environment, update this constant in [api.js](file:///c:/Users/DELL/OneDrive/Desktop/Ai Powered Document Assigntant/frontend/src/api.js).

---

## 🛠️ Installation & Setup

### Prerequisites
* **Node.js** (v18.x or higher recommended)
* **npm** (v9.x or higher)

### Setup Steps

1. **Navigate to the frontend directory:**
   ```bash
   cd frontend
   ```

2. **Install project dependencies:**
   ```bash
   npm install
   ```

3. **Start the local development server:**
   ```bash
   npm run dev
   ```
   This will start the dev server, typically running at [http://localhost:5173](http://localhost:5173).

4. **Build the dashboard for production:**
   ```bash
   npm run build
   ```
   The compiled assets will be generated in the `dist/` directory, optimized for deployment.

5. **Preview the production build locally:**
   ```bash
   npm run preview
   ```

---

## ⚙️ Dependencies Overview

Key packages used in the project:
* **React 19**: Core UI framework for component building and state lifecycle management.
* **Vite 8**: Next-generation, fast development server and bundler.
* **Lucide React**: Premium iconography library providing consistent visual indicators.
* **ESLint 10**: Code quality and standardizations enforcer.

---
*Created by **Sidhartha Vyas** — Lead Architect, DocuMind AI*
