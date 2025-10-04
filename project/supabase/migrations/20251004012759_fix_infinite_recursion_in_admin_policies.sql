/*
  # Fix infinite recursion in admin policies

  ## Summary
  The previous policies caused infinite recursion because they queried the profiles table
  while executing policies on the profiles table. This migration fixes the issue by using
  a more direct approach to check admin status.

  ## Changes
  - Drop all existing policies on profiles table
  - Recreate policies without recursive checks
  - Use simpler policy logic that doesn't cause infinite loops
*/

-- Drop all existing policies
DROP POLICY IF EXISTS "Users can view own profile" ON profiles;
DROP POLICY IF EXISTS "Super admin can view all profiles" ON profiles;
DROP POLICY IF EXISTS "Admins can view created users" ON profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON profiles;
DROP POLICY IF EXISTS "Admins can insert profiles" ON profiles;
DROP POLICY IF EXISTS "Super admin can update all profiles" ON profiles;
DROP POLICY IF EXISTS "Admins can update created users" ON profiles;
DROP POLICY IF EXISTS "Super admin can delete profiles" ON profiles;
DROP POLICY IF EXISTS "Admins can delete created users" ON profiles;

-- Create a function to check if current user is super admin
CREATE OR REPLACE FUNCTION is_super_admin()
RETURNS boolean AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
    AND super_admin = true
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create a function to check if current user is admin
CREATE OR REPLACE FUNCTION is_admin()
RETURNS boolean AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
    AND is_admin = true
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Users can view their own profile
CREATE POLICY "Users can view own profile"
  ON profiles FOR SELECT
  TO authenticated
  USING (id = auth.uid());

-- Super admins can view all profiles
CREATE POLICY "Super admin can view all profiles"
  ON profiles FOR SELECT
  TO authenticated
  USING (is_super_admin());

-- Regular admins can view profiles they created
CREATE POLICY "Admins can view created users"
  ON profiles FOR SELECT
  TO authenticated
  USING (
    is_admin()
    AND NOT is_super_admin()
    AND created_by = auth.uid()
  );

-- Users can update their own profile
CREATE POLICY "Users can update own profile"
  ON profiles FOR UPDATE
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- Admins can insert new profiles
CREATE POLICY "Admins can insert profiles"
  ON profiles FOR INSERT
  TO authenticated
  WITH CHECK (is_admin());

-- Super admins can update all profiles
CREATE POLICY "Super admin can update all profiles"
  ON profiles FOR UPDATE
  TO authenticated
  USING (is_super_admin())
  WITH CHECK (is_super_admin());

-- Regular admins can update profiles they created
CREATE POLICY "Admins can update created users"
  ON profiles FOR UPDATE
  TO authenticated
  USING (
    is_admin()
    AND NOT is_super_admin()
    AND created_by = auth.uid()
  )
  WITH CHECK (
    is_admin()
    AND NOT is_super_admin()
    AND created_by = auth.uid()
  );

-- Super admins can delete any profile
CREATE POLICY "Super admin can delete profiles"
  ON profiles FOR DELETE
  TO authenticated
  USING (is_super_admin());

-- Regular admins can delete profiles they created
CREATE POLICY "Admins can delete created users"
  ON profiles FOR DELETE
  TO authenticated
  USING (
    is_admin()
    AND NOT is_super_admin()
    AND created_by = auth.uid()
  );
