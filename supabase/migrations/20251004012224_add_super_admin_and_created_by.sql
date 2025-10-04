/*
  # Add super admin and creator tracking

  ## Summary
  This migration adds super admin functionality and tracks which admin created each user.
  The first admin (username 'admin') is the super admin who can see all users and admins.
  Regular admins can only see users they created.

  ## Changes
  1. Add `super_admin` column to profiles
    - `super_admin` (boolean) - Identifies the super admin account
  
  2. Add `created_by` column to profiles
    - `created_by` (uuid) - References the admin who created this user
  
  3. Update RLS policies to restrict visibility based on admin type
    - Super admin can see everything
    - Regular admins can only see users they created
    - Users can see their own profile

  ## Important Notes
  - The user with username 'admin' should be set as super_admin = true
  - Regular admins (is_admin = true, super_admin = false) can only see their created users
  - Super admin (is_admin = true, super_admin = true) can see all users and admins
*/

-- Add super_admin column
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'profiles' AND column_name = 'super_admin'
  ) THEN
    ALTER TABLE profiles ADD COLUMN super_admin boolean DEFAULT false;
  END IF;
END $$;

-- Add created_by column
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'profiles' AND column_name = 'created_by'
  ) THEN
    ALTER TABLE profiles ADD COLUMN created_by uuid REFERENCES profiles(id) ON DELETE SET NULL;
  END IF;
END $$;

-- Set the 'admin' user as super admin
UPDATE profiles
SET super_admin = true
WHERE username = 'admin' AND is_admin = true;

-- Drop existing policies and recreate with new logic
DROP POLICY IF EXISTS "Users can view own profile" ON profiles;
DROP POLICY IF EXISTS "Admins can view all profiles" ON profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON profiles;
DROP POLICY IF EXISTS "Admins can insert profiles" ON profiles;
DROP POLICY IF EXISTS "Admins can update all profiles" ON profiles;
DROP POLICY IF EXISTS "Admins can delete profiles" ON profiles;

-- Users can view their own profile
CREATE POLICY "Users can view own profile"
  ON profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

-- Super admin can view all profiles
CREATE POLICY "Super admin can view all profiles"
  ON profiles FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.super_admin = true
    )
  );

-- Regular admins can view users they created
CREATE POLICY "Admins can view created users"
  ON profiles FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid()
      AND p.is_admin = true
      AND p.super_admin = false
    )
    AND created_by = auth.uid()
  );

-- Users can update their own profile
CREATE POLICY "Users can update own profile"
  ON profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Admins (both super and regular) can insert profiles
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

-- Super admin can update all profiles
CREATE POLICY "Super admin can update all profiles"
  ON profiles FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.super_admin = true
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.super_admin = true
    )
  );

-- Regular admins can update users they created
CREATE POLICY "Admins can update created users"
  ON profiles FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid()
      AND p.is_admin = true
      AND p.super_admin = false
    )
    AND created_by = auth.uid()
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid()
      AND p.is_admin = true
      AND p.super_admin = false
    )
    AND created_by = auth.uid()
  );

-- Super admin can delete any profile
CREATE POLICY "Super admin can delete profiles"
  ON profiles FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.super_admin = true
    )
  );

-- Regular admins can delete users they created
CREATE POLICY "Admins can delete created users"
  ON profiles FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid()
      AND p.is_admin = true
      AND p.super_admin = false
    )
    AND created_by = auth.uid()
  );

-- Create index for better performance
CREATE INDEX IF NOT EXISTS idx_profiles_created_by ON profiles(created_by);
CREATE INDEX IF NOT EXISTS idx_profiles_super_admin ON profiles(super_admin);
