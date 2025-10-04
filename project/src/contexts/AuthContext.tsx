import { createContext, useContext, useEffect, useState } from 'react';
import { supabase, Profile } from '../lib/supabase';
import { User } from '@supabase/supabase-js';
import { generateDeviceFingerprint } from '../lib/deviceFingerprint';

type AuthContextType = {
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  deviceError: string | null;
  signIn: (username: string, password: string) => Promise<void>;
  signUp: (username: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [deviceError, setDeviceError] = useState<string | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const fetchProfile = async (userId: string) => {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      console.error('Error fetching profile:', error);
      return null;
    }
    return data;
  };

  const forceLogout = async (errorMessage: string) => {
    console.log('Force logout:', errorMessage);
    setIsLoggingOut(true);
    setDeviceError(errorMessage);
    setUser(null);
    setProfile(null);
    await supabase.auth.signOut();
    setTimeout(() => setIsLoggingOut(false), 1000);
  };

  const validateDevice = async (userId: string, isInitialLogin: boolean = false): Promise<boolean> => {
    console.log('validateDevice called - userId:', userId, 'isInitialLogin:', isInitialLogin);

    if (isLoggingOut) {
      console.log('Already logging out, skipping validation');
      return false;
    }

    const currentDeviceId = generateDeviceFingerprint();

    const { data: profileData } = await supabase
      .from('profiles')
      .select('active_device_id, last_device_check')
      .eq('id', userId)
      .maybeSingle();

    console.log('Device validation for user', userId, 'profile data:', profileData, 'isInitialLogin:', isInitialLogin);

    if (!profileData?.active_device_id) {
      if (isInitialLogin) {
        console.log('Initial login - setting device ID:', currentDeviceId);
        await supabase
          .from('profiles')
          .update({
            active_device_id: currentDeviceId,
            last_device_check: new Date().toISOString()
          })
          .eq('id', userId);
        return true;
      } else {
        console.log('Device was released - logging out');
        await forceLogout('Your device has been released by an administrator. Please log in again.');
        return false;
      }
    }

    if (profileData.active_device_id !== currentDeviceId) {
      await forceLogout('This account is already logged in on another device. Please log out from the other device first.');
      return false;
    }

    await supabase
      .from('profiles')
      .update({ last_device_check: new Date().toISOString() })
      .eq('id', userId);

    return true;
  };

  const refreshProfile = async () => {
    if (user) {
      const profileData = await fetchProfile(user.id);
      setProfile(profileData);
    }
  };

  useEffect(() => {
    let profileSubscription: any = null;

    supabase.auth.getSession().then(({ data: { session } }) => {
      (async () => {
        if (session?.user) {
          const isValidDevice = await validateDevice(session.user.id);
          if (isValidDevice) {
            setUser(session.user);
            const profileData = await fetchProfile(session.user.id);
            setProfile(profileData);

            // Subscribe to profile changes for this user
            console.log('Setting up realtime subscription for user:', session.user.id);
            profileSubscription = supabase
              .channel(`profile-${session.user.id}`)
              .on(
                'postgres_changes',
                {
                  event: 'UPDATE',
                  schema: 'public',
                  table: 'profiles',
                  filter: `id=eq.${session.user.id}`
                },
                async (payload) => {
                  console.log('Profile updated via realtime:', payload);
                  const newProfile = payload.new as Profile;

                  // Update the profile state with the new data
                  setProfile(newProfile);

                  // Ignore device release check during login process
                  if (isLoggingIn) {
                    console.log('Ignoring device release check during login');
                    return;
                  }

                  // Check if device was released
                  if (!newProfile.active_device_id) {
                    console.log('Device was released via realtime update - forcing logout');
                    await forceLogout('Your device has been released by an administrator. Please log in again.');
                  }
                }
              )
              .subscribe((status) => {
                console.log('Realtime subscription status:', status);
              });
          } else {
            setUser(null);
            setProfile(null);
          }
        } else {
          setUser(null);
          setProfile(null);
        }
        setLoading(false);
      })();
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      console.log('Auth state change:', event);
      (async () => {
        if (isLoggingOut) {
          console.log('Ignoring auth state change during logout');
          return;
        }

        if (session?.user) {
          // Treat SIGNED_IN event as initial login to allow device registration
          const isValidDevice = await validateDevice(session.user.id, event === 'SIGNED_IN');
          if (isValidDevice) {
            setUser(session.user);
            const profileData = await fetchProfile(session.user.id);
            setProfile(profileData);
          } else {
            setUser(null);
            setProfile(null);
          }
        } else {
          setUser(null);
          setProfile(null);
          if (event === 'SIGNED_OUT') {
            setDeviceError(null);
          }
        }
      })();
    });

    const deviceCheckInterval = setInterval(() => {
      (async () => {
        if (isLoggingOut) {
          console.log('Skipping device check - logging out');
          return;
        }

        const { data: { session }, error } = await supabase.auth.getSession();
        console.log('Device check interval - session exists:', !!session, 'user:', session?.user?.id);

        if (error || !session) {
          setUser(null);
          setProfile(null);
          setDeviceError(null);
          return;
        }

        if (session?.user) {
          const isValid = await validateDevice(session.user.id);
          console.log('Device check result:', isValid);
          if (!isValid) {
            setUser(null);
            setProfile(null);
            return;
          }
        }
      })();
    }, 3000);

    return () => {
      subscription.unsubscribe();
      clearInterval(deviceCheckInterval);
      if (profileSubscription) {
        profileSubscription.unsubscribe();
      }
    };
  }, []);

  const signIn = async (username: string, password: string) => {
    console.log('Attempting to sign in with username:', username);
    setDeviceError(null);
    setIsLoggingIn(true);

    try {
      const { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .select('email, id, active_device_id')
        .eq('username', username)
        .maybeSingle();

      console.log('Profile lookup result:', { profileData, profileError });

      if (profileError || !profileData) {
        throw new Error('Invalid username or password');
      }

      const currentDeviceId = generateDeviceFingerprint();

      if (profileData.active_device_id && profileData.active_device_id !== currentDeviceId) {
        throw new Error('This account is already logged in on another device. Please log out from the other device first.');
      }

      console.log('Attempting auth with email:', profileData.email);

      const { data, error } = await supabase.auth.signInWithPassword({
        email: profileData.email,
        password,
      });

      console.log('Auth result:', { data, error });

      if (error) throw error;

      if (data.user) {
        await validateDevice(data.user.id, true);

        // Update last sign in time
        await supabase
          .from('profiles')
          .update({ last_sign_in_at: new Date().toISOString() })
          .eq('id', data.user.id);
      }

      // Wait a bit for device ID to propagate before clearing the flag
      setTimeout(() => setIsLoggingIn(false), 2000);
    } catch (error) {
      setIsLoggingIn(false);
      throw error;
    }
  };

  const signUp = async (username: string, password: string) => {
    const email = `${username}@local.app`;

    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          username: username,
        },
      },
    });

    if (error) throw error;
  };

  const signOut = async () => {
    if (user) {
      await supabase
        .from('profiles')
        .update({ active_device_id: null })
        .eq('id', user.id);
    }
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    setDeviceError(null);
  };

  return (
    <AuthContext.Provider value={{ user, profile, loading, deviceError, signIn, signUp, signOut, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
