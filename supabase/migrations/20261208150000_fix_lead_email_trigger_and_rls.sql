/*
  # Fix Lead Email Trigger Duplication & Contact Form RLS

  1. Scope `notify_lead_welcome_email()` to `NEW.source = 'referral'` only.
     - Admin-created referral leads (`LeadsManagement.jsx`) insert directly into `leads`
       and rely on this DB trigger for the welcome/notification email.
     - All other lead creation paths (`submit-lead` Edge Function, `leadsService.js`
       fallback, and `Contact.jsx`) invoke `send-lead-welcome-email` explicitly.
       Firing the DB trigger unconditionally caused duplicate sends on direct inserts
       and conflicted with `pending_review`.

  2. Restore `anon` INSERT RLS for `contact_page` / `contact_form` leads (`status = 'new'`)
     while keeping `pending_review` enforcement for public Join/website fallback inserts.
*/

CREATE OR REPLACE FUNCTION public.notify_lead_welcome_email()
RETURNS TRIGGER AS $$
DECLARE
  v_shared_secret TEXT;
BEGIN
  IF NEW.source IS DISTINCT FROM 'referral' THEN
    RETURN NEW;
  END IF;

  SELECT decrypted_secret INTO v_shared_secret
  FROM vault.decrypted_secrets
  WHERE name = 'lead_webhook_secret';

  PERFORM net.http_post(
    url := 'https://jqekzavaerbxjzyeihvv.supabase.co/functions/v1/send-lead-welcome-email',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || COALESCE(v_shared_secret, '')
    ),
    body := jsonb_build_object(
      'type', 'INSERT',
      'table', 'leads',
      'schema', 'public',
      'record', to_jsonb(NEW),
      'old_record', NULL
    )
  );

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions, vault, net;

DROP POLICY IF EXISTS "Public can submit a website lead" ON leads;
CREATE POLICY "Public can submit a website lead"
  ON leads FOR INSERT
  TO anon
  WITH CHECK (
    (
      status = 'pending_review'
      AND source IN ('website', 'referral', 'contact_page', 'contact_form', 'sub_committee_page', 'partner_portal', 'other')
    )
    OR (
      status = 'new'
      AND source IN ('contact_page', 'contact_form')
    )
  );
