/**
 * API client for the LLM Council backend.
 * All requests include a Firebase ID token in the Authorization header.
 */

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8001';

// Token getter injected by AuthContext
let _getToken = null;
export function setTokenGetter(fn) { _getToken = fn; }

async function authHeaders() {
  const token = _getToken ? await _getToken() : null;
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

// Resilient fetch wrapper with timeout and mixed-content guards
async function fetchWithTimeout(url, options = {}, timeoutMs = 4000) {
  const isHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';
  const isHttpTarget = url.startsWith('http://');

  // Prevent mixed content browser hangs on HTTPS hosts
  if (isHttps && isHttpTarget) {
    console.warn(`[API] Insecure HTTP call to ${url} prevented on HTTPS deployment.`);
    throw new Error('Mixed Content: Cannot make unencrypted HTTP requests from an HTTPS deployment.');
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      ...options,
      signal: options.signal || controller.signal,
    });
    return response;
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new Error(`Request timed out after ${timeoutMs}ms`);
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

export const api = {

  // ── User Settings ──────────────────────────────────────────────────────────

  async getUserSettings(token) {
    let cached = null;
    try {
      const raw = localStorage.getItem('collaborative_ai_user_settings');
      if (raw) cached = JSON.parse(raw);
    } catch {}

    try {
      const response = await fetchWithTimeout(`${API_BASE}/api/settings`, {
        headers: { Authorization: `Bearer ${token}` },
      }, 2500);

      if (!response.ok) return cached || { keys: {}, workspace_defaults: {}, council_models: [], master_model: null };
      const data = await response.json();
      try {
        localStorage.setItem('collaborative_ai_user_settings', JSON.stringify(data));
      } catch {}
      return data;
    } catch (err) {
      console.warn('Backend settings unavailable, using local cache:', err.message);
      return cached || { keys: {}, workspace_defaults: {}, council_models: [], master_model: null };
    }
  },

  async saveUserSettings(settings) {
    try {
      localStorage.setItem('collaborative_ai_user_settings', JSON.stringify(settings));
    } catch {}

    try {
      const response = await fetchWithTimeout(`${API_BASE}/api/settings`, {
        method: 'PUT',
        headers: await authHeaders(),
        body: JSON.stringify(settings),
      }, 4000);
      if (!response.ok) throw new Error('Failed to save settings to server');
      return response.json();
    } catch (err) {
      console.warn('Backend settings sync skipped, saved locally:', err.message);
      return settings;
    }
  },

  // ── Conversations ──────────────────────────────────────────────────────────

  async listConversations() {
    try {
      const response = await fetchWithTimeout(`${API_BASE}/api/conversations`, {
        headers: await authHeaders(),
      }, 3000);
      if (!response.ok) return [];
      return response.json();
    } catch (err) {
      console.warn('Could not list conversations:', err.message);
      return [];
    }
  },

  async createConversation() {
    const response = await fetchWithTimeout(`${API_BASE}/api/conversations`, {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify({}),
    }, 5000);
    if (!response.ok) throw new Error('Failed to create conversation');
    return response.json();
  },

  async getConversation(conversationId) {
    const response = await fetchWithTimeout(`${API_BASE}/api/conversations/${conversationId}`, {
      headers: await authHeaders(),
    }, 5000);
    if (!response.ok) throw new Error('Failed to get conversation');
    return response.json();
  },

  async deleteConversation(conversationId) {
    const response = await fetchWithTimeout(`${API_BASE}/api/conversations/${conversationId}`, {
      method: 'DELETE',
      headers: await authHeaders(),
    }, 5000);
    if (!response.ok) throw new Error('Failed to delete conversation');
    return response.json();
  },

  // ── Streaming message ──────────────────────────────────────────────────────

  async enhancePrompt(content, config) {
    const response = await fetchWithTimeout(`${API_BASE}/api/prompts/enhance`, {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify({ content, config }),
    }, 90000);

    if (!response.ok) {
      let message = 'Could not enhance the prompt. Please try again.';
      try {
        const errorBody = await response.json();
        if (errorBody?.detail) message = errorBody.detail;
      } catch {
        // Some upstream failures do not include a JSON response body.
      }
      throw new Error(message);
    }

    const data = await response.json();
    if (!data?.enhanced_prompt?.trim()) throw new Error('The model returned an empty enhanced prompt.');
    return data.enhanced_prompt.trim();
  },

  async sendMessageStream(conversationId, content, config, onEvent) {
    const isHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';
    if (isHttps && (API_BASE.startsWith('http://localhost') || API_BASE.startsWith('http://127.0.0.1'))) {
      throw new Error(
        'Cannot connect to http://localhost from an HTTPS deployment. Please set VITE_API_URL in your Vercel Project Settings to your deployed backend URL.'
      );
    }

    const response = await fetch(
      `${API_BASE}/api/conversations/${conversationId}/message/stream`,
      {
        method: 'POST',
        headers: await authHeaders(),
        body: JSON.stringify({ content, config }),
      }
    );

    if (!response.ok) {
      let errDetail = 'Failed to send message';
      try {
        const errorBody = await response.json();
        if (errorBody?.detail) errDetail = errorBody.detail;
      } catch {}
      throw new Error(errDetail);
    }

    if (!response.body) throw new Error('The council returned an empty stream');

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let receivedTerminalEvent = false;

    const processEvent = (block) => {
      const data = block
        .split(/\r?\n/)
        .filter(line => line.startsWith('data: '))
        .map(line => line.slice(6))
        .join('\n');
      if (!data) return;
      const event = JSON.parse(data);
      onEvent(event.type, event);
      if (event.type === 'complete' || event.type === 'error') receivedTerminalEvent = true;
    };

    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        buffer += decoder.decode();
        break;
      }

      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() || '';
      for (const block of blocks) {
        try { processEvent(block); }
        catch (e) { console.error('Failed to parse SSE event:', e); }
      }
    }

    if (buffer.trim()) {
      try { processEvent(buffer); }
      catch (e) { console.error('Failed to parse SSE event:', e); }
    }
    if (!receivedTerminalEvent) throw new Error('The council stream ended unexpectedly. Please try again.');
  },

  // ── Memory ─────────────────────────────────────────────────────────────────

  async getMemory() {
    try {
      const response = await fetchWithTimeout(`${API_BASE}/api/memory`, {
        headers: await authHeaders(),
      }, 3000);
      if (!response.ok) return { memory: '' };
      return response.json();
    } catch {
      return { memory: '' };
    }
  },

  async clearMemory() {
    try {
      const response = await fetchWithTimeout(`${API_BASE}/api/memory`, {
        method: 'DELETE',
        headers: await authHeaders(),
      }, 3000);
      if (!response.ok) throw new Error('Failed to clear memory');
      return response.json();
    } catch {
      return { success: true };
    }
  },
};
