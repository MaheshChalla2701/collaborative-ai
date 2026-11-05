import { useState, useEffect, useRef } from 'react';
import './CouncilShowcase.css';

const STAGES = [
  {
    id: 1,
    tag: 'STAGE 01',
    name: 'Diverge',
    title: 'Parallel Multi-Model Generation',
    desc: 'Each AI model analyzes your prompt independently with zero cross-contamination.',
    badge: '3 Parallel Streams Active',
    items: [
      {
        icon: '⚡',
        name: 'Groq',
        spec: 'Llama 3.3 & GPT-OSS',
        role: 'Instant inference & first-principles logic',
        meta: '450 tok/s',
      },
      {
        icon: '✨',
        name: 'Gemini 2.5',
        spec: 'Google DeepMind',
        role: 'Factual grounding & 1M context analysis',
        meta: 'High recall',
      },
      {
        icon: '🔀',
        name: 'Nemotron',
        spec: '550B Ultra',
        role: 'Nuanced trade-offs & edge cases',
        meta: 'Deep reasoning',
      },
    ],
  },
  {
    id: 2,
    tag: 'STAGE 02',
    name: 'Debate',
    title: 'Double-Blind Peer Review',
    desc: 'Models rigorously critique and rank each other anonymously. Self-votes are excluded.',
    badge: 'Bias-Free Leaderboard',
    ranking: [
      {
        rank: '#1',
        label: 'Response B',
        model: 'Gemini 2.5 Flash',
        score: '1.2 avg rank',
        verdict: 'Highest factual accuracy & complete citations',
        top: true,
      },
      {
        rank: '#2',
        label: 'Response A',
        model: 'Groq GPT-OSS',
        score: '1.8 avg rank',
        verdict: 'Strong direct answer with concise summary',
      },
      {
        rank: '#3',
        label: 'Response C',
        model: 'Nemotron 550B',
        score: '2.4 avg rank',
        verdict: 'Detailed analysis of secondary constraints',
      },
    ],
  },
  {
    id: 3,
    tag: 'STAGE 03',
    name: 'Synthesize',
    title: 'Chairman Synthesis & Consensus',
    desc: 'The Chairman model reviews all arguments and peer rankings to deliver the final answer.',
    badge: 'Verified Council Consensus',
    synthesis: {
      chairman: 'Council Chairman',
      model: 'Gemini 2.5 Flash',
      quote:
        '“By cross-referencing all 3 model perspectives and the peer rankings, the council resolved discrepancies and unified the strongest insights into a verified, authoritative conclusion.”',
      checks: [
        'Conflicting claims cross-verified',
        'Consensus weighted by peer rank',
        'Single synthesized answer',
      ],
    },
  },
];

export default function CouncilShowcase() {
  const [activeStage, setActiveStage] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const intervalRef = useRef(null);
  const DURATION = 4800; // ms per stage

  useEffect(() => {
    if (isPaused) return;

    const start = Date.now();
    intervalRef.current = setInterval(() => {
      const elapsed = Date.now() - start;
      const pct = Math.min((elapsed / DURATION) * 100, 100);
      setProgress(pct);

      if (elapsed >= DURATION) {
        setActiveStage(prev => (prev + 1) % STAGES.length);
        setProgress(0);
      }
    }, 40);

    return () => clearInterval(intervalRef.current);
  }, [activeStage, isPaused]);

  const selectStage = (index) => {
    setActiveStage(index);
    setProgress(0);
  };

  const current = STAGES[activeStage];

  return (
    <div
      className="council-showcase"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      role="region"
      aria-label="Interactive Council Pipeline Demonstration"
    >
      {/* Top control bar */}
      <div className="cs-topbar">
        <div className="cs-topbar-left">
          <span className="cs-dot cs-dot-red" />
          <span className="cs-dot cs-dot-yellow" />
          <span className="cs-dot cs-dot-green" />
          <span className="cs-label">COUNCIL PIPELINE</span>
        </div>
        <div className="cs-tabs">
          {STAGES.map((stage, idx) => (
            <button
              key={stage.id}
              type="button"
              className={`cs-tab ${activeStage === idx ? 'is-active' : ''}`}
              onClick={() => selectStage(idx)}
            >
              <span className="cs-tab-num">{stage.id}</span>
              <span className="cs-tab-name">{stage.name}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Main card body */}
      <div className="cs-body">
        {/* Stage 1: Diverge */}
        {activeStage === 0 && (
          <div className="cs-stage cs-stage-1">
            <div className="cs-header-row">
              <div>
                <span className="cs-tag">{current.tag} · INDEPENDENT MINDS</span>
                <h4 className="cs-title">{current.title}</h4>
              </div>
              <span className="cs-badge cs-badge-active">
                <span className="cs-pulse-dot" />
                {current.badge}
              </span>
            </div>
            <div className="cs-models-grid">
              {current.items.map((m, i) => (
                <div key={i} className="cs-model-card">
                  <div className="cs-model-head">
                    <span className="cs-model-icon">{m.icon}</span>
                    <div>
                      <span className="cs-model-name">{m.name}</span>
                      <span className="cs-model-spec">{m.spec}</span>
                    </div>
                    <span className="cs-model-meta">{m.meta}</span>
                  </div>
                  <p className="cs-model-role">{m.role}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Stage 2: Debate */}
        {activeStage === 1 && (
          <div className="cs-stage cs-stage-2">
            <div className="cs-header-row">
              <div>
                <span className="cs-tag">{current.tag} · DOUBLE-BLIND</span>
                <h4 className="cs-title">{current.title}</h4>
              </div>
              <span className="cs-badge cs-badge-consensus">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                </svg>
                {current.badge}
              </span>
            </div>
            <div className="cs-ranking-list">
              {current.ranking.map((r, i) => (
                <div key={i} className={`cs-rank-row ${r.top ? 'is-winner' : ''}`}>
                  <span className="cs-rank-pos">{r.rank}</span>
                  <div className="cs-rank-info">
                    <div className="cs-rank-topline">
                      <span className="cs-rank-label">{r.label}</span>
                      <span className="cs-rank-arrow">→</span>
                      <span className="cs-rank-model">{r.model}</span>
                      <span className="cs-rank-score">{r.score}</span>
                    </div>
                    <span className="cs-rank-verdict">{r.verdict}</span>
                  </div>
                  {r.top && <span className="cs-crown-pill">Top Consensus</span>}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Stage 3: Synthesize */}
        {activeStage === 2 && (
          <div className="cs-stage cs-stage-3">
            <div className="cs-header-row">
              <div>
                <span className="cs-tag">{current.tag} · FINAL SYNTHESIS</span>
                <h4 className="cs-title">{current.title}</h4>
              </div>
              <span className="cs-badge cs-badge-verified">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M20 6L9 17l-5-5" />
                </svg>
                {current.badge}
              </span>
            </div>
            <div className="cs-synthesis-card">
              <div className="cs-synthesis-head">
                <span className="cs-chairman-avatar">👑</span>
                <div>
                  <span className="cs-chairman-title">{current.synthesis.chairman}</span>
                  <span className="cs-chairman-model">{current.synthesis.model}</span>
                </div>
              </div>
              <p className="cs-synthesis-quote">{current.synthesis.quote}</p>
              <div className="cs-synthesis-checks">
                {current.synthesis.checks.map((chk, i) => (
                  <span key={i} className="cs-check-pill">
                    ✓ {chk}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Progress timeline bar at bottom */}
      <div className="cs-timeline" aria-hidden="true">
        <div className="cs-timeline-bar" style={{ width: `${progress}%` }} />
      </div>
    </div>
  );
}
