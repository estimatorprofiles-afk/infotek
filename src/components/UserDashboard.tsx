import { useState, useEffect } from 'react';
import { supabase, Domain } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { Globe, Clock, AlertCircle, LogOut } from 'lucide-react';

export function UserDashboard() {
  const { profile, signOut } = useAuth();
  const [domains, setDomains] = useState<Domain[]>([]);
  const [unassignedDomains, setUnassignedDomains] = useState<Domain[]>([]);
  const [loading, setLoading] = useState(true);
  const [timeRemaining, setTimeRemaining] = useState('');

  useEffect(() => {
    fetchUserDomains();
  }, [profile]);

  useEffect(() => {
    if (profile?.account_expires_at) {
      const interval = setInterval(() => {
        updateTimeRemaining();
      }, 1000);

      updateTimeRemaining();

      return () => clearInterval(interval);
    }
  }, [profile?.account_expires_at]);

  const updateTimeRemaining = () => {
    if (!profile?.account_expires_at) return;

    const now = new Date();
    const expiresAt = new Date(profile.account_expires_at);
    const diff = expiresAt.getTime() - now.getTime();

    if (diff <= 0) {
      setTimeRemaining('Expired');
      return;
    }

    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((diff % (1000 * 60)) / 1000);

    if (days > 0) {
      setTimeRemaining(`${days}d ${hours}h ${minutes}m`);
    } else if (hours > 0) {
      setTimeRemaining(`${hours}h ${minutes}m ${seconds}s`);
    } else {
      setTimeRemaining(`${minutes}m ${seconds}s`);
    }
  };

  const fetchUserDomains = async () => {
    if (!profile?.id) return;

    setLoading(true);

    const { data: userDomains } = await supabase
      .from('user_domains')
      .select('domain_id')
      .eq('user_id', profile.id);

    const assignedDomainIds = userDomains?.map((ud) => ud.domain_id) || [];

    if (assignedDomainIds.length > 0) {
      const { data: domainsData } = await supabase
        .from('domains')
        .select('*')
        .in('id', assignedDomainIds);

      if (domainsData) setDomains(domainsData);
    }

    const { data: allDomains } = await supabase
      .from('domains')
      .select('*')
      .order('created_at', { ascending: false });

    if (allDomains) {
      const unassigned = allDomains.filter(
        (domain) => !assignedDomainIds.includes(domain.id)
      );
      setUnassignedDomains(unassigned);
    }

    setLoading(false);
  };

  const isExpired = () => {
    if (!profile?.account_expires_at) return false;
    return new Date(profile.account_expires_at) < new Date();
  };

  const isExpiringSoon = () => {
    if (!profile?.account_expires_at) return false;
    const expiresAt = new Date(profile.account_expires_at);
    const now = new Date();
    const diff = expiresAt.getTime() - now.getTime();
    const hoursRemaining = diff / (1000 * 60 * 60);
    return hoursRemaining > 0 && hoursRemaining < 24;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-xl text-gray-600">Loading...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900">
      <div className="bg-white/10 backdrop-blur-sm border-b border-white/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <h1 className="text-2xl font-bold text-white">My Dashboard</h1>
            <button
              onClick={() => signOut()}
              className="flex items-center gap-2 px-4 py-2 text-white hover:bg-white/10 rounded-lg transition-colors"
            >
              <LogOut className="w-5 h-5" />
              Sign Out
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid md:grid-cols-2 gap-6 mb-8">
          <div className="bg-white rounded-xl shadow-lg p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="bg-blue-100 rounded-full p-3">
                <Clock className="w-6 h-6 text-blue-600" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Account Status</h2>
                <p className="text-sm text-gray-600">Your subscription details</p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-gray-700">Username:</span>
                <span className="font-medium text-gray-900">{profile?.username || 'N/A'}</span>
              </div>

              <div className="flex justify-between items-center">
                <span className="text-gray-700">Device ID:</span>
                <span className="font-mono text-xs font-medium text-gray-900 bg-gray-100 px-2 py-1 rounded">
                  {profile?.active_device_id || 'Not set'}
                </span>
              </div>

              {profile?.account_expires_at && (
                <>
                  <div className="flex justify-between items-center">
                    <span className="text-gray-700">Expires:</span>
                    <span className="font-medium text-gray-900">
                      {new Date(profile.account_expires_at).toLocaleDateString()} at{' '}
                      {new Date(profile.account_expires_at).toLocaleTimeString()}
                    </span>
                  </div>

                  <div className="pt-3 border-t">
                    <div className="flex items-center justify-between">
                      <span className="text-gray-700">Time Remaining:</span>
                      <span
                        className={`font-bold text-lg ${
                          isExpired()
                            ? 'text-red-600'
                            : isExpiringSoon()
                            ? 'text-yellow-600'
                            : 'text-green-600'
                        }`}
                      >
                        {timeRemaining}
                      </span>
                    </div>
                  </div>
                </>
              )}

              {!profile?.account_expires_at && (
                <div className="text-center py-2 text-gray-600">No expiration set</div>
              )}

              {isExpired() && (
                <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2">
                  <AlertCircle className="w-5 h-5 text-red-600 mt-0.5" />
                  <div className="text-sm text-red-800">
                    Your account has expired. Please contact an administrator to renew.
                  </div>
                </div>
              )}

              {isExpiringSoon() && !isExpired() && (
                <div className="mt-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg flex items-start gap-2">
                  <AlertCircle className="w-5 h-5 text-yellow-600 mt-0.5" />
                  <div className="text-sm text-yellow-800">
                    Your account is expiring soon. Please renew to continue access.
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="bg-white rounded-xl shadow-lg p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="bg-green-100 rounded-full p-3">
                <Globe className="w-6 h-6 text-green-600" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Assigned Apps</h2>
                <p className="text-sm text-gray-600">Apps you have access to</p>
              </div>
            </div>

            <div className="text-3xl font-bold text-gray-900 mb-2">{domains.length}</div>
            <p className="text-sm text-gray-600">Total apps assigned</p>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-lg overflow-hidden">
          <div className="p-6 border-b bg-gradient-to-r from-blue-50 to-blue-100">
            <h2 className="text-xl font-bold text-gray-900">Your Apps</h2>
            <p className="text-sm text-gray-600 mt-1">
              Apps available for your account
            </p>
          </div>

          {domains.length === 0 ? (
            <div className="p-12 text-center">
              <Globe className="w-16 h-16 text-gray-300 mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-gray-900 mb-2">No Apps Assigned</h3>
              <p className="text-gray-600">
                Contact your administrator to get apps assigned to your account.
              </p>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4 p-6">
              {domains.map((domain) => (
                <div
                  key={domain.id}
                  className="border-2 border-green-500 rounded-lg overflow-hidden hover:shadow-md transition-all bg-green-50 flex flex-col"
                >
                  {domain.image_url && (
                    <img
                      src={domain.image_url}
                      alt={domain.display_name || domain.name}
                      className="w-full h-48 object-cover"
                    />
                  )}
                  <div className="p-4 flex-1 flex flex-col">
                    <div className="flex items-start gap-3 flex-1">
                      <div className="bg-green-100 rounded-lg p-2">
                        <Globe className="w-5 h-5 text-green-600" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="font-semibold text-gray-900 truncate">{domain.display_name || domain.name}</h3>
                          <span className="text-xs bg-green-500 text-white px-2 py-0.5 rounded-full font-medium">
                            Active
                          </span>
                        </div>
                        {domain.description && (
                          <p className="text-sm text-gray-600 mt-1 line-clamp-2">
                            {domain.description}
                          </p>
                        )}
                        <p className="text-xs text-gray-500 mt-2">
                          Added: {new Date(domain.created_at).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                    <a
                      href={domain.name.startsWith('http') ? domain.name : `https://${domain.name}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-4 w-full bg-green-600 hover:bg-green-700 text-white font-medium py-2 px-4 rounded-lg transition-colors text-center"
                    >
                      Open App
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {unassignedDomains.length > 0 && (
          <div className="bg-white rounded-xl shadow-lg overflow-hidden mt-6">
            <div className="p-6 border-b bg-gradient-to-r from-gray-50 to-gray-100">
              <h2 className="text-xl font-bold text-gray-900">Available Apps</h2>
              <p className="text-sm text-gray-600 mt-1">
                Apps not yet assigned to your account
              </p>
            </div>

            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4 p-6">
              {unassignedDomains.map((domain) => (
                <div
                  key={domain.id}
                  className="border border-gray-300 rounded-lg overflow-hidden hover:shadow-md transition-all opacity-60"
                >
                  {domain.image_url && (
                    <div className="relative">
                      <img
                        src={domain.image_url}
                        alt={domain.display_name || domain.name}
                        className="w-full h-48 object-cover grayscale"
                      />
                      <div className="absolute inset-0 bg-gray-900/20" />
                    </div>
                  )}
                  <div className="p-4 bg-gray-50">
                    <div className="flex items-start gap-3">
                      <div className="bg-gray-200 rounded-lg p-2">
                        <Globe className="w-5 h-5 text-gray-500" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="font-semibold text-gray-700 truncate">{domain.display_name || domain.name}</h3>
                          <span className="text-xs bg-gray-400 text-white px-2 py-0.5 rounded-full font-medium">
                            Locked
                          </span>
                        </div>
                        {domain.description && (
                          <p className="text-sm text-gray-500 mt-1 line-clamp-2">
                            {domain.description}
                          </p>
                        )}
                        <p className="text-xs text-gray-400 mt-2">
                          Contact admin to get access
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
