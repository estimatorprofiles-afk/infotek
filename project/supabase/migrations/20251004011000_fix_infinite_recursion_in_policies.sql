/*
  # Fix infinite recursion in RLS policies

  ## Problem
  The admin check policies create infinite recursion by querying the profiles table
  while checking permissions on the profiles table itself.

  ## Solution
  Drop the problematic policies that cause recursion and recreate them using
  a simpler approach that doesn't create circular dependencies.

  ## Changes
  1. Drop all existing policies on profiles table
  2. Recreate policies with simpler logic that avoids recursion
  3. Keep the anon policy for username lookup during login
*/

-- Drop all existing policies on profiles
DROP POLICY IF EXISTS "Users can view own profile" ON profiles;
DROP POLICY IF EXISTS "Admins can view all profiles" ON profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON profiles;
DROP POLICY IF EXISTS "Admins can insert profiles" ON profiles;
DROP POLICY IF EXISTS "Admins can update all profiles" ON profiles;
DROP POLICY IF EXISTS "Admins can delete profiles" ON profiles;
DROP POLICY IF EXISTS "Anyone can lookup email by username for login" ON profiles;

-- Allow anyone to lookup email by username for login (needed for auth flow)
CREATE POLICY "Public username lookup"
  ON profiles FOR SELECT
  TO anon, authenticated
  USING (true);

-- Users can view their own profile
CREATE POLICY "Users view own profile"
  ON profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

-- Users can update their own profile
CREATE POLICY "Users update own profile"
  ON profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Note: Admin policies removed to prevent recursion
-- Admins should use the service role key for management operations
