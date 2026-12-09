"use client";

import { Suspense, useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import AuthGuard from "@/components/auth/AuthGuard";
import { ChatInner } from "@/app/chat/page";
import { conversationService } from "@/lib/services";
import { useAuthStore } from "@/stores/auth.store";

function AdminChatWorkspace() {
  const qc = useQueryClient();
  const { user } = useAuthStore();
  const userId = user?.userId;
  const displayName = user?.displayName ?? user?.username ?? undefined;
  const avatarUrl = user?.avatarUrl ?? undefined;
  const [ready, setReady] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-chat-support-join"],
    queryFn: () => conversationService.adminList({ page: 0, size: 100 }),
  });

  useEffect(() => {
    if (!data || !userId) return;
    let cancelled = false;

    async function joinAllSupportConversations() {
      const conversations = data?.data ?? [];
      const toJoin = conversations.filter(
        (conversation) =>
          !conversation.participants.some((p) => p.userId === userId),
      );
      if (toJoin.length > 0) {
        await Promise.all(
          toJoin.map((conversation) =>
            conversationService
              .requestSupport(conversation.conversationId, {
                displayName,
                avatarUrl,
              })
              .catch(() => null),
          ),
        );
      }
      if (!cancelled) {
        await qc.invalidateQueries({
          queryKey: ["chat", "conversations"],
        });
        setReady(true);
      }
    }

    void joinAllSupportConversations();
    return () => {
      cancelled = true;
    };
  }, [data, userId, displayName, avatarUrl, qc]);

  if (isLoading || !ready) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="animate-spin text-purple-300" size={28} />
      </div>
    );
  }

  return <ChatInner variant="console" supportOnly />;
}

export default function AdminChatPage() {
  return (
    <AuthGuard requiredRoles={["CS_ADMIN", "SYSTEM_ADMIN"]}>
      <Suspense
        fallback={
          <div className="flex min-h-[60vh] items-center justify-center">
            <Loader2 className="animate-spin text-purple-300" size={28} />
          </div>
        }
      >
        <AdminChatWorkspace />
      </Suspense>
    </AuthGuard>
  );
}
