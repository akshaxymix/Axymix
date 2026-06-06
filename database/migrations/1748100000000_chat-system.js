exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE IF NOT EXISTS email_verifications (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      email VARCHAR(255) NOT NULL,
      name VARCHAR(255),
      code VARCHAR(6) NOT NULL,
      chat_token VARCHAR(128),
      expires_at TIMESTAMPTZ NOT NULL,
      verified_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_email_verifications_email ON email_verifications(email);
    CREATE INDEX IF NOT EXISTS idx_email_verifications_chat_token ON email_verifications(chat_token);

    CREATE TABLE IF NOT EXISTS chat_conversations (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      visitor_name VARCHAR(255) NOT NULL,
      visitor_email VARCHAR(255) NOT NULL,
      customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
      status VARCHAR(20) DEFAULT 'waiting' CHECK (status IN ('waiting', 'active', 'closed')),
      assigned_to UUID REFERENCES customers(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
      closed_at TIMESTAMPTZ
    );
    CREATE INDEX IF NOT EXISTS idx_chat_conversations_email ON chat_conversations(visitor_email);
    CREATE INDEX IF NOT EXISTS idx_chat_conversations_status ON chat_conversations(status);
    CREATE INDEX IF NOT EXISTS idx_chat_conversations_customer ON chat_conversations(customer_id);

    CREATE TABLE IF NOT EXISTS chat_messages (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      conversation_id UUID NOT NULL REFERENCES chat_conversations(id) ON DELETE CASCADE,
      sender_type VARCHAR(20) NOT NULL CHECK (sender_type IN ('visitor', 'customer', 'staff')),
      sender_id UUID REFERENCES customers(id) ON DELETE SET NULL,
      sender_name VARCHAR(255) NOT NULL,
      content TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_chat_messages_conversation ON chat_messages(conversation_id);

    CREATE OR REPLACE TRIGGER update_chat_conversations_updated_at
      BEFORE UPDATE ON chat_conversations
      FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    DROP TABLE IF EXISTS chat_messages;
    DROP TABLE IF EXISTS chat_conversations;
    DROP TABLE IF EXISTS email_verifications;
  `);
};
