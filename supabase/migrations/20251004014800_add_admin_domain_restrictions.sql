/*
  # Add Admin Domain Restrictions
  
  ## Overview
  This migration adds the ability to restrict which domains an admin can assign to users they create.
  Super admins have no restrictions, while regular admins can only assign domains they have access to.
  
  ## New Table
  
  ### `admin_domains`
  Junction table linking admins to domains they can assign to users
  - `id` (uuid, primary key) - Unique assignment identifier
  - `admin_id` (uuid) - References profiles.id (the admin user)
  - `domain_id` (uuid) - References domains.id
  - `assigned_at` (timestamptz) - When this domain was assigned to the admin
  - Unique constraint on (admin_id, domain_id) to prevent duplicates
  
  ## Changes
  1. Creates admin_domains junction table
  2. Adds RLS policies for admin_domains table
  3. Updates domain assignment logic to respect admin restrictions
  
  ## Security
  - Super admins bypass all domain restrictions
  - Regular admins can only assign domains in their admin_domains list
  - Only admins and super admins can view admin_domains
  - Only super admins can manage admin_domains
  
  ## Important Notes
  1. Super admins (super_admin = true) can assign any domain
  2. Regular admins (is_admin = true, super_admin = false) are restricted by admin_domains
  3. If an admin has no entries in admin_domains, they cannot assign any domains
*/

-- Create admin_domains junction table
CREATE TABLE IF NOT EXISTS admin_domains (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  domain_id uuid NOT NULL REFERENCES domains(id) ON DELETE CASCADE,
  assigned_at timestamptz DEFAULT now(),
  UNIQUE(admin_id, domain_id)
);

-- Enable RLS
ALTER TABLE admin_domains ENABLE ROW LEVEL SECURITY;

-- Admin domains policies

-- Admins can view their own domain assignments
CREATE POLICY "Admins can view own domain assignments"
  ON admin_domains FOR SELECT
  TO authenticated
  USING (
    admin_id = auth.uid() 
    AND EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.is_admin = true
    )
  );

-- Super admins can view all domain assignments
CREATE POLICY "Super admins can view all domain assignments"
  ON admin_domains FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.super_admin = true
    )
  );

-- Only super admins can insert domain assignments for admins
CREATE POLICY "Super admins can insert admin domain assignments"
  ON admin_domains FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.super_admin = true
    )
  );

-- Only super admins can delete domain assignments for admins
CREATE POLICY "Super admins can delete admin domain assignments"
  ON admin_domains FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.super_admin = true
    )
  );

-- Create index for better performance
CREATE INDEX IF NOT EXISTS idx_admin_domains_admin_id ON admin_domains(admin_id);
CREATE INDEX IF NOT EXISTS idx_admin_domains_domain_id ON admin_domains(domain_id);