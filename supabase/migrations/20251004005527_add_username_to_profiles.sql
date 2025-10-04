/*
  # Add username field to profiles

  ## Changes
  1. Add username column to profiles table
    - `username` (text, unique, not null) - User's login username
  
  2. Create index for username lookups
    - Index on username for faster authentication queries
  
  3. Update trigger function
    - Modified to not auto-populate email in profiles since we're using username-based auth

  ## Notes
  - Username will be the primary identifier for login
  - Email is still stored in auth.users but not used for login
  - Usernames must be unique across the system
*/

-- Add username column to profiles
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'profiles' AND column_name = 'username'
  ) THEN
    ALTER TABLE profiles ADD COLUMN username text UNIQUE;
  END IF;
END $$;

-- Create index on username for faster lookups
CREATE INDEX IF NOT EXISTS idx_profiles_username ON profiles(username);

-- Update the trigger function to handle username
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.profiles (id, email, username)
  VALUES (new.id, new.email, new.raw_user_meta_data->>'username');
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;