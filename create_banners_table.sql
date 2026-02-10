-- Create banners table for admin dashboard
CREATE TABLE IF NOT EXISTS banners (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(255) NOT NULL,
    description TEXT,
    image_url VARCHAR(500) NOT NULL,
    action_url VARCHAR(500),
    action_type VARCHAR(50) DEFAULT 'url' CHECK (action_type IN ('url', 'screen', 'external')),
    target_role VARCHAR(50) DEFAULT 'student' CHECK (target_role IN ('student', 'parent', 'teacher', 'all')),
    is_active BOOLEAN DEFAULT true,
    display_order INTEGER DEFAULT 0,
    starts_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    ends_at TIMESTAMP WITH TIME ZONE DEFAULT (NOW() + INTERVAL '30 days'),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create index for better performance
CREATE INDEX IF NOT EXISTS idx_banners_is_active ON banners(is_active);
CREATE INDEX IF NOT EXISTS idx_banners_target_role ON banners(target_role);
CREATE INDEX IF NOT EXISTS idx_banners_display_order ON banners(display_order);
CREATE INDEX IF NOT EXISTS idx_banners_dates ON banners(starts_at, ends_at);

-- Enable RLS (Row Level Security)
ALTER TABLE banners ENABLE ROW LEVEL SECURITY;

-- Create policy for admin users (full access)
CREATE POLICY "Admin full access to banners" ON banners
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM users 
            WHERE users.id = auth.uid() 
            AND users.role = 'admin'
        )
    );

-- Create policy for read access for authenticated users
CREATE POLICY "Authenticated users can read active banners" ON banners
    FOR SELECT USING (
        auth.uid() IS NOT NULL 
        AND is_active = true 
        AND starts_at <= NOW() 
        AND ends_at >= NOW()
    );

-- Insert sample data
INSERT INTO banners (title, description, image_url, action_url, action_type, target_role, display_order) VALUES
('Welcome to FIS Learning', 'Start your educational journey with us', 'https://picsum.photos/seed/banner1/800/400.jpg', '/home', 'screen', 'all', 1),
('New Courses Available', 'Check out our latest courses and programs', 'https://picsum.photos/seed/banner2/800/400.jpg', '/courses', 'screen', 'student', 2),
('Parent Dashboard', 'Monitor your child''s progress', 'https://picsum.photos/seed/banner3/800/400.jpg', '/parent/dashboard', 'screen', 'parent', 3);

-- Create trigger for updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_banners_updated_at 
    BEFORE UPDATE ON banners 
    FOR EACH ROW 
    EXECUTE FUNCTION update_updated_at_column();
