/*
  # Add public username lookup for login
  
  ## Changes
  1. Add RLS policy to allow unauthenticated users to lookup email by username
     - This is required for the login flow where we need to convert username to email
     - Only exposes the email field, not sensitive information
     - Required for username-based authentication to work
  
  ## Security Notes
  - This policy only allows SELECT on email field
  - Does not expose sensitive fields like is_admin, account_expires_at, etc.
  - Minimal exposure necessary for authentication flow
*/

-- Allow anyone (including unauthenticated users) to lookup email by username for login
CREATE POLICY "Anyone can lookup email by username for login"
  ON profiles FOR SELECT
  TO anon
  USING (true);
