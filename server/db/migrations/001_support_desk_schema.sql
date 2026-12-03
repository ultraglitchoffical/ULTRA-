-- ULTRA+ Support Desk & AI Triage Operations Schema Migration
-- Migration 001: Support Desk Tables & Audit Relational Schema
-- Database Target: PostgreSQL / Supabase / Cloud SQL

-- 1. SUPPORT TICKETS
CREATE TABLE IF NOT EXISTS support_tickets (
    id VARCHAR(64) PRIMARY KEY,
    ticket_number VARCHAR(32) UNIQUE NOT NULL,
    sender_email VARCHAR(255) NOT NULL,
    sender_name VARCHAR(255) DEFAULT 'Anonymous User',
    subject TEXT NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'open', 'ai_handling', 'pending_human', 'resolved', 'closed', 'flagged')),
    priority VARCHAR(16) NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
    category VARCHAR(64) NOT NULL DEFAULT 'general',
    risk_level VARCHAR(16) NOT NULL DEFAULT 'low' CHECK (risk_level IN ('low', 'medium', 'high', 'critical')),
    assigned_agent_name VARCHAR(64) NOT NULL DEFAULT 'Zephyr',
    assigned_human_id VARCHAR(64),
    summary TEXT,
    key_entities JSONB DEFAULT '[]'::jsonb,
    sentiment VARCHAR(32) DEFAULT 'neutral',
    suggested_action TEXT,
    auto_replied BOOLEAN DEFAULT FALSE,
    escalated_to_human BOOLEAN DEFAULT FALSE,
    escalation_reason TEXT,
    tags JSONB DEFAULT '[]'::jsonb,
    source VARCHAR(32) DEFAULT 'email',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_support_tickets_sender ON support_tickets(sender_email);
CREATE INDEX IF NOT EXISTS idx_support_tickets_status ON support_tickets(status);
CREATE INDEX IF NOT EXISTS idx_support_tickets_risk ON support_tickets(risk_level);
CREATE INDEX IF NOT EXISTS idx_support_tickets_category ON support_tickets(category);

-- 2. SUPPORT MESSAGES
CREATE TABLE IF NOT EXISTS support_messages (
    id VARCHAR(64) PRIMARY KEY,
    ticket_id VARCHAR(64) NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
    sender_type VARCHAR(32) NOT NULL CHECK (sender_type IN ('user', 'ai_agent', 'human_admin', 'system')),
    sender_name VARCHAR(255) NOT NULL,
    sender_email VARCHAR(255),
    body TEXT NOT NULL,
    is_internal_note BOOLEAN DEFAULT FALSE,
    prompt_tokens INT DEFAULT 0,
    completion_tokens INT DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_support_messages_ticket ON support_messages(ticket_id);

-- 3. SUPPORT AI ANALYSIS
CREATE TABLE IF NOT EXISTS support_ai_analysis (
    id VARCHAR(64) PRIMARY KEY,
    ticket_id VARCHAR(64) NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
    model_used VARCHAR(64) NOT NULL DEFAULT 'gemini-flash-latest',
    prompt_tokens INT DEFAULT 0,
    completion_tokens INT DEFAULT 0,
    risk_score INT DEFAULT 0,
    prompt_injection_detected BOOLEAN DEFAULT FALSE,
    hazards_detected JSONB DEFAULT '[]'::jsonb,
    automation_eligible BOOLEAN DEFAULT TRUE,
    confidence_score NUMERIC(5,4) DEFAULT 0.9500,
    raw_response JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_support_ai_analysis_ticket ON support_ai_analysis(ticket_id);

-- 4. SUPPORT ACTIONS (AUDIT LOGS)
CREATE TABLE IF NOT EXISTS support_actions (
    id VARCHAR(64) PRIMARY KEY,
    ticket_id VARCHAR(64) NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
    action_type VARCHAR(64) NOT NULL,
    performed_by VARCHAR(255) NOT NULL,
    details TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_support_actions_ticket ON support_actions(ticket_id);

-- 5. SUPPORT TAKEDOWN CASES (DMCA & COPYRIGHT CLAIMS)
CREATE TABLE IF NOT EXISTS support_takedown_cases (
    id VARCHAR(64) PRIMARY KEY,
    ticket_id VARCHAR(64) NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
    claimant_name VARCHAR(255) NOT NULL,
    claimant_email VARCHAR(255) NOT NULL,
    copyright_owner VARCHAR(255) NOT NULL,
    infringing_content_url TEXT NOT NULL,
    work_title VARCHAR(255) NOT NULL,
    case_status VARCHAR(32) NOT NULL DEFAULT 'intake_review' CHECK (case_status IN ('intake_review', 'verification', 'action_taken', 'counter_notice', 'closed', 'rejected')),
    legal_notes TEXT,
    assigned_attorney VARCHAR(255) DEFAULT 'victoradesina418@gmail.com',
    action_timestamp TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_support_takedowns_ticket ON support_takedown_cases(ticket_id);
CREATE INDEX IF NOT EXISTS idx_support_takedowns_status ON support_takedown_cases(case_status);

-- 6. SUPPORT AGENT PROFILES
CREATE TABLE IF NOT EXISTS support_agent_profiles (
    id VARCHAR(64) PRIMARY KEY,
    agent_name VARCHAR(64) UNIQUE NOT NULL,
    persona_title VARCHAR(128) NOT NULL,
    avatar_url TEXT,
    system_tone VARCHAR(32) DEFAULT 'empathetic',
    total_handled_tickets INT DEFAULT 0,
    satisfaction_rating NUMERIC(3,2) DEFAULT 4.90,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 7. SUPPORT KNOWLEDGE BASE
CREATE TABLE IF NOT EXISTS support_knowledge_base (
    id VARCHAR(64) PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    category VARCHAR(64) NOT NULL CHECK (category IN ('PLAYBACK', 'LEGAL', 'ACCOUNTS', 'BILLING', 'TAKEDOWNS', 'SECURITY', 'GENERAL')),
    content TEXT NOT NULL,
    summary TEXT,
    tags JSONB DEFAULT '[]'::jsonb,
    is_ai_enabled BOOLEAN DEFAULT TRUE,
    created_by VARCHAR(255) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_support_kb_category ON support_knowledge_base(category);

-- 8. SUPPORT ATTACHMENTS
CREATE TABLE IF NOT EXISTS support_attachments (
    id VARCHAR(64) PRIMARY KEY,
    ticket_id VARCHAR(64) NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
    message_id VARCHAR(64) REFERENCES support_messages(id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    file_type VARCHAR(64) NOT NULL,
    file_size_bytes BIGINT NOT NULL,
    storage_url TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_support_attachments_ticket ON support_attachments(ticket_id);

-- 9. SUPPORT NOTIFICATIONS
CREATE TABLE IF NOT EXISTS support_notifications (
    id VARCHAR(64) PRIMARY KEY,
    recipient_email VARCHAR(255) NOT NULL,
    ticket_id VARCHAR(64) REFERENCES support_tickets(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN DEFAULT FALSE,
    notification_type VARCHAR(32) NOT NULL DEFAULT 'escalation',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_support_notifications_email ON support_notifications(recipient_email);

-- 10. SUPPORT SETTINGS
CREATE TABLE IF NOT EXISTS support_settings (
    setting_key VARCHAR(64) PRIMARY KEY,
    setting_value JSONB NOT NULL,
    updated_by VARCHAR(255) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- SEED SUPPORT AGENT PROFILES
INSERT INTO support_agent_profiles (id, agent_name, persona_title, is_active)
VALUES 
  ('ag_zephyr', 'Zephyr', 'Senior Playback & Streaming Specialist', TRUE),
  ('ag_james', 'James', 'Legal & Compliance Administrator', TRUE),
  ('ag_chloe', 'Chloe', 'Account & Community Success Guide', TRUE),
  ('ag_maya', 'Maya', 'Platform Billing & VIP Tier Lead', TRUE)
ON CONFLICT (agent_name) DO NOTHING;

-- SEED INITIAL SUPPORT SETTINGS
INSERT INTO support_settings (setting_key, setting_value, updated_by)
VALUES 
  ('support_inbox_config', '{"inboxEmail": "ultragltichsupport@gmail.com", "authorizedAdmins": ["victoradesina418@gmail.com", "ultragltichsupport@gmail.com"]}'::jsonb, 'victoradesina418@gmail.com'),
  ('ai_agent_config', '{"isEnabled": true, "model": "gemini-flash-latest", "riskThreshold": "strict"}'::jsonb, 'victoradesina418@gmail.com')
ON CONFLICT (setting_key) DO NOTHING;
