import { lazy, Suspense, useState, useEffect, useRef, useCallback } from 'react';
import Sidebar from './components/Sidebar';
import ChatInterface from './components/ChatInterface';
import SettingsModal from './components/SettingsModal';
import { DEFAULT_CONFIG } from './councilConfig';
import AuthPage from './components/AuthPage';
import Icon from './components/Icon';
const FigureGallery = lazy(() => import('./components/FigureGallery'));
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
  const [isFigureGalleryOpen, setIsFigureGalleryOpen] = useState(false);
  const closeSidebar = useCallback(() => setIsSidebarOpen(false), []);
  const skipNextLoadRef = useRef(false);

  const appConfig = userSettings?.council_models?.length > 0 && userSettings?.master_model
    ? { ...DEFAULT_CONFIG, ...userSettings, keys: { ...DEFAULT_CONFIG.keys, ...userSettings.keys } }
    : DEFAULT_CONFIG;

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

  const hasValidConfig = appConfig?.council_models?.length > 0 && appConfig?.master_model;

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

  const handleSaveSettings = async (config) => {
    try {
      await api.saveUserSettings(config);
      await refreshSettings();
    } catch (e) {
      console.error('Failed to save settings to cloud:', e);
      throw e;
    }
  };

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
        loading: { stage1: false, stage2: false, stage3: false },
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
          case 'stage2_complete': update(m => ({ ...m, stage2: event.data, metadata: event.metadata, loading: { ...m.loading, stage2: false } })); break;
          case 'stage3_start':    update(m => ({ ...m, loading: { ...m.loading, stage3: true } })); break;
          case 'stage3_complete': update(m => ({ ...m, stage3: event.data, loading: { ...m.loading, stage3: false } })); break;
          case 'title_complete':  loadConversations(); break;
          case 'complete':        loadConversations(); setIsLoading(false); break;
          case 'error':           console.error('Stream error:', event.message); setIsLoading(false); break;
          default: break;
        }
      });
    } catch (error) {
      console.error('Failed to send message:', error);
      setCurrentConversation(prev => ({ ...prev, messages: prev.messages.slice(0, -2) }));
      setIsLoading(false);
    }
  };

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
        onOpenFigures={() => setIsFigureGalleryOpen(true)}
        currentUser={currentUser}
        onSignOut={signOut}
      />
      <ChatInterface
        onOpenSidebar={() => setIsSidebarOpen(true)}
        isSidebarOpen={isSidebarOpen}
        modelCount={appConfig.council_models.length}
        conversation={currentConversation}
        onSendMessage={handleSendMessage}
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
      <Suspense fallback={null}><FigureGallery isOpen={isFigureGalleryOpen} onClose={() => setIsFigureGalleryOpen(false)} /></Suspense>
    </div>
  );
}

// ── Root with auth routing ────────────────────────────────────────────────────

function AppRoot() {
  const { currentUser, loading } = useAuth();

  if (loading) {
    return (
      <div className="app-loading" role="status">
        <span className="brand-mark"><Icon name="layers" size={24} /></span>
        <span>Opening your workspace...</span>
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
