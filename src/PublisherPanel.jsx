import { useEffect, useState } from "react";
import Accounts from "./Accounts";
import { api, authorization, accountRequest } from "./utils/storyAccess";
import "./PublisherPanel.css";

export default function PublisherPanel({ stories }) {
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

  async function resend(email) {
    if (!window.confirm("Send a new invitation to " + email + "? The previous link will stop working.")) return;
    setBusy(true);
    setNotice("");
    try {
      setNotice(await accountRequest("invite", { email }));
    } catch (err) {
      setNotice(err.message || "Invitation could not be sent.");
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
        {row.status !== "Active" && <button type="button" disabled={busy}
          onClick={() => resend(row.email)}>Resend invitation</button>}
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
