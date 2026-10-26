'use client';

/**
 * Typed wrappers around the production database API (Supabase RPC + RLS-protected
 * tables). Every write goes through a server-side function that re-validates
 * input and permissions; nothing here is trusted on its own.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { rpc } from '@/lib/supabase/client';

export interface MyDonation {
  org_id: string;
  org_name: string;
  id: string;
  type: string;
  brand: string;
  model: string;
  description: string;
  condition: string;
  inspection: 'pending' | 'approved' | 'rejected';
  availability: 'available' | 'reserved' | 'handed_off' | 'unavailable' | 'withdrawn';
  received_at: string;
  last_inspection_note: string | null;
  handoff_status: string | null;
}

export interface MyRequest {
  org_id: string;
  org_name: string;
  id: string;
  accepted_types: string[];
  weight_requirement: number;
  seat_width: number | null;
  urgency: number;
  region: string;
  status: 'active' | 'reserved' | 'fulfilled' | 'cancelled' | 'closed';
  verification: 'unverified' | 'verified';
  submitted_at: string;
  needs_delivery: boolean;
  max_travel_miles: number | null;
  handoff_id: string | null;
  handoff_status: string | null;
  reserved_until: string | null;
  pickup_note: string | null;
  item_type: string | null;
  item_description: string | null;
  org_public_address: string | null;
}

export interface Listing {
  org_id: string;
  org_name: string;
  id: string;
  type: string;
  brand: string;
  model: string;
  description: string;
  condition: string;
  weight_capacity: number;
  seat_width: number | null;
  seat_depth: number | null;
  overall_width: number | null;
  foldable: boolean | null;
  handle_height_min: number | null;
  handle_height_max: number | null;
  wheels: number | null;
  can_deliver: boolean;
  region: string;
  approx_lat: number;
  approx_lng: number;
  received_at: string;
  available_from: string | null;
  photo_paths: string[];
  distance_miles: number | null;
  total_count: number;
}

export interface PublicOrg {
  id: string;
  name: string;
  description: string;
  public_address: string;
  lat: number | null;
  lng: number | null;
  service_regions: string[];
  website: string;
  available_items: number;
  accepts_donations: boolean;
  accepts_requests: boolean;
}

export interface Notification {
  id: number;
  kind: string;
  title: string;
  body: string;
  link: string;
  created_at: string;
  read_at: string | null;
}

export interface ListingFilters {
  type?: string;
  lat?: number;
  lng?: number;
  radius?: number;
  minCapacity?: number;
  seatWidth?: number;
  seatDepth?: number;
  handleHeight?: number;
  minCondition?: string;
  foldable?: boolean;
  delivery?: boolean;
  org?: string;
  q?: string;
  sort?: 'recent' | 'distance' | 'available' | 'capacity';
  limit?: number;
  offset?: number;
}

export async function searchListings(sb: SupabaseClient, f: ListingFilters): Promise<Listing[]> {
  return rpc<Listing[]>(sb, 'mr_public_listings', {
    p_type: f.type ?? null,
    p_lat: f.lat ?? null,
    p_lng: f.lng ?? null,
    p_radius_miles: f.radius ?? null,
    p_min_capacity: f.minCapacity ?? null,
    p_seat_width: f.seatWidth ?? null,
    p_seat_depth: f.seatDepth ?? null,
    p_handle_height: f.handleHeight ?? null,
    p_min_condition: f.minCondition ?? null,
    p_foldable: f.foldable ?? null,
    p_delivery: f.delivery ?? null,
    p_org: f.org ?? null,
    p_query: f.q ?? null,
    p_sort: f.sort ?? 'recent',
    p_limit: f.limit ?? 24,
    p_offset: f.offset ?? 0,
  });
}

export const publicOrganizations = (sb: SupabaseClient) => rpc<PublicOrg[]>(sb, 'mr_public_organizations');
export const publicStats = async (sb: SupabaseClient) =>
  (await rpc<{ verified_orgs: number; available_items: number; completed_handoffs: number }[]>(sb, 'mr_public_stats'))[0] ?? { verified_orgs: 0, available_items: 0, completed_handoffs: 0 };
export const myDonations = (sb: SupabaseClient) => rpc<MyDonation[]>(sb, 'mr_my_donations');
export const myRequests = (sb: SupabaseClient) => rpc<MyRequest[]>(sb, 'mr_my_requests');

export async function myNotifications(sb: SupabaseClient, limit = 50): Promise<Notification[]> {
  const { data, error } = await sb.from('notifications').select('*').order('created_at', { ascending: false }).limit(limit);
  if (error) throw new Error(error.message);
  return data as Notification[];
}

export async function myMemberships(sb: SupabaseClient): Promise<{ org_id: string; role: string; name: string; verification_status: string }[]> {
  const { data: session } = await sb.auth.getSession();
  const uid = session.session?.user.id;
  if (!uid) return [];
  const { data, error } = await sb.from('memberships').select('org_id, role, organizations(name, verification_status)').eq('user_id', uid);
  if (error) throw new Error(error.message);
  return (data ?? []).map((m: { org_id: string; role: string; organizations: unknown }) => {
    const o = (Array.isArray(m.organizations) ? m.organizations[0] : m.organizations) as { name: string; verification_status: string } | null;
    return { org_id: m.org_id, role: m.role, name: o?.name ?? '', verification_status: o?.verification_status ?? 'unverified' };
  });
}

export async function mySaved(sb: SupabaseClient): Promise<{ org_id: string; equipment_id: string }[]> {
  const { data, error } = await sb.from('saved_listings').select('org_id, equipment_id');
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function messages(sb: SupabaseClient, orgId: string, requestId: string) {
  const { data, error } = await sb.from('request_messages').select('id, sender_role, body, created_at').eq('org_id', orgId).eq('request_id', requestId).order('created_at');
  if (error) throw new Error(error.message);
  return data as { id: number; sender_role: 'recipient' | 'coordinator'; body: string; created_at: string }[];
}
