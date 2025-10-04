/*
  # Enable Realtime on Profiles Table

  1. Changes
    - Enable realtime updates on the profiles table
    - This allows clients to receive instant notifications when their profile is updated
    - Used for device release notifications

  2. Security
    - Realtime respects existing RLS policies
    - Users can only receive updates for their own profile
*/

-- Enable realtime for the profiles table
ALTER PUBLICATION supabase_realtime ADD TABLE profiles;
