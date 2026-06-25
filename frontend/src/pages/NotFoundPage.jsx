import { Link } from 'react-router-dom';
import Button from '../components/common/Button';

export default function NotFoundPage() {
  return (
    <div className="flex h-[calc(100vh-64px)] flex-col items-center justify-center px-4 text-center">
      <p className="text-sm font-medium text-primary-400">404</p>
      <h1 className="mt-2 text-xl font-semibold text-primary-900">Page not found</h1>
      <p className="mt-1 text-sm text-primary-500">The page you're looking for doesn't exist.</p>
      <Link to="/" className="mt-5">
        <Button>Back to discovery</Button>
      </Link>
    </div>
  );
}
