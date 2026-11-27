import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { PROVIDERS, MODEL_LOOKUP, VALID_MODEL_IDS, DEFAULT_CONFIG } from '../councilConfig';
import Icon from './Icon';
import ThemeControl from './ThemeControl';
import './SettingsModal.css';

const WORKSPACE_DEFAULT_MARKER = '__workspace_default__';

export default function SettingsModal({ isOpen, onClose, onSave, initialConfig }) {
  const dialogRef = useRef(null);
  const [activeTab, setActiveTab] = useState('keys');
  const [keys, setKeys] = useState(() => ({ ...DEFAULT_CONFIG.keys, ...initialConfig?.keys }));
  const [personalKeys, setPersonalKeys] = useState(() => Object.fromEntries(
    PROVIDERS.map(provider => {
      const value = initialConfig?.keys?.[provider.key] || '';
      return [provider.key, value === WORKSPACE_DEFAULT_MARKER ? '' : value];
    })
  ));
  const [keyModes, setKeyModes] = useState(() => Object.fromEntries(
    PROVIDERS.map(provider => {
      const value = initialConfig?.keys?.[provider.key] || '';
      const hasWorkspaceDefault = Boolean(initialConfig?.workspace_defaults?.[provider.key]);
      return [provider.key, hasWorkspaceDefault && (!value || value === WORKSPACE_DEFAULT_MARKER) ? 'workspace' : 'personal'];
    })
  ));
  const [showKeys, setShowKeys] = useState({});
  const [selectedModels, setSelectedModels] = useState(() => {
    const models = (initialConfig?.council_models || []).filter(m => VALID_MODEL_IDS.has(m.id));
    return models.length ? models : DEFAULT_CONFIG.council_models;
  });
  const [masterModel, setMasterModel] = useState(() => {
    const master = initialConfig?.master_model;
    return master && VALID_MODEL_IDS.has(master.id) ? master : DEFAULT_CONFIG.master_model;
  });
  const [saveStatus, setSaveStatus] = useState('idle');
  const [closing, setClosing] = useState(false);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (isOpen && !dialog.open) dialog.showModal();
    return () => dialog.close();
  }, [isOpen]);

  const handleKeyChange = (provider, value) => {
    setPersonalKeys(prev => ({ ...prev, [provider]: value }));
    setKeys(prev => ({ ...prev, [provider]: value }));
  };
  const handleKeyModeChange = (provider, mode) => {
    setKeyModes(prev => ({ ...prev, [provider]: mode }));
    setShowKeys(prev => ({ ...prev, [provider]: false }));
    setKeys(prev => ({
      ...prev,
      [provider]: mode === 'workspace' ? WORKSPACE_DEFAULT_MARKER : personalKeys[provider] || '',
    }));
  };
  const toggleShowKey = (provider) => setShowKeys(prev => ({ ...prev, [provider]: !prev[provider] }));

  const handleModelToggle = (provider, modelId) => {
    const isSelected = selectedModels.some(m => m.id === modelId);
    if (isSelected) {
      setSelectedModels(selectedModels.filter(m => m.id !== modelId));
      if (masterModel?.id === modelId) setMasterModel(null);
    } else {
      setSelectedModels([...selectedModels, { id: modelId, provider }]);
    }
  };

  const canSave = selectedModels.length > 0
    && masterModel
    && selectedModels.every(model => Boolean(keys[model.provider]?.trim()));

  const settingsPayload = useMemo(() => ({
    keys,
    workspace_defaults: initialConfig?.workspace_defaults || {},
    council_models: selectedModels,
    master_model: masterModel,
  }), [keys, initialConfig?.workspace_defaults, selectedModels, masterModel]);
  const serializedPayload = useMemo(() => JSON.stringify(settingsPayload), [settingsPayload]);
  const lastSavedPayloadRef = useRef(serializedPayload);
  const saveRevisionRef = useRef(0);

  const persistSettings = useCallback(async (payload, serialized) => {
    const revision = ++saveRevisionRef.current;
    setSaveStatus('saving');
    setSaveError('');
    try {
      await onSave(payload);
      if (revision === saveRevisionRef.current) {
        lastSavedPayloadRef.current = serialized;
        setSaveStatus('saved');
      }
      return true;
    } catch {
      if (revision === saveRevisionRef.current) {
        setSaveStatus('error');
        setSaveError('Could not save your settings. Please try again.');
      }
      return false;
    }
  }, [onSave]);

  useEffect(() => {
    if (!canSave || serializedPayload === lastSavedPayloadRef.current) return undefined;

    const timer = window.setTimeout(() => {
      void persistSettings(settingsPayload, serializedPayload);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [canSave, persistSettings, serializedPayload, settingsPayload]);

  const handleClose = useCallback(async () => {
    if (closing) return;
    if (serializedPayload === lastSavedPayloadRef.current) {
      onClose();
      return;
    }
    if (!canSave) {
      setSaveError('Select council models, a master model, and required API keys before closing.');
      return;
    }

    setClosing(true);
    const saved = await persistSettings(settingsPayload, serializedPayload);
    setClosing(false);
    if (saved) onClose();
  }, [canSave, closing, onClose, persistSettings, serializedPayload, settingsPayload]);

  return (
    <dialog ref={dialogRef} className="sm-modal" aria-labelledby="settings-title" onCancel={event => { event.preventDefault(); void handleClose(); }} onClick={event => { if (event.target === event.currentTarget) void handleClose(); }}>
      <div className="sm-shell">

        {/* Header */}
        <div className="sm-header">
          <div className="sm-header-left">
            <div className="sm-header-icon"><Icon name="settings" size={21} /></div>
            <div>
              <h2 id="settings-title" className="sm-title">Council settings</h2>
              <p className="sm-subtitle">Set up your AI council</p>
            </div>
          </div>
          <button className="sm-close icon-button" aria-label="Close settings" disabled={closing} onClick={() => void handleClose()}><Icon name="close" /></button>
        </div>

        {/* Tab Navigation */}
        <div className="sm-tabs">
          <button className={`sm-tab ${activeTab === 'keys' ? 'active' : ''}`} aria-pressed={activeTab === 'keys'} onClick={() => setActiveTab('keys')}>
            API keys
          </button>
          <button className={`sm-tab ${activeTab === 'council' ? 'active' : ''}`} aria-pressed={activeTab === 'council'} onClick={() => setActiveTab('council')}>
            Council models
          </button>
          <button className={`sm-tab ${activeTab === 'master' ? 'active' : ''}`} aria-pressed={activeTab === 'master'} onClick={() => setActiveTab('master')}>
            Master model
          </button>
        </div>

        <div className="sm-appearance"><div><strong>Appearance</strong><span>Make this space your own.</span></div><ThemeControl /></div>

        {/* Content */}
        <div className="sm-content">

          {/* Tab: API Keys */}
          {activeTab === 'keys' && (
            <div className="sm-panel">
              <p className="sm-panel-desc">Use secure workspace defaults or connect your own provider keys. Workspace keys stay on the backend and can never be viewed or copied here; personal keys are saved to your account.</p>
              <div className="sm-providers-list">
                {PROVIDERS.map(provider => {
                  const workspaceAvailable = Boolean(initialConfig?.workspace_defaults?.[provider.key]);
                  const usesWorkspace = workspaceAvailable && keyModes[provider.key] === 'workspace';
                  const hasKey = usesWorkspace || Boolean(keys[provider.key]?.trim());
                  return (
                    <div key={provider.key} className={`sm-provider-card ${hasKey ? 'has-key' : ''}`}>
                    <div className="sm-provider-card-header">
                      <span className="sm-provider-icon">{provider.label.charAt(0)}</span>
                      <div className="sm-provider-info">
                        <span className="sm-provider-name">{provider.label}</span>
                        <span className="sm-provider-desc">{provider.description}</span>
                      </div>
                      {hasKey && <span className="sm-connected-badge">{usesWorkspace ? 'Workspace default' : 'Personal key'}</span>}
                    </div>
                    {workspaceAvailable && (
                      <div className="sm-key-mode" role="radiogroup" aria-label={`${provider.label} key source`}>
                        <button
                          type="button"
                          role="radio"
                          aria-checked={usesWorkspace}
                          className={usesWorkspace ? 'active' : ''}
                          onClick={() => handleKeyModeChange(provider.key, 'workspace')}
                        >
                          <strong>Workspace default</strong>
                          <span>Managed securely</span>
                        </button>
                        <button
                          type="button"
                          role="radio"
                          aria-checked={!usesWorkspace}
                          className={!usesWorkspace ? 'active' : ''}
                          onClick={() => handleKeyModeChange(provider.key, 'personal')}
                        >
                          <strong>My API key</strong>
                          <span>Use a personal key</span>
                        </button>
                      </div>
                    )}
                    {usesWorkspace ? (
                      <div className="sm-workspace-key-note">
                        <Icon name="layers" size={16} />
                        <span><strong>Ready to use</strong>The secret key stays on the server and is never sent to your browser.</span>
                      </div>
                    ) : (
                      <div className="sm-key-input-row">
                      <div className="sm-key-input-wrap">
                        <input
                          aria-label={`${provider.label} API key`}
                          autoComplete="off"
                          spellCheck={false}
                          type={showKeys[provider.key] ? 'text' : 'password'}
                          value={personalKeys[provider.key]}
                          onChange={e => handleKeyChange(provider.key, e.target.value)}
                          placeholder={provider.placeholder}
                          className="sm-key-input"
                        />
                        <button
                          type="button"
                          className="sm-eye-btn"
                          onClick={() => toggleShowKey(provider.key)}
                          aria-label={`${showKeys[provider.key] ? 'Hide' : 'Show'} ${provider.label} API key`}
                          title={showKeys[provider.key] ? 'Hide' : 'Show'}
                        >
                          {showKeys[provider.key] ? (
                            // Eye-off (hide)
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>
                              <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>
                              <line x1="1" y1="1" x2="23" y2="23"/>
                            </svg>
                          ) : (
                            // Eye (show)
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                              <circle cx="12" cy="12" r="3"/>
                            </svg>
                          )}
                        </button>
                      </div>
                      <a href={provider.docsUrl} target="_blank" rel="noopener noreferrer" className="sm-get-key-link">
                        Get key ↗
                      </a>
                      </div>
                    )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Tab: Council Models */}
          {activeTab === 'council' && (
            <div className="sm-panel">
              <p className="sm-panel-desc">Pick which models form the council. They will each independently answer your query before debating.</p>
              {selectedModels.length > 0 && (
                <div className="sm-selected-summary">
                  <span>{selectedModels.length} model{selectedModels.length > 1 ? 's' : ''} selected</span>
                  <button className="sm-clear-btn" onClick={() => { setSelectedModels([]); setMasterModel(null); }}>Clear all</button>
                </div>
              )}
              {PROVIDERS.map(provider => {
                const hasKey = keys[provider.key]?.trim();
                return (
                  <div key={provider.key} className={`sm-model-section ${!hasKey ? 'locked' : ''}`}>
                    <div className="sm-model-section-header">
                      <span className="sm-model-section-icon">{provider.label.charAt(0)}</span>
                      <span className="sm-model-section-label">{provider.label}</span>
                      {!hasKey && <span className="sm-lock-badge">Add key to unlock</span>}
                    </div>
                    <div className="sm-model-grid">
                      {provider.models.map(model => {
                        const isChecked = selectedModels.some(m => m.id === model.id);
                        return (
                          <label
                            key={model.id}
                            className={`sm-model-card ${isChecked ? 'selected' : ''} ${!hasKey ? 'disabled' : ''}`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              disabled={!hasKey}
                              onChange={() => handleModelToggle(provider.key, model.id)}
                              className="sm-model-checkbox"
                            />
                            <div className="sm-model-card-body">
                              <span className="sm-model-card-name">{model.name}</span>
                              <div className="sm-model-card-meta">
                                <span className={`sm-tier-badge tier-${model.tier.toLowerCase()}`}>{model.tier}</span>
                                <span className="sm-context-badge">{model.context}</span>
                              </div>
                            </div>
                            {isChecked && <span className="sm-check-icon">✓</span>}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Tab: Master Model */}
          {activeTab === 'master' && (
            <div className="sm-panel">
              <p className="sm-panel-desc">The Master model reads all council responses and synthesizes the final answer. It should be the most capable model.</p>
              {selectedModels.length === 0 ? (
                <div className="sm-empty-state">
                  <div className="sm-empty-icon"><Icon name="layers" size={32} /></div>
                  <p>You haven't selected any council models yet.</p>
                  <button className="sm-goto-btn" onClick={() => setActiveTab('council')}>→ Go to Council tab</button>
                </div>
              ) : (
                <div className="sm-master-grid">
                  {selectedModels.map(m => {
                    const info = MODEL_LOOKUP[m.id];
                    if (!info) return null;
                    const providerInfo = PROVIDERS.find(p => p.key === m.provider);
                    const isMaster = masterModel?.id === m.id;
                    return (
                      <button
                        type="button"
                        aria-pressed={isMaster}
                        key={m.id}
                        className={`sm-master-card ${isMaster ? 'selected' : ''}`}
                        onClick={() => setMasterModel(isMaster ? null : m)}
                      >
                        <span className="sm-master-card-icon">{providerInfo?.label.charAt(0)}</span>
                        <span className="sm-master-card-body">
                          <span className="sm-master-card-name">{info.name}</span>
                          <span className="sm-master-card-provider">{providerInfo?.label}</span>
                        </span>
                        {isMaster && <span className="sm-crown">&#10003;</span>}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {saveError && <p className="sm-save-error" role="alert">{saveError}</p>}

        {/* Footer */}
        <div className="sm-footer">
          <div className="sm-footer-status">
            {canSave
              ? <span className="sm-status-ok">
                  {saveStatus === 'saving' || closing
                    ? 'Saving automatically...'
                    : saveStatus === 'saved'
                        ? 'Saved automatically'
                        : `Changes save automatically · ${selectedModels.length} council models · Master: ${MODEL_LOOKUP[masterModel?.id]?.name}`}
                </span>
              : <span className="sm-status-warn">Add required API keys, select council models, and choose a master model</span>
            }
          </div>
          <div className="sm-footer-actions">
            <button className="sm-save-btn" disabled={closing} onClick={() => void handleClose()}>
              {closing ? 'Saving...' : 'Done'}
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
