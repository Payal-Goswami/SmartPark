import Button from '../common/Button';

function buildGoogleMapsUrl(lat, lng) {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;
}

export default function NavigateButton({ latitude, longitude, className = '' }) {
  function handleClick(event) {
    event.preventDefault();
    event.stopPropagation();
    window.open(buildGoogleMapsUrl(latitude, longitude), '_blank', 'noopener,noreferrer');
  }

  return (
    <Button onClick={handleClick} className={className}>
      <NavigateIcon />
      Navigate
    </Button>
  );
}

function NavigateIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M3 11l18-8-8 18-2-8-8-2Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}
