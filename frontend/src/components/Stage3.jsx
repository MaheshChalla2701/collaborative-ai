import ReactMarkdown from 'react-markdown';
import './Stage3.css';

export default function Stage3({ finalResponse, isQualityLoading = false }) {
  if (!finalResponse) return null;

  const modelName = finalResponse.model?.split('/').pop() || finalResponse.model;
  const quality = finalResponse.quality;
  const signals = quality ? [
    ['Relevance', quality.relevance],
    ['Factual consistency', quality.factual_consistency],
    ['Completeness', quality.completeness],
    ['Council agreement', quality.council_agreement],
  ] : [];

  return (
    <div className="stage stage3">
      <h3 className="stage-title">03 &middot; Council answer</h3>
      <div className="chairman-label">Chairman · {modelName}</div>
      <div className="final-text markdown-content">
        <ReactMarkdown>{finalResponse.response}</ReactMarkdown>
      </div>
      {isQualityLoading && !quality && (
        <div className="quality-loading" role="status">
          <span className="quality-spinner" aria-hidden="true" />
          Evaluating answer quality
        </div>
      )}
      {quality && (
        <section className="quality-matrix" aria-label={`Answer quality estimate: ${quality.overall}% ${quality.level}`}>
          <div className="quality-heading">
            <div>
              <span className="quality-eyebrow">Answer quality estimate</span>
              <strong>{quality.level}</strong>
            </div>
            <span className="quality-score">{quality.overall}%</span>
          </div>
          <div className="quality-signals">
            {signals.map(([label, value]) => (
              <div className="quality-signal" key={label}>
                <span>{label}</span>
                <meter min="0" max="100" value={value} aria-label={`${label}: ${value}%`} />
                <b>{value}%</b>
              </div>
            ))}
          </div>
          <p>AI-estimated quality based on question alignment and council evidence. Verify critical facts independently.</p>
        </section>
      )}
    </div>
  );
}
