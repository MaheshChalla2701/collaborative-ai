import { useEffect, useRef } from 'react';
import Icon from './Icon';
import ThemeControl from './ThemeControl';
import './Sidebar.css';

export default function Sidebar({ conversations, currentConversationId, onSelectConversation,
  onNewConversation, onDeleteConversation, onOpenSettings, onOpenFigures, currentUser, onSignOut,
  isOpen, onClose, isLoading }) {
  const closeButtonRef = useRef(null);
  useEffect(() => {
    if (!isOpen) return;
    const opener = document.activeElement;
    closeButtonRef.current?.focus();
    const desktop = window.matchMedia('(min-width: 761px)');
    const closeOnDesktop = event => { if (event.matches) onClose(); };
    const closeOnEscape = event => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', closeOnEscape);
    desktop.addEventListener('change', closeOnDesktop);
    return () => {
      window.removeEventListener('keydown', closeOnEscape);
      desktop.removeEventListener('change', closeOnDesktop);
      opener?.focus();
    };
  }, [isOpen, onClose]);

  const name = currentUser?.displayName || currentUser?.email?.split('@')[0] || 'Your workspace';
  return (
    <>
      {isOpen && <button className="sidebar-backdrop" aria-label="Close navigation" onClick={onClose} />}
      <aside id="workspace-sidebar" className={`sidebar ${isOpen ? 'is-open' : ''}`} aria-label="Workspace navigation">
        <div className="sidebar-header">
          <div className="sidebar-brand">
            <span className="brand-mark"><Icon name="layers" size={21} /></span>
            <div><h1>Collaborative AI</h1><span className="brand-caption">A council of minds</span></div>
            <button ref={closeButtonRef} className="icon-button sidebar-close" aria-label="Close navigation" onClick={onClose}><Icon name="close" /></button>
          </div>
          <button className="new-conversation-btn" disabled={isLoading} onClick={() => { onNewConversation(); onClose(); }}>
            <Icon name="plus" size={17} /> New conversation
          </button>
        </div>
        <nav className="conversation-list" aria-label="Conversations">
          <div className="section-label">Your conversations <span>{conversations.length.toString().padStart(2, '0')}</span></div>
          {conversations.length === 0 ? (
            <div className="no-conversations"><Icon name="chat" size={23} /><p>A little space for big ideas.</p><span>Your conversations will appear here.</span></div>
          ) : conversations.map(conv => (
            <div key={conv.id} className={`conversation-item ${conv.id === currentConversationId ? 'active' : ''}`}>
              <button className="conversation-content" disabled={isLoading} aria-current={conv.id === currentConversationId ? 'page' : undefined} onClick={() => { onSelectConversation(conv.id); onClose(); }}>
                <Icon name="chat" size={15} /><span className="conversation-title">{conv.title || 'Untitled conversation'}</span>
              </button>
              <button className="delete-btn icon-button" disabled={isLoading} aria-label={`Delete ${conv.title || 'conversation'}`} onClick={() => { if (window.confirm('Delete this conversation?')) onDeleteConversation(conv.id); }}><Icon name="close" size={14} /></button>
            </div>
          ))}
        </nav>
        <div className="sidebar-footer">
          <button className="settings-btn" onClick={() => { onClose(); onOpenSettings(); }}><Icon name="settings" /> Council settings <Icon name="chevron" size={14} /></button>
          <button className="settings-btn" onClick={() => { onClose(); onOpenFigures(); }}><Icon name="spark" /> Figure library <span className="sidebar-count">33</span></button>
          <div className="appearance-label eyebrow">Appearance</div>
          <ThemeControl />
          <div className="sidebar-profile"><span className="profile-avatar">{name.charAt(0).toUpperCase()}</span><div><strong>{name}</strong><span>Personal workspace</span></div><button className="icon-button" disabled={isLoading} onClick={onSignOut} aria-label="Sign out" title="Sign out"><Icon name="logout" size={17} /></button></div>
        </div>
      </aside>
    </>
  );
}
