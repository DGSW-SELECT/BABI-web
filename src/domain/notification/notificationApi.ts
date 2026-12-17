import { request } from '../../global/api/sessionClient'

export type NotificationItem = {
  id: string
  scheduleId: number | null
  type: string
  title: string
  body: string
  createdAt: string
  timeLabel: string
  isRead: boolean
}
export type NotificationPage = { notifications: NotificationItem[]; unreadCount: number; page: number; size: number; hasNext: boolean }
type NotificationCount = { unreadCount: number }

const path = (babyId: number) => `/api/v1/babies/${babyId}/notifications`
export function getNotifications(babyId: number, page = 0, signal?: AbortSignal) {
  return request<NotificationPage>(`${path(babyId)}?page=${page}&size=20`, { signal })
}
export function getUnreadCount(babyId: number, signal?: AbortSignal) {
  return request<NotificationCount>(`${path(babyId)}/unread-count`, { signal })
}
export function markNotificationRead(babyId: number, id: string) {
  return request<NotificationCount>(`${path(babyId)}/${encodeURIComponent(id)}/read`, { method: 'PATCH' })
}
export function markAllNotificationsRead(babyId: number) {
  return request<NotificationCount>(`${path(babyId)}/read-all`, { method: 'PATCH' })
}
