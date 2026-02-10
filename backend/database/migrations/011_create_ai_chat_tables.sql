-- =====================================================
-- AI Chat and Summary Tables Migration
-- Task 7: Integrate AI Services into Backend
-- Description: Tables for AI conversations, messages, and material summaries
-- =====================================================

-- Create ai_conversations table
CREATE TABLE IF NOT EXISTS ai_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title VARCHAR(255),
  subject VARCHAR(100),
  material_id UUID REFERENCES materials(id) ON DELETE SET NULL,
  model_used VARCHAR(100),
  message_count INTEGER DEFAULT 0,
  last_message_at TIMESTAMP WITH TIME ZONE,
  is_archived BOOLEAN DEFAULT false,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create ai_conversation_messages table
CREATE TABLE IF NOT EXISTS ai_conversation_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
  role VARCHAR(20) NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
  content TEXT NOT NULL,
  tokens_used INTEGER,
  model_used VARCHAR(100),
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create ai_summaries table (cache for material summaries)
CREATE TABLE IF NOT EXISTS ai_summaries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  material_id UUID NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
  summary TEXT NOT NULL,
  keywords TEXT[] DEFAULT '{}',
  length VARCHAR(20) DEFAULT 'medium' CHECK (length IN ('short', 'medium', 'long')),
  style VARCHAR(20) DEFAULT 'paragraph' CHECK (style IN ('paragraph', 'bullet')),
  model_used VARCHAR(100),
  tokens_used INTEGER,
  generated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Unique constraint: one summary per material per length/style combination
  CONSTRAINT unique_material_summary UNIQUE (material_id, length, style)
);

-- Create indexes for better query performance
CREATE INDEX idx_ai_conversations_user_id ON ai_conversations(user_id);
CREATE INDEX idx_ai_conversations_material_id ON ai_conversations(material_id);
CREATE INDEX idx_ai_conversations_created_at ON ai_conversations(created_at DESC);
CREATE INDEX idx_ai_conversations_user_created ON ai_conversations(user_id, created_at DESC);

CREATE INDEX idx_ai_messages_conversation_id ON ai_conversation_messages(conversation_id);
CREATE INDEX idx_ai_messages_created_at ON ai_conversation_messages(created_at);

CREATE INDEX idx_ai_summaries_user_id ON ai_summaries(user_id);
CREATE INDEX idx_ai_summaries_material_id ON ai_summaries(material_id);
CREATE INDEX idx_ai_summaries_lookup ON ai_summaries(material_id, length, style);

-- Enable Row Level Security (RLS)
ALTER TABLE ai_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_conversation_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_summaries ENABLE ROW LEVEL SECURITY;

-- RLS Policies for ai_conversations
CREATE POLICY "Users can view their own conversations"
  ON ai_conversations FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own conversations"
  ON ai_conversations FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own conversations"
  ON ai_conversations FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own conversations"
  ON ai_conversations FOR DELETE
  USING (auth.uid() = user_id);

-- RLS Policies for ai_conversation_messages
CREATE POLICY "Users can view messages in their conversations"
  ON ai_conversation_messages FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM ai_conversations 
      WHERE ai_conversations.id = ai_conversation_messages.conversation_id 
      AND ai_conversations.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can create messages in their conversations"
  ON ai_conversation_messages FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM ai_conversations 
      WHERE ai_conversations.id = conversation_id 
      AND ai_conversations.user_id = auth.uid()
    )
  );

-- RLS Policies for ai_summaries
CREATE POLICY "Users can view their own summaries"
  ON ai_summaries FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own summaries"
  ON ai_summaries FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own summaries"
  ON ai_summaries FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own summaries"
  ON ai_summaries FOR DELETE
  USING (auth.uid() = user_id);

-- Trigger to auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION update_ai_chat_tables_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER ai_conversations_updated_at_trigger
  BEFORE UPDATE ON ai_conversations
  FOR EACH ROW
  EXECUTE FUNCTION update_ai_chat_tables_updated_at();

CREATE TRIGGER ai_summaries_updated_at_trigger
  BEFORE UPDATE ON ai_summaries
  FOR EACH ROW
  EXECUTE FUNCTION update_ai_chat_tables_updated_at();

-- Trigger to update conversation message count and last_message_at
CREATE OR REPLACE FUNCTION update_conversation_stats()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE ai_conversations
    SET 
      message_count = message_count + 1,
      last_message_at = NEW.created_at,
      updated_at = NOW()
    WHERE id = NEW.conversation_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE ai_conversations
    SET 
      message_count = GREATEST(0, message_count - 1),
      updated_at = NOW()
    WHERE id = OLD.conversation_id;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER ai_messages_stats_trigger
  AFTER INSERT OR DELETE ON ai_conversation_messages
  FOR EACH ROW
  EXECUTE FUNCTION update_conversation_stats();

-- Comments
COMMENT ON TABLE ai_conversations IS 'AI chat conversations with optional material context';
COMMENT ON TABLE ai_conversation_messages IS 'Individual messages within AI conversations';
COMMENT ON TABLE ai_summaries IS 'Cached AI-generated summaries for materials';

COMMENT ON COLUMN ai_conversations.material_id IS 'Optional reference to material for context-aware chat';
COMMENT ON COLUMN ai_conversations.subject IS 'Educational subject context (e.g., biology, math)';
COMMENT ON COLUMN ai_summaries.keywords IS 'Keywords extracted from the summary';
COMMENT ON COLUMN ai_summaries.length IS 'Summary length preference: short, medium, long';
COMMENT ON COLUMN ai_summaries.style IS 'Summary style: paragraph or bullet points';
