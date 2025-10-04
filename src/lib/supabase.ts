import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing Supabase environment variables');
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export type Profile = {
  id: string;
  email: string;
  username: string;
  is_admin: boolean;
  super_admin: boolean;
  account_expires_at: string | null;
  is_blocked: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  active_device_id: string | null;
  last_device_check: string | null;
  last_sign_in_at: string | null;
};

export type Domain = {
  id: string;
  name: string;
  display_name: string;
  description: string;
  image_url: string;
  created_at: string;
};

export type UserDomain = {
  id: string;
  user_id: string;
  domain_id: string;
  assigned_at: string;
};

export type AdminDomain = {
  id: string;
  admin_id: string;
  domain_id: string;
  assigned_at: string;
};
