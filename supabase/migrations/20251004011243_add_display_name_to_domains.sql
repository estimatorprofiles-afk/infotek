/*
  # Add display name to domains table

  ## Summary
  This migration adds a `display_name` column to the domains table to show users
  a friendly name while keeping the actual domain value masked for security.

  ## Changes
  1. Add `display_name` column to domains table
    - `display_name` (text) - Friendly name shown to users instead of actual domain
  
  ## Usage
  - Admin can set a display name when creating/editing domains
  - Users will see the display name instead of the actual domain value
  - Actual domain value remains accessible only to admins
*/

-- Add display_name column to domains table
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'domains' AND column_name = 'display_name'
  ) THEN
    ALTER TABLE domains ADD COLUMN display_name text DEFAULT '';
  END IF;
END $$;
