-- Page views, counted per day and per page. No visitor information is stored.
CREATE TABLE page_views (
  day TEXT NOT NULL,
  page TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (day, page)
);
CREATE INDEX idx_page_views_day ON page_views (day);

-- Faster date filtering for the other metrics.
CREATE INDEX idx_clicks_day ON contact_clicks (day);
CREATE INDEX idx_messages_created_at ON messages (created_at);