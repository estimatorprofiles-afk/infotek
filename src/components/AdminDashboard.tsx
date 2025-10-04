import { useState, useEffect } from 'react';
import { supabase, Profile, Domain } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { Users, Globe, Plus, Trash2, Ban, Clock, LogOut, ShieldOff, ShieldCheck, Pencil, Smartphone, Search } from 'lucide-react';

type UserWithDomains = Profile & {
  domains?: Domain[];
  creator_username?: string;
};

export function AdminDashboard() {
  const { signOut, profile } = useAuth();
  const [users, setUsers] = useState<UserWithDomains[]>([]);
  const [domains, setDomains] = useState<Domain[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'users' | 'domains' | 'activity'>('users');
  const [searchQuery, setSearchQuery] = useState('');

  const [showUserModal, setShowUserModal] = useState(false);
  const [showDomainModal, setShowDomainModal] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserDuration, setNewUserDuration] = useState('trial');
  const [newUserIsAdmin, setNewUserIsAdmin] = useState(false);
  const [newUserDomains, setNewUserDomains] = useState<string[]>([]);
  const [newDomainName, setNewDomainName] = useState('');
  const [newDomainDisplayName, setNewDomainDisplayName] = useState('');
  const [newDomainDesc, setNewDomainDesc] = useState('');
  const [newDomainImage, setNewDomainImage] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [userToDelete, setUserToDelete] = useState<{ id: string; username: string } | null>(null);
  const [userToRelease, setUserToRelease] = useState<{ id: string; username: string } | null>(null);
  const [newAdminDomains, setNewAdminDomains] = useState<string[]>([]);
  const [availableDomains, setAvailableDomains] = useState<Domain[]>([]);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingUser, setEditingUser] = useState<UserWithDomains | null>(null);
  const [editUsername, setEditUsername] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [editDuration, setEditDuration] = useState('trial');
  const [editUserDomains, setEditUserDomains] = useState<string[]>([]);
  const [editAdminDomains, setEditAdminDomains] = useState<string[]>([]);

  useEffect(() => {
    fetchData();

    const interval = setInterval(() => {
      fetchData();
    }, 90000);

    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    fetchAvailableDomains();
  }, [profile]);

  const fetchData = async () => {
    setLoading(true);
    await Promise.all([fetchUsers(), fetchDomains()]);
    setLoading(false);
  };

  const fetchUsers = async () => {
    if (!profile) return;

    let query = supabase
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false });

    if (!profile.super_admin && profile.is_admin) {
      query = query.eq('created_by', profile.id);
    }

    const { data: profilesData } = await query;

    if (profilesData) {
      const usersWithDomains = await Promise.all(
        profilesData.map(async (userProfile) => {
          const { data: userDomains } = await supabase
            .from('user_domains')
            .select('domain_id')
            .eq('user_id', userProfile.id);

          let creator_username = undefined;
          if (userProfile.created_by) {
            const { data: creatorData } = await supabase
              .from('profiles')
              .select('username')
              .eq('id', userProfile.created_by)
              .maybeSingle();

            creator_username = creatorData?.username;
          }

          if (userDomains && userDomains.length > 0) {
            const domainIds = userDomains.map((ud) => ud.domain_id);
            const { data: domainsData } = await supabase
              .from('domains')
              .select('*')
              .in('id', domainIds);

            return { ...userProfile, domains: domainsData || [], creator_username };
          }

          return { ...userProfile, domains: [], creator_username };
        })
      );

      setUsers(usersWithDomains);
    }
  };

  const fetchDomains = async () => {
    const { data } = await supabase
      .from('domains')
      .select('*')
      .order('created_at', { ascending: false });

    if (data) setDomains(data);
  };

  const fetchAvailableDomains = async () => {
    if (!profile) return;

    if (profile.super_admin) {
      const { data } = await supabase
        .from('domains')
        .select('*')
        .order('created_at', { ascending: false });
      if (data) setAvailableDomains(data);
    } else if (profile.is_admin) {
      const { data: adminDomainData } = await supabase
        .from('admin_domains')
        .select('domain_id')
        .eq('admin_id', profile.id);

      if (adminDomainData && adminDomainData.length > 0) {
        const domainIds = adminDomainData.map(ad => ad.domain_id);
        const { data: domainsData } = await supabase
          .from('domains')
          .select('*')
          .in('id', domainIds)
          .order('created_at', { ascending: false });
        if (domainsData) setAvailableDomains(domainsData);
      } else {
        setAvailableDomains([]);
      }
    }
  };

  const calculateExpiration = (duration: string): string | null => {
    const now = new Date();
    switch (duration) {
      case 'trial':
        now.setHours(now.getHours() + 1);
        return now.toISOString();
      case '1month':
        now.setMonth(now.getMonth() + 1);
        return now.toISOString();
      case '3months':
        now.setMonth(now.getMonth() + 3);
        return now.toISOString();
      case '6months':
        now.setMonth(now.getMonth() + 6);
        return now.toISOString();
      case '12months':
        now.setFullYear(now.getFullYear() + 1);
        return now.toISOString();
      default:
        return null;
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('No active session');

      const apiUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/create-user`;

      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: newUsername,
          password: newUserPassword,
          isAdmin: newUserIsAdmin,
          accountDuration: newUserDuration,
          domainIds: newUserDomains,
          adminDomainIds: newAdminDomains,
          createdBy: profile?.id,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Failed to create user');
      }

      setShowUserModal(false);
      setNewUsername('');
      setNewUserPassword('');
      setNewUserDuration('trial');
      setNewUserIsAdmin(false);
      setNewUserDomains([]);
      setNewAdminDomains([]);
      fetchUsers();
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Failed to create user');
    }
  };

  const handleCreateDomain = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      setUploading(true);
      let imageUrl = '';

      if (newDomainImage) {
        const fileExt = newDomainImage.name.split('.').pop();
        const fileName = `${Math.random().toString(36).substring(2)}-${Date.now()}.${fileExt}`;
        const filePath = `${fileName}`;

        const { error: uploadError } = await supabase.storage
          .from('domain-images')
          .upload(filePath, newDomainImage);

        if (uploadError) throw uploadError;

        const { data: urlData } = supabase.storage
          .from('domain-images')
          .getPublicUrl(filePath);

        imageUrl = urlData.publicUrl;
      }

      const { error } = await supabase
        .from('domains')
        .insert([{
          name: newDomainName,
          display_name: newDomainDisplayName,
          description: newDomainDesc,
          image_url: imageUrl
        }]);

      if (error) throw error;

      setShowDomainModal(false);
      setNewDomainName('');
      setNewDomainDisplayName('');
      setNewDomainDesc('');
      setNewDomainImage(null);
      fetchDomains();
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Failed to create domain');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteUser = async (userId: string, username: string) => {
    setUserToDelete({ id: userId, username });
  };

  const handleReleaseDevice = async (userId: string, username: string) => {
    setUserToRelease({ id: userId, username });
  };

  const confirmReleaseDevice = async () => {
    if (!userToRelease) return;

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('No active session');

      const apiUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/release-device`;
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ userId: userToRelease.id })
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Failed to release device');
      }

      setUserToRelease(null);
      fetchUsers();
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Failed to release device');
    }
  };

  const confirmDeleteUser = async () => {
    if (!userToDelete) return;

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('No active session');

      const apiUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/delete-user`;

      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ userId: userToDelete.id }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Failed to delete user');
      }

      setUserToDelete(null);
      fetchUsers();
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Failed to delete user');
    }
  };

  const handleBlockUser = async (userId: string, currentBlockStatus: boolean) => {
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ is_blocked: !currentBlockStatus })
        .eq('id', userId);

      if (error) throw error;
      fetchUsers();
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Failed to update user');
    }
  };

  const handleDeleteDomain = async (domainId: string) => {
    if (!confirm('Are you sure you want to delete this domain?')) return;

    try {
      const { error } = await supabase.from('domains').delete().eq('id', domainId);
      if (error) throw error;
      fetchDomains();
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Failed to delete domain');
    }
  };

  const handleAssignDomain = async (domainId: string) => {
    if (!selectedUserId) return;

    try {
      if (!profile?.super_admin && !availableDomains.find(d => d.id === domainId)) {
        alert('You do not have permission to assign this domain');
        return;
      }

      const { error } = await supabase
        .from('user_domains')
        .insert([{ user_id: selectedUserId, domain_id: domainId }]);

      if (error) throw error;
      setShowAssignModal(false);
      setSelectedUserId(null);
      fetchUsers();
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Failed to assign domain');
    }
  };

  const handleUnassignDomain = async (userId: string, domainId: string) => {
    try {
      const { error } = await supabase
        .from('user_domains')
        .delete()
        .eq('user_id', userId)
        .eq('domain_id', domainId);

      if (error) throw error;
      fetchUsers();
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Failed to unassign domain');
    }
  };

  const handleEditUser = async (user: UserWithDomains) => {
    setEditingUser(user);
    setEditUsername(user.username || '');
    setEditPassword('');

    const userDomainIds = user.domains?.map(d => d.id) || [];
    setEditUserDomains(userDomainIds);

    if (user.is_admin && !user.super_admin) {
      const { data: adminDomainData } = await supabase
        .from('admin_domains')
        .select('domain_id')
        .eq('admin_id', user.id);

      const adminDomainIds = adminDomainData?.map(ad => ad.domain_id) || [];
      setEditAdminDomains(adminDomainIds);
    } else {
      setEditAdminDomains([]);
    }

    if (user.account_expires_at) {
      const expiresAt = new Date(user.account_expires_at);
      const now = new Date();
      const diffMs = expiresAt.getTime() - now.getTime();
      const diffHours = diffMs / (1000 * 60 * 60);

      if (diffHours <= 2) {
        setEditDuration('trial');
      } else {
        const diffMonths = Math.round(diffHours / (24 * 30));
        if (diffMonths <= 1) setEditDuration('1month');
        else if (diffMonths <= 3) setEditDuration('3months');
        else if (diffMonths <= 6) setEditDuration('6months');
        else setEditDuration('12months');
      }
    } else {
      setEditDuration('trial');
    }

    setShowEditModal(true);
  };

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;

    try {
      const updateData: any = {};

      if (editUsername && editUsername !== editingUser.username) {
        const { error: updateError } = await supabase
          .from('profiles')
          .update({ username: editUsername })
          .eq('id', editingUser.id);

        if (updateError) throw new Error(`Failed to update username: ${updateError.message}`);
      }

      if (editPassword && editPassword.length >= 6) {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) throw new Error('No active session');

        const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/update-user-password`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${session.access_token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            userId: editingUser.id,
            newPassword: editPassword,
          }),
        });

        if (!response.ok) {
          const result = await response.json();
          throw new Error(result.error || 'Failed to update password');
        }
      }

      if (!editingUser.is_admin) {
        const expiresAt = calculateExpiration(editDuration);
        const { error: expirationError } = await supabase
          .from('profiles')
          .update({ account_expires_at: expiresAt })
          .eq('id', editingUser.id);

        if (expirationError) throw new Error(`Failed to update expiration: ${expirationError.message}`);

        const currentDomainIds = editingUser.domains?.map(d => d.id) || [];
        const domainsToAdd = editUserDomains.filter(id => !currentDomainIds.includes(id));
        const domainsToRemove = currentDomainIds.filter(id => !editUserDomains.includes(id));

        for (const domainId of domainsToRemove) {
          await supabase
            .from('user_domains')
            .delete()
            .eq('user_id', editingUser.id)
            .eq('domain_id', domainId);
        }

        for (const domainId of domainsToAdd) {
          await supabase
            .from('user_domains')
            .insert({ user_id: editingUser.id, domain_id: domainId });
        }
      }

      if (editingUser.is_admin && !editingUser.super_admin && profile?.super_admin) {
        const { data: currentAdminDomains } = await supabase
          .from('admin_domains')
          .select('domain_id')
          .eq('admin_id', editingUser.id);

        const currentAdminDomainIds = currentAdminDomains?.map(ad => ad.domain_id) || [];
        const domainsToAdd = editAdminDomains.filter(id => !currentAdminDomainIds.includes(id));
        const domainsToRemove = currentAdminDomainIds.filter(id => !editAdminDomains.includes(id));

        for (const domainId of domainsToRemove) {
          await supabase
            .from('admin_domains')
            .delete()
            .eq('admin_id', editingUser.id)
            .eq('domain_id', domainId);
        }

        for (const domainId of domainsToAdd) {
          await supabase
            .from('admin_domains')
            .insert({ admin_id: editingUser.id, domain_id: domainId });
        }
      }

      setShowEditModal(false);
      setEditingUser(null);
      fetchUsers();
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Failed to update user');
    }
  };

  const formatExpiration = (dateStr: string | null) => {
    if (!dateStr) return 'Never';
    const date = new Date(dateStr);
    const now = new Date();
    const isExpired = date < now;

    return (
      <span className={isExpired ? 'text-red-600 font-semibold' : 'text-green-600'}>
        {date.toLocaleDateString()} {date.toLocaleTimeString()}
        {isExpired && ' (Expired)'}
      </span>
    );
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-xl text-gray-600">Loading...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <h1 className="text-2xl font-bold text-gray-900">Admin Dashboard</h1>
            <button
              onClick={() => signOut()}
              className="flex items-center gap-2 px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <LogOut className="w-5 h-5" />
              Sign Out
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex gap-4 mb-6">
          <button
            onClick={() => setActiveTab('users')}
            className={`flex items-center gap-2 px-6 py-3 rounded-lg font-medium transition-all ${
              activeTab === 'users'
                ? 'bg-blue-600 text-white shadow-lg'
                : 'bg-white text-gray-700 hover:bg-gray-50'
            }`}
          >
            <Users className="w-5 h-5" />
            Users ({users.length})
          </button>
          <button
            onClick={() => setActiveTab('activity')}
            className={`flex items-center gap-2 px-6 py-3 rounded-lg font-medium transition-all ${
              activeTab === 'activity'
                ? 'bg-blue-600 text-white shadow-lg'
                : 'bg-white text-gray-700 hover:bg-gray-50'
            }`}
          >
            <Clock className="w-5 h-5" />
            Activity
          </button>
          {profile?.super_admin && (
            <button
              onClick={() => setActiveTab('domains')}
              className={`flex items-center gap-2 px-6 py-3 rounded-lg font-medium transition-all ${
                activeTab === 'domains'
                  ? 'bg-blue-600 text-white shadow-lg'
                  : 'bg-white text-gray-700 hover:bg-gray-50'
              }`}
            >
              <Globe className="w-5 h-5" />
              Domains ({domains.length})
            </button>
          )}
        </div>

        {activeTab === 'users' ? (
          <div className="bg-white rounded-xl shadow-sm">
            <div className="p-6 border-b">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-semibold text-gray-900">User Management</h2>
                <button
                  onClick={() => setShowUserModal(true)}
                  className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                >
                  <Plus className="w-5 h-5" />
                  Create User
                </button>
              </div>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
                <input
                  type="text"
                  placeholder="Search users by username..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Username
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Created By
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Expires At
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Domains
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Status
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {users.filter((user) =>
                    user.username?.toLowerCase().includes(searchQuery.toLowerCase())
                  ).map((user) => (
                    <tr key={user.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-900">{user.username || 'N/A'}</div>
                        <div className="text-xs text-gray-500 font-mono mt-1">
                          Device: {user.active_device_id || 'Not set'}
                        </div>
                        <div className="flex gap-1 mt-1">
                          {user.super_admin && (
                            <span className="text-xs bg-yellow-100 text-yellow-800 px-2 py-1 rounded font-semibold">
                              Super Admin
                            </span>
                          )}
                          {user.is_admin && !user.super_admin && (
                            <span className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded">
                              Admin
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {user.creator_username || '-'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        {formatExpiration(user.account_expires_at)}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex flex-wrap gap-2">
                          {user.domains?.map((domain) => (
                            <span
                              key={domain.id}
                              className="inline-flex items-center gap-1 bg-blue-100 text-blue-800 text-xs px-2 py-1 rounded"
                              title={`Actual domain: ${domain.name}`}
                            >
                              {domain.display_name || domain.name}
                              <button
                                onClick={() => handleUnassignDomain(user.id, domain.id)}
                                className="hover:text-red-600"
                              >
                                ×
                              </button>
                            </span>
                          ))}
                          <button
                            onClick={() => {
                              setSelectedUserId(user.id);
                              setShowAssignModal(true);
                            }}
                            className="text-xs text-blue-600 hover:text-blue-800"
                          >
                            + Assign
                          </button>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        {user.is_blocked ? (
                          <span className="px-2 py-1 text-xs bg-red-100 text-red-800 rounded">
                            Blocked
                          </span>
                        ) : (
                          <span className="px-2 py-1 text-xs bg-green-100 text-green-800 rounded">
                            Active
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        <div className="flex gap-2">
                          {!user.super_admin && (
                            <button
                              onClick={() => handleEditUser(user)}
                              className="text-blue-600 hover:text-blue-800"
                              title="Edit User"
                            >
                              <Pencil className="w-5 h-5" />
                            </button>
                          )}
                          {user.active_device_id && (
                            <button
                              onClick={() => handleReleaseDevice(user.id, user.username || 'this user')}
                              className="text-purple-600 hover:text-purple-800"
                              title="Release Device (Logout User)"
                            >
                              <Smartphone className="w-5 h-5" />
                            </button>
                          )}
                          <button
                            onClick={() => handleBlockUser(user.id, user.is_blocked)}
                            className={user.is_blocked ? 'text-green-600 hover:text-green-800' : 'text-red-600 hover:text-red-800'}
                            title={user.is_blocked ? 'Unblock User' : 'Block User'}
                          >
                            {user.is_blocked ? <ShieldCheck className="w-5 h-5" /> : <ShieldOff className="w-5 h-5" />}
                          </button>
                          <button
                            onClick={() => handleDeleteUser(user.id, user.username || 'this user')}
                            className="text-red-600 hover:text-red-800"
                            title="Delete"
                          >
                            <Trash2 className="w-5 h-5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : activeTab === 'activity' ? (
          <div className="bg-white rounded-xl shadow-sm">
            <div className="p-6 border-b">
              <h2 className="text-xl font-semibold text-gray-900 mb-4">User Activity</h2>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
                <input
                  type="text"
                  placeholder="Search users by username..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Username
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Last Sign In
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Account Created
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {[...users]
                    .filter((user) =>
                      user.username?.toLowerCase().includes(searchQuery.toLowerCase())
                    )
                    .sort((a, b) => {
                      const timeA = a.last_sign_in_at ? new Date(a.last_sign_in_at).getTime() : 0;
                      const timeB = b.last_sign_in_at ? new Date(b.last_sign_in_at).getTime() : 0;
                      return timeB - timeA;
                    }).map((user) => (
                    <tr key={user.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-900">{user.username || 'N/A'}</div>
                        <div className="flex gap-1 mt-1">
                          {user.super_admin && (
                            <span className="text-xs bg-yellow-100 text-yellow-800 px-2 py-1 rounded font-semibold">
                              Super Admin
                            </span>
                          )}
                          {user.is_admin && !user.super_admin && (
                            <span className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded">
                              Admin
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {user.last_sign_in_at ? (
                          <div>
                            <div>{new Date(user.last_sign_in_at).toLocaleDateString()}</div>
                            <div className="text-xs text-gray-500">
                              {new Date(user.last_sign_in_at).toLocaleTimeString()}
                            </div>
                          </div>
                        ) : (
                          <span className="text-gray-400">Never</span>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {new Date(user.created_at).toLocaleDateString()}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${
                            user.is_blocked
                              ? 'bg-red-100 text-red-800'
                              : user.active_device_id
                              ? 'bg-green-100 text-green-800'
                              : 'bg-gray-100 text-gray-800'
                          }`}
                        >
                          {user.is_blocked ? 'Blocked' : user.active_device_id ? 'Online' : 'Offline'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-xl shadow-sm">
            <div className="p-6 border-b flex justify-between items-center">
              <h2 className="text-xl font-semibold text-gray-900">Domain Management</h2>
              <button
                onClick={() => setShowDomainModal(true)}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                <Plus className="w-5 h-5" />
                Add Domain
              </button>
            </div>

            <div className="divide-y">
              {domains.map((domain) => (
                <div key={domain.id} className="p-6 hover:bg-gray-50 transition-colors">
                  <div className="flex justify-between items-start gap-4">
                    {domain.image_url && (
                      <img
                        src={domain.image_url}
                        alt={domain.display_name || domain.name}
                        className="w-24 h-24 object-cover rounded-lg"
                      />
                    )}
                    <div className="flex-1">
                      <h3 className="text-lg font-semibold text-gray-900">{domain.display_name || domain.name}</h3>
                      <p className="text-xs text-gray-500 mt-1">Domain: {domain.name}</p>
                      {domain.description && (
                        <p className="text-sm text-gray-600 mt-1">{domain.description}</p>
                      )}
                      <p className="text-xs text-gray-500 mt-2">
                        Created: {new Date(domain.created_at).toLocaleDateString()}
                      </p>
                    </div>
                    <button
                      onClick={() => handleDeleteDomain(domain.id)}
                      className="text-red-600 hover:text-red-800"
                      title="Delete"
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {showUserModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-md w-full p-6">
            <h3 className="text-xl font-bold mb-4">Create New User</h3>
            <form onSubmit={handleCreateUser} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Username</label>
                <input
                  type="text"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  required
                  placeholder="Enter username"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
                <input
                  type="password"
                  value={newUserPassword}
                  onChange={(e) => setNewUserPassword(e.target.value)}
                  required
                  minLength={6}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newUserIsAdmin}
                    onChange={(e) => setNewUserIsAdmin(e.target.checked)}
                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span className="text-sm font-medium text-gray-700">Create as Admin</span>
                </label>
                <p className="text-xs text-gray-500 mt-1">Admin users have full access to manage users and domains</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  <Clock className="w-4 h-4 inline mr-1" />
                  Account Duration
                </label>
                <select
                  value={newUserDuration}
                  onChange={(e) => setNewUserDuration(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  disabled={newUserIsAdmin}
                >
                  <option value="trial">Free Trial (1 Hour)</option>
                  <option value="1month">1 Month</option>
                  <option value="3months">3 Months</option>
                  <option value="6months">6 Months</option>
                  <option value="12months">12 Months</option>
                </select>
                {newUserIsAdmin && (
                  <p className="text-xs text-gray-500 mt-1">Admin accounts do not expire</p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  <Globe className="w-4 h-4 inline mr-1" />
                  {newUserIsAdmin ? 'Domains Admin Can Assign (Optional)' : 'Assign Domains (Optional)'}
                </label>
                <div className="space-y-2 max-h-48 overflow-y-auto border border-gray-300 rounded-lg p-3">
                  {(newUserIsAdmin ? domains : availableDomains).length === 0 ? (
                    <p className="text-sm text-gray-500">
                      {newUserIsAdmin ? 'No domains available' : 'You have no domains to assign'}
                    </p>
                  ) : (
                    (newUserIsAdmin ? domains : availableDomains).map((domain) => (
                      <label key={domain.id} className="flex items-start gap-2 cursor-pointer hover:bg-gray-50 p-2 rounded">
                        <input
                          type="checkbox"
                          checked={newUserIsAdmin ? newAdminDomains.includes(domain.id) : newUserDomains.includes(domain.id)}
                          onChange={(e) => {
                            if (newUserIsAdmin) {
                              if (e.target.checked) {
                                setNewAdminDomains([...newAdminDomains, domain.id]);
                              } else {
                                setNewAdminDomains(newAdminDomains.filter(id => id !== domain.id));
                              }
                            } else {
                              if (e.target.checked) {
                                setNewUserDomains([...newUserDomains, domain.id]);
                              } else {
                                setNewUserDomains(newUserDomains.filter(id => id !== domain.id));
                              }
                            }
                          }}
                          className="mt-1 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                        />
                        <div className="flex-1">
                          <div className="text-sm font-medium text-gray-900">{domain.display_name || domain.name}</div>
                          {domain.description && (
                            <div className="text-xs text-gray-600">{domain.description}</div>
                          )}
                        </div>
                      </label>
                    ))
                  )}
                </div>
                <p className="text-xs text-gray-500 mt-1">
                  {newUserIsAdmin
                    ? profile?.super_admin
                      ? 'Select which domains this admin can assign to users. Leave empty for no restrictions.'
                      : 'You can only assign domains you have access to.'
                    : 'Select which domains to assign to this user.'
                  }
                </p>
              </div>
              <div className="flex gap-3 mt-6">
                <button
                  type="button"
                  onClick={() => setShowUserModal(false)}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                >
                  Create
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showDomainModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-md w-full p-6">
            <h3 className="text-xl font-bold mb-4">Add New Domain</h3>
            <form onSubmit={handleCreateDomain} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Actual Domain</label>
                <input
                  type="text"
                  value={newDomainName}
                  onChange={(e) => setNewDomainName(e.target.value)}
                  required
                  placeholder="example.com"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
                <p className="text-xs text-gray-500 mt-1">This will be masked from users</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Display Name</label>
                <input
                  type="text"
                  value={newDomainDisplayName}
                  onChange={(e) => setNewDomainDisplayName(e.target.value)}
                  required
                  placeholder="Friendly name shown to users"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
                <p className="text-xs text-gray-500 mt-1">This is what users will see</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Domain Image</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setNewDomainImage(e.target.files?.[0] || null)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
                <p className="text-xs text-gray-500 mt-1">Upload an image for this domain</p>
                {newDomainImage && (
                  <div className="mt-2">
                    <img
                      src={URL.createObjectURL(newDomainImage)}
                      alt="Preview"
                      className="w-full h-32 object-cover rounded-lg"
                    />
                  </div>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea
                  value={newDomainDesc}
                  onChange={(e) => setNewDomainDesc(e.target.value)}
                  placeholder="Optional description"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  rows={3}
                />
              </div>
              <div className="flex gap-3 mt-6">
                <button
                  type="button"
                  onClick={() => setShowDomainModal(false)}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {uploading ? 'Uploading...' : 'Add'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showAssignModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-md w-full p-6">
            <h3 className="text-xl font-bold mb-4">Assign Domain</h3>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {(profile?.super_admin ? domains : availableDomains).length === 0 ? (
                <p className="text-sm text-gray-500 text-center py-4">
                  {profile?.super_admin ? 'No domains available' : 'You have no domains to assign'}
                </p>
              ) : (
                (profile?.super_admin ? domains : availableDomains).map((domain) => (
                  <button
                    key={domain.id}
                    onClick={() => handleAssignDomain(domain.id)}
                    className="w-full text-left px-4 py-3 border border-gray-300 rounded-lg hover:bg-blue-50 hover:border-blue-500 transition-colors"
                  >
                    <div className="font-medium text-gray-900">{domain.display_name || domain.name}</div>
                    {domain.description && (
                      <div className="text-sm text-gray-600">{domain.description}</div>
                    )}
                  </button>
                ))
              )}
            </div>
            <button
              onClick={() => {
                setShowAssignModal(false);
                setSelectedUserId(null);
              }}
              className="w-full mt-4 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {userToDelete && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-md w-full p-6">
            <div className="flex items-center gap-4 mb-4">
              <div className="bg-red-100 rounded-full p-3">
                <Trash2 className="w-6 h-6 text-red-600" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-gray-900">Delete User</h3>
                <p className="text-sm text-gray-600">This action cannot be undone</p>
              </div>
            </div>
            <p className="text-gray-700 mb-6">
              Are you sure you want to permanently delete the user <span className="font-semibold">{userToDelete.username}</span>? All associated data will be removed.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setUserToDelete(null)}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={confirmDeleteUser}
                className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors font-medium"
              >
                Delete User
              </button>
            </div>
          </div>
        </div>
      )}

      {userToRelease && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-md w-full p-6">
            <div className="flex items-center gap-4 mb-4">
              <div className="bg-orange-100 rounded-full p-3">
                <Smartphone className="w-6 h-6 text-orange-600" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-gray-900">Release Device</h3>
                <p className="text-sm text-gray-600">Force logout from current device</p>
              </div>
            </div>
            <p className="text-gray-700 mb-6">
              Are you sure you want to release the device for <span className="font-semibold">{userToRelease.username}</span>? They will be immediately logged out and can log in again from any device.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setUserToRelease(null)}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={confirmReleaseDevice}
                className="flex-1 px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors font-medium"
              >
                Release Device
              </button>
            </div>
          </div>
        </div>
      )}

      {showEditModal && editingUser && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-md w-full p-6 max-h-[90vh] overflow-y-auto">
            <h3 className="text-xl font-bold mb-4">
              Edit {editingUser.is_admin ? 'Admin' : 'User'}: {editingUser.username}
            </h3>
            <form onSubmit={handleUpdateUser} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Username</label>
                <input
                  type="text"
                  value={editUsername}
                  onChange={(e) => setEditUsername(e.target.value)}
                  required
                  placeholder="Enter username"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  New Password (optional)
                </label>
                <input
                  type="password"
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  minLength={6}
                  placeholder="Leave blank to keep current password"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
                <p className="text-xs text-gray-500 mt-1">Minimum 6 characters</p>
              </div>
              {!editingUser.is_admin && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      <Clock className="w-4 h-4 inline mr-1" />
                      Account Duration
                    </label>
                    <select
                      value={editDuration}
                      onChange={(e) => setEditDuration(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="trial">Free Trial (1 Hour)</option>
                      <option value="1month">1 Month</option>
                      <option value="3months">3 Months</option>
                      <option value="6months">6 Months</option>
                      <option value="12months">12 Months</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      <Globe className="w-4 h-4 inline mr-1" />
                      Assigned Domains
                    </label>
                    <div className="space-y-2 max-h-48 overflow-y-auto border border-gray-300 rounded-lg p-3">
                      {availableDomains.length === 0 ? (
                        <p className="text-sm text-gray-500">You have no domains to assign</p>
                      ) : (
                        availableDomains.map((domain) => (
                          <label key={domain.id} className="flex items-start gap-2 cursor-pointer hover:bg-gray-50 p-2 rounded">
                            <input
                              type="checkbox"
                              checked={editUserDomains.includes(domain.id)}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setEditUserDomains([...editUserDomains, domain.id]);
                                } else {
                                  setEditUserDomains(editUserDomains.filter(id => id !== domain.id));
                                }
                              }}
                              className="mt-1 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                            />
                            <div className="flex-1">
                              <div className="text-sm font-medium text-gray-900">{domain.display_name || domain.name}</div>
                              {domain.description && (
                                <div className="text-xs text-gray-600">{domain.description}</div>
                              )}
                            </div>
                          </label>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
              {editingUser.is_admin && !editingUser.super_admin && profile?.super_admin && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    <Globe className="w-4 h-4 inline mr-1" />
                    Domains Admin Can Assign
                  </label>
                  <div className="space-y-2 max-h-48 overflow-y-auto border border-gray-300 rounded-lg p-3">
                    {domains.length === 0 ? (
                      <p className="text-sm text-gray-500">No domains available</p>
                    ) : (
                      domains.map((domain) => (
                        <label key={domain.id} className="flex items-start gap-2 cursor-pointer hover:bg-gray-50 p-2 rounded">
                          <input
                            type="checkbox"
                            checked={editAdminDomains.includes(domain.id)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setEditAdminDomains([...editAdminDomains, domain.id]);
                              } else {
                                setEditAdminDomains(editAdminDomains.filter(id => id !== domain.id));
                              }
                            }}
                            className="mt-1 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                          />
                          <div className="flex-1">
                            <div className="text-sm font-medium text-gray-900">{domain.display_name || domain.name}</div>
                            {domain.description && (
                              <div className="text-xs text-gray-600">{domain.description}</div>
                            )}
                          </div>
                        </label>
                      ))
                    )}
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    Select which domains this admin can assign to users. Leave empty for no restrictions.
                  </p>
                </div>
              )}
              <div className="flex gap-3 mt-6">
                <button
                  type="button"
                  onClick={() => {
                    setShowEditModal(false);
                    setEditingUser(null);
                  }}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                >
                  Update
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
