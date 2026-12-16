import { request } from "../../global/api/babi-request";

export type Baby = { babyId: number; name: string; birthDate?: string };
export type Member = { userId: number; nickname: string; role: string };
export type Feature = "GROWTH" | "CARE" | "VOICE" | "HANDOVER" | "VACCINATION" | "REPORT";
export type PermissionLevel = "NONE" | "READ" | "WRITE";
export type MemberPermissions = { userId: number; role: string; managed: boolean; permissions: Record<Feature, { read: boolean; write: boolean }> };

function auth(token: string) {
  return { Authorization: "Bearer " + token };
}

export function listBabies(token: string, signal: AbortSignal) {
  return request<Baby[]>("/babies", { headers: auth(token), signal });
}

export function createBaby(token: string, name: string, birthDate: string) {
  return request<Baby>("/babies", {
    method: "POST",
    headers: { ...auth(token), "Content-Type": "application/json" },
    body: JSON.stringify({ name, birthDate }),
  });
}

export function listMembers(token: string, babyId: number, signal: AbortSignal) {
  return request<Member[]>("/babies/" + babyId + "/members", {
    headers: auth(token),
    signal,
  });
}

export function getMemberPermissions(token: string, babyId: number, userId: number, signal: AbortSignal) {
  return request<MemberPermissions>(`/babies/${babyId}/members/${userId}/permissions`, { headers: auth(token), signal });
}

export function updateMemberPermissions(token: string, babyId: number, userId: number, permissions: Record<Feature, PermissionLevel>) {
  return request<MemberPermissions>(`/babies/${babyId}/members/${userId}/permissions`, {
    method: "PUT", headers: { ...auth(token), "Content-Type": "application/json" }, body: JSON.stringify({ permissions }),
  });
}

export function inviteMember(token: string, babyId: number, email: string) {
  return request<unknown>("/babies/" + babyId + "/invitations", {
    method: "POST",
    headers: { ...auth(token), "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
}

type Invitation = Baby & { expiresAt: string };

export function checkInvitation(token: string, code: string) {
  return submitInvitationCode("/babies/invitations/check", token, code);
}

export function acceptInvitation(token: string, code: string) {
  return submitInvitationCode("/babies/invitations/accept", token, code);
}

function submitInvitationCode(path: string, token: string, code: string) {
  return request<Invitation>(path, {
    method: "POST",
    headers: { ...auth(token), "Content-Type": "application/json" },
    body: JSON.stringify({ code }),
  });
}

export function getInvitationCode(token: string, babyId: number) {
  return request<{ code: string }>("/babies/" + babyId + "/invitation-code", {
    headers: auth(token),
    cache: "no-store",
  });
}

export function reissueInvitationCode(token: string, babyId: number) {
  return request<{ code: string }>("/babies/" + babyId + "/invitation-code/reissue", {
    method: "POST",
    headers: auth(token),
  });
}
