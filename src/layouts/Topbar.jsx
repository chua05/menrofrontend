import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Activity, Bell, CalendarDays, ChevronDown, Copy, FileText,
  LogOut, MapPin, Menu, Package, Search, Sprout, UserRound, Users, X,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import SwitchAccountDialog from "../components/SwitchAccountDialog";
import { useAuth } from "../context/AuthContext";
import { auth } from "../firebase/config";
import { authenticatedFetch } from "../services/authenticatedApi";
import { getNotificationPath, publishNotifications } from "../utils/notificationRoutes";
import {
  mergeNotificationPages,
  notificationEmptyMessage,
} from "../utils/notificationList";
import LoadingIndicator from "../components/LoadingIndicator";

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

function getDisplayName(user, role) {
  if (user?.fullName?.trim()) {
    return user.fullName;
  }

  if (role === "admin") return "MENRO Administrator";
  if (role === "staff") return "MENRO Staff";

  return "Participant";
}

function getRoleLabel(role) {
  if (role === "admin") return "Office Head";
  if (role === "staff") return "Staff";

  return "Participant";
}

function getInitials(name, role) {
  if (!name) {
    if (role === "admin") return "MA";
    if (role === "staff") return "MS";

    return "P";
  }

  return name
    .trim()
    .split(/\s+/)
    .map((word) => word.charAt(0))
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function getSearchPlaceholder(role) {
  if (role === "participant") {
    return "Search reports, sites, events...";
  }

  return "Search requests, reports, sites, events...";
}

const SEARCH_ICONS = {
  Event: CalendarDays,
  "Planting Site": MapPin,
  "Sapling Request": FileText,
  "Planting Report": Sprout,
  "Monitoring Record": Activity,
  "Generated Report": FileText,
  "Inventory Sapling": Package,
};

function getSearchTypeLabel(type) {
  if (type === "Sapling Request") return "Seedling Request";
  if (type === "Inventory Sapling") return "Inventory Seedling";
  return type;
}

function timestampText(value) {
  const seconds = value?.seconds ?? value?._seconds;
  return seconds != null ? new Date(seconds * 1000).toLocaleString("en-PH") : "—";
}

export default function Topbar({ onToggleSidebar, sidebarDocked = false, sidebarExpanded = false }) {
  const { currentUser, userRole, logout } = useAuth();
  const navigate = useNavigate();

  const [showNotifications, setShowNotifications] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [notificationLoading, setNotificationLoading] = useState(false);
  const [notificationError, setNotificationError] = useState("");
  const [notificationReadFilter, setNotificationReadFilter] = useState("all");
  const [notificationCursor, setNotificationCursor] = useState(null);
  const [notificationHasMore, setNotificationHasMore] = useState(false);
  const [notificationLoadingMore, setNotificationLoadingMore] = useState(false);
  const [notificationUnreadCount, setNotificationUnreadCount] = useState(0);
  const [markingAllRead, setMarkingAllRead] = useState(false);
  const [selectedNotification, setSelectedNotification] = useState(null);
  const [guestLink, setGuestLink] = useState("");
  const [copyMessage, setCopyMessage] = useState("");
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [showSwitchAccount, setShowSwitchAccount] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [activeSearchIndex, setActiveSearchIndex] = useState(-1);

  const notificationRef = useRef(null);
  const profileRef = useRef(null);
  const searchRef = useRef(null);
  const notificationCloseRef = useRef(null);
  const notificationRequestRef = useRef({ inFlight: false, controller: null });

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (
        notificationRef.current &&
        !notificationRef.current.contains(event.target)
      ) {
        setShowNotifications(false);
      }

      if (
        profileRef.current &&
        !profileRef.current.contains(event.target)
      ) {
        setShowProfileMenu(false);
      }

      if (searchRef.current && !searchRef.current.contains(event.target)) {
        setSearchOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);

    return () => {
      document.removeEventListener(
        "mousedown",
        handleOutsideClick
      );
    };
  }, []);

  useEffect(() => {
    const query = searchQuery.trim();
    if (query.length < 2) {
      const resetTimer = window.setTimeout(() => {
        setSearchResults([]);
        setSearchError("");
        setSearchLoading(false);
        setActiveSearchIndex(-1);
      }, 0);
      return () => window.clearTimeout(resetTimer);
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearchLoading(true);
      setSearchError("");
      try {
        const token = await auth.currentUser?.getIdToken();
        if (!token) throw new Error("Please sign in again.");
        const response = await fetch(
          `${API_BASE_URL}/search?q=${encodeURIComponent(query)}&limit=10`,
          { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal }
        );
        const payload = await response.json().catch(() => null);
        if (!response.ok) throw new Error(payload?.message || "Unable to search system records.");
        setSearchResults(payload?.data?.results || []);
        setSearchOpen(true);
        setActiveSearchIndex(-1);
      } catch (error) {
        if (error.name !== "AbortError") {
          setSearchResults([]);
          setSearchError(error.message || "Unable to search system records.");
          setSearchOpen(true);
        }
      } finally {
        if (!controller.signal.aborted) setSearchLoading(false);
      }
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery]);

  useEffect(() => {
    if (!selectedNotification) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") setSelectedNotification(null);
    };

    document.addEventListener("keydown", handleKeyDown);
    notificationCloseRef.current?.focus();

    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [selectedNotification]);

  const loadNotifications = useCallback(async ({ cursor = null, append = false, background = false } = {}) => {
    if (!currentUser?.uid || notificationRequestRef.current.inFlight) return;
    notificationRequestRef.current.inFlight = true;
    const controller = new AbortController();
    notificationRequestRef.current.controller = controller;
    if (append) setNotificationLoadingMore(true);
    else if (!background) setNotificationLoading(true);
    if (!background) setNotificationError("");
    try {
      const query = new URLSearchParams({
        readState: notificationReadFilter,
        limit: "20",
      });
      if (cursor) query.set("cursor", cursor);
      const response = await authenticatedFetch(`/notifications?${query}`, { signal: controller.signal });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.message || "Unable to load notifications.");
      const data = payload?.data || {};
      setNotificationUnreadCount(Number(data.unreadCount || 0));
      setNotifications((previous) => {
        return mergeNotificationPages(previous, data.notifications || [], {
          replace: !append && !background,
        });
      });
      if (!background || append) {
        setNotificationCursor(data.nextCursor || null);
        setNotificationHasMore(Boolean(data.hasMore));
      }
    } catch (error) {
      if (!background && error.name !== "AbortError") {
        setNotificationError(error.message || "Unable to load notifications.");
      }
    } finally {
      if (notificationRequestRef.current.controller === controller) {
        notificationRequestRef.current = { inFlight: false, controller: null };
      }
      if (append) setNotificationLoadingMore(false);
      else if (!background) setNotificationLoading(false);
    }
  }, [currentUser?.uid, notificationReadFilter]);

  useEffect(() => {
    publishNotifications(notifications);
  }, [notifications]);

  useEffect(() => {
    if (!currentUser?.uid) return undefined;
    const initialLoadTimer = window.setTimeout(() => {
      setNotifications([]);
      setNotificationCursor(null);
      setNotificationHasMore(false);
      void loadNotifications();
    }, 0);
    const refreshTimer = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadNotifications({ background: true });
    }, 60_000);
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") void loadNotifications({ background: true });
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      notificationRequestRef.current.controller?.abort();
      notificationRequestRef.current = { inFlight: false, controller: null };
      window.clearTimeout(initialLoadTimer);
      window.clearInterval(refreshTimer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [currentUser?.uid, loadNotifications]);

  function clearSearch() {
    setSearchQuery("");
    setSearchResults([]);
    setSearchError("");
    setSearchOpen(false);
    setActiveSearchIndex(-1);
  }

  function openSearchResult(item) {
    clearSearch();
    navigate(item.path);
  }

  function handleSearchKeyDown(event) {
    if (event.key === "Escape") {
      setSearchOpen(false);
      return;
    }
    if (!searchOpen || searchResults.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveSearchIndex((index) => (index + 1) % searchResults.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveSearchIndex((index) => index <= 0 ? searchResults.length - 1 : index - 1);
    } else if (event.key === "Enter" && activeSearchIndex >= 0) {
      event.preventDefault();
      openSearchResult(searchResults[activeSearchIndex]);
    }
  }

  async function openNotification(item) {
    if (!item.isRead) {
      try {
        const token = await auth.currentUser?.getIdToken();
        const response = await fetch(`${API_BASE_URL}/notifications/${encodeURIComponent(item.id)}/read`, {
          method: "PATCH", headers: { Authorization: `Bearer ${token}` },
        });
        if (!response.ok) throw new Error("Unable to mark notification as read.");
        setNotifications((previous) => {
          const nextNotifications = previous
            .map((entry) => entry.id === item.id ? { ...entry, isRead: true } : entry)
            .filter((entry) => notificationReadFilter !== "unread" || !entry.isRead);
          return nextNotifications;
        });
        setNotificationUnreadCount((count) => Math.max(0, count - 1));
      } catch (error) {
        setNotificationError(error.message);
        return;
      }
    }
    setShowNotifications(false);
    setSelectedNotification({ ...item, isRead: true });
    setGuestLink("");
    setCopyMessage("");
    if (item.hasGuestInvitation && item.relatedEventId && userRole === "participant") {
      try {
        const token = await auth.currentUser?.getIdToken();
        const response = await fetch(`${API_BASE_URL}/guest-events/invitation/${encodeURIComponent(item.relatedEventId)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const payload = await response.json().catch(() => ({}));
        if (response.ok && payload.data?.token) {
          setGuestLink(`${window.location.origin}/join-event/${payload.data.token}`);
        }
      } catch {
        // Notification details remain usable when an invitation has expired.
      }
    }
  }

  async function markAllNotificationsRead() {
    if (markingAllRead || notificationUnreadCount === 0) return;
    setMarkingAllRead(true);
    setNotificationError("");
    try {
      const response = await authenticatedFetch("/notifications/read-all", { method: "PATCH" });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.message || "Unable to mark all notifications as read.");
      setNotificationUnreadCount(Number(payload?.data?.unreadCount || 0));
      setNotifications((previous) => {
        const next = notificationReadFilter === "unread"
          ? []
          : previous.map((item) => ({ ...item, isRead: true }));
        return next;
      });
      if (notificationReadFilter === "unread") {
        setNotificationCursor(null);
        setNotificationHasMore(false);
      }
      void loadNotifications();
    } catch (error) {
      setNotificationError(error.message || "Unable to mark all notifications as read.");
    } finally {
      setMarkingAllRead(false);
    }
  }

  async function copyGuestLink() {
    if (!guestLink) return;
    try {
      await navigator.clipboard.writeText(guestLink);
      setCopyMessage("Guest Link copied.");
    } catch {
      setCopyMessage("Unable to copy automatically. Select and copy the link manually.");
    }
  }

  const handleLogout = async () => {
    if (loggingOut) {
      return;
    }

    setLoggingOut(true);

    try {
      await logout();

      setShowLogoutConfirm(false);

      navigate("/login", {
        replace: true,
        state: null,
      });
    } catch (error) {
      console.error(
        "Logout failed:",
        error
      );

      setLoggingOut(false);
    }
  };

  const displayName = getDisplayName(
    currentUser,
    userRole
  );

  const roleLabel = userRole === "participant" && currentUser?.userType
    ? currentUser.userType
    : getRoleLabel(userRole);

  const initials = getInitials(
    displayName,
    userRole
  );
  const unreadCount = notificationUnreadCount;
  // Docked: the hamburger toggles the rail. Drawer (phones): it opens the overlay.
  const menuLabel = !sidebarDocked
    ? "Open sidebar"
    : sidebarExpanded ? "Collapse sidebar" : "Expand sidebar";

  return (
    <header className="topbar">
      {/* LEFT SIDE */}
      <div className="topbar-left">
        <button
          type="button"
          className="topbar-menu-btn"
          onClick={onToggleSidebar}
          aria-label={menuLabel}
          aria-expanded={sidebarExpanded}
          aria-controls="menro-sidebar"
          title={menuLabel}
        >
          <Menu
            size={20}
            strokeWidth={1.8}
          />
        </button>

        <div className="topbar-search" ref={searchRef}>
          <input
            id="global-search"
            name="globalSearch"
            type="search"
            placeholder={getSearchPlaceholder(userRole)}
            aria-label="Search system"
            maxLength={100}
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            onFocus={() => {
              if (searchQuery.trim().length >= 2) setSearchOpen(true);
            }}
            onKeyDown={handleSearchKeyDown}
            aria-expanded={searchOpen}
            aria-controls="global-search-results"
          />

          <Search
            className="topbar-search-icon"
            size={17}
            strokeWidth={1.8}
            aria-hidden="true"
          />
          {searchQuery && (
            <button type="button" className="topbar-search-clear" onClick={clearSearch} aria-label="Clear search">
              <X size={16} />
            </button>
          )}

          {searchOpen && searchQuery.trim().length >= 2 && (
            <div id="global-search-results" className="topbar-search-results" role="listbox">
              {searchLoading && <div className="topbar-search-state">Searching...</div>}
              {!searchLoading && searchError && (
                <div className="topbar-search-state error" role="alert">{searchError}</div>
              )}
              {!searchLoading && !searchError && searchResults.length === 0 && (
                <div className="topbar-search-state">No results found for “{searchQuery.trim()}”</div>
              )}
              {!searchLoading && !searchError && searchResults.map((item, index) => {
                const ResultIcon = SEARCH_ICONS[item.type] || Search;
                return (
                  <button
                    type="button"
                    role="option"
                    aria-selected={index === activeSearchIndex}
                    className={`topbar-search-result${index === activeSearchIndex ? " active" : ""}`}
                    key={`${item.type}-${item.id}`}
                    onMouseEnter={() => setActiveSearchIndex(index)}
                    onClick={() => openSearchResult(item)}
                  >
                    <span className="topbar-search-result-icon"><ResultIcon size={17} /></span>
                    <span className="topbar-search-result-copy">
                      <strong>{item.title}</strong>
                      <span>{getSearchTypeLabel(item.type)}{item.subtitle ? ` · ${item.subtitle}` : ""}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* RIGHT SIDE */}
      <div className="topbar-right">
        {/* Notifications */}
        <div
          className="notification-wrap"
          ref={notificationRef}
        >
          <button
            type="button"
            className="topbar-icon-btn"
            onClick={() => {
              setShowProfileMenu(false);
              setShowNotifications((previous) => !previous);
            }}
            aria-label="Notifications"
            aria-expanded={showNotifications}
            aria-haspopup="true"
            title="Notifications"
          >
            <Bell
              size={19}
              strokeWidth={1.8}
            />

            {unreadCount > 0 && (
              <span className="notification-badge" aria-label={`${unreadCount} unread notifications`}>
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            )}

          </button>

          {showNotifications && (
            <div className="notification-panel">
              <div className="notification-head">
                <div className="notification-heading-row">
                  <div className="notification-title">Notifications</div>
                </div>
                <div className="notification-tabs" role="tablist" aria-label="Notification read status">
                  {["all", "unread", "read"].map((filter) => (
                    <button
                      type="button"
                      role="tab"
                      aria-selected={notificationReadFilter === filter}
                      className={`notification-tab${notificationReadFilter === filter ? " active" : ""}`}
                      key={filter}
                      onClick={() => setNotificationReadFilter(filter)}
                    >
                      {filter.charAt(0).toUpperCase() + filter.slice(1)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="notification-list">
                {notificationLoading && <LoadingIndicator className="notification-empty" message="Loading notifications..." />}
                {notificationError && <div className="notification-empty" role="alert">{notificationError}</div>}
                {!notificationLoading && !notificationError && notifications.length === 0 && (
                  <div className="notification-empty">
                    {notificationEmptyMessage(notificationReadFilter)}
                  </div>
                )}
                {!notificationLoading && !notificationError && notifications.map((item) => (
                  <button type="button" key={item.id} className={`notification-item notification-${item.type || "info"}${item.isRead ? "" : " unread"}`} onClick={() => void openNotification(item)}>
                    <span className={`notification-dot${item.isRead ? " read" : ""}`} />
                    <span className="notification-item-content">
                      <strong className="notification-message">{item.title}</strong>
                      <span className="notification-message">{item.message}</span>
                      <span className="notification-time">{timestampText(item.createdAt)}</span>
                    </span>
                  </button>
                ))}
                {!notificationLoading && !notificationError && notificationHasMore && (
                  <button
                    type="button"
                    className="notification-load-more"
                    disabled={notificationLoadingMore}
                    onClick={() => void loadNotifications({ cursor: notificationCursor, append: true })}
                  >
                    {notificationLoadingMore ? "Loading..." : "Load more"}
                  </button>
                )}
              </div>

              <div className="notification-footer">
                <button
                  type="button"
                  className="notification-close"
                  onClick={() =>
                    setShowNotifications(false)
                  }
                >
                  Close
                </button>
                <button
                  type="button"
                  className="notification-read-all"
                  onClick={() => void markAllNotificationsRead()}
                  disabled={markingAllRead || unreadCount === 0}
                >
                  {markingAllRead ? "Marking..." : "Mark all as read"}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Current User */}
        <div className="topbar-profile-wrap" ref={profileRef}>
          <button
            type="button"
            className="topbar-user"
            onClick={() => {
              setShowNotifications(false);
              setShowProfileMenu((previous) => !previous);
            }}
            aria-expanded={showProfileMenu}
            aria-haspopup="menu"
          >
            <span className="topbar-user-copy">
              <span className="topbar-user-name">{displayName}</span>
              <span className="topbar-user-role">{roleLabel}</span>
            </span>

            <span className="topbar-avatar" aria-hidden="true">
              {currentUser?.photoURL ? (
                <img src={currentUser.photoURL} alt="" referrerPolicy="no-referrer" />
              ) : initials}
            </span>
            <ChevronDown className="topbar-profile-chevron" size={15} aria-hidden="true" />
          </button>

          {showProfileMenu && (
            <div className="topbar-profile-menu" role="menu">
              <div className="topbar-profile-summary">
                <span className="topbar-profile-avatar" aria-hidden="true">
                  {currentUser?.photoURL ? (
                    <img src={currentUser.photoURL} alt="" referrerPolicy="no-referrer" />
                  ) : initials}
                </span>
                <span className="topbar-profile-details">
                  <strong>{displayName}</strong>
                  <span>{roleLabel}</span>
                  {currentUser?.email && <small>{currentUser.email}</small>}
                </span>
              </div>
              <button
                type="button"
                className="topbar-profile-link"
                role="menuitem"
                onClick={() => {
                  setShowProfileMenu(false);
                  navigate(`/${userRole}/profile`);
                }}
              >
                <UserRound size={17} aria-hidden="true" />
                Profile
              </button>
              <button
                type="button"
                className="topbar-profile-link"
                role="menuitem"
                onClick={() => {
                  setShowProfileMenu(false);
                  setShowSwitchAccount(true);
                }}
              >
                <Users size={17} aria-hidden="true" />
                Switch Account
              </button>
              <button
                type="button"
                className="topbar-profile-link"
                role="menuitem"
                onClick={() => {
                  setShowProfileMenu(false);
                  setShowLogoutConfirm(true);
                }}
              >
                <LogOut size={17} aria-hidden="true" />
                Logout
              </button>
            </div>
          )}
        </div>
      </div>

      {showSwitchAccount && (
        <SwitchAccountDialog onClose={() => setShowSwitchAccount(false)} />
      )}

      {showLogoutConfirm && createPortal(
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 99999,
            background: "rgba(20, 30, 24, 0.32)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
          }}
          onMouseDown={(event) => {
            if (
              event.target === event.currentTarget &&
              !loggingOut
            ) {
              setShowLogoutConfirm(false);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="logout-title"
            aria-describedby="logout-description"
            style={{
              width: "360px",
              maxWidth: "calc(100vw - 32px)",
              background: "#ffffff",
              borderRadius: "10px",
              padding: "22px",
              boxShadow: "0 12px 32px rgba(0, 0, 0, 0.16)",
            }}
          >
            <h3
              id="logout-title"
              style={{
                margin: "0 0 6px",
                fontSize: "19px",
                lineHeight: "1.3",
                fontWeight: 700,
                color: "#1f2d25",
              }}
            >
              Log out
            </h3>

            <p
              id="logout-description"
              style={{
                margin: 0,
                fontSize: "14px",
                lineHeight: "1.45",
                color: "#66736b",
              }}
            >
              Are you sure you want to log out?
            </p>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "flex-end",
                gap: "10px",
                flexWrap: "wrap",
                marginTop: "16px",
              }}
            >
              <button
                type="button"
                disabled={loggingOut}
                onClick={() => setShowLogoutConfirm(false)}
                style={{
                  minWidth: "90px",
                  minHeight: "40px",
                  padding: "0 14px",
                  margin: 0,
                  border: "1px solid #d7dfda",
                  borderRadius: "7px",
                  background: "#ffffff",
                  color: "#445149",
                  fontSize: "14px",
                  lineHeight: 1,
                  fontWeight: 600,
                  cursor: loggingOut ? "not-allowed" : "pointer",
                  opacity: loggingOut ? 0.6 : 1,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flex: "0 0 auto",
                }}
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                style={{
                  minWidth: "90px",
                  minHeight: "40px",
                  padding: "0 14px",
                  margin: 0,
                  border: "none",
                  borderRadius: "7px",
                  background: "#087443",
                  color: "#ffffff",
                  fontSize: "14px",
                  lineHeight: 1,
                  fontWeight: 600,
                  cursor: loggingOut ? "not-allowed" : "pointer",
                  opacity: loggingOut ? 0.75 : 1,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flex: "0 0 auto",
                  whiteSpace: "nowrap",
                }}
              >
                {loggingOut ? "Logging out..." : "Log out"}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {selectedNotification && (
        <div className="notification-detail-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setSelectedNotification(null);
        }}>
          <section className={`notification-detail-drawer notification-detail-${selectedNotification.type || "info"}`} role="dialog" aria-modal="true" aria-labelledby="notification-detail-title">
            <div className="notification-detail-head">
              <h2 id="notification-detail-title">Notification Details</h2>
              <button ref={notificationCloseRef} type="button" onClick={() => setSelectedNotification(null)} aria-label="Close notification details"><X size={20} /></button>
            </div>
            <div className="notification-detail-body">
              <div className="notification-detail-summary">
                <span className="notification-detail-icon"><Bell size={20} /></span>
                <div>
                  <h3>{selectedNotification.title}</h3>
                  <span>{timestampText(selectedNotification.createdAt)}</span>
                </div>
              </div>

              <div className="notification-detail-message">{selectedNotification.message}</div>

              {(selectedNotification.requestNumber || selectedNotification.reportNumber || selectedNotification.relatedRecordId) && (
                <section className="notification-detail-section">
                  <h4>Related Record</h4>
                  <div className="notification-record-field">
                    <FileText size={16} />
                    <strong>{selectedNotification.requestNumber || selectedNotification.reportNumber || selectedNotification.relatedRecordId}</strong>
                  </div>
                </section>
              )}

              {(selectedNotification.reason || selectedNotification.returnedAt || selectedNotification.details || selectedNotification.event) && (
                <section className="notification-detail-section">
                  <h4>Details</h4>
                  <dl>
                    {selectedNotification.reason && <div><dt>Reason</dt><dd>{selectedNotification.reason}</dd></div>}
                    {selectedNotification.returnedAt && <div><dt>Returned</dt><dd>{timestampText(selectedNotification.returnedAt)}</dd></div>}
                    {selectedNotification.details?.reviewedByName && <div><dt>Reviewed By</dt><dd>{selectedNotification.details.reviewedByName}</dd></div>}
                    {selectedNotification.details?.requesterName && <div><dt>Requester</dt><dd>{selectedNotification.details.requesterName}</dd></div>}
                    {selectedNotification.details?.approvedAt && <div><dt>Approved</dt><dd>{timestampText(selectedNotification.details.approvedAt)}</dd></div>}
                    {selectedNotification.details?.rejectedAt && <div><dt>Decision Date</dt><dd>{timestampText(selectedNotification.details.rejectedAt)}</dd></div>}
                    {selectedNotification.details?.releasedAt && <div><dt>Released</dt><dd>{timestampText(selectedNotification.details.releasedAt)}</dd></div>}
                    {selectedNotification.details?.availableQuantity !== undefined && <div><dt>Available Stock</dt><dd>{selectedNotification.details.availableQuantity} seedlings</dd></div>}
                    {selectedNotification.details?.lowStockThreshold !== undefined && <div><dt>Low-stock Threshold</dt><dd>{selectedNotification.details.lowStockThreshold} seedlings</dd></div>}
                    {selectedNotification.event && <div><dt>Event</dt><dd>{selectedNotification.event.name || selectedNotification.event.id}<br />{selectedNotification.event.date || ""}{selectedNotification.event.location ? ` · ${selectedNotification.event.location}` : ""}</dd></div>}
                  </dl>
                  {selectedNotification.details?.releasedItems?.length > 0 && (
                    <div className="notification-released-items">
                      <strong>Seedlings Released</strong>
                      {selectedNotification.details.releasedItems.map((item) => (
                        <div key={item.inventoryId || item.species}>
                          <span>{item.species || "Seedling"}</span>
                          <strong>{item.releasedQuantity} seedlings</strong>
                          {item.shortReleaseReason && <small>{item.shortReleaseReason}</small>}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {guestLink && <div className="notification-guest-link"><label htmlFor="notification-guest-url">Guest Invitation Link</label><input id="notification-guest-url" readOnly value={guestLink} /><button type="button" onClick={copyGuestLink}><Copy size={15} /> Copy</button></div>}
              {copyMessage && <p className="notification-copy-message" role="status">{copyMessage}</p>}
            </div>
            <div className="notification-detail-actions">
              {getNotificationPath(selectedNotification, userRole) && <button type="button" onClick={() => {
                const path = getNotificationPath(selectedNotification, userRole);
                setSelectedNotification(null);
                navigate(path);
              }}>{selectedNotification?.relatedRecordType === "sampleMonitoringInformation" && userRole === "participant" ? "Answer This" : "Open Related Record"}</button>}
              <button type="button" onClick={() => setSelectedNotification(null)}>Close</button>
            </div>
          </section>
        </div>
      )}
    </header>
  );
}
