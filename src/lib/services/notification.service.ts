import api from "@/shared/api";
import type { NotificationItem } from "@/types";

export const notificationService = {
  listMine(params: { page?: number; limit?: number } = {}) {
    return this.listMinePaged(params).then((page) => page.content);
  },
  listMinePaged(params: { page?: number; limit?: number } = {}) {
    return api.page<NotificationItem>("/notifications", {
      query: { page: params.page ?? 0, limit: params.limit ?? 20 },
    });
  },
  unreadCount() {
    return api.get<number>("/notifications/unread-count");
  },

  get(notiId: string) {
    return api.get<NotificationItem>(`/notifications/${notiId}`);
  },

  markRead(notiId: string) {
    return api.post<NotificationItem>(`/notifications/${notiId}/read`);
  },

  delete(notiId: string) {
    return api.delete<NotificationItem>(`/notifications/${notiId}`);
  },

  dispatch(body: {
    eventType: string;
    userId: string;
    category: string;
    context: Record<string, string>;
    channels?: string[];
  }) {
    return api.post<void>("/notifications/dispatch", body);
  },

  dispatchCustom(body: {
    userId: string;
    title: string;
    content: string;
    category?: string;
    channels?: string[];
  }) {
    return api.post<void>("/notifications/dispatch/custom", body);
  },

  analytics(campaignId: string) {
    return api.get<unknown>("/notifications/analytics", {
      query: { campaignId },
    });
  },

  analyticsCampaigns() {
    return api.get<CampaignAnalyticsSummary[]>(
      "/notifications/analytics/campaigns",
    );
  },
};

export interface CampaignAnalyticsSummary {
  campaignId: string;
  sentCount: number;
  readCount: number;
  failedCount: number;
  totalCount: number;
}
