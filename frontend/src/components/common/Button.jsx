/**
 * Button — the single button implementation used everywhere, so
 * hover/focus/disabled states stay consistent across the app instead
 * of being redefined per-screen.
 */
export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  onClick,
  type = 'button',
  disabled = false,
  className = '',
  ...rest
}) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-accent';

  const variants = {
    primary: 'bg-accent text-white hover:bg-accent-700 active:bg-accent-700',
    secondary: 'bg-white text-primary-900 border border-primary-200 hover:bg-primary-50',
    ghost: 'bg-transparent text-primary-700 hover:bg-primary-100',
    danger: 'bg-danger text-white hover:bg-red-700',
  };

  const sizes = {
    sm: 'text-sm px-3 py-1.5',
    md: 'text-sm px-4 py-2.5',
    lg: 'text-base px-5 py-3',
  };

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
