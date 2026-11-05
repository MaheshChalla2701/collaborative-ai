export const PROVIDERS = [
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
export const MODEL_LOOKUP = {};
PROVIDERS.forEach(p => p.models.forEach(m => { MODEL_LOOKUP[m.id] = { ...m, providerKey: p.key, providerLabel: p.label }; }));

// Set of all valid model IDs in the current PROVIDERS list
export const VALID_MODEL_IDS = new Set(Object.keys(MODEL_LOOKUP));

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

