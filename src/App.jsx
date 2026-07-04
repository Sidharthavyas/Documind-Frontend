import React, { useState, useEffect, useRef } from 'react';
import { 
  Activity, 
  BookOpen, 
  MessageSquare, 
  Trash2, 
  Upload, 
  Settings, 
  TrendingUp, 
  Layers, 
  Cpu, 
  RefreshCw, 
  AlertTriangle,
  FileText,
  Clock,
  Compass,
  ArrowRight,
  Info,
  Calendar,
  Sparkles,
  X
} from 'lucide-react';
import * as api from './api';

function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [serverStatus, setServerStatus] = useState('checking');
  const [stats, setStats] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Upload state
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadStatus, setUploadStatus] = useState(null); // 'uploading' | 'processing' | 'success' | 'error'
  const [uploadProgress, setUploadProgress] = useState(0);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef(null);

  // Chat state
  const [chatMessages, setChatMessages] = useState([
    {
      id: 'welcome',
      sender: 'assistant',
      text: 'Hello! I am DocuMind AI, your smart document assistant. Upload files and ask questions to search through them.',
      timestamp: new Date(),
      sources: []
    }
  ]);
  const [chatInput, setChatInput] = useState('');
  const [selectedDocsForQuery, setSelectedDocsForQuery] = useState([]);
  const [chatTopK, setChatTopK] = useState(5);
  const [activeSource, setActiveSource] = useState(null);
  const chatBottomRef = useRef(null);

  // Evaluation state
  const [evalQuestion, setEvalQuestion] = useState('');
  const [evalAnswer, setEvalAnswer] = useState('');
  const [evalGroundTruth, setEvalGroundTruth] = useState('');
  const [evalChunks, setEvalChunks] = useState(['']);
  const [evalResults, setEvalResults] = useState(null);
  const [evalLoading, setEvalLoading] = useState(false);

  // Check server health & load initial data.
  // FIX: previously ran fetchHealth -> fetchStats -> fetchDocuments sequentially,
  // tripling round-trip latency. Now runs all three concurrently via Promise.all,
  // and distinguishes a timeout/cold-start (AbortError) from a genuine connection
  // failure so users on a sleeping HF Space get an accurate message.
  const checkHealthAndLoadData = async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const [healthRes, statsRes, docsRes] = await Promise.all([
        api.fetchHealth(),
        api.fetchStats(),
        api.fetchDocuments(),
      ]);

      setServerStatus(healthRes && healthRes.status === 'healthy' ? 'online' : 'offline');
      setStats(statsRes);
      setDocuments(docsRes.documents || []);
    } catch (err) {
      console.error(err);
      setServerStatus('offline');
      if (err.name === 'AbortError') {
        setError('The server is waking up from sleep (this can take up to a minute on the free tier). Please wait a moment and refresh.');
      } else {
        setError('Unable to connect to the FastAPI server. Make sure it is running.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    checkHealthAndLoadData();
  }, []);

  // Poll documents status if any is in 'processing' status.
  // FIX: uses exponential backoff (3s -> up to 10s cap) instead of a fixed
  // 3s interval, so long-running processing doesn't hammer the backend
  // indefinitely — matters more given the backend is CPU-constrained.
  useEffect(() => {
    const hasProcessing = documents.some(doc => doc.status === 'processing');
    if (!hasProcessing) return;

    let cancelled = false;
    let delay = 3000;
    let timer;

    const poll = async () => {
      if (cancelled) return;
      try {
        const docsRes = await api.fetchDocuments();
        setDocuments(docsRes.documents || []);

        const statsRes = await api.fetchStats();
        setStats(statsRes);
      } catch (err) {
        console.error('Polling documents failed:', err);
      }
      delay = Math.min(delay * 1.3, 10000);
      if (!cancelled) {
        timer = setTimeout(poll, delay);
      }
    };

    timer = setTimeout(poll, delay);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [documents]);

  // Scroll to bottom on new chat message
  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  // File Upload Handlers
  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      if (file.type === "application/pdf" || file.name.endsWith('.pdf')) {
        setUploadFile(file);
      } else {
        alert("Only PDF files are supported");
      }
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      setUploadFile(e.target.files[0]);
    }
  };

  const triggerUpload = async () => {
    if (!uploadFile) return;
    setUploadStatus('uploading');
    setUploadProgress(40);
    setError(null);
    try {
      await api.uploadDocument(uploadFile);
      setUploadProgress(100);
      setUploadStatus('processing');
      
      // Instantly refresh list to show "processing" document
      const docsRes = await api.fetchDocuments();
      setDocuments(docsRes.documents || []);
      
      setUploadFile(null);
      setTimeout(() => {
        setUploadStatus(null);
        setUploadProgress(0);
      }, 3000);
    } catch (err) {
      console.error(err);
      setUploadStatus('error');
      setError(err.message || 'File upload failed');
    }
  };

  // Delete Document
  // FIX: activeSource stores document id under `document_metadata.document_id`
  // (see how source pills / Source Inspector read `src.document_metadata?.filename`
  // elsewhere), not `activeSource.metadata.document_id`. The old code would throw
  // a TypeError whenever activeSource.metadata was undefined.
  const handleDeleteDocument = async (id) => {
    if (!confirm('Are you sure you want to delete this document? This will remove all its indexed chunks from ChromaDB.')) return;
    setLoading(true);
    setError(null);
    try {
      await api.deleteDocument(id);
      
      // Update local states
      setDocuments(prev => prev.filter(d => d.document_id !== id));
      setSelectedDocsForQuery(prev => prev.filter(dId => dId !== id));
      if (activeSource && activeSource.document_metadata?.document_id === id) {
        setActiveSource(null);
      }
      
      const statsRes = await api.fetchStats();
      setStats(statsRes);
    } catch (err) {
      console.error(err);
      setError(err.message || 'Failed to delete document');
    } finally {
      setLoading(false);
    }
  };

  // Chat/Query Q&A Handler
  const handleChatSubmit = async (e) => {
    e.preventDefault();
    if (!chatInput.trim() || loading) return;

    const userQuestion = chatInput.trim();
    setChatInput('');
    
    // Add user message
    const userMsg = {
      id: String(Date.now()),
      sender: 'user',
      text: userQuestion,
      timestamp: new Date(),
    };
    setChatMessages(prev => [...prev, userMsg]);
    
    // Add temporary assistant placeholder
    const placeholderId = 'temp-' + Date.now();
    setChatMessages(prev => [...prev, {
      id: placeholderId,
      sender: 'assistant',
      text: 'Searching vector store, reranking documents, and generating answer...',
      timestamp: new Date(),
      isLoading: true
    }]);

    try {
      const res = await api.queryRAG({
        question: userQuestion,
        documentIds: selectedDocsForQuery,
        topK: chatTopK
      });

      // Replace placeholder with response
      setChatMessages(prev => prev.map(m => m.id === placeholderId ? {
        id: String(Date.now()),
        sender: 'assistant',
        text: res.answer,
        timestamp: new Date(),
        sources: res.sources || [],
        confidenceScore: res.confidence_score,
        intent: res.intent || null,
        intentConfidence: res.intent_confidence || null,
        metrics: {
          retrievalTime: res.retrieval_time,
          generationTime: res.generation_time,
          totalTime: res.total_time
        }
      } : m));
    } catch (err) {
      console.error(err);
      setChatMessages(prev => prev.map(m => m.id === placeholderId ? {
        id: String(Date.now()),
        sender: 'assistant',
        text: 'Error generating response: ' + (err.message || 'Server error'),
        timestamp: new Date(),
        isError: true
      } : m));
    }
  };

  const handleDocCheckboxChange = (docId) => {
    setSelectedDocsForQuery(prev => {
      if (prev.includes(docId)) {
        return prev.filter(id => id !== docId);
      } else {
        return [...prev, docId];
      }
    });
  };

  // Evaluator Handlers
  const handleAddChunkInput = () => {
    setEvalChunks([...evalChunks, '']);
  };

  const handleRemoveChunkInput = (idx) => {
    if (evalChunks.length === 1) return;
    setEvalChunks(evalChunks.filter((_, i) => i !== idx));
  };

  const handleChunkChange = (idx, val) => {
    setEvalChunks(evalChunks.map((c, i) => i === idx ? val : c));
  };

  const handleRunEvaluation = async (e) => {
    e.preventDefault();
    if (!evalQuestion.trim() || !evalAnswer.trim() || evalChunks.some(c => !c.trim()) || evalLoading) {
      alert('Please fill out all fields. Ensure context chunks are not empty.');
      return;
    }

    setEvalLoading(true);
    setEvalResults(null);
    setError(null);
    try {
      const res = await api.evaluateQuery({
        question: evalQuestion,
        answer: evalAnswer,
        contextChunks: evalChunks.filter(c => c.trim() !== ''),
        groundTruth: evalGroundTruth.trim() || null
      });
      setEvalResults(res);
    } catch (err) {
      console.error(err);
      setError(err.message || 'Evaluation failed');
    } finally {
      setEvalLoading(false);
    }
  };

  const loadSimpleExample = () => {
    setEvalQuestion("What color is the sun?");
    setEvalAnswer("The sun is a yellow star.");
    setEvalGroundTruth("The sun is a star that appears white from space but yellow/orange from Earth.");
    setEvalChunks([
      "The sun is a star at the center of our solar system. From space, it actually shines pure white, but when light passes through the Earth's atmosphere, scattering causes it to look yellow, orange, or red to observers on Earth."
    ]);
  };

  // Helper utility formatting
  const formatBytes = (bytes, decimals = 2) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  };

  const formatDate = (isoString) => {
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch (e) {
      return isoString;
    }
  };

  return (
    <div className="app-container">
      {/* Header */}
      <header className="header">
        <div className="logo-section">
          <Layers className="logo-icon" size={24} />
          <span className="logo-text">DocuMind AI</span>
          <span className="logo-badge">RAG ENGINE</span>
        </div>

        <nav className="nav-tabs">
          <button 
            className={`tab-btn ${activeTab === 'dashboard' ? 'active' : ''}`}
            onClick={() => setActiveTab('dashboard')}
          >
            <Activity size={16} />
            Dashboard
          </button>
          <button 
            className={`tab-btn ${activeTab === 'documents' ? 'active' : ''}`}
            onClick={() => setActiveTab('documents')}
          >
            <BookOpen size={16} />
            Document Library
          </button>
          <button 
            className={`tab-btn ${activeTab === 'chat' ? 'active' : ''}`}
            onClick={() => setActiveTab('chat')}
          >
            <MessageSquare size={16} />
            RAG Chat
          </button>
          <button 
            className={`tab-btn ${activeTab === 'evaluate' ? 'active' : ''}`}
            onClick={() => setActiveTab('evaluate')}
          >
            <Sparkles size={16} />
            Evaluator
          </button>
        </nav>

        <div className={`server-status ${serverStatus === 'online' ? '' : 'offline'}`}>
          <span className="status-dot"></span>
          {serverStatus === 'online' ? 'Backend Connected' : 'Server Disconnected'}
          <button 
            onClick={() => checkHealthAndLoadData(true)} 
            style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', display: 'flex', marginLeft: '0.25rem' }}
            title="Refresh Status"
          >
            <RefreshCw size={12} className={loading ? 'spin' : ''} />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="main-content">
        {/* Error Alert */}
        {error && (
          <div className="error-banner">
            <AlertTriangle size={20} />
            <div>
              <strong>Error:</strong> {error}
            </div>
            <button 
              onClick={() => setError(null)} 
              style={{ background: 'none', border: 'none', color: 'inherit', marginLeft: 'auto', cursor: 'pointer' }}
            >
              <X size={16} />
            </button>
          </div>
        )}

        {/* Tab Panels */}
        
        {/* DASHBOARD TAB */}
        {activeTab === 'dashboard' && (
          <div className="tab-panel dashboard-grid">
            {/* System Info */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
              <div className="card">
                <h3 className="card-title">
                  <Cpu size={20} className="logo-icon" />
                  System Configuration
                </h3>
                <div className="info-list">
                  <div className="info-row">
                    <span className="info-label">LLM Provider</span>
                    <span className="info-value tag" style={{ textTransform: 'capitalize' }}>
                      {stats?.config?.llm_provider || 'Loading...'}
                    </span>
                  </div>
                  <div className="info-row">
                    <span className="info-label">Embedding Model</span>
                    <span className="info-value" style={{ fontWeight: 600, color: 'var(--accent)' }}>
                      {stats?.config?.embedding_model || 'Loading...'}
                    </span>
                  </div>
                  <div className="info-row">
                    <span className="info-label">Chroma DB Location</span>
                    <span className="info-value">./data/chroma_db</span>
                  </div>
                  <div className="info-row">
                    <span className="info-label">Chunk Size / Overlap</span>
                    <span className="info-value">
                      {stats?.config?.chunk_size || 512} tokens / 50 overlap
                    </span>
                  </div>
                </div>
              </div>

              <div className="card">
                <h3 className="card-title">
                  <TrendingUp size={20} className="logo-icon" />
                  Database Metrics
                </h3>
                <div className="stats-grid">
                  <div className="stat-item">
                    <span className="stat-label">Total Chunks</span>
                    <span className="stat-value">{stats?.vector_store?.total_chunks ?? 0}</span>
                  </div>
                  <div className="stat-item">
                    <span className="stat-label">Unique Documents</span>
                    <span className="stat-value">{stats?.vector_store?.unique_documents ?? 0}</span>
                  </div>
                  <div className="stat-item">
                    <span className="stat-label">Vector Dimensions</span>
                    <span className="stat-value">{stats?.vector_store?.embedding_dimension ?? 384}</span>
                  </div>
                  <div className="stat-item">
                    <span className="stat-label">Collection Name</span>
                    <span className="stat-value" style={{ fontSize: '1rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {stats?.vector_store?.collection_name || 'documentation_chunks'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Quick Overview */}
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              <h3 className="card-title">
                <Compass size={20} className="logo-icon" />
                RAG Pipeline Overview
              </h3>
              
              <div style={{ lineHeight: '1.6', fontSize: '0.95rem', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <p>
                  This system combines standard document parsing with semantic vector indexing and multi-stage retrieval pipelines to deliver high-accuracy context-grounded Q&A.
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '1rem', alignItems: 'center', marginTop: '0.5rem' }}>
                  <div style={{ background: 'rgba(99, 102, 241, 0.1)', color: 'var(--primary)', borderRadius: '50%', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold' }}>1</div>
                  <div><strong>PDF Extraction:</strong> Scans PDF documents using a layout-aware two-stage pipeline falling back from <code>pypdf</code> to <code>pdfplumber</code>.</div>
                  
                  <div style={{ background: 'rgba(99, 102, 241, 0.1)', color: 'var(--primary)', borderRadius: '50%', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold' }}>2</div>
                  <div><strong>ChromaDB SQLite Index:</strong> Chunks documents semantically and generates vector embeddings locally using <code>sentence-transformers</code>.</div>
                  
                  <div style={{ background: 'rgba(99, 102, 241, 0.1)', color: 'var(--primary)', borderRadius: '50%', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold' }}>3</div>
                  <div><strong>Hybrid Search & Reranking:</strong> Executes semantic similarity queries, re-ranks them using a <code>CrossEncoder ms-marco</code> model, and generates responses with citations.</div>
                </div>
                
                <button 
                  className="btn btn-primary" 
                  onClick={() => setActiveTab('chat')} 
                  style={{ alignSelf: 'flex-start', marginTop: '1rem' }}
                >
                  Start Asking Questions
                  <ArrowRight size={16} />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* DOCUMENT LIBRARY TAB */}
        {activeTab === 'documents' && (
          <div className="tab-panel" style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
            <div className="dashboard-grid">
              {/* File Upload Zone */}
              <div className="card">
                <h3 className="card-title">
                  <Upload size={20} className="logo-icon" />
                  Upload PDF Document
                </h3>
                <div className="upload-wrapper">
                  <div 
                    className={`dropzone ${dragActive ? 'drag-active' : ''}`}
                    onDragEnter={handleDrag}
                    onDragOver={handleDrag}
                    onDragLeave={handleDrag}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current.click()}
                  >
                    <Upload className="dropzone-icon" size={36} />
                    <div className="dropzone-text">
                      Drag & Drop your PDF file here, or <span>browse</span>
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.3)' }}>
                      Supports PDFs up to 10MB
                    </div>
                    <input 
                      type="file" 
                      ref={fileInputRef} 
                      onChange={handleFileChange} 
                      className="file-input" 
                      accept=".pdf"
                    />
                  </div>

                  {uploadFile && (
                    <div className="upload-progress-card">
                      <div className="upload-progress-info">
                        <span style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '70%', whiteSpace: 'nowrap' }}>
                          {uploadFile.name}
                        </span>
                        <span>{formatBytes(uploadFile.size)}</span>
                      </div>
                      <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
                        <button className="btn btn-primary" onClick={triggerUpload} style={{ flex: 1 }}>
                          Index Document
                        </button>
                        <button className="btn" onClick={() => setUploadFile(null)}>
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  {uploadStatus && (
                    <div className="upload-progress-card">
                      <div className="upload-progress-info">
                        <span>
                          {uploadStatus === 'uploading' && 'Uploading file content...'}
                          {uploadStatus === 'processing' && 'Extracting text & generating vector embeddings in background...'}
                          {uploadStatus === 'success' && 'Successfully uploaded!'}
                          {uploadStatus === 'error' && 'Error uploading document'}
                        </span>
                        <span>{uploadProgress}%</span>
                      </div>
                      <div className="progress-bar-bg">
                        <div className="progress-bar-fill" style={{ width: `${uploadProgress}%` }}></div>
                      </div>
                      {uploadStatus === 'processing' && (
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-warning)', display: 'flex', alignItems: 'center', gap: '0.25rem', marginTop: '0.25rem' }}>
                          <Clock size={12} className="spin" />
                          This happens asynchronously on the backend. You can close this or wait.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Stats overview of docs */}
              <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <h3 className="card-title">
                  <Info size={20} className="logo-icon" />
                  Library Statistics
                </h3>
                <div className="info-list">
                  <div className="info-row">
                    <span className="info-label">Total Registered</span>
                    <span className="info-value">{documents.length} documents</span>
                  </div>
                  <div className="info-row">
                    <span className="info-label">Indexed Successfully</span>
                    <span className="info-value" style={{ color: 'var(--text-success)' }}>
                      {documents.filter(d => d.status === 'indexed').length} documents
                    </span>
                  </div>
                  <div className="info-row">
                    <span className="info-label">Processing</span>
                    <span className="info-value" style={{ color: 'var(--text-warning)' }}>
                      {documents.filter(d => d.status === 'processing').length} documents
                    </span>
                  </div>
                  <div className="info-row">
                    <span className="info-label">Failed</span>
                    <span className="info-value" style={{ color: 'var(--text-danger)' }}>
                      {documents.filter(d => d.status === 'failed').length} documents
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Documents List */}
            <div className="card">
              <div className="docs-header">
                <h3 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <FileText size={20} className="logo-icon" />
                  Indexed Files Registry
                </h3>
                <button className="btn" onClick={() => checkHealthAndLoadData(true)}>
                  <RefreshCw size={14} />
                  Refresh List
                </button>
              </div>

              {documents.length === 0 ? (
                <div className="empty-state">
                  <BookOpen className="empty-icon" size={48} />
                  <p>No documents found in the registry.</p>
                  <p style={{ fontSize: '0.85rem' }}>Upload a PDF above to begin chunking and embedding.</p>
                </div>
              ) : (
                <div className="table-wrapper">
                  <table>
                    <thead>
                      <tr>
                        <th>File / Title</th>
                        <th>Status</th>
                        <th>Lang</th>
                        <th>Pages</th>
                        <th>Read Time</th>
                        <th>Keywords</th>
                        <th>Uploaded On</th>
                        <th style={{ textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {documents.map((doc) => (
                        <tr key={doc.document_id}>
                          <td style={{ fontWeight: 600, maxWidth: '200px' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                              {/* Title from extracted metadata, fallback to filename */}
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                                title={doc.title || doc.filename}>
                                {doc.title || doc.filename}
                              </span>
                              {doc.author && (
                                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                  by {doc.author}
                                </span>
                              )}
                              <span style={{ fontSize: '0.68rem', color: 'rgba(255,255,255,0.2)', fontFamily: 'monospace' }}>
                                {doc.document_id.slice(0, 12)}…
                              </span>
                            </div>
                          </td>
                          <td>
                            <span className={`doc-status-badge ${doc.status}`}>
                              {doc.status}
                            </span>
                          </td>
                          {/* Language pill */}
                          <td>
                            {doc.language ? (
                              <span style={{
                                background: 'rgba(99,102,241,0.12)',
                                color: 'var(--primary)',
                                border: '1px solid rgba(99,102,241,0.2)',
                                borderRadius: '4px',
                                padding: '0.15rem 0.4rem',
                                fontSize: '0.72rem',
                                fontWeight: 600,
                                textTransform: 'uppercase'
                              }}>
                                {doc.language}
                              </span>
                            ) : '—'}
                          </td>
                          <td>{doc.num_pages || '-'}</td>
                          {/* Reading time */}
                          <td>
                            {doc.estimated_reading_time_minutes > 0 ? (
                              <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                <Clock size={11} />
                                {doc.estimated_reading_time_minutes}m
                              </span>
                            ) : '—'}
                          </td>
                          {/* Top 3 keywords */}
                          <td style={{ maxWidth: '160px' }}>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
                              {(doc.keywords || []).slice(0, 3).map((kw, i) => (
                                <span key={i} style={{
                                  background: 'rgba(255,255,255,0.04)',
                                  border: '1px solid rgba(255,255,255,0.08)',
                                  borderRadius: '4px',
                                  padding: '0.1rem 0.35rem',
                                  fontSize: '0.68rem',
                                  color: 'var(--text-muted)'
                                }}>{kw}</span>
                              ))}
                              {(doc.keywords || []).length > 3 && (
                                <span style={{ fontSize: '0.68rem', color: 'rgba(255,255,255,0.2)' }}>
                                  +{doc.keywords.length - 3}
                                </span>
                              )}
                            </div>
                          </td>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                              <Calendar size={12} />
                              {formatDate(doc.upload_timestamp)}
                            </div>
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <button 
                              className="btn btn-danger" 
                              style={{ padding: '0.35rem 0.5rem' }}
                              onClick={() => handleDeleteDocument(doc.document_id)}
                              title="Delete indexed data"
                            >
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Q&A RAG CHAT TAB */}
        {activeTab === 'chat' && (
          <div className="tab-panel chat-layout">
            {/* Chat Panel */}
            <div className="chat-main">
              <div className="chat-header-info">
                <div>
                  <h4 style={{ fontSize: '0.95rem', fontWeight: 600 }}>Interactive Document Search</h4>
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '500px' }} title={selectedDocsForQuery.length === 0 ? '' : selectedDocsForQuery.map(id => documents.find(d => d.document_id === id)?.filename || id).join(', ')}>
                    {selectedDocsForQuery.length === 0 
                      ? 'Querying entire knowledge base' 
                      : `Querying: ${selectedDocsForQuery.map(id => documents.find(d => d.document_id === id)?.filename || id).join(', ')}`}
                  </p>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button className="btn" style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem' }} onClick={() => setChatMessages([
                    {
                      id: 'welcome',
                      sender: 'assistant',
                      text: 'Welcome back. Send a message to search your uploaded documentation.',
                      timestamp: new Date(),
                      sources: []
                    }
                  ])}>
                    Clear Chat
                  </button>
                </div>
              </div>

              <div className="chat-messages">
                {chatMessages.map((msg) => (
                  <div key={msg.id} className={`msg ${msg.sender}`}>
                    <div className="msg-bubble">
                      {msg.text}
                      
                      {msg.isLoading && (
                        <div style={{ display: 'flex', gap: '0.35rem', marginTop: '0.5rem', alignItems: 'center' }}>
                          <span className="spinner" style={{ width: '12px', height: '12px', border: '2px solid rgba(255,255,255,0.1)', borderTopColor: 'var(--primary)' }}></span>
                          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Generating Answer...</span>
                        </div>
                      )}
                    </div>
                    
                    <div className="msg-meta">
                      <span>{msg.sender === 'user' ? 'User' : 'Assistant'}</span>
                      <span>•</span>
                      <span>{msg.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      
                      {msg.confidenceScore !== undefined && msg.confidenceScore !== null && (
                        <>
                          <span>•</span>
                          <span style={{ color: msg.confidenceScore > 0.7 ? 'var(--text-success)' : 'var(--text-warning)' }}>
                            Confidence: {(msg.confidenceScore * 100).toFixed(0)}%
                          </span>
                        </>
                      )}

                      {msg.metrics && (
                        <>
                          <span>•</span>
                          <span style={{ fontSize: '0.7rem' }}>
                            Search: {msg.metrics.totalTime.toFixed(2)}s
                          </span>
                        </>
                      )}
                    </div>

                    {/* Intent badge */}
                    {msg.intent && msg.sender === 'assistant' && !msg.isLoading && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginTop: '0.35rem', flexWrap: 'wrap' }}>
                        <span style={{
                          display: 'inline-flex', alignItems: 'center', gap: '0.3rem',
                          fontSize: '0.7rem', fontWeight: 600,
                          background: 'rgba(99,102,241,0.12)',
                          color: 'var(--primary)',
                          border: '1px solid rgba(99,102,241,0.25)',
                          borderRadius: '999px',
                          padding: '0.2rem 0.6rem',
                          letterSpacing: '0.02em'
                        }}>
                          {{
                            factual_question: '🔍',
                            summarization: '📋',
                            comparison: '⚖️',
                            definition: '📖',
                            troubleshooting: '🔧',
                            greeting: '👋',
                            follow_up: '↩️'
                          }[msg.intent] || '🔍'} {msg.intent.replace(/_/g, ' ')}
                        </span>
                        {msg.intentConfidence != null && (
                          <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                            {(msg.intentConfidence * 100).toFixed(0)}% confidence
                          </span>
                        )}
                      </div>
                    )}

                    {msg.sources && msg.sources.length > 0 && (
                      <div className="sources-indicator">
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center' }}>
                          Sources:
                        </span>
                        {msg.sources.map((src, idx) => (
                          <button 
                            key={idx} 
                            className="source-pill"
                            onClick={() => setActiveSource(src)}
                          >
                            [{idx + 1}] {src.document_metadata?.filename ? src.document_metadata.filename.slice(0, 15) : 'Document'} p.{src.metadata?.page_number || 1}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
                <div ref={chatBottomRef} />
              </div>

              <form onSubmit={handleChatSubmit} className="chat-input-form">
                <input 
                  type="text" 
                  className="chat-input"
                  placeholder="Ask a question about your documents (e.g. 'How do I authenticate?')..."
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  disabled={loading}
                />
                <button type="submit" className="btn btn-primary" disabled={loading}>
                  <MessageSquare size={16} />
                  Send
                </button>
              </form>
            </div>

            {/* Sidebar config / source inspector */}
            <div className="chat-sidebar">
              {/* Document selection filter */}
              <div className="sidebar-section">
                <h4 className="sidebar-title">
                  <Settings size={14} />
                  Query Context Scope
                </h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.5rem' }}>
                      Filter by specific files:
                    </span>
                    
                    {documents.filter(d => d.status === 'indexed').length === 0 ? (
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                        No indexed documents. All queries will search in empty database.
                      </div>
                    ) : (
                      <div className="doc-select-list">
                        {documents.filter(d => d.status === 'indexed').map(doc => (
                          <label key={doc.document_id} className="doc-select-item">
                            <input 
                              type="checkbox"
                              checked={selectedDocsForQuery.includes(doc.document_id)}
                              onChange={() => handleDocCheckboxChange(doc.document_id)}
                            />
                            <span className="doc-select-label" title={doc.filename}>
                              {doc.filename}
                            </span>
                          </label>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="range-input-group">
                    <div className="range-labels">
                      <span>Retrieve Chunks (Top K)</span>
                      <strong>{chatTopK}</strong>
                    </div>
                    <input 
                      type="range"
                      min={1}
                      max={20}
                      value={chatTopK}
                      onChange={(e) => setChatTopK(parseInt(e.target.value))}
                    />
                  </div>
                </div>
              </div>

              {/* Citations / Source Inspector */}
              <div className="sidebar-section" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                <h4 className="sidebar-title">
                  <FileText size={14} />
                  Source Inspector
                </h4>
                
                {activeSource ? (
                  <div className="sources-panel">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--accent)' }}>
                        CITED CHUNK
                      </span>
                      <button 
                        onClick={() => setActiveSource(null)}
                        style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                      >
                        <X size={14} />
                      </button>
                    </div>

                    <div className="source-card" style={{ background: 'rgba(255,255,255,0.01)', borderColor: 'var(--border-color)', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-main)' }}>
                        {activeSource.document_metadata?.filename || 'api_manual.pdf'}
                      </div>
                      
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', overflowY: 'auto', maxHeight: '200px', paddingRight: '0.25rem', whiteSpace: 'pre-wrap', lineHeight: '1.4' }}>
                        "{activeSource.content}"
                      </div>
                      
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', fontSize: '0.75rem', color: 'var(--text-muted)', borderTop: '1px solid rgba(255,255,255,0.04)', paddingTop: '0.5rem', marginTop: '0.25rem' }}>
                        <div>Page: <strong style={{ color: 'var(--text-main)' }}>{activeSource.metadata?.page_number || 1}</strong></div>
                        <div>Chunk Index: <strong style={{ color: 'var(--text-main)' }}>{activeSource.metadata?.chunk_index ?? '-'}</strong></div>
                        {activeSource.rerank_score !== undefined && (
                          <div>Rerank Score: <strong style={{ color: 'var(--text-success)' }}>{activeSource.rerank_score.toFixed(3)}</strong></div>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', textAlign: 'center', fontSize: '0.85rem', padding: '1.5rem 0' }}>
                    Click on any citation pill in a chat response to inspect the exact context chunk retrieved by the RAG pipeline.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* EVALUATOR TAB */}
        {activeTab === 'evaluate' && (
          <div className="tab-panel">
            <div className="eval-grid">
              {/* Form */}
              <div className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                  <h3 className="card-title" style={{ margin: 0 }}>
                    <Sparkles size={20} className="logo-icon" />
                    RAGAS Quality Playground
                  </h3>
                  <button 
                    type="button" 
                    className="btn" 
                    style={{ fontSize: '0.8rem', padding: '0.35rem 0.6rem', background: 'rgba(99, 102, 241, 0.15)', color: 'var(--primary)', border: '1px solid rgba(99, 102, 241, 0.25)' }}
                    onClick={loadSimpleExample}
                  >
                    Load Simple Example
                  </button>
                </div>

                <div className="info-banner" style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border-color)', borderRadius: '6px', padding: '0.75rem', marginBottom: '1.5rem', fontSize: '0.82rem', color: 'var(--text-muted)', lineHeight: '1.4' }}>
                  <strong style={{ color: 'var(--text-main)', display: 'block', marginBottom: '0.25rem' }}>🤖 LLM-as-a-Judge Evaluator</strong>
                  This playground lets you test RAG response quality by comparing the generated answer against the source documents (Context Chunks) and the ideal answer (Ground Truth).
                </div>

                <form onSubmit={handleRunEvaluation}>
                  <div className="form-group">
                    <label>User Question</label>
                    <input 
                      type="text" 
                      className="form-control"
                      placeholder="e.g. How do I refresh the access token?"
                      value={evalQuestion}
                      onChange={(e) => setEvalQuestion(e.target.value)}
                    />
                  </div>

                  <div className="form-group">
                    <label>Generated Answer</label>
                    <textarea 
                      className="form-control"
                      placeholder="e.g. To refresh the token, make a POST call with grant_type=refresh_token."
                      value={evalAnswer}
                      onChange={(e) => setEvalAnswer(e.target.value)}
                    />
                  </div>

                  <div className="form-group">
                    <label>Ground Truth (Reference Answer) - Optional</label>
                    <input 
                      type="text" 
                      className="form-control"
                      placeholder="e.g. POST to /oauth/token with client credentials and refresh_token."
                      value={evalGroundTruth}
                      onChange={(e) => setEvalGroundTruth(e.target.value)}
                    />
                  </div>

                  <div className="form-group">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                      <label>Context Chunks (Text chunks provided to LLM)</label>
                      <button 
                        type="button" 
                        className="btn" 
                        onClick={handleAddChunkInput}
                        style={{ padding: '0.2rem 0.5rem', fontSize: '0.75rem' }}
                      >
                        + Add Chunk
                      </button>
                    </div>

                    <div className="chunks-input-container">
                      {evalChunks.map((chunk, idx) => (
                        <div key={idx} className="chunk-input-row">
                          <textarea 
                            className="form-control"
                            placeholder={`Retrieved Context Chunk #${idx + 1}`}
                            value={chunk}
                            onChange={(e) => handleChunkChange(idx, e.target.value)}
                          />
                          {evalChunks.length > 1 && (
                            <button 
                              type="button" 
                              className="btn btn-danger"
                              style={{ padding: '0.5rem' }}
                              onClick={() => handleRemoveChunkInput(idx)}
                            >
                              <X size={16} />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <button 
                    type="submit" 
                    className="btn btn-primary" 
                    style={{ width: '100%', padding: '0.75rem', marginTop: '1.5rem' }}
                    disabled={evalLoading}
                  >
                    {evalLoading ? (
                      <>
                        <RefreshCw size={16} className="spin" />
                        Evaluating (Running LLM-as-a-judge)...
                      </>
                    ) : (
                      <>
                        <Activity size={16} />
                        Run RAGAS Evaluation
                      </>
                    )}
                  </button>
                </form>
              </div>

              {/* Results */}
              <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                <h3 className="card-title">
                  <TrendingUp size={20} className="logo-icon" />
                  RAGAS Scores & Report
                </h3>

                {evalLoading && (
                  <div className="loading-container">
                    <div className="spinner"></div>
                    <p style={{ marginTop: '1rem', fontWeight: 600 }}>Calculating Metrics</p>
                    <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center' }}>
                      Calling judge LLM to evaluate faithfulness, answer relevancy, context precision, and recall...
                    </p>
                  </div>
                )}

                {!evalLoading && !evalResults && (
                  <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', textAlign: 'center', padding: '4rem 2rem', border: '1px dashed var(--border-color)', borderRadius: '8px' }}>
                    <div>
                      <Sparkles size={36} style={{ opacity: 0.3, marginBottom: '1rem' }} />
                      <p>Run evaluation to view scores.</p>
                      <p style={{ fontSize: '0.8rem', marginTop: '0.25rem' }}>
                        This sends the question, answer, and contexts to the LLM to rate quality metrics from 0 to 1.
                      </p>
                    </div>
                  </div>
                )}

                {!evalLoading && evalResults && (
                  <div className="eval-results-container">
                    <div className="score-circles-grid">
                      <div className="score-circle-card">
                        <span className="stat-label">Faithfulness</span>
                        <span className="score-circle-val">
                          {(evalResults.metrics?.faithfulness ?? 0).toFixed(2)}
                        </span>
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Grounded in context?</span>
                      </div>
                      <div className="score-circle-card">
                        <span className="stat-label">Answer Relevancy</span>
                        <span className="score-circle-val">
                          {(evalResults.metrics?.answer_relevancy ?? 0).toFixed(2)}
                        </span>
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Addresses question?</span>
                      </div>
                      <div className="score-circle-card">
                        <span className="stat-label">Context Precision</span>
                        <span className="score-circle-val">
                          {(evalResults.metrics?.context_precision ?? 0).toFixed(2)}
                        </span>
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Context relevant?</span>
                      </div>
                      <div className="score-circle-card">
                        <span className="stat-label">Context Recall</span>
                        <span className="score-circle-val">
                          {(evalResults.metrics?.context_recall ?? 0).toFixed(2)}
                        </span>
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Found needed info?</span>
                      </div>
                    </div>

                    <div className="score-circle-card" style={{ background: 'var(--primary-glow)', borderColor: 'rgba(99, 102, 241, 0.3)' }}>
                      <span className="stat-label" style={{ color: 'var(--text-main)' }}>OVERALL RAGAS SCORE</span>
                      <span className="score-circle-val" style={{ fontSize: '2.5rem', color: '#fff' }}>
                        {(evalResults.metrics?.ragas_score ?? 0).toFixed(3)}
                      </span>
                    </div>

                    {evalResults.report && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                          Evaluation Terminal Report
                        </span>
                        <div className="report-preview">
                          {evalResults.report}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;