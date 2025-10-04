/*
  # Add Active Device Tracking

  1. Changes
    - Add `active_device_id` column to `profiles` table to track the current active device
    - Add `last_device_check` column to track when the device was last verified
    
  2. Security
    - This enables single-device session enforcement
    - Users can only be logged in on one browser/device at a time
    
  3. Notes
    - The device ID is a browser fingerprint hash
    - When a user logs in from a new device, the old session becomes invalid
    - The last_device_check timestamp helps with periodic validation
*/

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'profiles' AND column_name = 'active_device_id'
  ) THEN
    ALTER TABLE profiles ADD COLUMN active_device_id text;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'profiles' AND column_name = 'last_device_check'
  ) THEN
    ALTER TABLE profiles ADD COLUMN last_device_check timestamptz;
  END IF;
END $$;
