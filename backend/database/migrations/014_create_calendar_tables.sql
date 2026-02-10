-- =====================================================
-- Calendar & Scheduling System Migration
-- Description: Calendar events with recurring support, reminders, and study plan integration
-- Scalability: Optimized indexes for date range queries, partitioning-ready
-- =====================================================

-- Create enum for event types
DO $$
BEGIN
  CREATE TYPE calendar_event_type AS ENUM (
    'study_session',
    'quiz_scheduled',
    'assignment_due',
    'revision',
    'break',
    'exam',
    'meeting',
    'reminder',
    'custom'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END$$;

-- Create enum for recurrence frequency
DO $$
BEGIN
  CREATE TYPE recurrence_frequency AS ENUM (
    'daily',
    'weekly',
    'biweekly',
    'monthly',
    'yearly'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END$$;

-- Create enum for event status
DO $$
BEGIN
  CREATE TYPE calendar_event_status AS ENUM (
    'scheduled',
    'in_progress',
    'completed',
    'cancelled',
    'missed'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END$$;

-- =====================================================
-- CALENDAR EVENTS TABLE (Main table)
-- =====================================================
CREATE TABLE IF NOT EXISTS calendar_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Event details
  title VARCHAR(255) NOT NULL,
  description TEXT,
  event_type calendar_event_type DEFAULT 'custom',
  color VARCHAR(20) DEFAULT '#6366f1',

  -- Timing
  start_time TIMESTAMP WITH TIME ZONE NOT NULL,
  end_time TIMESTAMP WITH TIME ZONE NOT NULL,
  all_day BOOLEAN DEFAULT false,
  timezone VARCHAR(50) DEFAULT 'UTC',

  -- Location (for future features)
  location VARCHAR(255),
  location_url VARCHAR(500),

  -- Status
  status calendar_event_status DEFAULT 'scheduled',
  completed_at TIMESTAMP WITH TIME ZONE,

  -- Relations to other entities
  course_id UUID REFERENCES courses(id) ON DELETE SET NULL,
  material_id UUID REFERENCES materials(id) ON DELETE SET NULL,
  quiz_id UUID REFERENCES quizzes(id) ON DELETE SET NULL,
  study_plan_id UUID REFERENCES study_plans(id) ON DELETE SET NULL,
  study_task_id UUID REFERENCES study_tasks(id) ON DELETE SET NULL,

  -- Recurrence (NULL = non-recurring)
  is_recurring BOOLEAN DEFAULT false,
  recurrence_rule_id UUID,

  -- Parent event for recurring instances
  parent_event_id UUID REFERENCES calendar_events(id) ON DELETE CASCADE,
  occurrence_date DATE, -- For recurring event instances

  -- Reminders (JSON array of reminder configurations)
  reminders JSONB DEFAULT '[{"minutes_before": 30, "type": "notification"}]'::jsonb,

  -- Metadata
  metadata JSONB DEFAULT '{}',

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

  -- Constraints
  CONSTRAINT valid_time_range CHECK (end_time > start_time),
  CONSTRAINT valid_occurrence CHECK (
    (is_recurring = false AND recurrence_rule_id IS NULL AND parent_event_id IS NULL)
    OR (is_recurring = true AND recurrence_rule_id IS NOT NULL)
    OR (parent_event_id IS NOT NULL AND occurrence_date IS NOT NULL)
  )
);

-- =====================================================
-- RECURRENCE RULES TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS recurrence_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Recurrence pattern
  frequency recurrence_frequency NOT NULL,
  interval_value INTEGER DEFAULT 1, -- Every N days/weeks/months

  -- Weekly recurrence: which days (0=Sunday, 6=Saturday)
  days_of_week INTEGER[] DEFAULT NULL,

  -- Monthly recurrence: which day of month (1-31)
  day_of_month INTEGER,

  -- End conditions
  end_type VARCHAR(20) DEFAULT 'never', -- 'never', 'date', 'count'
  end_date DATE,
  occurrence_count INTEGER,

  -- Tracking
  occurrences_generated INTEGER DEFAULT 0,

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

  -- Constraints
  CONSTRAINT valid_interval CHECK (interval_value > 0),
  CONSTRAINT valid_day_of_month CHECK (day_of_month IS NULL OR (day_of_month >= 1 AND day_of_month <= 31)),
  CONSTRAINT valid_end_config CHECK (
    (end_type = 'never')
    OR (end_type = 'date' AND end_date IS NOT NULL)
    OR (end_type = 'count' AND occurrence_count IS NOT NULL AND occurrence_count > 0)
  )
);

-- Add foreign key for recurrence rules (if not exists)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'fk_recurrence_rule'
    AND table_name = 'calendar_events'
  ) THEN
    ALTER TABLE calendar_events
      ADD CONSTRAINT fk_recurrence_rule
      FOREIGN KEY (recurrence_rule_id)
      REFERENCES recurrence_rules(id) ON DELETE SET NULL;
  END IF;
END$$;

-- =====================================================
-- EVENT REMINDERS LOG TABLE (for tracking sent reminders)
-- =====================================================
CREATE TABLE IF NOT EXISTS event_reminders_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES calendar_events(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Reminder details
  reminder_time TIMESTAMP WITH TIME ZONE NOT NULL,
  reminder_type VARCHAR(20) DEFAULT 'notification', -- 'notification', 'email', 'sms'

  -- Status
  is_sent BOOLEAN DEFAULT false,
  sent_at TIMESTAMP WITH TIME ZONE,
  error_message TEXT,

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- INDEXES FOR HIGH-PERFORMANCE QUERIES
-- =====================================================

-- Primary query: events in a date range for a user (calendar view)
CREATE INDEX IF NOT EXISTS idx_calendar_events_user_daterange
  ON calendar_events(user_id, start_time, end_time)
  WHERE status != 'cancelled';

-- Index for specific date lookup (daily view)
CREATE INDEX IF NOT EXISTS idx_calendar_events_user_date
  ON calendar_events(user_id, DATE(start_time AT TIME ZONE 'UTC'))
  WHERE status != 'cancelled';

-- Index for event type filtering
CREATE INDEX IF NOT EXISTS idx_calendar_events_type
  ON calendar_events(user_id, event_type, start_time);

-- Index for related entities
CREATE INDEX IF NOT EXISTS idx_calendar_events_course
  ON calendar_events(course_id, start_time)
  WHERE course_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_calendar_events_study_plan
  ON calendar_events(study_plan_id, start_time)
  WHERE study_plan_id IS NOT NULL;

-- Index for recurring events
CREATE INDEX IF NOT EXISTS idx_calendar_events_recurring
  ON calendar_events(recurrence_rule_id, start_time)
  WHERE is_recurring = true;

-- Index for event instances (children of recurring events)
CREATE INDEX IF NOT EXISTS idx_calendar_events_parent
  ON calendar_events(parent_event_id, occurrence_date)
  WHERE parent_event_id IS NOT NULL;

-- Index for pending reminders
CREATE INDEX IF NOT EXISTS idx_event_reminders_pending
  ON event_reminders_log(reminder_time)
  WHERE is_sent = false;

-- =====================================================
-- ROW LEVEL SECURITY (RLS)
-- =====================================================

ALTER TABLE calendar_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE recurrence_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE event_reminders_log ENABLE ROW LEVEL SECURITY;

-- Calendar events: Users can manage their own
DROP POLICY IF EXISTS calendar_events_select_own ON calendar_events;
CREATE POLICY calendar_events_select_own ON calendar_events
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS calendar_events_insert_own ON calendar_events;
CREATE POLICY calendar_events_insert_own ON calendar_events
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS calendar_events_update_own ON calendar_events;
CREATE POLICY calendar_events_update_own ON calendar_events
  FOR UPDATE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS calendar_events_delete_own ON calendar_events;
CREATE POLICY calendar_events_delete_own ON calendar_events
  FOR DELETE USING (auth.uid() = user_id);

-- Recurrence rules: Users can manage their own
DROP POLICY IF EXISTS recurrence_rules_all_own ON recurrence_rules;
CREATE POLICY recurrence_rules_all_own ON recurrence_rules
  FOR ALL USING (auth.uid() = user_id);

-- Reminders log: Users can view their own
DROP POLICY IF EXISTS event_reminders_select_own ON event_reminders_log;
CREATE POLICY event_reminders_select_own ON event_reminders_log
  FOR SELECT USING (auth.uid() = user_id);

-- System can manage reminders
DROP POLICY IF EXISTS event_reminders_system ON event_reminders_log;
CREATE POLICY event_reminders_system ON event_reminders_log
  FOR ALL USING (true);

-- =====================================================
-- TRIGGERS
-- =====================================================

-- Auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION update_calendar_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS calendar_events_updated_at_trigger ON calendar_events;
CREATE TRIGGER calendar_events_updated_at_trigger
  BEFORE UPDATE ON calendar_events
  FOR EACH ROW
  EXECUTE FUNCTION update_calendar_updated_at();

DROP TRIGGER IF EXISTS recurrence_rules_updated_at_trigger ON recurrence_rules;
CREATE TRIGGER recurrence_rules_updated_at_trigger
  BEFORE UPDATE ON recurrence_rules
  FOR EACH ROW
  EXECUTE FUNCTION update_calendar_updated_at();

-- Auto-set completed_at when status changes to completed
CREATE OR REPLACE FUNCTION set_event_completed_at()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'completed' AND OLD.status != 'completed' THEN
    NEW.completed_at = NOW();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS calendar_event_completed_trigger ON calendar_events;
CREATE TRIGGER calendar_event_completed_trigger
  BEFORE UPDATE ON calendar_events
  FOR EACH ROW
  EXECUTE FUNCTION set_event_completed_at();

-- =====================================================
-- HELPER FUNCTIONS
-- =====================================================

-- Function to get events in a date range
CREATE OR REPLACE FUNCTION get_events_in_range(
  p_user_id UUID,
  p_start_date TIMESTAMP WITH TIME ZONE,
  p_end_date TIMESTAMP WITH TIME ZONE,
  p_event_type calendar_event_type DEFAULT NULL,
  p_include_cancelled BOOLEAN DEFAULT false
)
RETURNS TABLE (
  id UUID,
  user_id UUID,
  title VARCHAR(255),
  description TEXT,
  event_type calendar_event_type,
  color VARCHAR(20),
  start_time TIMESTAMP WITH TIME ZONE,
  end_time TIMESTAMP WITH TIME ZONE,
  all_day BOOLEAN,
  status calendar_event_status,
  course_id UUID,
  quiz_id UUID,
  is_recurring BOOLEAN,
  parent_event_id UUID,
  reminders JSONB,
  metadata JSONB
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    e.id,
    e.user_id,
    e.title,
    e.description,
    e.event_type,
    e.color,
    e.start_time,
    e.end_time,
    e.all_day,
    e.status,
    e.course_id,
    e.quiz_id,
    e.is_recurring,
    e.parent_event_id,
    e.reminders,
    e.metadata
  FROM calendar_events e
  WHERE e.user_id = p_user_id
    AND e.start_time < p_end_date
    AND e.end_time > p_start_date
    AND (p_include_cancelled OR e.status != 'cancelled')
    AND (p_event_type IS NULL OR e.event_type = p_event_type)
  ORDER BY e.start_time ASC;
END;
$$ LANGUAGE plpgsql STABLE;

-- Function to get today's events
CREATE OR REPLACE FUNCTION get_todays_events(
  p_user_id UUID,
  p_timezone VARCHAR(50) DEFAULT 'UTC'
)
RETURNS TABLE (
  id UUID,
  title VARCHAR(255),
  event_type calendar_event_type,
  start_time TIMESTAMP WITH TIME ZONE,
  end_time TIMESTAMP WITH TIME ZONE,
  status calendar_event_status,
  color VARCHAR(20)
) AS $$
DECLARE
  v_today_start TIMESTAMP WITH TIME ZONE;
  v_today_end TIMESTAMP WITH TIME ZONE;
BEGIN
  v_today_start := DATE_TRUNC('day', NOW() AT TIME ZONE p_timezone) AT TIME ZONE p_timezone;
  v_today_end := v_today_start + INTERVAL '1 day';

  RETURN QUERY
  SELECT
    e.id,
    e.title,
    e.event_type,
    e.start_time,
    e.end_time,
    e.status,
    e.color
  FROM calendar_events e
  WHERE e.user_id = p_user_id
    AND e.start_time < v_today_end
    AND e.end_time > v_today_start
    AND e.status NOT IN ('cancelled')
  ORDER BY e.start_time ASC;
END;
$$ LANGUAGE plpgsql STABLE;

-- Function to get upcoming events
CREATE OR REPLACE FUNCTION get_upcoming_events(
  p_user_id UUID,
  p_limit INTEGER DEFAULT 10
)
RETURNS TABLE (
  id UUID,
  title VARCHAR(255),
  event_type calendar_event_type,
  start_time TIMESTAMP WITH TIME ZONE,
  end_time TIMESTAMP WITH TIME ZONE,
  status calendar_event_status,
  color VARCHAR(20),
  course_title VARCHAR(255)
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    e.id,
    e.title,
    e.event_type,
    e.start_time,
    e.end_time,
    e.status,
    e.color,
    c.title AS course_title
  FROM calendar_events e
  LEFT JOIN courses c ON c.id = e.course_id
  WHERE e.user_id = p_user_id
    AND e.start_time > NOW()
    AND e.status = 'scheduled'
  ORDER BY e.start_time ASC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql STABLE;

-- Function to generate recurring event instances
CREATE OR REPLACE FUNCTION generate_recurring_instances(
  p_event_id UUID,
  p_until_date DATE DEFAULT (CURRENT_DATE + INTERVAL '3 months')
)
RETURNS INTEGER AS $$
DECLARE
  v_event RECORD;
  v_rule RECORD;
  v_current_date DATE;
  v_instance_count INTEGER := 0;
  v_day INTEGER;
BEGIN
  -- Get the parent event
  SELECT * INTO v_event FROM calendar_events WHERE id = p_event_id AND is_recurring = true;
  IF NOT FOUND THEN
    RETURN 0;
  END IF;

  -- Get the recurrence rule
  SELECT * INTO v_rule FROM recurrence_rules WHERE id = v_event.recurrence_rule_id;
  IF NOT FOUND THEN
    RETURN 0;
  END IF;

  -- Start from the day after the parent event
  v_current_date := DATE(v_event.start_time) + INTERVAL '1 day' * v_rule.interval_value;

  -- Generate instances
  WHILE v_current_date <= p_until_date LOOP
    -- Check end conditions
    IF v_rule.end_type = 'date' AND v_current_date > v_rule.end_date THEN
      EXIT;
    END IF;

    IF v_rule.end_type = 'count' AND v_rule.occurrences_generated >= v_rule.occurrence_count THEN
      EXIT;
    END IF;

    -- Check if day matches for weekly recurrence
    IF v_rule.frequency = 'weekly' AND v_rule.days_of_week IS NOT NULL THEN
      v_day := EXTRACT(DOW FROM v_current_date)::INTEGER;
      IF NOT (v_day = ANY(v_rule.days_of_week)) THEN
        v_current_date := v_current_date + INTERVAL '1 day';
        CONTINUE;
      END IF;
    END IF;

    -- Check if instance already exists
    IF NOT EXISTS (
      SELECT 1 FROM calendar_events
      WHERE parent_event_id = p_event_id
      AND occurrence_date = v_current_date
    ) THEN
      -- Create instance
      INSERT INTO calendar_events (
        user_id, title, description, event_type, color,
        start_time, end_time, all_day, timezone,
        status, course_id, material_id, quiz_id, study_plan_id,
        parent_event_id, occurrence_date, reminders, metadata
      )
      SELECT
        user_id, title, description, event_type, color,
        v_current_date + (start_time::TIME),
        v_current_date + (end_time::TIME),
        all_day, timezone,
        'scheduled', course_id, material_id, quiz_id, study_plan_id,
        id, v_current_date, reminders, metadata
      FROM calendar_events
      WHERE id = p_event_id;

      v_instance_count := v_instance_count + 1;

      -- Update occurrence count
      UPDATE recurrence_rules
      SET occurrences_generated = occurrences_generated + 1
      WHERE id = v_rule.id;
    END IF;

    -- Move to next occurrence based on frequency
    CASE v_rule.frequency
      WHEN 'daily' THEN
        v_current_date := v_current_date + (v_rule.interval_value || ' days')::INTERVAL;
      WHEN 'weekly' THEN
        v_current_date := v_current_date + INTERVAL '1 day'; -- Check each day for weekly
      WHEN 'biweekly' THEN
        v_current_date := v_current_date + (v_rule.interval_value * 2 || ' weeks')::INTERVAL;
      WHEN 'monthly' THEN
        v_current_date := v_current_date + (v_rule.interval_value || ' months')::INTERVAL;
      WHEN 'yearly' THEN
        v_current_date := v_current_date + (v_rule.interval_value || ' years')::INTERVAL;
    END CASE;
  END LOOP;

  RETURN v_instance_count;
END;
$$ LANGUAGE plpgsql;

-- Function to get event statistics for a period
CREATE OR REPLACE FUNCTION get_calendar_stats(
  p_user_id UUID,
  p_start_date DATE,
  p_end_date DATE
)
RETURNS TABLE (
  total_events BIGINT,
  completed_events BIGINT,
  missed_events BIGINT,
  upcoming_events BIGINT,
  study_sessions BIGINT,
  total_study_hours NUMERIC
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    COUNT(*)::BIGINT AS total_events,
    COUNT(*) FILTER (WHERE status = 'completed')::BIGINT AS completed_events,
    COUNT(*) FILTER (WHERE status = 'missed')::BIGINT AS missed_events,
    COUNT(*) FILTER (WHERE status = 'scheduled' AND start_time > NOW())::BIGINT AS upcoming_events,
    COUNT(*) FILTER (WHERE event_type = 'study_session')::BIGINT AS study_sessions,
    COALESCE(
      SUM(EXTRACT(EPOCH FROM (end_time - start_time)) / 3600)
      FILTER (WHERE event_type = 'study_session' AND status = 'completed'),
      0
    )::NUMERIC AS total_study_hours
  FROM calendar_events
  WHERE user_id = p_user_id
    AND DATE(start_time) >= p_start_date
    AND DATE(start_time) <= p_end_date
    AND status != 'cancelled';
END;
$$ LANGUAGE plpgsql STABLE;

-- =====================================================
-- GRANTS
-- =====================================================

GRANT SELECT, INSERT, UPDATE, DELETE ON calendar_events TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON recurrence_rules TO authenticated;
GRANT SELECT ON event_reminders_log TO authenticated;

-- =====================================================
-- COMMENTS
-- =====================================================

COMMENT ON TABLE calendar_events IS 'User calendar events with recurring support and study plan integration';
COMMENT ON TABLE recurrence_rules IS 'Recurrence patterns for calendar events';
COMMENT ON TABLE event_reminders_log IS 'Log of sent reminders for events';
COMMENT ON FUNCTION get_events_in_range IS 'Get events within a date range with optional filtering';
COMMENT ON FUNCTION get_todays_events IS 'Get all events for today in user timezone';
COMMENT ON FUNCTION generate_recurring_instances IS 'Generate instances for recurring events';
