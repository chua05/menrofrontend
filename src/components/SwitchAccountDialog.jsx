import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { Check, EllipsisVertical, LoaderCircle, Trash2, UserPlus, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import {
  addAnotherAccount,
  removeAccountFromDevice,
  switchToAccount,
} from "../services/accountSwitch";
import {
  forgetRememberedAccount,
  loadRememberedAccounts,
  subscribeRememberedAccounts,
} from "../services/rememberedAccountsStore";
import { orderAccountsForDisplay } from "../utils/rememberedAccounts";
import "../styles/switch-account.css";

function initialsFor(account) {
  const source = account.displayName?.trim() || account.email || "";
  const words = source.split(/[\s@._-]+/).filter(Boolean);
  return (words.slice(0, 2).map((word) => word.charAt(0)).join("") || "?").toUpperCase();
}

function AccountAvatar({ account }) {
  const [failedSource, setFailedSource] = useState("");
  const showPhoto = account.photoURL && failedSource !== account.photoURL;
  return (
    <span className="switch-account-avatar" aria-hidden="true">
      {showPhoto ? (
        <img
          src={account.photoURL}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setFailedSource(account.photoURL)}
        />
      ) : initialsFor(account)}
    </span>
  );
}

const BUSY_LABELS = {
  switch: "Signing out of the current account...",
  add: "Signing out of the current account...",
  remove: "Removing account...",
};

export default function SwitchAccountDialog({ onClose }) {
  const { currentUser, logout } = useAuth();
  const navigate = useNavigate();
  const [storedAccounts, setStoredAccounts] = useState(loadRememberedAccounts);
  const [openMenuUid, setOpenMenuUid] = useState(null);
  const [pendingRemoval, setPendingRemoval] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const dialogRef = useRef(null);
  const busyRef = useRef(false);

  useEffect(() => subscribeRememberedAccounts(() => setStoredAccounts(loadRememberedAccounts())), []);

  useEffect(() => {
    dialogRef.current?.focus();
  }, []);

  const handleKeyDown = (event) => {
    if (event.key !== "Escape" || busyRef.current) return;
    event.stopPropagation();
    if (openMenuUid) setOpenMenuUid(null);
    else if (pendingRemoval) setPendingRemoval(null);
    else onClose();
  };

  const accounts = useMemo(() => {
    const list = [...storedAccounts];
    // Storage may be unavailable; the active account is still shown.
    if (currentUser?.uid && currentUser.email && !list.some((account) => account.uid === currentUser.uid)) {
      list.push({
        uid: currentUser.uid,
        displayName: currentUser.fullName || "",
        email: currentUser.email,
        photoURL: currentUser.photoURL || "",
        lastUsedAt: 0,
      });
    }
    return orderAccountsForDisplay(list, currentUser?.uid);
  }, [storedAccounts, currentUser]);

  const run = async (kind, action, failureMessage) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(kind);
    setError("");
    setOpenMenuUid(null);
    try {
      const result = await action();
      busyRef.current = false;
      setBusy("");
      return result;
    } catch {
      busyRef.current = false;
      setBusy("");
      setError(failureMessage);
      return null;
    }
  };

  const handleSwitch = (account) => {
    if (account.isCurrent) return;
    void run(
      "switch",
      () => switchToAccount({ account, logout, navigate }),
      "Unable to sign out of the current account. Check your connection and try again.",
    );
  };

  const handleAddAccount = () => {
    void run(
      "add",
      () => addAnotherAccount({ logout, navigate }),
      "Unable to sign out of the current account. Check your connection and try again.",
    );
  };

  const confirmRemoval = async () => {
    const account = pendingRemoval;
    if (!account) return;
    const result = await run(
      "remove",
      () => removeAccountFromDevice({
        account,
        currentUid: currentUser?.uid,
        logout,
        forget: forgetRememberedAccount,
        navigate,
      }),
      "Unable to remove this account right now. Please try again.",
    );
    if (result && !result.signedOut) setPendingRemoval(null);
  };

  const dialog = (
    <div
      className="switch-account-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busyRef.current) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="switch-account-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="switch-account-title"
        aria-describedby="switch-account-description"
        aria-busy={Boolean(busy)}
        tabIndex={-1}
        onKeyDown={handleKeyDown}
        onMouseDown={(event) => {
          if (!event.target.closest?.(".switch-account-menu-wrap")) setOpenMenuUid(null);
        }}
      >
        <header className="switch-account-head">
          <div>
            <h2 id="switch-account-title">Switch Account</h2>
            <p id="switch-account-description">
              Accounts used on this device. You will sign in again to switch.
            </p>
          </div>
          <button
            type="button"
            className="switch-account-close"
            onClick={onClose}
            disabled={Boolean(busy)}
            aria-label="Close switch account"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        {error && (
          <div className="switch-account-error" role="alert">{error}</div>
        )}

        {busy ? (
          <div className="switch-account-loading" role="status">
            <LoaderCircle className="switch-account-spinner" size={26} aria-hidden="true" />
            <span>{BUSY_LABELS[busy]}</span>
          </div>
        ) : pendingRemoval ? (
          <div className="switch-account-confirm" role="alertdialog" aria-labelledby="remove-account-title" aria-describedby="remove-account-description">
            <h3 id="remove-account-title">Remove Account?</h3>
            <p id="remove-account-description">
              Remove <strong>{pendingRemoval.email}</strong> from this device&apos;s account list?
              The MENRO account itself is not deleted.
              {pendingRemoval.isCurrent && " You are signed in to this account, so you will be signed out."}
            </p>
            <div className="switch-account-confirm-actions">
              <button type="button" className="switch-account-secondary" onClick={() => setPendingRemoval(null)}>
                Cancel
              </button>
              <button type="button" className="switch-account-danger" onClick={() => void confirmRemoval()}>
                {pendingRemoval.isCurrent ? "Sign Out and Remove" : "Remove Account"}
              </button>
            </div>
          </div>
        ) : (
          <>
            {accounts.length === 0 ? (
              <p className="switch-account-empty">No accounts have been used on this device yet.</p>
            ) : (
              <ul className="switch-account-list" aria-label="Accounts on this device">
                {accounts.map((account) => {
                  const name = account.displayName || account.email;
                  return (
                    <li key={account.uid} className={`switch-account-item${account.isCurrent ? " is-current" : ""}`}>
                      <button
                        type="button"
                        className="switch-account-select"
                        onClick={() => handleSwitch(account)}
                        aria-current={account.isCurrent ? "true" : undefined}
                        aria-label={account.isCurrent ? `${name} (current account)` : `Switch to ${name}`}
                      >
                        <AccountAvatar account={account} />
                        <span className="switch-account-identity">
                          <strong>{name}</strong>
                          <small>{account.email}</small>
                        </span>
                        {account.isCurrent && (
                          <span className="switch-account-current">
                            <Check size={13} aria-hidden="true" />
                            Current
                          </span>
                        )}
                      </button>
                      <div className="switch-account-menu-wrap">
                        <button
                          type="button"
                          className="switch-account-more"
                          aria-label={`Account options for ${name}`}
                          aria-haspopup="menu"
                          aria-expanded={openMenuUid === account.uid}
                          onClick={() => setOpenMenuUid((uid) => (uid === account.uid ? null : account.uid))}
                        >
                          <EllipsisVertical size={17} aria-hidden="true" />
                        </button>
                        {openMenuUid === account.uid && (
                          <div className="switch-account-menu" role="menu">
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenMenuUid(null);
                                setPendingRemoval(account);
                              }}
                            >
                              <Trash2 size={15} aria-hidden="true" />
                              Remove Account
                            </button>
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            <button type="button" className="switch-account-add" onClick={handleAddAccount}>
              <UserPlus size={17} aria-hidden="true" />
              Add Account
            </button>
          </>
        )}
      </div>
    </div>
  );

  return createPortal(dialog, document.body);
}
