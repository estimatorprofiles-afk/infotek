/*
  # Add Last Sign In Tracking

  1. Changes
    - Add `last_sign_in_at` column to profiles table to track user login times
    - This will be updated automatically on each successful authentication
  
  2. Security
    - Column is readable by admins through existing RLS policies
*/

-- Add last_sign_in_at column to track login times
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'profiles' AND column_name = 'last_sign_in_at'
  ) THEN
    ALTER TABLE profiles ADD COLUMN last_sign_in_at timestamptz;
  END IF;
END $$;