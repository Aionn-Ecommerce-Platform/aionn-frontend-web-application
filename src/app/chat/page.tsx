"use client";

import {
  Suspense,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import {
  Send,
  Search,
  MoreVertical,
  Archive,
  Loader2,
  MessageCircle,
  ImagePlus,
  Store,
  Flag,
  UserX,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  AppImage,
  Avatar,
  ConfirmDialog,
  EmptyState,
  Modal,
} from "@/shared/ui";
import StateView from "@/shared/ui/StateView";
import AuthGuard from "@/components/auth/AuthGuard";
import Sidebar from "@/components/layout/Sidebar";
import {
  blockService,
  conversationService,
  messageService,
  feedbackService,
} from "@/lib/services";
import { qk } from "@/lib/query-keys";
import { resolveSelfParticipantId } from "@/lib/domain/chat";
import { AIONN_SUPPORT_PEER_ID } from "@/lib/services/chat.service";
import { useAuthStore } from "@/stores/auth.store";
import { getErrorMessage } from "@/shared/lib/errors";
import { isVideoUrl, MEDIA_LIMITS } from "@/shared/lib/media";
import { useTranslation, useChatSocket } from "@/hooks";
import { formatTime, formatDateTime } from "@/shared/lib/utils";
import type { ChatConversation, ChatMessage } from "@/types";

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

export function ChatInner({
  variant = "member",
  supportOnly = false,
}: {
  variant?: "member" | "console";
  supportOnly?: boolean;
} = {}) {
  const { t, locale } = useTranslation();
  const isConsole = variant === "console";
  const searchParams = useSearchParams();
  const presetConversationId = searchParams.get("conversationId");
  const { isAuthenticated, isInitializing, user } = useAuthStore();
  const userId = user?.userId;
  const isAdmin = (user?.roles ?? []).some((role) =>
    ["SYSTEM_ADMIN", "CS_ADMIN", "ROLE_SYSTEM_ADMIN", "ROLE_CS_ADMIN"].includes(
      role,
    ),
  );
  const chatScope = isAdmin ? "ALL" : isConsole ? "MERCHANT" : "BUYER";
  const qc = useQueryClient();

  const [selectedId, setSelectedId] = useState<string | null>(
    presetConversationId,
  );
  const [tab, setTab] = useState<"active" | "archived">("active");
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const messagesContentRef = useRef<HTMLDivElement | null>(null);
  const lastMessageCountRef = useRef(0);
  const lastConversationIdRef = useRef<string | null>(null);
  const stickToBottomRef = useRef(true);

  const cachedFirstConvId =
    qc.getQueryData<ChatConversation[]>(
      qk.conversations({
        includeArchived: true,
        limit: 50,
        scope: chatScope,
        supportOnly,
      }),
    )?.[0]?.conversationId ?? null;

  const effectiveSelectedId =
    selectedId ?? presetConversationId ?? cachedFirstConvId;

  const { data: conversations, isLoading: loadingConvs } = useQuery({
    queryKey: qk.conversations({
      includeArchived: true,
      limit: 50,
      search: deferredSearch.trim(),
      scope: chatScope,
      supportOnly,
    }),
    queryFn: async () => {
      const rows = await conversationService.listMine({
        includeArchived: true,
        limit: 50,
        search: deferredSearch.trim() || undefined,
        scope: chatScope,
      });
      return supportOnly
        ? rows.filter(
            (conversation) => conversation.merchantId === AIONN_SUPPORT_PEER_ID,
          )
        : rows;
    },
    enabled: !isInitializing && isAuthenticated,
    refetchInterval: 10000,
  });

  const activeCount = useMemo(
    () => (conversations ?? []).filter((c) => !c.archived).length,
    [conversations],
  );
  const archivedCount = useMemo(
    () => (conversations ?? []).filter((c) => c.archived).length,
    [conversations],
  );

  const filtered = useMemo(() => {
    return (conversations ?? []).filter((c) =>
      tab === "archived" ? c.archived : !c.archived,
    );
  }, [conversations, tab]);

  const activeConv = useMemo(() => {
    if (!effectiveSelectedId) return null;
    return (
      (conversations ?? []).find(
        (c) => c.conversationId === effectiveSelectedId,
      ) ?? null
    );
  }, [conversations, effectiveSelectedId]);

  const isSupportConversation =
    activeConv?.merchantId === AIONN_SUPPORT_PEER_ID;
  // In the merchant console the current participant is the merchant itself
  // (participant.userId / message.senderId use the merchantId), while the
  // member inbox uses the signed-in user id.
  const myParticipantId = resolveSelfParticipantId(
    activeConv,
    userId,
    isConsole,
  );

  const { isConnected, isPartnerTyping, sendTyping } = useChatSocket({
    activeConversationId: effectiveSelectedId,
    currentUserId: myParticipantId,
    enabled: !isInitializing && isAuthenticated,
  });

  const otherParticipant =
    activeConv?.participants.find((p) => p.userId !== myParticipantId) ?? null;
  const canVisitStore =
    Boolean(activeConv?.merchantId) && !isSupportConversation;
  const canBlock = Boolean(otherParticipant) && !isSupportConversation;
  const canReport = Boolean(otherParticipant) && !isSupportConversation;
  const hasMoreMenu = canVisitStore || canBlock || canReport;

  const wasConnectedRef = useRef(false);
  useEffect(() => {
    if (!wasConnectedRef.current && isConnected) {
      void qc.invalidateQueries({ queryKey: ["chat", "conversations"] });
      if (effectiveSelectedId) {
        void qc.invalidateQueries({
          queryKey: qk.messages(effectiveSelectedId),
        });
      }
    }
    wasConnectedRef.current = isConnected;
  }, [isConnected, effectiveSelectedId, qc]);

  const { data: messages, isLoading: loadingMsgs } = useQuery({
    queryKey: effectiveSelectedId
      ? qk.messages(effectiveSelectedId)
      : ["chat", "messages", "none"],
    queryFn: () =>
      effectiveSelectedId
        ? messageService.list(effectiveSelectedId, { limit: 50 })
        : Promise.resolve([] as ChatMessage[]),
    enabled: !isInitializing && isAuthenticated && !!effectiveSelectedId,
    refetchInterval: isConnected ? false : 5000,
  });

  const sortedMessages = useMemo(() => {
    if (!messages) return [];
    return [...messages].sort(
      (a, b) => new Date(a.sentAt).getTime() - new Date(b.sentAt).getTime(),
    );
  }, [messages]);

  const handleMessagesScroll = () => {
    const container = messagesContainerRef.current;
    if (!container) return;
    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    stickToBottomRef.current = distanceFromBottom < 80;
  };

  // Pin the viewport to the newest message before the browser paints, then
  // repeat after images/layout settle. This avoids the visible top-to-bottom
  // jump when a conversation first loads.
  useIsomorphicLayoutEffect(() => {
    const count = sortedMessages.length;
    const conversationChanged =
      lastConversationIdRef.current !== effectiveSelectedId;
    const newMessageAppended =
      !conversationChanged && count > lastMessageCountRef.current;

    if (conversationChanged) {
      stickToBottomRef.current = true;
    }

    if (conversationChanged || newMessageAppended) {
      stickToBottomRef.current = true;
      const pin = () => {
        const container = messagesContainerRef.current;
        if (container) container.scrollTop = container.scrollHeight;
      };
      pin();
      const raf = requestAnimationFrame(pin);
      const timers = [80, 200, 400].map((ms) => window.setTimeout(pin, ms));
      lastConversationIdRef.current = effectiveSelectedId;
      lastMessageCountRef.current = count;
      return () => {
        cancelAnimationFrame(raf);
        timers.forEach((id) => window.clearTimeout(id));
      };
    }

    lastConversationIdRef.current = effectiveSelectedId;
    lastMessageCountRef.current = count;
  }, [sortedMessages, effectiveSelectedId]);

  // Keep the bottom pinned while images load and grow the message list,
  // as long as the user has not scrolled up.
  useEffect(() => {
    const content = messagesContentRef.current;
    const container = messagesContainerRef.current;
    if (!content || !container) return;
    const observer = new ResizeObserver(() => {
      if (stickToBottomRef.current) {
        container.scrollTop = container.scrollHeight;
      }
    });
    observer.observe(content);
    return () => observer.disconnect();
  }, [effectiveSelectedId, activeConv?.conversationId]);

  useEffect(() => {
    if (isInitializing || !isAuthenticated || !effectiveSelectedId) return;
    void conversationService.markRead(effectiveSelectedId).then(() => {
      qc.invalidateQueries({ queryKey: qk.unreadCounts(chatScope) });
      qc.invalidateQueries({ queryKey: ["chat", "conversations"] });
    });
  }, [
    effectiveSelectedId,
    activeConv?.unreadCount,
    isAuthenticated,
    isInitializing,
    qc,
    chatScope,
  ]);

  const handleMessageSent = (msg: ChatMessage) => {
    const targetConversationId = msg.conversationId || effectiveSelectedId!;
    qc.setQueryData<ChatMessage[]>(qk.messages(targetConversationId), (prev) =>
      prev ? [...prev, msg] : [msg],
    );
    void qc.invalidateQueries({ queryKey: qk.messages(targetConversationId) });
    void conversationService.markRead(targetConversationId).then(() => {
      qc.invalidateQueries({ queryKey: qk.unreadCounts(chatScope) });
      qc.invalidateQueries({ queryKey: ["chat", "conversations"] });
    });
  };

  const sendMutation = useMutation({
    mutationFn: (body: string) =>
      messageService.send(effectiveSelectedId!, { type: "TEXT", body }),
    onSuccess: handleMessageSent,
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const sendImageMutation = useMutation({
    mutationFn: async (file: File) => {
      const { mediaService, uploadToCloudinary } = await import(
        "@/lib/services/media.service"
      );
      const sig = await mediaService.generateChatImageSignature();
      const url = await uploadToCloudinary(file, sig);
      const isVideo = file.type.startsWith("video/");
      return messageService.send(effectiveSelectedId!, {
        type: isVideo ? "FILE" : "IMAGE",
        body: url,
        metadata: { imageUrl: url, videoUrl: isVideo ? url : undefined },
      });
    },
    onSuccess: handleMessageSent,
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!moreMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        moreMenuRef.current &&
        !moreMenuRef.current.contains(e.target as Node)
      ) {
        setMoreMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [moreMenuOpen]);

  const archiveMutation = useMutation({
    mutationFn: (id: string) => conversationService.archive(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["chat", "conversations"] });
      toast.success(t("chat.archiveSuccess"));
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const unarchiveMutation = useMutation({
    mutationFn: (id: string) => conversationService.unarchive(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["chat", "conversations"] });
      toast.success(t("chat.unarchiveSuccess"));
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const [blockTarget, setBlockTarget] = useState<string | null>(null);

  const blockMutation = useMutation({
    mutationFn: (blockedId: string) => blockService.block({ blockedId }),
    onSuccess: () => {
      toast.success(t("chat.blockSuccess"));
      setBlockTarget(null);
      setMoreMenuOpen(false);
      qc.invalidateQueries({ queryKey: ["chat", "conversations"] });
      qc.invalidateQueries({ queryKey: qk.chatBlocks });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportReasonKey, setReportReasonKey] = useState("reportReasonSpam");
  const [reportDetails, setReportDetails] = useState("");

  const reportMutation = useMutation({
    mutationFn: (data: {
      targetName: string;
      reason: string;
      details: string;
    }) =>
      feedbackService.submit({
        category: "COMPLAINT",
        subject: t("chat.reportSubject", {
          name: data.targetName,
          reason: data.reason,
        }),
        content: t("chat.reportContent", {
          name: data.targetName,
          reason: data.reason,
          details: data.details || t("chat.reportNoDetails"),
        }),
      }),
    onSuccess: () => {
      setReportModalOpen(false);
      setReportDetails("");
      toast.success(t("chat.reportSuccess"), { id: "report-store" });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleSend = () => {
    const text = draft.trim();
    if (!text || !effectiveSelectedId || sendMutation.isPending) return;
    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
    }
    sendTyping(false);
    sendMutation.mutate(text);
    setDraft("");
  };

  const handleDraftChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setDraft(val);
    if (effectiveSelectedId) {
      sendTyping(true);
      if (typingTimerRef.current) {
        clearTimeout(typingTimerRef.current);
      }
      typingTimerRef.current = setTimeout(() => {
        sendTyping(false);
      }, 2500);
    }
  };

  const renderMessageBody = (msg: (typeof sortedMessages)[number]) => {
    if (msg.recalled) {
      return <p className="italic opacity-70">{t("chat.messageRecalled")}</p>;
    }
    const imageUrl = (msg.metadata?.imageUrl as string) || msg.body;
    if (
      imageUrl &&
      (msg.type === "IMAGE" || (msg.type === "FILE" && isVideoUrl(imageUrl)))
    ) {
      if (isVideoUrl(imageUrl)) {
        return (
          <video
            src={imageUrl}
            controls
            className="max-w-full max-h-64 rounded-xl bg-black"
          >
            <track kind="captions" />
          </video>
        );
      }
      return (
        <AppImage
          src={imageUrl}
          alt={t("chat.imageAlt")}
          className="max-w-full max-h-64 rounded-xl cursor-pointer"
          onClick={() => {
            window.open(imageUrl, "_blank");
          }}
        />
      );
    }
    return <p className="whitespace-pre-wrap">{msg.body}</p>;
  };

  const renderMessages = () => {
    if (loadingMsgs) {
      return (
        <div className="py-12 flex justify-center">
          <Loader2 className="animate-spin text-brand" size={24} />
        </div>
      );
    }
    if (!sortedMessages || sortedMessages.length === 0) {
      return (
        <p
          className={`text-xs sm:text-sm text-center py-12 font-medium ${
            isConsole ? "text-slate-500" : "text-gray-400"
          }`}
        >
          {t("chat.firstMessage")}
        </p>
      );
    }
    return (
      <AnimatePresence initial={false}>
        {sortedMessages.map((msg) => {
          const isMe = msg.senderId === myParticipantId;
          const fullDateTime = formatMessageDateTime(msg.sentAt, locale);
          return (
            <motion.div
              key={msg.messageId}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.15 }}
              className={`flex items-end gap-2 group ${
                isMe ? "justify-end" : "justify-start"
              }`}
            >
              {isMe && (
                <span
                  className="opacity-0 group-hover:opacity-100 transition-opacity duration-150 text-[11px] text-gray-400 font-medium select-none whitespace-nowrap pb-1 pointer-events-none"
                  aria-hidden="true"
                >
                  {fullDateTime}
                </span>
              )}
              <div
                title={fullDateTime}
                className={`max-w-[72%] px-4 py-2.5 text-xs sm:text-sm break-words shadow-2xs leading-relaxed ${
                  isMe
                    ? isConsole
                      ? "bg-purple-600 text-white rounded-2xl rounded-br-xs font-medium"
                      : "bg-gray-950 text-white rounded-2xl rounded-br-xs font-medium"
                    : isConsole
                      ? "bg-white/[0.06] text-slate-100 border border-slate-600 rounded-2xl rounded-bl-xs font-medium"
                      : "bg-white text-gray-900 border border-gray-200/90 rounded-2xl rounded-bl-xs font-medium"
                }`}
              >
                {renderMessageBody(msg)}
                <p
                  title={fullDateTime}
                  className={`text-[10px] mt-1 text-right font-medium cursor-default ${
                    isMe
                      ? isConsole
                        ? "text-purple-100"
                        : "text-gray-400"
                      : isConsole
                        ? "text-slate-400"
                        : "text-gray-500"
                  }`}
                >
                  {formatMessageTime(msg.sentAt, locale)}
                </p>
              </div>
              {!isMe && (
                <span
                  className="opacity-0 group-hover:opacity-100 transition-opacity duration-150 text-[11px] text-gray-400 font-medium select-none whitespace-nowrap pb-1 pointer-events-none"
                  aria-hidden="true"
                >
                  {fullDateTime}
                </span>
              )}
            </motion.div>
          );
        })}
      </AnimatePresence>
    );
  };

  return (
    <div
      className={
        variant === "console" ? "" : "member-page bg-transparent min-h-screen"
      }
    >
      <div
        className={
          variant === "console"
            ? ""
            : "max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-12"
        }
      >
        <div className={variant === "console" ? "" : "flex gap-8"}>
          {variant === "member" && <Sidebar />}
          <div className="flex-1 min-w-0">
            <div
              className={`rounded-2xl overflow-hidden flex ${
                isConsole
                  ? "bg-console-panel text-white border border-gray-600 shadow-2xl shadow-purple-950/30 min-h-[560px] h-[calc(100vh-19rem)] lg:h-[620px] lg:min-h-[620px]"
                  : "bg-white border border-gray-400 shadow-xs min-h-[560px] h-[calc(100vh-19rem)] lg:h-[620px] lg:min-h-[620px]"
              }`}
            >
              <div
                className={`w-80 border-r flex flex-col flex-shrink-0 ${
                  isConsole
                    ? "border-slate-600/60 bg-white/[0.03]"
                    : "border-gray-100 bg-gray-50/40"
                }`}
              >
                <div
                  className={`p-4 border-b space-y-3 ${
                    isConsole
                      ? "border-slate-600/60 bg-white/[0.04]"
                      : "border-gray-100 bg-white"
                  }`}
                >
                  <h2
                    className={`text-base font-bold ${
                      isConsole ? "text-white" : "text-gray-950"
                    }`}
                  >
                    {supportOnly
                      ? t("adminChat.supportTitle")
                      : t("chat.title")}
                  </h2>
                  <div className="relative">
                    <Search
                      className={`absolute left-3 top-1/2 -translate-y-1/2 ${
                        isConsole ? "text-slate-500" : "text-gray-400"
                      }`}
                      size={15}
                    />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={t("chat.searchPlaceholder")}
                      className={`w-full pl-9 pr-3.5 py-2 rounded-xl border text-xs sm:text-sm focus:outline-none transition-all ${
                        isConsole
                          ? "border-gray-500 bg-white/5 text-white placeholder:text-slate-500 focus:border-purple-400/70"
                          : "border-gray-200 bg-gray-50/60 focus:border-gray-900 focus:bg-white placeholder:text-gray-400"
                      }`}
                    />
                  </div>

                  <div
                    className={`flex p-1 rounded-xl gap-1 ${
                      isConsole ? "bg-white/5" : "bg-gray-100/90"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setTab("active")}
                      className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                        tab === "active"
                          ? isConsole
                            ? "bg-purple-600 text-white shadow-md shadow-purple-600/30"
                            : "bg-white text-gray-950 shadow-xs"
                          : isConsole
                            ? "text-slate-400 hover:text-white"
                            : "text-gray-500 hover:text-gray-900"
                      }`}
                    >
                      <span>{t("chat.tabActive")}</span>
                      {activeCount > 0 && (
                        <span
                          className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                            tab === "active"
                              ? isConsole
                                ? "bg-purple-500/30 text-purple-100"
                                : "bg-gray-100 text-gray-700"
                              : isConsole
                                ? "bg-white/10 text-slate-400"
                                : "bg-gray-200/80 text-gray-600"
                          }`}
                        >
                          {activeCount}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab("archived")}
                      className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                        tab === "archived"
                          ? isConsole
                            ? "bg-purple-600 text-white shadow-md shadow-purple-600/30"
                            : "bg-white text-gray-950 shadow-xs"
                          : isConsole
                            ? "text-slate-400 hover:text-white"
                            : "text-gray-500 hover:text-gray-900"
                      }`}
                    >
                      <Archive size={12} />
                      <span>{t("chat.tabArchived")}</span>
                      {archivedCount > 0 && (
                        <span
                          className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                            tab === "archived"
                              ? isConsole
                                ? "bg-purple-500/30 text-purple-100"
                                : "bg-gray-100 text-gray-700"
                              : isConsole
                                ? "bg-white/10 text-slate-400"
                                : "bg-gray-200/80 text-gray-600"
                          }`}
                        >
                          {archivedCount}
                        </span>
                      )}
                    </button>
                  </div>
                </div>
                <div className="flex-1 overflow-y-auto p-2 space-y-1">
                  {loadingConvs ? (
                    <div className="p-8 flex justify-center">
                      <Loader2 className="animate-spin text-brand" size={22} />
                    </div>
                  ) : filtered.length === 0 ? (
                    <div
                      className={`p-8 text-center text-xs sm:text-sm font-medium ${
                        isConsole ? "text-slate-500" : "text-gray-400"
                      }`}
                    >
                      {tab === "archived"
                        ? t("chat.noArchivedConversations")
                        : supportOnly
                          ? t("adminChat.supportNoConversations")
                          : t("chat.noConversations")}
                    </div>
                  ) : (
                    filtered.map((conv) => {
                      const isSupport =
                        conv.merchantId === AIONN_SUPPORT_PEER_ID;
                      const myId = resolveSelfParticipantId(
                        conv,
                        userId,
                        isConsole,
                      );
                      const isBuyer = conv.buyerId === myId;
                      const other =
                        isSupport && !isBuyer
                          ? conv.participants.find(
                              (p) => p.userId === conv.buyerId,
                            )
                          : conv.participants.find((p) => p.userId !== myId);
                      const name =
                        isSupport && isBuyer
                          ? t("chat.supportName")
                          : other?.displayName?.trim() ||
                            (other?.role === "MERCHANT"
                              ? t("chat.merchantFallback")
                              : t("chat.userFallback"));
                      const isSelected =
                        effectiveSelectedId === conv.conversationId;
                      const senderPrefix =
                        conv.lastMessageSenderId === myId
                          ? `${t("chat.you")}: `
                          : "";
                      const previewText = conv.lastMessagePreview
                        ? `${senderPrefix}${conv.lastMessagePreview}`
                        : t("chat.startConversation");
                      return (
                        <button
                          key={conv.conversationId}
                          onClick={() => {
                            setSelectedId(conv.conversationId);
                            setMoreMenuOpen(false);
                          }}
                          className={`w-full p-3 flex items-center gap-3 rounded-xl transition-all text-left cursor-pointer ${
                            isSelected
                              ? isConsole
                                ? "bg-purple-500/20"
                                : "bg-brand/10"
                              : isConsole
                                ? "hover:bg-white/5"
                                : "hover:bg-gray-100/70"
                          }`}
                        >
                          <Avatar
                            src={other?.avatarUrl ?? undefined}
                            alt={name}
                            size="md"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between">
                              <span
                                className={`text-sm truncate ${
                                  isSelected
                                    ? isConsole
                                      ? "font-bold text-purple-200"
                                      : "font-bold text-brand"
                                    : isConsole
                                      ? "font-semibold text-slate-100"
                                      : "font-semibold text-gray-800"
                                }`}
                              >
                                {name}
                              </span>
                              {conv.lastMessageAt && (
                                <span
                                  className={`text-[11px] flex-shrink-0 ml-2 font-medium ${
                                    isConsole
                                      ? "text-slate-500"
                                      : "text-gray-400"
                                  }`}
                                >
                                  {formatTime(conv.lastMessageAt, locale)}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center justify-between mt-0.5">
                              <p
                                className={`text-xs truncate ${
                                  isConsole ? "text-slate-400" : "text-gray-500"
                                }`}
                              >
                                {previewText}
                              </p>
                              {conv.unreadCount > 0 && (
                                <span className="ml-2 min-w-5 h-5 px-1 bg-brand text-white text-[10px] font-bold rounded-full flex items-center justify-center flex-shrink-0 shadow-xs">
                                  {conv.unreadCount}
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="flex-1 flex flex-col min-w-0">
                {!activeConv ? (
                  isConsole ? (
                    <StateView
                      tone="dark"
                      icon={MessageCircle}
                      title={t(
                        supportOnly
                          ? "adminChat.supportSelectConversation"
                          : "chat.selectConversation",
                      )}
                      description={t(
                        supportOnly
                          ? "adminChat.supportSelectConversationDesc"
                          : "chat.selectConversationDesc",
                      )}
                      className="flex-1"
                    />
                  ) : (
                    <EmptyState
                      icon={MessageCircle}
                      title={t(
                        supportOnly
                          ? "adminChat.supportSelectConversation"
                          : "chat.selectConversation",
                      )}
                      description={t(
                        supportOnly
                          ? "adminChat.supportSelectConversationDesc"
                          : "chat.selectConversationDesc",
                      )}
                      className="flex-1"
                    />
                  )
                ) : (
                  <>
                    <div
                      className={`p-4 border-b flex items-center justify-between ${
                        isConsole
                          ? "border-slate-600/60 bg-white/[0.04]"
                          : "border-gray-100"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {(() => {
                          const isSupport =
                            activeConv.merchantId === AIONN_SUPPORT_PEER_ID;
                          const myId = resolveSelfParticipantId(
                            activeConv,
                            userId,
                            isConsole,
                          );
                          const isBuyer = activeConv.buyerId === myId;
                          const other =
                            isSupport && !isBuyer
                              ? activeConv.participants.find(
                                  (p) => p.userId === activeConv.buyerId,
                                )
                              : activeConv.participants.find(
                                  (p) => p.userId !== myId,
                                );
                          const name =
                            isSupport && isBuyer
                              ? t("chat.supportName")
                              : other?.displayName?.trim() ||
                                (other?.role === "MERCHANT"
                                  ? t("chat.merchantFallback")
                                  : t("chat.userFallback"));
                          return (
                            <>
                              <Avatar
                                src={other?.avatarUrl ?? undefined}
                                alt={name}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <h3
                                  className={`text-sm font-bold truncate ${
                                    isConsole ? "text-white" : "text-gray-950"
                                  }`}
                                >
                                  {name}
                                </h3>
                                {activeConv.archived && (
                                  <p
                                    className={`text-xs ${
                                      isConsole
                                        ? "text-slate-500"
                                        : "text-gray-400"
                                    }`}
                                  >
                                    {t("chat.archived")}
                                  </p>
                                )}
                              </div>
                            </>
                          );
                        })()}
                      </div>
                      <div
                        className="flex items-center gap-1.5 relative"
                        ref={moreMenuRef}
                      >
                        <button
                          onClick={() =>
                            activeConv.archived
                              ? unarchiveMutation.mutate(
                                  activeConv.conversationId,
                                )
                              : archiveMutation.mutate(
                                  activeConv.conversationId,
                                )
                          }
                          className={`p-2 rounded-xl transition-colors cursor-pointer ${
                            isConsole
                              ? "text-slate-400 hover:text-white hover:bg-white/10"
                              : "text-gray-400 hover:text-gray-900 hover:bg-gray-100"
                          }`}
                          aria-label={
                            activeConv.archived
                              ? t("chat.unarchive")
                              : t("chat.archive")
                          }
                          title={
                            activeConv.archived
                              ? t("chat.unarchive")
                              : t("chat.archive")
                          }
                          disabled={
                            archiveMutation.isPending ||
                            unarchiveMutation.isPending
                          }
                        >
                          <Archive size={17} />
                        </button>
                        {hasMoreMenu && (
                          <>
                            <button
                              onClick={() => setMoreMenuOpen((prev) => !prev)}
                              className={`p-2 rounded-xl transition-colors cursor-pointer ${
                                moreMenuOpen
                                  ? isConsole
                                    ? "bg-white/10 text-white"
                                    : "bg-gray-100 text-gray-900"
                                  : isConsole
                                    ? "text-slate-400 hover:text-white hover:bg-white/10"
                                    : "text-gray-400 hover:text-gray-900 hover:bg-gray-100"
                              }`}
                              aria-label={t("chat.more")}
                              title={t("chat.more")}
                            >
                              <MoreVertical size={17} />
                            </button>

                            <AnimatePresence>
                              {moreMenuOpen && (
                                <motion.div
                                  initial={{ opacity: 0, scale: 0.95, y: -4 }}
                                  animate={{ opacity: 1, scale: 1, y: 0 }}
                                  exit={{ opacity: 0, scale: 0.95, y: -4 }}
                                  transition={{ duration: 0.12 }}
                                  className={`absolute right-0 top-full mt-1.5 w-52 rounded-2xl p-1.5 z-30 ${
                                    isConsole
                                      ? "bg-console-panel-raised border border-gray-600 shadow-2xl shadow-black/40"
                                      : "bg-white shadow-[0_4px_20px_rgba(0,0,0,0.08)] border border-gray-100"
                                  }`}
                                >
                                  {canVisitStore && (
                                    <Link
                                      href={`/merchants/${activeConv.merchantId}`}
                                      onClick={() => setMoreMenuOpen(false)}
                                      className={`flex items-center gap-2.5 w-full px-3 py-2 text-xs font-medium rounded-xl transition-colors ${
                                        isConsole
                                          ? "text-slate-200 hover:text-white hover:bg-white/10"
                                          : "text-gray-700 hover:text-gray-950 hover:bg-gray-50"
                                      }`}
                                    >
                                      <Store
                                        size={15}
                                        className={
                                          isConsole
                                            ? "text-slate-400"
                                            : "text-gray-400"
                                        }
                                      />
                                      <span>{t("chat.visitStore")}</span>
                                    </Link>
                                  )}

                                  {canBlock && otherParticipant && (
                                    <button
                                      onClick={() => {
                                        setMoreMenuOpen(false);
                                        setBlockTarget(otherParticipant.userId);
                                      }}
                                      className={`flex items-center gap-2.5 w-full px-3 py-2 text-xs font-medium rounded-xl transition-colors text-left cursor-pointer ${
                                        isConsole
                                          ? "text-slate-200 hover:text-white hover:bg-white/10"
                                          : "text-gray-700 hover:text-gray-950 hover:bg-gray-50"
                                      }`}
                                    >
                                      <UserX
                                        size={15}
                                        className={
                                          isConsole
                                            ? "text-slate-400"
                                            : "text-gray-400"
                                        }
                                      />
                                      <span>{t("chat.block")}</span>
                                    </button>
                                  )}

                                  {canReport && (
                                    <button
                                      onClick={() => {
                                        setMoreMenuOpen(false);
                                        setReportModalOpen(true);
                                      }}
                                      className="flex items-center gap-2.5 w-full px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 rounded-xl transition-colors text-left cursor-pointer"
                                    >
                                      <Flag
                                        size={15}
                                        className="text-rose-500"
                                      />
                                      <span>{t("chat.reportStore")}</span>
                                    </button>
                                  )}
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </>
                        )}
                      </div>
                    </div>

                    {activeConv.archived && (
                      <div
                        className={`px-4 py-2 border-b flex items-center justify-between text-xs shrink-0 ${
                          isConsole
                            ? "bg-amber-400/10 border-amber-400/30 text-amber-200"
                            : "bg-amber-50/90 border-amber-200/60 text-amber-900"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <Archive
                            size={14}
                            className={
                              isConsole
                                ? "text-amber-300 shrink-0"
                                : "text-amber-600 shrink-0"
                            }
                          />
                          <span>{t("chat.archivedBanner")}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            unarchiveMutation.mutate(activeConv.conversationId)
                          }
                          disabled={unarchiveMutation.isPending}
                          className={`font-bold hover:underline ml-3 shrink-0 cursor-pointer ${
                            isConsole ? "text-amber-100" : "text-amber-900"
                          }`}
                        >
                          {t("chat.unarchiveButton")}
                        </button>
                      </div>
                    )}

                    <div
                      ref={messagesContainerRef}
                      onScroll={handleMessagesScroll}
                      className={`flex-1 overflow-y-auto p-5 ${
                        isConsole ? "bg-black/10" : "bg-gray-50/20"
                      }`}
                    >
                      <div ref={messagesContentRef} className="space-y-3.5">
                        {renderMessages()}
                        {isPartnerTyping && (
                          <div
                            className={`flex items-center gap-2 px-1 text-xs font-medium italic animate-pulse ${
                              isConsole ? "text-slate-400" : "text-gray-500"
                            }`}
                          >
                            <span className="inline-flex gap-1 items-center">
                              <span className="w-1.5 h-1.5 rounded-full bg-brand animate-bounce [animation-delay:-0.3s]" />
                              <span className="w-1.5 h-1.5 rounded-full bg-brand animate-bounce [animation-delay:-0.15s]" />
                              <span className="w-1.5 h-1.5 rounded-full bg-brand animate-bounce" />
                            </span>
                            <span>{t("chat.typing")}</span>
                          </div>
                        )}
                        <div ref={messagesEndRef} />
                      </div>
                    </div>

                    <div
                      className={`p-3.5 sm:p-4 border-t ${
                        isConsole
                          ? "border-slate-600/60 bg-white/[0.04]"
                          : "border-gray-100 bg-white"
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <label
                          className={`w-10 h-10 rounded-full border flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                            isConsole
                              ? "border-gray-500 text-slate-400 hover:text-white hover:border-gray-400 hover:bg-white/10"
                              : "border-gray-200 text-gray-500 hover:text-gray-900 hover:border-gray-900 hover:bg-gray-50"
                          } ${sendImageMutation.isPending ? "opacity-50" : ""}`}
                          aria-label="Upload image"
                          title={t("chat.uploadImage")}
                        >
                          {sendImageMutation.isPending ? (
                            <Loader2
                              size={16}
                              className="animate-spin text-brand"
                            />
                          ) : (
                            <ImagePlus size={16} />
                          )}
                          <input
                            type="file"
                            accept="image/*,video/*"
                            className="hidden"
                            disabled={sendImageMutation.isPending}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = "";
                              if (!file) return;
                              const isVideo = file.type.startsWith("video/");
                              const isImage = file.type.startsWith("image/");
                              if (!isImage && !isVideo) {
                                toast.error(t("chat.onlyMediaAllowed"));
                                return;
                              }
                              const maxBytes = isVideo
                                ? MEDIA_LIMITS.chatVideoBytes
                                : MEDIA_LIMITS.imageBytes;
                              if (file.size > maxBytes) {
                                toast.error(t("chat.mediaSizeLimit"));
                                return;
                              }
                              sendImageMutation.mutate(file);
                            }}
                          />
                        </label>
                        <input
                          type="text"
                          value={draft}
                          onChange={handleDraftChange}
                          placeholder={t("chat.messagePlaceholder")}
                          className={`flex-1 px-4 py-2.5 rounded-full border text-xs sm:text-sm focus:outline-none transition-all ${
                            isConsole
                              ? "border-gray-500 bg-white/5 text-white placeholder:text-slate-500 focus:border-purple-400/70 focus:bg-white/5"
                              : "border-gray-200 placeholder:text-gray-400 bg-gray-50/50 focus:border-gray-900 focus:bg-white"
                          }`}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                              e.preventDefault();
                              handleSend();
                            }
                          }}
                        />
                        <button
                          onClick={handleSend}
                          disabled={!draft.trim() || sendMutation.isPending}
                          className={`w-10 h-10 text-white rounded-full flex items-center justify-center transition-all disabled:opacity-30 shadow-xs cursor-pointer disabled:cursor-not-allowed shrink-0 ${
                            isConsole
                              ? "bg-purple-600 hover:bg-purple-500"
                              : "bg-gray-950 hover:bg-black"
                          }`}
                          aria-label={t("chat.sendMessage")}
                        >
                          {sendMutation.isPending ? (
                            <Loader2 size={16} className="animate-spin" />
                          ) : (
                            <Send size={15} className="ml-0.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        isOpen={blockTarget !== null}
        onClose={() => setBlockTarget(null)}
        onConfirm={() => blockTarget && blockMutation.mutate(blockTarget)}
        title={t("chat.blockTitle")}
        message={t("chat.blockMessage")}
        confirmLabel={t("chat.blockConfirm")}
        loading={blockMutation.isPending}
      />

      <Modal
        isOpen={reportModalOpen}
        onClose={() => {
          if (!reportMutation.isPending) setReportModalOpen(false);
        }}
        title={t("chat.reportStoreTitle")}
        size="md"
      >
        <div className="space-y-4 pt-1">
          <p className="text-xs text-gray-500 leading-relaxed">
            {t("chat.reportStoreDesc")}
          </p>
          <div>
            <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-2">
              {t("chat.reportReason")}
            </label>
            <div className="space-y-2">
              {[
                { key: "reportReasonSpam", label: t("chat.reportReasonSpam") },
                {
                  key: "reportReasonOffPlatform",
                  label: t("chat.reportReasonOffPlatform"),
                },
                { key: "reportReasonFake", label: t("chat.reportReasonFake") },
                {
                  key: "reportReasonAttitude",
                  label: t("chat.reportReasonAttitude"),
                },
                {
                  key: "reportReasonOther",
                  label: t("chat.reportReasonOther"),
                },
              ].map((item) => (
                <label
                  key={item.key}
                  className={`flex items-start gap-3 p-3 rounded-xl border text-xs sm:text-sm cursor-pointer transition-all ${
                    reportReasonKey === item.key
                      ? "border-gray-950 bg-gray-50/80 font-medium text-gray-950"
                      : "border-gray-200 hover:border-gray-400 text-gray-700"
                  }`}
                >
                  <input
                    type="radio"
                    name="reportReason"
                    value={item.key}
                    checked={reportReasonKey === item.key}
                    onChange={(e) => setReportReasonKey(e.target.value)}
                    className="mt-0.5 text-gray-950 focus:ring-gray-950"
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-2">
              {t("chat.reportDetails")}
            </label>
            <textarea
              rows={3}
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder={t("chat.reportDetailsPlaceholder")}
              className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-gray-200 focus:border-gray-950 focus:outline-none transition-colors placeholder:text-gray-400 resize-none"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setReportModalOpen(false)}
              disabled={reportMutation.isPending}
              className="px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100 rounded-xl transition-colors cursor-pointer"
            >
              {t("common.cancel")}
            </button>
            <button
              type="button"
              disabled={reportMutation.isPending}
              onClick={() => {
                const other = activeConv?.participants.find(
                  (p) => p.userId !== myParticipantId,
                );
                const targetId = other?.userId || activeConv?.conversationId;
                const baseName =
                  other?.displayName?.trim() || t("chat.merchantFallback");
                const targetName = targetId
                  ? `${baseName} [ID: ${targetId}]`
                  : baseName;
                const reasonLabel =
                  t(`chat.${reportReasonKey}`) || reportReasonKey;
                reportMutation.mutate({
                  targetName,
                  reason: reasonLabel,
                  details: reportDetails.trim(),
                });
              }}
              className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
            >
              {reportMutation.isPending && (
                <Loader2 size={14} className="animate-spin" />
              )}
              <span>{t("chat.reportSubmit")}</span>
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function formatMessageTime(
  value: string | null | undefined,
  locale = "vi",
): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return formatTime(d, locale);
}

function formatMessageDateTime(
  value: string | null | undefined,
  locale = "vi",
): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return formatDateTime(d, locale);
}

export default function ChatPage() {
  return (
    <AuthGuard requiredRoles={["BUYER", "CS_ADMIN", "SYSTEM_ADMIN"]}>
      <Suspense fallback={null}>
        <ChatInner />
      </Suspense>
    </AuthGuard>
  );
}
