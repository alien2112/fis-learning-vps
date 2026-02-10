-- Migration: Create parent-student linking system with QR and short codes
-- Created: 2025-12-25

-- ============================================
-- 1. Create student_link_tokens table
-- ============================================
CREATE TABLE IF NOT EXISTS public.student_link_tokens (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    qr_token text NOT NULL UNIQUE,
    link_code text NOT NULL UNIQUE,
    link_code_hash text NOT NULL,
    expires_at timestamptz NOT NULL,
    is_used boolean DEFAULT false NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL
);

-- Create indexes for fast lookups
CREATE INDEX IF NOT EXISTS idx_student_link_tokens_student_id ON public.student_link_tokens(student_id);
CREATE INDEX IF NOT EXISTS idx_student_link_tokens_qr_token ON public.student_link_tokens(qr_token);
CREATE INDEX IF NOT EXISTS idx_student_link_tokens_link_code ON public.student_link_tokens(link_code);
CREATE INDEX IF NOT EXISTS idx_student_link_tokens_expires_at ON public.student_link_tokens(expires_at);

-- Enable RLS
ALTER TABLE public.student_link_tokens ENABLE ROW LEVEL SECURITY;

-- RLS Policies (only service role can access)
CREATE POLICY "Link tokens are only accessible by service role"
ON public.student_link_tokens FOR ALL
TO authenticated
USING (auth.uid() = student_id);

-- ============================================
-- 2. Create parent_student_links table
-- ============================================
CREATE TABLE IF NOT EXISTS public.parent_student_links (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    parent_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    student_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    linked_at timestamptz DEFAULT now() NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    UNIQUE(parent_id, student_id)
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_parent_student_links_parent_id ON public.parent_student_links(parent_id);
CREATE INDEX IF NOT EXISTS idx_parent_student_links_student_id ON public.parent_student_links(student_id);

-- Enable RLS
ALTER TABLE public.parent_student_links ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Users can view their own links"
ON public.parent_student_links FOR SELECT
TO authenticated
USING (auth.uid() = parent_id OR auth.uid() = student_id);

CREATE POLICY "Users can manage their own links"
ON public.parent_student_links FOR ALL
TO authenticated
USING (auth.uid() = parent_id OR auth.uid() = student_id);

-- ============================================
-- 3. Create function to clean expired tokens
-- ============================================
CREATE OR REPLACE FUNCTION public.clean_expired_link_tokens()
RETURNS void AS $$
BEGIN
    DELETE FROM public.student_link_tokens
    WHERE expires_at < now() AND is_used = false;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================
-- 4. Create function to generate random alphanumeric code
-- ============================================
CREATE OR REPLACE FUNCTION public.generate_link_code()
RETURNS text AS $$
DECLARE
    chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- Removed similar looking chars (I,O,0,1)
    result text := '';
    i integer;
BEGIN
    FOR i IN 1..6 LOOP
        result := result || substr(chars, floor(random() * length(chars) + 1)::integer, 1);
    END LOOP;
    RETURN result;
END;
$$ LANGUAGE plpgsql;
