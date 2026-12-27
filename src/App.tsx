import React, { useCallback, useEffect, useState } from 'react';
import { quartzApi } from './api/client';
import { ChatView } from './components/ChatView';
import { NewChatModal } from './components/NewChatModal';
import { OnboardingModal } from './components/OnboardingModal';
import { SettingsModal } from './components/SettingsModal';
import { Sidebar } from './components/Sidebar';
import type {
  AccountState,
  ActivationData,
  Attachment,
  Conversation,
  Message,
  ReactionType,
} from './types';

export const App: React.FC = () => {
  const [account, setAccount] = useState<AccountState>({
    apple_id: null,
    display_name: null,
    logged_in: false,
    awaiting_2fa: false,
    backend_mode: 'mock',
    adp_status: 'unknown',
    icloud_sync_enabled: true,
    last_sync_at: null,
    handles: [],
    activation: null,
  });
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('quartz_theme');
    return saved === 'dark' ? 'dark' : 'light';
  });
  const [syncing, setSyncing] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showNewChat, setShowNewChat] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('quartz_theme', theme);
  }, [theme]);

  const refreshData = useCallback(async (keepSelected = true) => {
    const [acct, convs] = await Promise.all([
      quartzApi.getAccount(),
      quartzApi.listConversations(),
    ]);
    setAccount(acct);
    setConversations(convs);
    if (!keepSelected || !selectedId) {
      if (convs.length > 0 && window.innerWidth > 720) {
        setSelectedId(convs[0].id);
      }
    }
  }, [selectedId]);

  useEffect(() => {
    void refreshData(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedId) {
      setMessages([]);
      return;
    }
    let active = true;
    quartzApi.getMessages(selectedId).then((msgs) => {
      if (!active) return;
      setMessages(msgs);
      setConversations((prev) =>
        prev.map((c) => (c.id === selectedId ? { ...c, unread_count: 0 } : c)),
      );
    });
    return () => {
      active = false;
    };
  }, [selectedId]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      await quartzApi.syncCloudKit();
      await refreshData(true);
      if (selectedId) {
        setMessages(await quartzApi.getMessages(selectedId));
      }
    } finally {
      setSyncing(false);
    }
  };

  const handleSend = async (
    text: string,
    replyToId: string | null,
    attachments: Attachment[],
  ) => {
    if (!selectedId) return;
    const msg = await quartzApi.sendMessage(selectedId, text, replyToId, attachments);
    setMessages((prev) => [...prev, msg]);
    setConversations(await quartzApi.listConversations());
  };

  const handleCreateConversation = async (title: string, handles: string[]) => {
    const conv = await quartzApi.createConversation(title, handles);
    setConversations(await quartzApi.listConversations());
    setSelectedId(conv.id);
  };

  const handleReact = async (messageId: string, emoji: ReactionType) => {
    const updated = await quartzApi.toggleReaction(messageId, emoji);
    if (updated) {
      setMessages((prev) => prev.map((m) => (m.id === messageId ? updated : m)));
    }
  };

  const handleEdit = async (messageId: string, newText: string) => {
    await quartzApi.editMessage(messageId, newText);
    setMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, text: newText, edited: true } : m)),
    );
    setConversations(await quartzApi.listConversations());
  };

  const handleUnsend = async (messageId: string) => {
    await quartzApi.unsendMessage(messageId);
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId ? { ...m, text: '', unsent: true, reactions: [], attachments: [] } : m,
      ),
    );
    setConversations(await quartzApi.listConversations());
  };

  const handleImportActivation = async (data: ActivationData) => {
    setAccount(await quartzApi.importActivation(data));
  };

  const handleBeginLogin = async (appleId: string, password: string) => {
    setAccount(await quartzApi.beginLogin(appleId, password));
  };

  const handleSubmit2FA = async (code: string) => {
    setAccount(await quartzApi.submit2FA(code));
  };

  const handleLogout = async () => {
    await quartzApi.logout();
    setShowSettings(false);
    setSelectedId(null);
    await refreshData(false);
  };

  const selectedConversation = conversations.find((c) => c.id === selectedId) ?? null;

  return (
    <div className="app-shell">
      <Sidebar
        conversations={conversations}
        selectedId={selectedId}
        account={account}
        theme={theme}
        syncing={syncing}
        onSelect={setSelectedId}
        onNewChat={() => setShowNewChat(true)}
        onOpenSettings={() => setShowSettings(true)}
        onOpenOnboarding={() => setShowOnboarding(true)}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        onSync={handleSync}
        className={selectedId ? 'hidden-mobile' : ''}
      />

      <ChatView
        conversation={selectedConversation}
        messages={messages}
        account={account}
        onBack={() => setSelectedId(null)}
        onOpenOnboarding={() => setShowOnboarding(true)}
        onSend={handleSend}
        onReact={handleReact}
        onEdit={handleEdit}
        onUnsend={handleUnsend}
        className={!selectedId ? 'hidden-mobile' : ''}
      />

      {showOnboarding && (
        <OnboardingModal
          account={account}
          onClose={() => setShowOnboarding(false)}
          onImportActivation={handleImportActivation}
          onBeginLogin={handleBeginLogin}
          onSubmit2FA={handleSubmit2FA}
          onSync={handleSync}
        />
      )}

      {showNewChat && (
        <NewChatModal
          onClose={() => setShowNewChat(false)}
          onCreate={handleCreateConversation}
        />
      )}

      {showSettings && (
        <SettingsModal
          account={account}
          theme={theme}
          isDesktop={quartzApi.isDesktop()}
          syncing={syncing}
          onClose={() => setShowSettings(false)}
          onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
          onSync={handleSync}
          onOpenOnboarding={() => setShowOnboarding(true)}
          onLogout={handleLogout}
        />
      )}
    </div>
  );
};
