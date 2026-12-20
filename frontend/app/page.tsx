"use client";

import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from "firebase/auth";

import { auth, googleProvider } from "../lib/firebase";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

const AIOrb = dynamic(() => import("./components/AIOrb"), {
  ssr: false,
  loading: () => (
    <div className="h-full w-full animate-pulse rounded-full bg-orange-500/10" />
  ),
});

type Message = {
  id?: number;
  role: "user" | "assistant" | "document";
  content: string;
  document_id?: number | null;
};

type Conversation = {
  id: number;
  title: string;
  created_at: string;
  pinned: boolean;
};

type PDFDocument = {
  id: number;
  filename: string;
  pages: number;
};

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

export default function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [loginLoading, setLoginLoading] = useState(false);
  const [logoutLoading, setLogoutLoading] = useState(false);

  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  const [conversationId, setConversationId] = useState<number | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);

  const [error, setError] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const [menuChatId, setMenuChatId] = useState<number | null>(null);
  const [renamingChatId, setRenamingChatId] = useState<number | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [actionLoading, setActionLoading] = useState(false);

  const [documents, setDocuments] = useState<PDFDocument[]>([]);
  const [selectedDocumentId, setSelectedDocumentId] = useState<number | null>(null);
  const [uploadingPdf, setUploadingPdf] = useState(false);

  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageName, setImageName] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // --------------------------------------------------
  // AUTHENTICATION
  // --------------------------------------------------

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthLoading(false);
    });

    return () => unsubscribe();
  }, []);

  async function apiFetch(path: string, options: RequestInit = {}) {
    if (!user) {
      throw new Error("Please sign in first.");
    }

    const token = await user.getIdToken();
    const headers = new Headers(options.headers);

    headers.set("Authorization", `Bearer ${token}`);

    return fetch(`${API_URL}${path}`, {
      ...options,
      headers,
    });
  }

  async function handleGoogleLogin() {
    try {
      setLoginLoading(true);
      setError("");
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Google sign-in failed."
      );
    } finally {
      setLoginLoading(false);
    }
  }

  async function handleLogout() {
    try {
      setLogoutLoading(true);
      setError("");

      await signOut(auth);

      setMessages([]);
      setConversations([]);
      setConversationId(null);
      setInput("");
      setDocuments([]);
      setSelectedDocumentId(null);
      clearImage();
      setProfileMenuOpen(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not sign out."
      );
    } finally {
      setLogoutLoading(false);
    }
  }

  // --------------------------------------------------
  // HISTORY
  // --------------------------------------------------

  async function loadConversations() {
    try {
      const response = await apiFetch("/conversations");
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Could not load chat history.");
      }

      setConversations(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("History error:", err);
      setError(
        err instanceof Error ? err.message : "Could not load chat history."
      );
    }
  }

useEffect(() => {
  let cancelled = false;

  async function fetchHistory() {
    if (!user || authLoading) return;

    try {
      let token = await user.getIdToken();

      let response = await fetch(`${API_URL}/conversations`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      // Refresh the token and retry if authentication fails.
      if (response.status === 401) {
        token = await user.getIdToken(true);

        response = await fetch(`${API_URL}/conversations`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
      }

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Could not load chat history.");
      }

      if (!cancelled) {
        setConversations(Array.isArray(data) ? data : []);
        setError("");
      }
    } catch (err) {
      if (!cancelled) {
        console.error("Chat history loading failed:", err);

        setError(
          err instanceof Error
            ? err.message
            : "Could not load chat history."
        );
      }
    }
  }

  fetchHistory();

  return () => {
    cancelled = true;
  };
}, [user, authLoading]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end",
    });
  }, [messages, loading, uploadingPdf]);

  // --------------------------------------------------
  // ATTACHMENTS
  // --------------------------------------------------

  function clearImage() {
    setImageFile(null);
    setImageName("");
  }

  function clearAttachments() {
    setDocuments([]);
    setSelectedDocumentId(null);
    clearImage();

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function newChat() {
    setMessages([]);
    setConversationId(null);
    setInput("");
    setError("");
    setMenuChatId(null);
    setRenamingChatId(null);
    setProfileMenuOpen(false);
    clearAttachments();
  }

  // --------------------------------------------------
  // UPLOAD PDF OR IMAGE
  // --------------------------------------------------

  async function handleFileSelection(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];

    if (!file) return;

    setError("");

    if (
      file.type === "application/pdf" ||
      file.name.toLowerCase().endsWith(".pdf")
    ) {
      if (file.size > 10 * 1024 * 1024) {
        setError("PDF size must be less than 10 MB.");
        event.target.value = "";
        return;
      }

      clearImage();
      setUploadingPdf(true);

      const formData = new FormData();
      formData.append("file", file);

      if (conversationId !== null) {
        formData.append("conversation_id", String(conversationId));
      }

      try {
        const response = await apiFetch("/upload-pdf", {
          method: "POST",
          body: formData,
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.detail || "PDF upload failed.");
        }

        setConversationId(data.conversation_id);

        const newDocument: PDFDocument = {
          id: data.document_id,
          filename: data.filename,
          pages: data.pages,
        };

        setDocuments((previous) => [...previous, newDocument]);
        setSelectedDocumentId(data.document_id);

        setMessages((previous) => [
          ...previous,
          {
            id: data.message_id,
            role: "document",
            content: data.filename,
            document_id: data.document_id,
          },
          {
            role: "assistant",
            content: `**PDF uploaded successfully!**\n\n${data.summary}`,
          },
        ]);

        await loadConversations();
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "PDF upload failed."
        );
      } finally {
        setUploadingPdf(false);
        event.target.value = "";
      }

      return;
    }

    const allowedImageTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
    ];

    if (!allowedImageTypes.includes(file.type)) {
      setError("Please select a PDF, JPG, PNG, or WebP image.");
      event.target.value = "";
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setError("Image size must be less than 10 MB.");
      event.target.value = "";
      return;
    }

    setDocuments([]);
    setSelectedDocumentId(null);
    setImageFile(file);
    setImageName(file.name);
    event.target.value = "";
  }

  // --------------------------------------------------
  // OPEN CONVERSATION
  // --------------------------------------------------

  async function openConversation(id: number) {
    try {
      setError("");
      setMenuChatId(null);
      setRenamingChatId(null);

      const response = await apiFetch(`/conversations/${id}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Could not open conversation.");
      }

      const loadedMessages: Message[] = data.messages || [];

      setConversationId(data.id);
      setMessages(loadedMessages);
      clearImage();

      const restoredDocuments: PDFDocument[] = [];
      const seenDocumentIds = new Set<number>();

      for (const message of loadedMessages) {
        if (
          message.role === "document" &&
          message.document_id !== null &&
          message.document_id !== undefined &&
          !seenDocumentIds.has(message.document_id)
        ) {
          seenDocumentIds.add(message.document_id);

          restoredDocuments.push({
            id: message.document_id,
            filename: message.content,
            pages: 0,
          });
        }
      }

      setDocuments(restoredDocuments);

      // Select the most recently uploaded PDF.
      setSelectedDocumentId(
        restoredDocuments.length > 0
          ? restoredDocuments[restoredDocuments.length - 1].id
          : null
      );

      if (window.innerWidth < 640) {
        setSidebarOpen(false);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not open conversation."
      );
    }
  }

  // --------------------------------------------------
  // RENAME CONVERSATION
  // --------------------------------------------------

  async function renameConversation(id: number) {
    const title = renameValue.trim();

    if (!title) {
      setError("Chat name cannot be empty.");
      return;
    }

    try {
      setActionLoading(true);
      setError("");

      const response = await apiFetch(`/conversations/${id}/rename`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Could not rename chat.");
      }

      await loadConversations();
      setRenamingChatId(null);
      setRenameValue("");
      setMenuChatId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Rename failed.");
    } finally {
      setActionLoading(false);
    }
  }

  // --------------------------------------------------
  // PIN CONVERSATION
  // --------------------------------------------------

  async function togglePin(conversation: Conversation) {
    try {
      setActionLoading(true);
      setError("");

      const response = await apiFetch(
        `/conversations/${conversation.id}/pin`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pinned: !conversation.pinned,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Could not update pin.");
      }

      await loadConversations();
      setMenuChatId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Pin action failed.");
    } finally {
      setActionLoading(false);
    }
  }

  // --------------------------------------------------
  // DELETE CONVERSATION
  // --------------------------------------------------

  async function deleteConversation(id: number) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this conversation?"
    );

    if (!confirmed) return;

    try {
      setActionLoading(true);
      setError("");

      const response = await apiFetch(`/conversations/${id}`, {
        method: "DELETE",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Could not delete chat.");
      }

      if (conversationId === id) {
        newChat();
      }

      await loadConversations();
      setMenuChatId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    } finally {
      setActionLoading(false);
    }
  }

  // --------------------------------------------------
  // SEND MESSAGE
  // --------------------------------------------------

  async function handleSend() {
    const message = input.trim();

    if (!message || loading || uploadingPdf) return;

    setInput("");
    setError("");
    setLoading(true);

    const displayedMessage = imageFile
      ? `📷 ${imageName}\n\n${message}`
      : selectedDocumentId !== null
      ? `📄 ${documents.find((doc) => doc.id === selectedDocumentId)?.filename || "PDF"}\n\n${message}`
      : message;

    setMessages((previous) => [
      ...previous,
      {
        role: "user",
        content: displayedMessage,
        document_id: selectedDocumentId,
      },
    ]);

    try {
      let response: Response;
      let data: any;

      // IMAGE QUESTION
      if (imageFile) {
        const formData = new FormData();
        formData.append("file", imageFile);
        formData.append("question", message);

        response = await apiFetch("/understand-image", {
          method: "POST",
          body: formData,
        });

        data = await response.json();

        if (!response.ok) {
          throw new Error(data.detail || "Could not understand image.");
        }

        setMessages((previous) => [
          ...previous,
          { role: "assistant", content: data.answer },
        ]);

        clearImage();
      }

      // PDF QUESTION
      else if (selectedDocumentId !== null) {
        if (conversationId === null) {
          throw new Error("Please upload the PDF again.");
        }

        response = await apiFetch("/ask-pdf", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            document_id: selectedDocumentId,
            conversation_id: conversationId,
            question: message,
          }),
        });

        data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.detail || "Could not answer the PDF question."
          );
        }

        setMessages((previous) => [
          ...previous,
          {
            role: "assistant",
            content: data.answer,
            document_id: data.document_id,
          },
        ]);
      }

      // NORMAL CHAT
      else {
        response = await apiFetch("/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message,
            conversation_id: conversationId,
          }),
        });

        data = await response.json();

        if (!response.ok) {
          throw new Error(data.detail || "Unable to get a response.");
        }

        setConversationId(data.conversation_id);

        setMessages((previous) => [
          ...previous,
          { role: "assistant", content: data.reply },
        ]);

        await loadConversations();
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }

  // --------------------------------------------------
  // MARKDOWN
  // --------------------------------------------------

  function renderMessage(content: string) {
    return (
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          p: ({ children }) => (
            <p className="mb-2 sm:mb-3 last:mb-0 text-sm sm:text-base leading-6 sm:leading-7">
              {children}
            </p>
          ),
          strong: ({ children }) => (
            <strong className="font-bold text-white">{children}</strong>
          ),
          em: ({ children }) => <em className="italic">{children}</em>,
          h1: ({ children }) => (
            <h1 className="mb-2 mt-4 sm:mb-3 sm:mt-5 text-xl sm:text-2xl font-bold text-white">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="mb-2 mt-4 sm:mb-3 sm:mt-5 text-lg sm:text-xl font-bold text-white">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="mb-2 mt-3 sm:mt-4 text-base sm:text-lg font-semibold text-white">
              {children}
            </h3>
          ),
          ul: ({ children }) => (
            <ul className="mb-2 sm:mb-3 list-disc space-y-1 pl-5 sm:pl-6 text-sm sm:text-base">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="mb-2 sm:mb-3 list-decimal space-y-1 pl-5 sm:pl-6 text-sm sm:text-base">
              {children}
            </ol>
          ),
          li: ({ children }) => <li className="pl-1">{children}</li>,
          blockquote: ({ children }) => (
            <blockquote className="my-3 border-l-4 border-orange-500 pl-3 sm:pl-4 text-sm sm:text-base text-slate-400">
              {children}
            </blockquote>
          ),
          pre: ({ children }) => (
            <pre className="my-3 overflow-x-auto rounded-xl border border-slate-700 bg-[#080B16] p-3 sm:p-4 text-xs sm:text-sm text-slate-100">
              {children}
            </pre>
          ),
          code: ({ children, className }) => (
            <code
              className={`rounded bg-slate-700/70 px-1.5 py-0.5 text-xs sm:text-sm text-orange-200 ${
                className || ""
              }`}
            >
              {children}
            </code>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    );
  }

  // --------------------------------------------------
  // CONVERSATION SIDEBAR ITEM
  // --------------------------------------------------

  const pinnedConversations = conversations.filter((c) => c.pinned);
  const regularConversations = conversations.filter((c) => !c.pinned);

  function renderConversation(conversation: Conversation) {
    const isActive = conversationId === conversation.id;
    const isRenaming = renamingChatId === conversation.id;
    const menuOpen = menuChatId === conversation.id;

    return (
      <div
        key={conversation.id}
        className={`group relative flex items-center rounded-xl transition ${
          isActive
            ? "border border-orange-400/20 bg-orange-500/10"
            : "border border-transparent hover:bg-white/[0.05]"
        }`}
      >
        {isRenaming ? (
          <form
            className="flex min-w-0 flex-1 items-center gap-1 p-2"
            onSubmit={(event) => {
              event.preventDefault();
              renameConversation(conversation.id);
            }}
          >
            <input
              autoFocus
              value={renameValue}
              onChange={(event) => setRenameValue(event.target.value)}
              maxLength={100}
              className="min-w-0 flex-1 rounded-lg border border-orange-400/30 bg-[#080B16] px-2 py-2 text-xs text-white outline-none focus:border-orange-400"
            />

            <button
              type="submit"
              disabled={actionLoading}
              className="rounded-lg px-2 py-2 text-xs text-orange-300"
            >
              ✓
            </button>

            <button
              type="button"
              onClick={() => {
                setRenamingChatId(null);
                setRenameValue("");
              }}
              className="rounded-lg px-2 py-2 text-xs text-slate-400"
            >
              ×
            </button>
          </form>
        ) : (
          <>
            <button
              onClick={() => openConversation(conversation.id)}
              title={conversation.title}
              className="flex min-w-0 flex-1 items-center gap-3 px-3 py-3 text-left text-sm"
            >
              <span className="shrink-0 text-base opacity-70">
                {conversation.pinned ? "📌" : "◷"}
              </span>

              <span
                className={`min-w-0 flex-1 truncate ${
                  isActive ? "text-orange-200" : "text-slate-400"
                }`}
              >
                {conversation.title}
              </span>
            </button>

            <button
              onClick={() =>
                setMenuChatId(menuOpen ? null : conversation.id)
              }
              title="Chat options"
              className="mr-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-lg text-slate-500 hover:bg-white/10 hover:text-white sm:opacity-0 sm:group-hover:opacity-100"
            >
              ⋯
            </button>

            {menuOpen && (
              <>
                <button
                  aria-label="Close chat menu"
                  onClick={() => setMenuChatId(null)}
                  className="fixed inset-0 z-40 cursor-default"
                />

                <div className="absolute right-2 top-11 z-50 w-44 rounded-xl border border-white/10 bg-[#151C30] p-1.5 shadow-2xl">
                  <button
                    onClick={() => {
                      setRenameValue(conversation.title);
                      setRenamingChatId(conversation.id);
                      setMenuChatId(null);
                    }}
                    className="w-full rounded-lg px-3 py-2.5 text-left text-xs text-slate-300 hover:bg-white/[0.07]"
                  >
                    ✎ Rename
                  </button>

                  <button
                    onClick={() => togglePin(conversation)}
                    disabled={actionLoading}
                    className="w-full rounded-lg px-3 py-2.5 text-left text-xs text-slate-300 hover:bg-white/[0.07]"
                  >
                    {conversation.pinned ? "📌 Unpin chat" : "＋ Pin chat"}
                  </button>

                  <div className="my-1 border-t border-white/[0.07]" />

                  <button
                    onClick={() => deleteConversation(conversation.id)}
                    disabled={actionLoading}
                    className="w-full rounded-lg px-3 py-2.5 text-left text-xs text-red-400 hover:bg-red-500/10"
                  >
                    × Delete chat
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </div>
    );
  }

  // --------------------------------------------------
  // AUTH LOADING SCREEN
  // --------------------------------------------------

  if (authLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#080B16] text-white">
        <div className="text-center">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-2 border-orange-500/20 border-t-orange-500" />
          <p className="text-sm text-slate-400">Loading ARROW...</p>
        </div>
      </main>
    );
  }

  // --------------------------------------------------
  // LOGIN SCREEN
  // --------------------------------------------------

  if (!user) {
    return (
      <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#080B16] px-5 text-white">
        <div className="pointer-events-none absolute -left-40 -top-40 h-96 w-96 rounded-full bg-orange-600/15 blur-[130px]" />
        <div className="pointer-events-none absolute -bottom-40 right-0 h-96 w-96 rounded-full bg-amber-500/10 blur-[130px]" />

        <div className="relative z-10 w-full max-w-md rounded-3xl border border-white/10 bg-[#11182B]/90 p-8 text-center shadow-2xl backdrop-blur-xl">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-amber-600 text-3xl font-black">
            A
          </div>

          <h1 className="text-3xl font-black tracking-tight">
            <span className="text-orange-400">ARROW</span> AI
          </h1>

          <p className="mt-2 text-xs uppercase tracking-[0.25em] text-slate-500">
            Your intelligent workspace
          </p>

          <div className="relative z-0 mx-auto my-5 h-[280px] w-full max-w-[320px] overflow-visible">
            <AIOrb />
          </div>

          <h2 className="text-xl font-semibold text-white">
            Welcome back.
          </h2>

          <p className="mt-2 text-sm leading-6 text-slate-400">
            Sign in with Google to access your AI workspace and chat history.
          </p>

          <button
            onClick={handleGoogleLogin}
            disabled={loginLoading}
            className="mt-7 flex w-full items-center justify-center gap-3 rounded-xl bg-white px-5 py-3.5 font-semibold text-slate-900 transition hover:bg-slate-200 disabled:opacity-50"
          >
            {loginLoading ? "Signing in..." : "Continue with Google"}
          </button>

          {error && (
            <p className="mt-4 rounded-xl border border-red-400/20 bg-red-500/10 p-3 text-sm text-red-300">
              {error}
            </p>
          )}

          <p className="mt-6 text-[11px] text-slate-600">
            By continuing, you agree to use ARROW responsibly.
          </p>
        </div>
      </main>
    );
  }

  // --------------------------------------------------
  // MAIN WORKSPACE
  // --------------------------------------------------

  return (
    <main className="relative flex h-[100dvh] overflow-hidden bg-[#080B16] text-slate-100">
      <div className="pointer-events-none absolute -left-40 -top-40 h-96 w-96 rounded-full bg-orange-700/10 blur-[130px]" />
      <div className="pointer-events-none absolute -bottom-40 right-0 h-96 w-96 rounded-full bg-amber-500/10 blur-[130px]" />

      {sidebarOpen && (
        <button
          aria-label="Close sidebar"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-sm sm:hidden"
        />
      )}

      {/* SIDEBAR */}
      <aside
        className={`${
          sidebarOpen ? "flex" : "hidden"
        } fixed inset-y-0 left-0 z-40 w-[285px] flex-col border-r border-white/[0.07] bg-[#0C1020]/95 p-5 shadow-2xl backdrop-blur-2xl sm:relative sm:z-10 sm:shadow-none`}
      >
        <div className="mb-7 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-600 text-lg font-black">
              A
            </div>

            <div>
              <h1 className="text-xl font-bold text-orange-400">ARROW</h1>
              <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">
                AI workspace
              </p>
            </div>
          </div>

          <button
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-2 text-slate-400 hover:bg-white/10"
          >
            ×
          </button>
        </div>

        <button
          onClick={newChat}
          className="mb-7 flex items-center gap-3 rounded-2xl border border-orange-400/20 bg-gradient-to-r from-orange-600/20 to-amber-600/10 px-4 py-3.5 text-left font-medium text-white transition hover:border-orange-400/50"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-500/20 text-xl text-orange-300">
            +
          </span>
          Start a new chat
        </button>

        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[10px] font-bold uppercase tracking-[0.22em] text-orange-400">
            📌 Pinned Chats
          </h2>

          <span className="rounded-md bg-orange-500/10 px-2 py-1 text-[10px] text-orange-300">
            {pinnedConversations.length}
          </span>
        </div>

        <div className="mb-6 max-h-48 space-y-1 overflow-y-auto pr-1">
          {pinnedConversations.map(renderConversation)}

          {pinnedConversations.length === 0 && (
            <p className="rounded-xl border border-dashed border-white/10 px-3 py-3 text-xs text-slate-600">
              Your pinned chats will appear here.
            </p>
          )}
        </div>

        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[10px] font-bold uppercase tracking-[0.22em] text-slate-500">
            Your conversations
          </h2>

          <span className="rounded-md bg-white/[0.06] px-2 py-1 text-[10px] text-slate-400">
            {conversations.length}
          </span>
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto pr-1">
          {regularConversations.map(renderConversation)}

          {conversations.length === 0 && (
            <div className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-center">
              <p className="mb-2 text-xl text-slate-600">✦</p>
              <p className="text-xs text-slate-500">
                Your chats will appear here.
              </p>
            </div>
          )}
        </div>

        <div className="mt-5 rounded-2xl border border-white/[0.07] bg-white/[0.03] p-4">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            <span className="text-xs font-medium text-slate-300">
              AI assistant ready
            </span>
          </div>

          <p className="mt-2 text-[11px] leading-5 text-slate-500">
            Ask questions, explore ideas and get things done.
          </p>
        </div>
      </aside>

      {/* CHAT SECTION */}
      <section className="relative z-10 flex min-w-0 flex-1 flex-col">
        {/* HEADER */}
        <header className="flex h-[76px] shrink-0 items-center justify-between border-b border-white/[0.07] bg-[#0B1020]/75 px-4 backdrop-blur-xl sm:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-lg text-slate-300 hover:border-orange-400/40"
            >
              ☰
            </button>

            <div className="min-w-0">
              <h2 className="truncate text-base font-bold text-white sm:text-lg">
                ARROW
              </h2>
              <p className="hidden text-[11px] text-slate-500 sm:block">
                Your personal AI assistant
              </p>
            </div>
          </div>

          <div className="relative flex items-center gap-3">
            <div className="hidden items-center gap-2 rounded-full border border-emerald-400/15 bg-emerald-400/[0.06] px-3 py-1.5 sm:flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              <span className="text-[10px] font-medium text-emerald-300">
                ONLINE
              </span>
            </div>

            <button
              onClick={newChat}
              className="rounded-xl border border-orange-400/20 bg-orange-500/10 px-3 py-2 text-xs font-medium text-orange-200 hover:bg-orange-500/20 sm:px-4 sm:text-sm"
            >
              + New Chat
            </button>

            <button
              onClick={() => setProfileMenuOpen(!profileMenuOpen)}
              title="Account settings"
              aria-label="Open account menu"
              className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-orange-400/40 bg-[#151C30]"
            >
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt="Profile"
                  className="h-full w-full rounded-full object-cover"
                />
              ) : (
                <span className="font-bold text-orange-400">
                  {(user.displayName || user.email || "A")[0].toUpperCase()}
                </span>
              )}
            </button>

            {profileMenuOpen && (
              <>
                <button
                  aria-label="Close account menu"
                  onClick={() => setProfileMenuOpen(false)}
                  className="fixed inset-0 z-40 cursor-default"
                />

                <div className="absolute right-0 top-14 z-50 w-64 overflow-hidden rounded-2xl border border-white/10 bg-[#151C30] p-3 shadow-2xl">
                  <div className="border-b border-white/[0.08] px-2 pb-3">
                    <p className="truncate text-sm font-semibold text-white">
                      {user.displayName || "ARROW user"}
                    </p>
                    <p className="truncate text-xs text-slate-400">
                      {user.email}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleLogout}
                    disabled={logoutLoading}
                    className="mt-4 w-full rounded-xl border border-red-400/20 bg-red-500/[0.07] px-3 py-2.5 text-xs font-semibold text-red-300 hover:bg-red-500/15 disabled:opacity-50"
                  >
                    {logoutLoading ? "Signing out..." : "↪ Sign out"}
                  </button>
                </div>
              </>
            )}
          </div>
        </header>

        {/* MESSAGES */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-7 sm:px-8">
          <div className="mx-auto w-full max-w-4xl space-y-6">
            {messages.length === 0 && (
              <div className="relative flex min-h-[55vh] flex-col items-center justify-center overflow-hidden py-5 text-center">
                <div className="pointer-events-none absolute left-1/2 top-[35%] h-80 w-80 -translate-x-1/2 -translate-y-1/2 rounded-full bg-orange-600/10 blur-[100px]" />

                <div className="relative z-10 w-full max-w-[360px]">
                  <AIOrb />
                </div>

                <div className="relative z-10 -mt-2">
                  <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-orange-400/20 bg-orange-500/[0.08] px-4 py-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-orange-400" />
                    <span className="text-[10px] font-semibold uppercase tracking-[0.25em] text-orange-300">
                      Your intelligent assistant
                    </span>
                  </div>

                  <h2 className="mb-4 text-3xl font-bold tracking-tight text-white sm:text-5xl">
                    Think beyond{" "}
                    <span className="bg-gradient-to-r from-orange-400 via-amber-300 to-yellow-300 bg-clip-text text-transparent">
                      limits.
                    </span>
                  </h2>

                  <p className="mx-auto mb-8 max-w-lg text-sm leading-7 text-slate-400 sm:text-base">
                    Ask questions, explore ideas, understand images, or get
                    help with your documents.
                  </p>
                </div>

                <div className="relative z-10 grid w-full max-w-2xl grid-cols-1 gap-3 sm:grid-cols-2">
                  {[
                    {
                      icon: "✦",
                      title: "Explore AI",
                      description: "Explain artificial intelligence",
                    },
                    {
                      icon: "⌘",
                      title: "Build something",
                      description: "Help me write Python code",
                    },
                    {
                      icon: "◈",
                      title: "Learn faster",
                      description: "Summarize a topic",
                    },
                    {
                      icon: "◇",
                      title: "Study smarter",
                      description: "Help me prepare for exams",
                    },
                  ].map((suggestion) => (
                    <button
                      key={suggestion.title}
                      onClick={() => setInput(suggestion.description)}
                      className="group flex items-center gap-4 rounded-2xl border border-white/[0.08] bg-[#11182B]/80 p-4 text-left transition hover:-translate-y-1 hover:border-orange-400/40 hover:bg-orange-500/[0.08]"
                    >
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-orange-400/15 bg-orange-500/10 text-xl text-orange-300">
                        {suggestion.icon}
                      </span>

                      <span>
                        <span className="block text-sm font-semibold text-slate-200">
                          {suggestion.title}
                        </span>
                        <span className="mt-1 block text-xs text-slate-500">
                          {suggestion.description}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((message, index) => {
              // PDF ATTACHMENT MESSAGE
              if (message.role === "document") {
                const isSelected =
                  selectedDocumentId === message.document_id;

                return (
                  <div
                    key={message.id ?? index}
                    className="flex justify-start"
                  >
                    <button
                      onClick={() => {
                        if (message.document_id) {
                          setSelectedDocumentId(message.document_id);
                          clearImage();
                        }
                      }}
                      className={`flex max-w-[92%] items-center gap-4 rounded-2xl border p-4 text-left transition sm:max-w-[85%] ${
                        isSelected
                          ? "border-orange-400/50 bg-orange-500/15"
                          : "border-white/10 bg-[#151C30] hover:border-orange-400/30"
                      }`}
                    >
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-red-500/10 text-2xl">
                        📄
                      </span>

                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-white">
                          {message.content}
                        </span>
                        <span className="mt-1 block text-xs text-slate-400">
                          {isSelected
                            ? "✓ Selected · Questions will use this PDF"
                            : "Click to select this PDF"}
                        </span>
                      </span>

                      <span className="text-xs text-orange-300">
                        {isSelected ? "Selected" : "Select"}
                      </span>
                    </button>
                  </div>
                );
              }

              const isUser = message.role === "user";

              return (
                <div
                  key={message.id ?? index}
                  className={`flex ${isUser ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[88%] overflow-hidden rounded-2xl px-3 py-2.5 text-sm leading-5 sm:max-w-[85%] sm:px-5 sm:py-4 sm:text-base sm:leading-7 shadow-lg ${
                      isUser
                        ? "rounded-br-md border border-orange-400/20 bg-gradient-to-br from-orange-600 to-amber-600 text-white"
                        : "rounded-bl-md border border-white/[0.08] bg-[#151C30] text-slate-300"
                    }`}
                  >
                    {!isUser && message.document_id && (
                      <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-orange-300">
                        📄 PDF response
                      </p>
                    )}

                    {isUser ? (
                      <div className="whitespace-pre-wrap">{message.content}</div>
                    ) : (
                      renderMessage(message.content)
                    )}
                  </div>
                </div>
              );
            })}

            {loading && (
              <div className="flex justify-start">
                <div className="rounded-2xl border border-orange-400/15 bg-[#151C30] px-5 py-4 text-sm text-slate-400">
                  ARROW is thinking...
                </div>
              </div>
            )}

            {uploadingPdf && (
              <div className="rounded-xl border border-orange-400/15 bg-orange-500/[0.07] p-3 text-sm text-orange-300">
                Uploading and processing your PDF...
              </div>
            )}

            {error && (
              <p className="rounded-xl border border-red-400/20 bg-red-500/10 p-3 text-sm text-red-300">
                {error}
              </p>
            )}

            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* INPUT AREA */}

        <div className="shrink-0 border-t border-white/[0.07] bg-[#0B1020]/90 px-2 py-2.5 backdrop-blur-2xl sm:px-8 sm:py-5">
          <div className="mx-auto max-w-4xl">

            {/* SELECTED PDF */}
            {selectedDocumentId !== null && !imageFile && (
              <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-orange-400/20 bg-orange-500/[0.08] px-3 py-2 sm:mb-3 sm:rounded-2xl sm:px-4 sm:py-3">
                <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                  <span className="text-lg sm:text-xl">📄</span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-orange-200 sm:text-sm">
                      {documents.find(
                        (doc) => doc.id === selectedDocumentId
                      )?.filename || "Selected PDF"}
                    </p>
                    <p className="text-[10px] text-slate-500 sm:text-xs">
                      Questions will use this document
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => setSelectedDocumentId(null)}
                  className="ml-1 shrink-0 rounded-lg px-2 py-2 text-[10px] text-orange-300 hover:bg-orange-500/15 sm:px-3 sm:text-xs"
                >
                  Deselect
                </button>
              </div>
            )}

            {/* SELECTED IMAGE */}
            {imageFile && (
              <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-orange-400/20 bg-orange-500/[0.08] px-3 py-2 sm:mb-3 sm:rounded-2xl sm:px-4 sm:py-3">
                <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                  <span className="text-lg sm:text-xl">🖼️</span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-orange-200 sm:text-sm">
                      {imageName}
                    </p>
                    <p className="text-[10px] text-slate-500 sm:text-xs">
                      Image attached · Ask questions about it
                    </p>
                  </div>
                </div>

                <button
                  onClick={clearImage}
                  className="ml-1 shrink-0 rounded-lg px-2 py-2 text-[10px] text-orange-300 hover:bg-orange-500/15 sm:px-3 sm:text-xs"
                >
                  Remove
                </button>
              </div>
            )}

            {/* DOCUMENT SELECTOR */}
            {documents.length > 1 && (
              <div className="mb-2 flex gap-2 overflow-x-auto pb-1 sm:mb-3">
                {documents.map((doc) => (
                  <button
                    key={doc.id}
                    onClick={() => {
                      setSelectedDocumentId(doc.id);
                      clearImage();
                    }}
                    className={`shrink-0 max-w-[220px] truncate rounded-xl border px-3 py-2 text-[10px] transition sm:max-w-xs sm:text-xs ${
                      selectedDocumentId === doc.id
                        ? "border-orange-400/50 bg-orange-500/15 text-orange-200"
                        : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-orange-400/30"
                    }`}
                  >
                    📄 {doc.filename}
                  </button>
                ))}
              </div>
            )}

            {/* MESSAGE COMPOSER */}
            <div className="group rounded-2xl bg-gradient-to-r from-orange-500/50 via-amber-500/30 to-yellow-400/40 p-[1px] sm:rounded-[22px]">
              <div className="flex items-end gap-1.5 rounded-[15px] bg-[#11182B] p-1.5 sm:gap-3 sm:rounded-[21px] sm:p-3">

                {/* ATTACH BUTTON */}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingPdf || loading}
                  title="Attach a PDF or image"
                  aria-label="Attach a PDF or image"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/[0.07] bg-white/[0.04] text-xl text-slate-300 hover:border-orange-400/30 hover:text-orange-300 disabled:opacity-50 sm:h-11 sm:w-11 sm:text-2xl"
                >
                  +
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,application/pdf,image/png,image/jpeg,image/webp"
                  onChange={handleFileSelection}
                  className="hidden"
                />

                {/* TEXT INPUT */}
                <textarea
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      handleSend();
                    }
                  }}
                  placeholder={
                    imageFile
                      ? "Ask about your image..."
                      : selectedDocumentId !== null
                      ? "Ask about your PDF..."
                      : "Ask anything..."
                  }
                  rows={1}
                  className="max-h-28 min-h-10 min-w-0 flex-1 resize-none bg-transparent px-1.5 py-2.5 text-[13px] leading-5 text-white outline-none placeholder:text-slate-500 sm:max-h-32 sm:min-h-11 sm:px-2 sm:py-3 sm:text-sm sm:leading-6"
                />

                {/* SEND BUTTON */}
                <button
                  onClick={handleSend}
                  disabled={loading || uploadingPdf || !input.trim()}
                  className="flex h-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-orange-600 to-amber-600 px-3 text-xs font-semibold text-white hover:from-orange-500 hover:to-amber-500 disabled:cursor-not-allowed disabled:opacity-40 sm:h-11 sm:gap-2 sm:px-6 sm:text-sm"
                >
                  <span className="sm:hidden">↑</span>
                  <span className="hidden sm:inline">Send ↗</span>
                </button>
              </div>
            </div>

            <p className="mt-2 text-center text-[9px] tracking-wide text-slate-600 sm:mt-3 sm:text-xs">
              ARROW can make mistakes. Verify important information.
            </p>
          </div>
        </div>

      </section>
    </main>
  );
}