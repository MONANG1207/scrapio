// Optional Edge Function: Non-blocking email alert relay for SCRAPIO notifications.
// Never blocks core database transactions if SMTP/email provider secrets are unset.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

interface NotifyPayload {
  userId: string;
  title: string;
  body: string;
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405 });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const resendKey = Deno.env.get('RESEND_API_KEY');
  const fromEmail = Deno.env.get('SCRAPIO_FROM_EMAIL') ?? 'alerts@scrapio.in';

  if (!supabaseUrl || !serviceKey) {
    return new Response(
      JSON.stringify({ sent: false, skipped: true, reason: 'Supabase server credentials unset.' }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );
  }

  const authHeader = req.headers.get('authorization') ?? '';
  if (authHeader !== `Bearer ${serviceKey}`) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  const payload = (await req.json()) as NotifyPayload;
  if (!resendKey) {
    return new Response(
      JSON.stringify({
        sent: false,
        skipped: true,
        reason: 'Email provider secret (RESEND_API_KEY) not configured; in-app alert remains active.',
      }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );
  }

  const adminClient = createClient(supabaseUrl, serviceKey);
  const { data: profile } = await adminClient
    .from('profiles')
    .select('email')
    .eq('id', payload.userId)
    .single();

  if (!profile?.email) {
    return new Response(JSON.stringify({ sent: false, skipped: true, reason: 'Recipient email missing' }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }

  const emailRes = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [profile.email],
      subject: payload.title,
      text: payload.body,
    }),
  });

  return new Response(
    JSON.stringify({ sent: emailRes.ok, status: emailRes.status }),
    { status: 200, headers: { 'content-type': 'application/json' } }
  );
});
