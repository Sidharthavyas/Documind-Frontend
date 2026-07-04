const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

// Wraps fetch with an abort-based timeout so cold-started backends
// (e.g. HF Spaces waking from sleep) fail fast with a clear error
// instead of hanging until the browser's own default timeout.
async function fetchWithTimeout(url, options = {}, timeoutMs = 15000) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(id);
  }
}

export async function fetchHealth() {
  const res = await fetchWithTimeout(`${API_BASE_URL}/health`, {}, 15000);
  if (!res.ok) throw new Error('Failed to fetch health status');
  return res.json();
}

export async function fetchStats() {
  const res = await fetchWithTimeout(`${API_BASE_URL}/stats`, {}, 15000);
  if (!res.ok) throw new Error('Failed to fetch system statistics');
  return res.json();
}

export async function fetchDocuments() {
  const res = await fetchWithTimeout(`${API_BASE_URL}/documents`, {}, 15000);
  if (!res.ok) throw new Error('Failed to fetch documents list');
  return res.json();
}

export async function uploadDocument(file) {
  const formData = new FormData();
  formData.append('file', file);

  const res = await fetch(`${API_BASE_URL}/upload`, {
    method: 'POST',
    body: formData,
  });

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.detail || 'Failed to upload document');
  }
  return res.json();
}

export async function deleteDocument(documentId) {
  const res = await fetch(`${API_BASE_URL}/documents/${documentId}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.detail || 'Failed to delete document');
  }
  return res.json();
}

export async function queryRAG({ question, documentIds = null, documentTypes = null, tags = null, topK = null }) {
  const body = { question };
  if (documentIds && documentIds.length > 0) body.document_ids = documentIds;
  if (documentTypes && documentTypes.length > 0) body.document_types = documentTypes;
  if (tags && tags.length > 0) body.tags = tags;
  if (topK) body.top_k = parseInt(topK);

  const res = await fetch(`${API_BASE_URL}/query`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.detail || 'Failed to run search query');
  }
  return res.json();
}

export async function evaluateQuery({ question, answer, contextChunks, groundTruth = null }) {
  const params = new URLSearchParams();
  params.append('question', question);
  params.append('answer', answer);
  contextChunks.forEach(chunk => params.append('context_chunks', chunk));
  if (groundTruth) params.append('ground_truth', groundTruth);

  const res = await fetch(`${API_BASE_URL}/evaluate?${params.toString()}`, {
    method: 'POST',
  });

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.detail || 'Failed to run evaluation');
  }
  return res.json();
}