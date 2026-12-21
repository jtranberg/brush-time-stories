import { useEffect, useState } from "react";
import Accounts from "./Accounts";
import { api, authorization, accountRequest } from "./utils/storyAccess";
import "./PublisherPanel.css";

const controls = {
  Pending: ["resend", "cancel"], Expired: ["resend", "cancel"],
  Active: ["suspend", "revoke"], Suspended: ["reinstate", "revoke"],
  Cancelled: ["reinvite"], Revoked: [],
};
const labels = {
  resend: "Resend invitation", cancel: "Cancel invitation", reinvite: "Invite again",
  suspend: "Suspend", reinstate: "Reinstate", revoke: "Revoke",
};

export default function PublisherPanel({ stories, onOwnershipChange }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const refresh = () => setVersion(n => n + 1);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      if (document.hidden) return;
      try {
        const response = await fetch(api + "/api/accounts/publishers", {
          headers: authorization(true), signal: controller.signal, cache: "no-store",
        });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!controller.signal.aborted) {
          setRows(data.publishers);
          setError("");
        }
      } catch {
        if (!controller.signal.aborted) {
          setRows(null);
          setError("Unable to load publishers. Refresh or sign in again.");
        }
      }
    }
    load();
    const interval = setInterval(load, 60000);
    document.addEventListener("visibilitychange", load);
    return () => {
      controller.abort();
      clearInterval(interval);
      document.removeEventListener("visibilitychange", load);
    };
  }, [stories, version]);

  async function manage(row, action) {
    const { email, version } = row;
    const messages = {
      suspend: "Block access immediately? Books stay assigned and publication is unchanged.",
      reinstate: "Restore access to assigned books? A new sign-in will be required.",
      cancel: "Cancel the invitation and invalidate its link?",
      resend: "Send a replacement invitation? The previous link will stop working.",
      reinvite: "Create a new invitation for this cancelled account?",
    };
    if (action === "revoke") {
      const prompt = "Permanently revoke access for " + email + "? All " + row.books.length +
        " books will return to administrator control. Published books stay published. " +
        "This cannot be undone. Type the publisher email to confirm.";
      if (window.prompt(prompt)?.trim() !== email) return;
    } else if (!window.confirm(email + "\n\n" + messages[action])) return;
    setBusy(true);
    setNotice("");
    try {
      const message = ["resend", "reinvite"].includes(action)
        ? await accountRequest("invite", { email, reinvite: action === "reinvite" })
        : await accountRequest("publisher-access", {
          action, email, version, confirm: action === "revoke" ? email : undefined,
        });
      setNotice(message);
      if (action === "revoke") await onOwnershipChange(false);
    } catch (err) {
      setNotice(err.message || "Unable to complete the request.");
    } finally {
      setBusy(false);
      refresh();
    }
  }

  return <section className="pub-panel" aria-label="Publisher management">
    <div className="pub-head">
      <h2>Publishers</h2>
      <button type="button" onClick={refresh}>Refresh</button>
    </div>
    <Accounts invite onInvite={refresh} />
    <p role="status">{error || notice || (!rows ? "Loading publishers…" : !rows.length ? "No publishers yet." : "")}</p>
    {rows?.map(row => <div className="pub-row" key={row.email}>
      <div className="pub-line">
        <strong>{row.email}</strong>
        <span className={"pub-state " + row.status}>{row.status}</span>
        <span>{row.books.length} {row.books.length === 1 ? "book" : "books"} owned</span>
        <div className="pub-controls">
          {(controls[row.status] || []).map(action =>
            <button key={action} type="button" disabled={busy} data-action={action}
              onClick={() => manage(row, action)}>{labels[action]}</button>)}
        </div>
      </div>
      <details>
        <summary>Books and recent activity</summary>
        {row.books.map((book, i) => <p key={i}>{book.title} · {book.status}</p>)}
        {!row.activity.length && <p>No activity recorded yet.</p>}
        {row.activity.map((event, i) => <p key={i}>
          <time dateTime={event.at}>{new Date(event.at).toLocaleString()}</time>
          {" · "}{event.actor} · {event.action}{event.title && " — " + event.title}
        </p>)}
      </details>
    </div>)}
  </section>;
}
