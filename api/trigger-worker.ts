// Starts the scrape worker (GitHub Actions workflow) on demand.
//
// Same contract as supabase/functions/trigger-worker, but it ships with the
// Vercel deployment, so nothing needs deploying to Supabase. The GitHub token
// stays server-side here and never reaches the browser bundle.
//
// Vercel environment variables:
//   GITHUB_DISPATCH_TOKEN  fine-grained token, "Actions: Read and write" only
//   GITHUB_REPO            owner/name, e.g. akeel2011llm/shopez
//   GITHUB_REF             branch holding scrape.yml (defaults to main)
//   VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY (already set for the frontend)

import { createClient } from '@supabase/supabase-js';

function reply(status: number, body: Record<string, unknown>): Response {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: Request): Promise<Response> {
  const authorization = request.headers.get('Authorization');
  if (!authorization) return reply(401, { error: 'Sign in first' });

  const supabaseUrl = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) return reply(503, { error: 'Supabase is not configured on the server' });

  // Runs AS the caller, so the database decides who is an administrator.
  const supabase = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: isAdmin, error: adminError } = await supabase.rpc('current_user_is_approved_admin');
  if (adminError) return reply(401, { error: 'Could not verify the session' });
  if (isAdmin !== true) return reply(403, { error: 'Only an approved administrator may start the worker' });

  const { count, error: queueError } = await supabase
    .from('scraping_jobs')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'pending');
  if (queueError) return reply(500, { error: 'Could not read the queue' });
  if (!count) return reply(200, { dispatched: false, reason: 'No job is waiting' });

  const token = process.env.GITHUB_DISPATCH_TOKEN;
  const repo = process.env.GITHUB_REPO;
  if (!token || !repo) {
    return reply(503, {
      error: 'Add GITHUB_DISPATCH_TOKEN and GITHUB_REPO in the Vercel project environment variables, then redeploy',
    });
  }

  const response = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/scrape.yml/dispatches`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
      'User-Agent': 'shopez-trigger-worker',
    },
    body: JSON.stringify({ ref: process.env.GITHUB_REF ?? 'main' }),
  });

  if (response.status !== 204) {
    console.error(`GitHub dispatch failed: ${response.status}`);
    const hint =
      response.status === 404
        ? ' - check GITHUB_REPO, that the token can access it, and that scrape.yml exists on GITHUB_REF'
        : response.status === 422
          ? ' - GITHUB_REF is not a branch that contains scrape.yml'
          : response.status === 401 || response.status === 403
            ? ' - the token is invalid or lacks "Actions: Read and write"'
            : '';
    return reply(502, { error: `GitHub refused the request (${response.status})${hint}` });
  }
  return reply(200, { dispatched: true });
}
