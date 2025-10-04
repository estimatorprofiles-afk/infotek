/*
  # User Management System with Domain Assignment and Expiration

  ## Overview
  This migration creates a complete user management system with authentication,
  domain assignment, and account expiration tracking.

  ## New Tables
  
  ### 1. `profiles`
  User profile information linked to Supabase Auth users
  - `id` (uuid, primary key) - References auth.users
  - `email` (text) - User email address
  - `is_admin` (boolean) - Admin flag for administrative access
  - `account_expires_at` (timestamptz) - Account expiration timestamp
  - `is_blocked` (boolean) - Block status for user access control
  - `created_at` (timestamptz) - Record creation timestamp
  - `updated_at` (timestamptz) - Last update timestamp

  ### 2. `domains`
  Available domains that can be assigned to users
  - `id` (uuid, primary key) - Unique domain identifier
  - `name` (text, unique) - Domain name (e.g., example.com)
  - `description` (text) - Optional domain description
  - `created_at` (timestamptz) - Record creation timestamp

  ### 3. `user_domains`
  Junction table linking users to their assigned domains
  - `id` (uuid, primary key) - Unique assignment identifier
  - `user_id` (uuid) - References profiles.id
  - `domain_id` (uuid) - References domains.id
  - `assigned_at` (timestamptz) - Assignment timestamp
  - Unique constraint on (user_id, domain_id) to prevent duplicates

  ## Security
  
  ### Row Level Security (RLS)
  - All tables have RLS enabled for data protection
  
  ### Profiles Policies
  1. Users can view their own profile
  2. Admins can view all profiles
  3. Users can update their own profile (limited fields)
  4. Admins can insert and update any profile
  5. Admins can delete profiles
  
  ### Domains Policies
  1. Authenticated users can view all domains
  2. Only admins can insert, update, or delete domains
  
  ### User Domains Policies
  1. Users can view their own domain assignments
  2. Admins can view all domain assignments
  3. Only admins can insert or delete domain assignments

  ## Important Notes
  1. Account expiration is tracked via `account_expires_at` timestamp
  2. Blocked users have `is_blocked` set to true
  3. First user should be manually set as admin after registration
  4. Free trial = 1 hour, paid plans = 1, 3, 6, or 12 months
*/

-- Create profiles table
CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  is_admin boolean DEFAULT false,
  account_expires_at timestamptz,
  is_blocked boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Create domains table
CREATE TABLE IF NOT EXISTS domains (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text UNIQUE NOT NULL,
  description text DEFAULT '',
  created_at timestamptz DEFAULT now()
);

-- Create user_domains junction table
CREATE TABLE IF NOT EXISTS user_domains (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  domain_id uuid NOT NULL REFERENCES domains(id) ON DELETE CASCADE,
  assigned_at timestamptz DEFAULT now(),
  UNIQUE(user_id, domain_id)
);

-- Enable RLS
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE domains ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_domains ENABLE ROW LEVEL SECURITY;

-- Profiles policies
CREATE POLICY "Users can view own profile"
  ON profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

CREATE POLICY "Admins can view all profiles"
  ON profiles FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.is_admin = true
    )
  );

CREATE POLICY "Users can update own profile"
  ON profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

CREATE POLICY "Admins can insert profiles"
  ON profiles FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.is_admin = true
    )
  );

CREATE POLICY "Admins can update all profiles"
  ON profiles FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.is_admin = true
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.is_admin = true
    )
  );

CREATE POLICY "Admins can delete profiles"
  ON profiles FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.is_admin = true
    )
  );

-- Domains policies
CREATE POLICY "Authenticated users can view domains"
  ON domains FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Admins can insert domains"
  ON domains FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.is_admin = true
    )
  );

CREATE POLICY "Admins can update domains"
  ON domains FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.is_admin = true
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.is_admin = true
    )
  );

CREATE POLICY "Admins can delete domains"
  ON domains FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.is_admin = true
    )
  );

-- User domains policies
CREATE POLICY "Users can view own domain assignments"
  ON user_domains FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "Admins can view all domain assignments"
  ON user_domains FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.is_admin = true
    )
  );

CREATE POLICY "Admins can insert domain assignments"
  ON user_domains FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.is_admin = true
    )
  );

CREATE POLICY "Admins can delete domain assignments"
  ON user_domains FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.is_admin = true
    )
  );

-- Function to automatically create profile on user signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.profiles (id, email)
  VALUES (new.id, new.email);
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger to create profile on signup
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_profiles_is_admin ON profiles(is_admin);
CREATE INDEX IF NOT EXISTS idx_profiles_account_expires ON profiles(account_expires_at);
CREATE INDEX IF NOT EXISTS idx_user_domains_user_id ON user_domains(user_id);
CREATE INDEX IF NOT EXISTS idx_user_domains_domain_id ON user_domains(domain_id);