import Button from '../ui/Button';

// Shown instead of an endless "Loading..." when the dashboard request fails
export default function DashboardLoadError({ onRetry, isRetrying }) {
    return (
        <div className="py-20 text-center" role="alert">
            <p className="text-gray-700 font-semibold">Could not load the dashboard</p>
            <p className="text-gray-500 text-sm mt-1 mb-4">
                Check your internet connection and try again. If it keeps happening, contact support.
            </p>
            <Button variant="outline" size="sm" onClick={onRetry} disabled={isRetrying}>
                {isRetrying ? 'Trying again...' : 'Try again'}
            </Button>
        </div>
    );
}
