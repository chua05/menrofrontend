import {
  Activity, Bell, CalendarDays, CheckCircle2, ClipboardList, Copy, FileText,
  Package, Sprout, Truck, X,
} from "lucide-react";
import ModalDialog from "./ModalDialog";
import LoadingIndicator from "./LoadingIndicator";
import {
  NOTIFICATION_TYPE_LABELS,
  formatNotificationDate,
  getNotificationAction,
  getNotificationDetailRows,
  getNotificationRelated,
  getNotificationVisual,
} from "../utils/notificationView";

const ICONS = {
  activity: Activity, bell: Bell, clipboard: ClipboardList, file: FileText,
  package: Package, sprout: Sprout, truck: Truck,
};

// The individual notification view. Read/unread handling, guest-link loading and navigation stay with the caller (Topbar).
export default function NotificationDetailDialog({
  notification, role, guestLink = "", guestLinkLoading = false, copyMessage = "",
  onCopyGuestLink, onOpenRecord, onClose,
}) {
  const visual = getNotificationVisual(notification.type);
  const Icon = ICONS[visual.icon] || Bell;
  const typeLabel = NOTIFICATION_TYPE_LABELS[notification.type];
  const related = getNotificationRelated(notification);
  const rows = getNotificationDetailRows(notification);
  const released = notification.details?.releasedItems || [];
  const action = getNotificationAction(notification, role);
  const message = typeof notification.message === "string" ? notification.message.trim() : "";

  return (
    <ModalDialog className="notification-detail-backdrop" label="Notification details" onClose={onClose}>
      <section className={`notification-detail-drawer notification-detail-${notification.type || "info"} notification-tone-${visual.tone}`} aria-labelledby="notification-detail-title">
        <div className="notification-detail-head">
          <h2 id="notification-detail-title">Notification Details</h2>
          <button type="button" data-modal-close aria-label="Close notification details"><X size={20} /></button>
        </div>
        <div className="notification-detail-body">
          <div className="notification-detail-summary">
            <span className="notification-detail-icon"><Icon size={20} aria-hidden="true" /></span>
            <div>
              <h3>{notification.title || "Notification"}</h3>
              <time>{formatNotificationDate(notification.createdAt)}</time>
            </div>
          </div>

          <div className="notification-detail-chips">
            <span className={`notification-chip ${notification.isRead === false ? "unread" : "read"}`}>
              {notification.isRead === false ? "Unread" : <><CheckCircle2 size={12} aria-hidden="true" /> Read</>}
            </span>
            {typeLabel && <span className={`notification-chip tone-${visual.tone}`}>{typeLabel}</span>}
            {notification.event && <span className="notification-chip"><CalendarDays size={12} aria-hidden="true" /> Event</span>}
          </div>

          <div className="notification-detail-message">
            {message || <span className="notification-detail-empty">No message was provided.</span>}
          </div>

          {related.length > 0 && (
            <section className="notification-detail-section">
              <h4>Related Information</h4>
              <div className="notification-related-list">
                {related.map((item) => (
                  <div className="notification-record-field" key={item.key}>
                    {item.key === "event" ? <CalendarDays size={16} aria-hidden="true" /> : <FileText size={16} aria-hidden="true" />}
                    <span><small>{item.label}</small><strong>{item.value}</strong></span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {(rows.length > 0 || released.length > 0) && (
            <section className="notification-detail-section">
              <h4>Details</h4>
              {rows.length > 0 && (
                <dl>
                  {rows.map((row) => <div key={row.label}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}
                </dl>
              )}
              {released.length > 0 && (
                <div className="notification-released-items">
                  <strong>Seedlings Released</strong>
                  {released.map((item) => (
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

          {guestLinkLoading && <LoadingIndicator className="notification-detail-loading" message="Loading guest invitation..." />}
          {guestLink && (
            <div className="notification-guest-link">
              <label htmlFor="notification-guest-url">Guest Invitation Link</label>
              <input id="notification-guest-url" readOnly value={guestLink} />
              <button type="button" onClick={onCopyGuestLink}><Copy size={15} /> Copy</button>
            </div>
          )}
          {copyMessage && <p className="notification-copy-message" role="status">{copyMessage}</p>}
        </div>
        <div className="notification-detail-actions">
          {action && <button type="button" className="primary" onClick={() => onOpenRecord(action.path)}>{action.label}</button>}
          <button type="button" data-modal-close>Close</button>
        </div>
      </section>
    </ModalDialog>
  );
}
