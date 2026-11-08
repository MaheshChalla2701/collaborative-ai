import { useState, useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import Icon from './Icon';
import Stage1 from './Stage1';
import Stage2 from './Stage2';
import Stage3 from './Stage3';
import './ChatInterface.css';

const SUGGESTIONS = [
  { icon: 'spark', label: 'Explore an idea', text: 'Compare quantum computing approaches' },
  { icon: 'chat', label: 'See another perspective', text: 'Explain the trolley problem' },
  { icon: 'code', label: 'Build something better', text: 'Best practices for REST APIs' },
  { icon: 'layers', label: 'Weigh the trade-offs', text: 'Pros and cons of microservices' },
];

export default function ChatInterface({ conversation, onSendMessage, isLoading, onOpenSidebar, isSidebarOpen, modelCount = 0 }) {
  const [input, setInput] = useState('');
  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  };

  useEffect(() => {
    if (conversation?.messages?.length) scrollToBottom();
  }, [conversation]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (input.trim() && !isLoading) {
      onSendMessage(input.trim());
      setInput('');
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  const handleInput = (e) => {
    setInput(e.target.value);
    const ta = textareaRef.current;
    if (ta) {
      ta.style.height = 'auto';
      ta.style.height = Math.min(ta.scrollHeight, 160) + 'px';
    }
  };

  const handleSuggestion = (text) => {
    if (!isLoading) onSendMessage(text);
  };

  const hasActiveStageLoading = conversation?.messages?.some((msg) => (
    msg.role === 'assistant' && (
      (msg.loading?.stage1 && !msg.stage1 && !msg.stage2 && !msg.stage3) ||
      (msg.loading?.stage2 && !msg.stage2 && !msg.stage3) ||
      (msg.loading?.stage3 && !msg.stage3)
    )
  )) ?? false;


  return (
    <main className="chat-interface" inert={isSidebarOpen}>
      <header className="workspace-header">
        <div className="workspace-heading"><button className="icon-button mobile-menu" onClick={onOpenSidebar} aria-label="Open navigation" aria-expanded={isSidebarOpen} aria-controls="workspace-sidebar"><Icon name="menu" /></button><span>Workspace</span><span className="header-divider">/</span><strong>{conversation?.title || 'New conversation'}</strong></div>
        <span className="council-status"><span className={isLoading ? 'status-dot is-working' : 'status-dot'} />{isLoading ? 'Thinking together' : `${modelCount} models in council`}</span>
      </header>
      <div className="messages-container">
        <div className="messages-inner">
          {!conversation?.messages?.length ? (
            <div className="empty-state">
              <span className="welcome-label eyebrow">Independent minds. Shared clarity.</span>
              <div className="empty-state-logo"><Icon name="layers" size={34} /></div>
              <h2>Good questions deserve<br /><span>more than one perspective.</span></h2>
              <p>A council of AI models explores, reviews, and refines.<br className="desktop-break" /> You get a more considered answer.</p>
              <div className="council-process" aria-label="How your council works"><span><b>01</b> Explore</span><i /><span><b>02</b> Review</span><i /><span><b>03</b> Synthesize</span></div>
              <div className="empty-suggestions">
                {SUGGESTIONS.map(s => (
                  <button key={s.text} className="suggestion-chip" disabled={isLoading} onClick={() => handleSuggestion(s.text)}>
                    <Icon name={s.icon} size={18} /><span><strong>{s.label}</strong><span>{s.text}</span></span><Icon name="chevron" size={14} />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            conversation.messages.map((msg, index) => (
              <div key={index} className="message-group">
                {msg.role === 'user' ? (
                  <div className="user-message">
                    <span className="message-label">You</span>
                    <div className="user-bubble">
                      <div className="markdown-content"><ReactMarkdown>{msg.content}</ReactMarkdown></div>
                    </div>
                  </div>
                ) : (
                  <div className="assistant-message">
                    <div className="assistant-label">
                      <span className="assistant-avatar"><Icon name="layers" size={16} /></span>
                      Collaborative AI
                    </div>

                    {/* Stage 1 */}
                    {msg.loading?.stage1 && !msg.stage1 && !msg.stage2 && !msg.stage3 && (
                      <div className="stage-loading" role="status">
                        <span className="stage-spinner" aria-hidden="true" />
                        <span className="stage-loading-copy">
                          <strong>Collecting individual responses</strong>
                          <span>Each model is answering independently</span>
                        </span>
                      </div>
                    )}
                    {msg.stage1 && <Stage1 responses={msg.stage1} />}

                    {/* Stage 2 */}
                    {msg.loading?.stage2 && !msg.stage2 && !msg.stage3 && (
                      <div className="stage-loading" role="status">
                        <span className="stage-spinner" aria-hidden="true" />
                        <span className="stage-loading-copy">
                          <strong>Running peer rankings</strong>
                          <span>Comparing responses anonymously</span>
                        </span>
                      </div>
                    )}
                    {msg.stage2 && (
                      <Stage2
                        rankings={msg.stage2}
                        labelToModel={msg.metadata?.label_to_model}
                        aggregateRankings={msg.metadata?.aggregate_rankings}
                      />
                    )}

                    {/* Stage 3 */}
                    {msg.loading?.stage3 && !msg.stage3 && (
                      <div className="stage-loading" role="status">
                        <span className="stage-spinner" aria-hidden="true" />
                        <span className="stage-loading-copy">
                          <strong>Synthesizing final answer</strong>
                          <span>Combining the strongest evidence</span>
                        </span>
                      </div>
                    )}
                    {msg.stage3 && <Stage3 finalResponse={msg.stage3} />}
                    {msg.error && <p className="chat-error" role="alert">{msg.error}</p>}
                  </div>
                )}
              </div>
            ))
          )}

          {isLoading && !hasActiveStageLoading && (
            <div className="stage-loading stage-loading-fallback" role="status">
              <span className="stage-spinner" aria-hidden="true" />
              <span className="stage-loading-copy">
                <strong>Consulting the council</strong>
                <span>Preparing the next perspective</span>
              </span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      </div>

      <div className="input-area">
        <form className="input-form" onSubmit={handleSubmit}>
          <textarea
            ref={textareaRef}
            className="message-input"
            placeholder="Ask your council anything..."
            aria-label="Message your council"
            value={input}
            onChange={handleInput}
            onKeyDown={handleKeyDown}
            disabled={isLoading}
            rows={1}
          />
          <button type="submit" className="send-button" aria-label="Send message" disabled={!input.trim() || isLoading}>
            <Icon name="arrow" size={19} />
          </button>
        </form>
        <p className="input-hint"><span>Different perspectives. One thoughtful answer.</span><span><kbd>Enter</kbd> to send &middot; <kbd>Shift + Enter</kbd> for a new line</span></p>
      </div>
    </main>
  );
}
