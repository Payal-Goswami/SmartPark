import Button from './Button';

export default function EmptyState({ title = 'Nothing here yet', description, actionLabel, onAction }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-card border border-dashed border-primary-200 bg-white px-6 py-12 text-center">
      <h3 className="text-sm font-semibold text-primary-900">{title}</h3>
      {description && <p className="mt-1.5 text-sm text-primary-500">{description}</p>}
      {actionLabel && onAction && (
        <Button variant="secondary" size="sm" onClick={onAction} className="mt-4">
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
