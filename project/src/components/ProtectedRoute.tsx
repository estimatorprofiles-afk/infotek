import { useAuth } from '../contexts/AuthContext';
import { AlertCircle } from 'lucide-react';

type ProtectedRouteProps = {
  children: React.ReactNode;
  requireAdmin?: boolean;
};

export function ProtectedRoute({ children, requireAdmin = false }: ProtectedRouteProps) {
  const { profile } = useAuth();

  if (!profile) {
    return null;
  }

  if (profile.is_blocked) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-white rounded-xl shadow-lg p-8 text-center">
          <div className="bg-red-100 rounded-full p-4 w-16 h-16 mx-auto mb-4">
            <AlertCircle className="w-8 h-8 text-red-600" />
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Account Blocked</h2>
          <p className="text-gray-600">
            Your account has been blocked. Please contact an administrator for assistance.
          </p>
        </div>
      </div>
    );
  }

  if (profile.account_expires_at) {
    const expiresAt = new Date(profile.account_expires_at);
    const now = new Date();

    if (expiresAt < now) {
      return (
        <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
          <div className="max-w-md w-full bg-white rounded-xl shadow-lg p-8 text-center">
            <div className="bg-yellow-100 rounded-full p-4 w-16 h-16 mx-auto mb-4">
              <AlertCircle className="w-8 h-8 text-yellow-600" />
            </div>
            <h2 className="text-2xl font-bold text-gray-900 mb-2">Account Expired</h2>
            <p className="text-gray-600 mb-4">
              Your account expired on {expiresAt.toLocaleDateString()} at{' '}
              {expiresAt.toLocaleTimeString()}.
            </p>
            <p className="text-gray-600">
              Please contact an administrator to renew your subscription.
            </p>
          </div>
        </div>
      );
    }
  }

  if (requireAdmin && !profile.is_admin) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-white rounded-xl shadow-lg p-8 text-center">
          <div className="bg-red-100 rounded-full p-4 w-16 h-16 mx-auto mb-4">
            <AlertCircle className="w-8 h-8 text-red-600" />
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Access Denied</h2>
          <p className="text-gray-600">
            You do not have permission to access this page. Admin privileges are required.
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
