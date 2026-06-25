const CONFIDENCE_STYLES = {
  high: 'bg-green-50 text-success',
  medium: 'bg-amber-50 text-warning',
  low: 'bg-red-50 text-danger',
};

const CONFIDENCE_LABELS = {
  high: 'High confidence',
  medium: 'Medium confidence',
  low: 'Low confidence',
};

export default function ConfidenceBadge({ confidence, confidenceScore }) {
  if (!confidence) return null;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${CONFIDENCE_STYLES[confidence] || CONFIDENCE_STYLES.low}`}
    >
      {CONFIDENCE_LABELS[confidence] || 'Unknown confidence'}
      {confidenceScore != null && <span className="opacity-70">· {Math.round(confidenceScore)}%</span>}
    </span>
  );
}
