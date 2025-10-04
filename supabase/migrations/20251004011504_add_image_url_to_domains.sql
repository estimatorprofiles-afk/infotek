/*
  # Add image URL to domains table

  ## Summary
  This migration adds an image_url column to the domains table to store
  uploaded domain images from Supabase Storage.

  ## Changes
  1. Add `image_url` column to domains table
    - `image_url` (text) - URL to the uploaded image in Supabase Storage
*/

-- Add image_url column to domains table
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'domains' AND column_name = 'image_url'
  ) THEN
    ALTER TABLE domains ADD COLUMN image_url text DEFAULT '';
  END IF;
END $$;
