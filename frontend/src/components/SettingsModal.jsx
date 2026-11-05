import React, { useState, useEffect } from 'react';
import './SettingsModal.css';

const PROVIDERS = [
  {
    key: 'groq',
    label: 'Groq',
    placeholder: 'gsk_...',
    description: 'Ultra-fast inference. Best free tier.',
    icon: '⚡',
    docsUrl: 'https://console.groq.com/keys',
    models: [
      { id: 'openai/gpt-oss-20b', name: 'GPT-OSS 20B', tier: 'Free', context: '131K' },
      { id: 'openai/gpt-oss-120b', name: 'GPT-OSS 120B', tier: 'Free', context: '131K' },
      { id: 'qwen/qwen3.8-27b', name: 'Qwen 3.8 27B', tier: 'Free', context: '131K' },
    ]
  },
  {
    key: 'gemini',
    label: 'Google Gemini',
    placeholder: 'AIza...',
    description: 'Multimodal intelligence from Google.',
    icon: '✨',
    docsUrl: 'https://aistudio.google.com/app/apikey',
    models: [
      { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash', tier: 'Free', context: '1M' },
      { id: 'gemini-2.5-flash-lite', name: 'Gemini 2.5 Flash-Lite', tier: 'Free', context: '1M' },
      { id: 'gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash-Lite', tier: 'Free', context: '1M' },
    ]
  },
  {
    key: 'cerebras',
    label: 'Cerebras',
    placeholder: 'csk_...',
    description: 'Blazing fast inference on WSE-3 chips. (Requires active billing)',
    icon: '🧠',
    docsUrl: 'https://cloud.cerebras.ai/',
    models: [
      { id: 'gpt-oss-120b', name: 'GPT-OSS 120B', tier: 'Paid/Quota', context: '32K' },
      { id: 'qwen-3.8-27b', name: 'Qwen 3.8 27B', tier: 'Paid/Quota', context: '32K' },
    ]
  },
  {
    key: 'openrouter',
    label: 'OpenRouter',
    placeholder: 'sk-or-...',
    description: 'Access hundreds of models via one API.',
    icon: '🔀',
    docsUrl: 'https://openrouter.ai/keys',
    models: [
      { id: 'nvidia/nemotron-3-ultra-550b-a55b:free', name: 'Nemotron 3 Ultra 550B', tier: 'Free', context: '976K' },
      { id: 'nvidia/nemotron-3.5-lightning:free', name: 'Nemotron 3.5 Lightning', tier: 'Free', context: '976K' },
      { id: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free', name: 'Nemotron 3 Nano Omni', tier: 'Free', context: '250K' },
      { id: 'recursive/flint-v1.0:free', name: 'Recursive Flint v1', tier: 'Free', context: '256K' },
    ]
  }
];

// Flat lookup map: modelId -> { ...modelInfo, providerKey, providerLabel }
const MODEL_LOOKUP = {};
PROVIDERS.forEach(p => p.models.forEach(m => { MODEL_LOOKUP[m.id] = { ...m, providerKey: p.key, providerLabel: p.label }; }));

// Set of all valid model IDs in the current PROVIDERS list
const VALID_MODEL_IDS = new Set(Object.keys(MODEL_LOOKUP));

// ── Default API keys (from environment variables if present) ─────────────────
const DEFAULT_KEYS = {
  groq:        import.meta.env.VITE_DEFAULT_GROQ_KEY || '',
  gemini:      import.meta.env.VITE_DEFAULT_GEMINI_KEY || '',
  cerebras:    import.meta.env.VITE_DEFAULT_CEREBRAS_KEY || '',
  openrouter:  import.meta.env.VITE_DEFAULT_OPENROUTER_KEY || '',
};

// Default council: verified free models that respond reliably
const DEFAULT_COUNCIL_MODELS = [
  { id: 'openai/gpt-oss-20b',                   provider: 'groq' },
  { id: 'gemini-2.5-flash',                     provider: 'gemini' },
  { id: 'nvidia/nemotron-3-ultra-550b-a55b:free', provider: 'openrouter' },
];

// Default master: Gemini 2.5 Flash (fast synthesis, 1M context, high reasoning)
const DEFAULT_MASTER_MODEL = { id: 'gemini-2.5-flash', provider: 'gemini' };

export const DEFAULT_CONFIG = {
  keys: DEFAULT_KEYS,
  council_models: DEFAULT_COUNCIL_MODELS,
  master_model: DEFAULT_MASTER_MODEL,
};

export default function SettingsModal({ isOpen, onClose, onSave, initialConfig }) {
  const [activeTab, setActiveTab] = useState('keys');
  const [keys, setKeys] = useState(DEFAULT_KEYS);
  const [showKeys, setShowKeys] = useState({ groq: false, gemini: false, cerebras: false, openrouter: false });
  const [selectedModels, setSelectedModels] = useState(DEFAULT_COUNCIL_MODELS);
  const [masterModel, setMasterModel] = useState(DEFAULT_MASTER_MODEL);

  useEffect(() => {
    if (isOpen) {
      if (initialConfig && (initialConfig.council_models?.length > 0 || Object.values(initialConfig.keys || {}).some(v => v))) {
        // User has saved settings — load them (merging defaults for any missing keys)
        const mergedKeys = { ...DEFAULT_KEYS, ...initialConfig.keys };
        setKeys(mergedKeys);
        // Filter out any stale model IDs that no longer exist in the current PROVIDERS list.
        // This prevents old localStorage data (from previous app versions with different models)
        // from silently inflating the council and sending invalid model IDs to the backend.
        const validCouncilModels = (initialConfig.council_models || []).filter(
          m => VALID_MODEL_IDS.has(m.id)
        );
        setSelectedModels(validCouncilModels.length > 0 ? validCouncilModels : DEFAULT_COUNCIL_MODELS);
        // Also validate the master model
        const savedMaster = initialConfig.master_model;
        const validMaster = savedMaster && VALID_MODEL_IDS.has(savedMaster.id) ? savedMaster : null;
        setMasterModel(validMaster ?? DEFAULT_MASTER_MODEL);
      } else {
        // First-time / no saved config — load defaults
        setKeys(DEFAULT_KEYS);
        setSelectedModels(DEFAULT_COUNCIL_MODELS);
        setMasterModel(DEFAULT_MASTER_MODEL);
      }
    }
  }, [isOpen, initialConfig]);

  if (!isOpen) return null;

  const handleKeyChange = (provider, value) => setKeys(prev => ({ ...prev, [provider]: value }));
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

  const handleSave = () => {
    onSave({ keys, council_models: selectedModels, master_model: masterModel });
    onClose();
  };

  const canSave = selectedModels.length > 0 && masterModel;

  return (
    <div className="sm-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="sm-modal">

        {/* Header */}
        <div className="sm-header">
          <div className="sm-header-left">
            <div className="sm-header-icon">⚙</div>
            <div>
              <h2 className="sm-title">Configuration</h2>
              <p className="sm-subtitle">Set up your AI council</p>
            </div>
          </div>
          <button className="sm-close" onClick={onClose}>✕</button>
        </div>

        {/* Tab Navigation */}
        <div className="sm-tabs">
          <button className={`sm-tab ${activeTab === 'keys' ? 'active' : ''}`} onClick={() => setActiveTab('keys')}>
            <span className="sm-tab-icon">🔑</span> API Keys
          </button>
          <button className={`sm-tab ${activeTab === 'council' ? 'active' : ''}`} onClick={() => setActiveTab('council')}>
            <span className="sm-tab-icon">🏛</span> Council
          </button>
          <button className={`sm-tab ${activeTab === 'master' ? 'active' : ''}`} onClick={() => setActiveTab('master')}>
            <span className="sm-tab-icon">👑</span> Master
          </button>
        </div>

        {/* Content */}
        <div className="sm-content">

          {/* Tab: API Keys */}
          {activeTab === 'keys' && (
            <div className="sm-panel">
              <p className="sm-panel-desc">Enter API keys for each provider you want to use. They are stored only in your browser and never sent to our servers.</p>
              <div className="sm-providers-list">
                {PROVIDERS.map(provider => (
                  <div key={provider.key} className={`sm-provider-card ${keys[provider.key] ? 'has-key' : ''}`}>
                    <div className="sm-provider-card-header">
                      <span className="sm-provider-icon">{provider.icon}</span>
                      <div className="sm-provider-info">
                        <span className="sm-provider-name">{provider.label}</span>
                        <span className="sm-provider-desc">{provider.description}</span>
                      </div>
                      {keys[provider.key] && <span className="sm-connected-badge">● Connected</span>}
                    </div>
                    <div className="sm-key-input-row">
                      <div className="sm-key-input-wrap">
                        <input
                          type={showKeys[provider.key] ? 'text' : 'password'}
                          value={keys[provider.key]}
                          onChange={e => handleKeyChange(provider.key, e.target.value)}
                          placeholder={provider.placeholder}
                          className="sm-key-input"
                        />
                        <button
                          type="button"
                          className="sm-eye-btn"
                          onClick={() => toggleShowKey(provider.key)}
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
                  </div>
                ))}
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
                      <span className="sm-model-section-icon">{provider.icon}</span>
                      <span className="sm-model-section-label">{provider.label}</span>
                      {!hasKey && <span className="sm-lock-badge">🔒 Add key to unlock</span>}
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
                  <div className="sm-empty-icon">🏛</div>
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
                      <div
                        key={m.id}
                        className={`sm-master-card ${isMaster ? 'selected' : ''}`}
                        onClick={() => setMasterModel(isMaster ? null : m)}
                      >
                        <div className="sm-master-card-icon">{providerInfo?.icon}</div>
                        <div className="sm-master-card-body">
                          <span className="sm-master-card-name">{info.name}</span>
                          <span className="sm-master-card-provider">{providerInfo?.label}</span>
                        </div>
                        {isMaster && <span className="sm-crown">👑</span>}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="sm-footer">
          <div className="sm-footer-status">
            {canSave
              ? <span className="sm-status-ok">✓ {selectedModels.length} council models · Master: {MODEL_LOOKUP[masterModel?.id]?.name}</span>
              : <span className="sm-status-warn">Select council models and a master model to save</span>
            }
          </div>
          <div className="sm-footer-actions">
            <button className="sm-cancel-btn" onClick={onClose}>Cancel</button>
            <button className="sm-save-btn" onClick={handleSave} disabled={!canSave}>
              Save Configuration
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
