import { useState, useEffect, useRef, useCallback } from 'react';
import Sidebar from './components/Sidebar';
import ChatInterface from './components/ChatInterface';
import SettingsModal from './components/SettingsModal';
import { DEFAULT_CONFIG, VALID_MODEL_IDS } from './councilConfig';
import AuthPage from './components/AuthPage';
import Icon from './components/Icon';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { api, setTokenGetter } from './api';
import './App.css';

// ── Inner app (requires auth) ─────────────────────────────────────────────────

function AppInner() {
  const { currentUser, userSettings, getIdToken, signOut, refreshSettings } = useAuth();

  const [conversations, setConversations]             = useState([]);
  const [currentConversationId, setCurrentConversationId] = useState(null);
  const [currentConversation, setCurrentConversation] = useState(null);
  const [isLoading, setIsLoading]                     = useState(false);
  const [isSettingsOpen, setIsSettingsOpen]           = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const closeSidebar = useCallback(() => setIsSidebarOpen(false), []);
  const skipNextLoadRef = useRef(false);

  const savedCouncilModels = (userSettings?.council_models || [])
    .filter(model => VALID_MODEL_IDS.has(model.id));
  const configuredCouncilModels = savedCouncilModels.length > 0
    ? savedCouncilModels
    : DEFAULT_CONFIG.council_models;
  const configuredMasterModel = userSettings?.master_model
    && VALID_MODEL_IDS.has(userSettings.master_model.id)
    && configuredCouncilModels.some(model => model.id === userSettings.master_model.id)
      ? userSettings.master_model
      : configuredCouncilModels.some(model => model.id === DEFAULT_CONFIG.master_model.id)
        ? DEFAULT_CONFIG.master_model
        : configuredCouncilModels[0];
  const appConfig = {
    ...DEFAULT_CONFIG,
    council_models: configuredCouncilModels,
    master_model: configuredMasterModel,
    keys: { ...DEFAULT_CONFIG.keys, ...(userSettings?.keys || {}) },
    workspace_defaults: userSettings?.workspace_defaults || {},
  };

  const loadConversations = useCallback(async () => {
    try { setConversations(await api.listConversations()); }
    catch (e) { console.error('Failed to load conversations:', e); }
  }, []);

  // Inject token getter into api module
  useEffect(() => {
    setTokenGetter(getIdToken);
  }, [getIdToken]);

  // Load conversations for this user on mount
  useEffect(() => {
    if (!currentUser) return;
    let cancelled = false;
    api.listConversations()
      .then(items => { if (!cancelled) setConversations(items); })
      .catch(error => console.error('Failed to load conversations:', error));
    return () => { cancelled = true; };
  }, [currentUser]);

  // Load conversation details when selected
  useEffect(() => {
    if (currentConversationId) {
      if (skipNextLoadRef.current) { skipNextLoadRef.current = false; return; }
      let cancelled = false;
      api.getConversation(currentConversationId)
        .then(conversation => { if (!cancelled) setCurrentConversation(conversation); })
        .catch(error => console.error('Failed to load conversation:', error));
      return () => { cancelled = true; };
    }
  }, [currentConversationId]);

  const hasValidConfig = appConfig?.council_models?.length > 0
    && appConfig?.master_model
    && Boolean(appConfig.keys?.[appConfig.master_model.provider]?.trim())
    && appConfig.council_models.some(model => Boolean(appConfig.keys?.[model.provider]?.trim()));

  const handleNewConversation = () => {
    setCurrentConversationId(null);
    setCurrentConversation(null);
  };

  const handleSelectConversation = (id) => setCurrentConversationId(id);

  const handleDeleteConversation = async (id) => {
    try {
      await api.deleteConversation(id);
      setConversations(prev => prev.filter(c => c.id !== id));
      if (currentConversationId === id) {
        setCurrentConversationId(null);
        setCurrentConversation(null);
      }
    } catch (e) { console.error('Failed to delete conversation:', e); }
  };

  const handleSaveSettings = useCallback(async (config) => {
    try {
      await api.saveUserSettings(config);
      await refreshSettings();
    } catch (e) {
      console.warn('Failed to save settings to cloud, saved locally:', e);
    }
  }, [refreshSettings]);

  const handleSendMessage = async (content) => {
    if (!hasValidConfig) return;
    setIsLoading(true);
    try {
      let convId = currentConversationId;
      if (!convId) {
        const newConv = await api.createConversation();
        convId = newConv.id;
        setConversations(prev => [{ id: newConv.id, created_at: newConv.created_at, message_count: 0 }, ...prev]);
        skipNextLoadRef.current = true;
        setCurrentConversationId(convId);
        setCurrentConversation({ ...newConv, messages: [] });
      }

      const userMessage = { role: 'user', content };
      setCurrentConversation(prev => ({ ...prev, messages: [...prev.messages, userMessage] }));

      const assistantMessage = {
        role: 'assistant', stage1: null, stage2: null, stage3: null, metadata: null,
        loading: { stage1: false, stage2: false, stage3: false, quality: false },
      };
      setCurrentConversation(prev => ({ ...prev, messages: [...prev.messages, assistantMessage] }));

      await api.sendMessageStream(convId, content, appConfig, (eventType, event) => {
        const update = (updater) => setCurrentConversation(prev => {
          const messages = [...prev.messages];
          messages[messages.length - 1] = updater({ ...messages[messages.length - 1] });
          return { ...prev, messages };
        });

        switch (eventType) {
          case 'stage1_start':    update(m => ({ ...m, loading: { ...m.loading, stage1: true } })); break;
          case 'stage1_complete': update(m => ({ ...m, stage1: event.data, loading: { ...m.loading, stage1: false } })); break;
          case 'stage2_start':    update(m => ({ ...m, loading: { ...m.loading, stage2: true } })); break;
          case 'stage2_complete': update(m => ({ ...m, stage2: event.data, metadata: event.metadata, loading: { ...m.loading, stage1: false, stage2: false } })); break;
          case 'stage3_start':    update(m => ({ ...m, loading: { ...m.loading, stage1: false, stage2: false, stage3: true } })); break;
          case 'stage3_complete': update(m => ({ ...m, stage3: event.data, loading: { stage1: false, stage2: false, stage3: false, quality: false } })); break;
          case 'quality_start':   update(m => ({ ...m, loading: { ...m.loading, quality: true } })); break;
          case 'quality_complete': update(m => ({
            ...m,
            stage3: event.data ? { ...m.stage3, quality: event.data } : m.stage3,
            loading: { ...m.loading, quality: false },
          })); break;
          case 'title_complete':  loadConversations(); break;
          case 'complete':        loadConversations(); setIsLoading(false); break;
          case 'error':
            console.error('Stream error:', event.message);
            update(m => ({ ...m, error: event.message, loading: { stage1: false, stage2: false, stage3: false, quality: false } }));
            setIsLoading(false);
            break;
          default: break;
        }
      });
    } catch (error) {
      console.error('Failed to send message:', error);
      setCurrentConversation(prev => {
        const messages = [...(prev?.messages || [])];
        const assistant = messages[messages.length - 1];
        if (assistant?.role === 'assistant') {
          messages[messages.length - 1] = {
            ...assistant,
            error: error.message || 'The council stream ended unexpectedly. Please try again.',
            loading: { stage1: false, stage2: false, stage3: false, quality: false },
          };
        }
        return { ...prev, messages };
      });
      setIsLoading(false);
    }
  };

  const handleEnhancePrompt = (content) => api.enhancePrompt(content, appConfig);

  return (
    <div className="app">
      <Sidebar
        isOpen={isSidebarOpen}
        onClose={closeSidebar}
        isLoading={isLoading}
        conversations={conversations}
        currentConversationId={currentConversationId}
        onSelectConversation={handleSelectConversation}
        onNewConversation={handleNewConversation}
        onDeleteConversation={handleDeleteConversation}
        onOpenSettings={() => setIsSettingsOpen(true)}
        currentUser={currentUser}
        onSignOut={signOut}
      />
      <ChatInterface
        onOpenSidebar={() => setIsSidebarOpen(true)}
        isSidebarOpen={isSidebarOpen}
        modelCount={appConfig.council_models.length}
        conversation={currentConversation}
        onSendMessage={handleSendMessage}
        onEnhancePrompt={handleEnhancePrompt}
        isLoading={isLoading}
      />
      {!hasValidConfig && (
        <div className="configuration-notice">
          <h2>Configuration Required</h2>
          <p>Please open settings and configure your API keys and models.</p>
          <button
            onClick={() => setIsSettingsOpen(true)}>Open Settings</button>
        </div>
      )}
      {isSettingsOpen && <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        initialConfig={appConfig}
        onSave={handleSaveSettings}
      />}
    </div>
  );
}

// ── Root with auth routing ────────────────────────────────────────────────────

function AppRoot() {
  const { currentUser, loading } = useAuth();
  const [showSlowNotice, setShowSlowNotice] = useState(false);
  const [forceContinue, setForceContinue] = useState(false);

  useEffect(() => {
    if (loading) {
      const timer = setTimeout(() => setShowSlowNotice(true), 1500);
      return () => clearTimeout(timer);
    }
    setShowSlowNotice(false);
  }, [loading]);

  if (loading && !forceContinue) {
    return (
      <div className="app-loading" role="status">
        <span className="brand-mark"><Icon name="layers" size={24} /></span>
        <span>Opening your workspace...</span>
        {showSlowNotice && (
          <button
            type="button"
            className="app-loading-skip"
            onClick={() => setForceContinue(true)}
          >
            Taking longer than expected? Continue →
          </button>
        )}
      </div>
    );
  }

  return currentUser ? <AppInner /> : <AuthPage />;
}

// ── Export wrapped with AuthProvider ─────────────────────────────────────────

export default function App() {
  return (
    <AuthProvider>
      <AppRoot />
    </AuthProvider>
  );
}
