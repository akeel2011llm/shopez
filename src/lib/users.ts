// ===========================================
// Account approval, against the real database
// ===========================================
//
// Reads rely on the `profiles_select_admin` policy: an approved administrator
// sees every row, anyone else sees only their own and approved peers.
// Writes go through the `admin_set_profile_approval` function (migration 002),
// which re-checks the caller is an approved admin and refuses self-changes.
// This file only asks; the database decides.

import { supabase } from './supabase/client';
import type { ApprovalStatus } from '@/contexts/auth-context';
import type { Profile } from '@/types';

export class UserAdminError extends Error {}

export type AccountRow = Profile & {
  approval_status: ApprovalStatus;
  approved_at: string | null;
};

const COLUMNS =
  'id, email, username, display_name, avatar_url, role, is_active, created_at, updated_at, approval_status, approved_at';

export async function listAccounts(): Promise<AccountRow[]> {
  const { data, error } = await supabase
    .from('profiles')
    .select(COLUMNS)
    .order('created_at', { ascending: false })
    .limit(500);
  if (error) throw new UserAdminError(`Could not load accounts: ${error.message}`);
  return (data ?? []) as unknown as AccountRow[];
}

export async function setApproval(targetId: string, status: ApprovalStatus): Promise<void> {
  const { error } = await supabase.rpc('admin_set_profile_approval', {
    p_target: targetId,
    p_status: status,
  });
  if (error) throw new UserAdminError(error.message);
}
