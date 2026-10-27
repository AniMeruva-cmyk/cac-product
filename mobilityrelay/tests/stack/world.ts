/** A small, realistic world built only through public APIs (plus the one owner step: naming the platform administrator). */
import { enrollMfa, rpc, service, user } from './helpers';

export const CHECKLIST = { frame: 'pass', wheels: 'pass', brakes: 'pass', folding: 'na', parts: 'pass', cleaned: 'pass', capacityLabel: 'pass' };
export const donation = {
  type: 'Walker', description: 'Folding walker with front wheels', condition: 'Good', weightCapacity: 300, seatWidth: null,
  region: 'Charlotte', location: { lat: 35.21234, lng: -80.85678 }, pickupAddress: '123 Private Lane', brand: 'Drive', model: 'Deluxe',
  foldable: true, handleHeightMin: 30, handleHeightMax: 38, wheels: 2, canDeliver: false,
};
export const request = { pseudonym: 'J.M.', acceptedTypes: ['Walker'], weightRequirement: 180, seatWidth: null, urgency: 3, region: 'Charlotte', notes: '', needsFoldable: true, handleHeight: 34 };

export async function world() {
  const [platform, adminA, coordA, adminB, donor, donor2, recip, recip2] = await Promise.all([
    user('platform'), user('admin-a'), user('coord-a'), user('admin-b'), user('donor'), user('donor2'), user('recip'), user('recip2'),
  ]);
  // Owner step (SQL editor on hosted Supabase; supabase/bootstrap.sql)
  const ins = await service().from('platform_admins').insert({ user_id: platform.id });
  if (ins.error) throw new Error(ins.error.message);
  // Privileged accounts use two-step verification (migration 0010).
  await Promise.all([enrollMfa(platform.sb), enrollMfa(adminA.sb), enrollMfa(adminB.sb)]);
  const orgA = await rpc<string>(adminA.sb, 'mr_register_organization', { p: { name: 'Stack Test Loan Closet A', serviceRegions: ['Charlotte'] } });
  const orgB = await rpc<string>(adminB.sb, 'mr_register_organization', { p: { name: 'Stack Test Loan Closet B', serviceRegions: ['Charlotte'] } });
  for (const [admin, org] of [[adminA, orgA], [adminB, orgB]] as const) {
    const req = await rpc<number>(admin.sb, 'mr_request_verification', { p_org: org, p_evidence: 'Test organization (staging only)' });
    await rpc(platform.sb, 'mr_review_verification', { p_request: req, p_decision: 'approved', p_notes: 'staging test' });
  }
  await rpc(adminA.sb, 'mr_add_member_by_email', { p_org: orgA, p_email: coordA.email, p_role: 'coordinator' });
  const [inv] = await rpc<{ id: number }[]>(coordA.sb, 'mr_my_invitations');
  await rpc(coordA.sb, 'mr_respond_invitation', { p_id: inv!.id, p_accept: true });
  return { platform, adminA, coordA, adminB, donor, donor2, recip, recip2, orgA, orgB };
}
