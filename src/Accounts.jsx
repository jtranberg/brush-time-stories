import { useEffect, useState } from "react";
import { accountRequest } from "./utils/storyAccess";
import "./pages/UserAuth.css";

export default function Accounts({ invite = false, onInvite }) {
  const reset = !invite && location.pathname === "/reset-password";
  const [params] = useState(() => new URLSearchParams(reset ? location.hash.slice(1) : location.search));
  const staff = params.get("kind") === "staff";
  const setup = params.get("mode") === "invite";
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (reset) history.replaceState(null, "", location.pathname);
  }, [reset]);
  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const kind = staff ? "staff" : "reader";
    if (reset && fields.get("password") !== fields.get("confirm")) return setMessage("Passwords must match.");
    setBusy(true);
    try {
      const result = reset
        ? await accountRequest("reset-password", { kind, token: params.get("token"), mode: setup ? "invite" : "reset", password: fields.get("password") })
        : await accountRequest(invite ? "invite" : "forgot-password", { email: fields.get("email"), kind });
      setMessage(result);
      setDone(reset);
      form.reset();
      if (invite) onInvite?.();
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }
  const title = invite ? "Invite a publisher" : reset ? (setup ? "Set your publisher password" : "Choose a new password") :
    (staff ? "Publisher or admin recovery" : "Reader password recovery");
  const card = <section className="user-auth-card">
    <h2>{title}</h2>
    {!done && <form onSubmit={submit} className="user-auth-form">
      {reset ? <>
        <label>New password (12 characters minimum)<input required type="password" name="password" minLength={12} autoComplete="new-password" /></label>
        <label>Repeat password<input required type="password" name="confirm" autoComplete="new-password" /></label>
        {setup && <label><input required type="checkbox" /> I accept the <a href="/terms" target="_blank" rel="noreferrer">publisher terms</a> and have read the privacy notice.</label>}
      </> : <label>Email<input required type="email" name="email" autoComplete={invite ? "off" : "email"} /></label>}
      <button type="submit" disabled={busy}>{reset ? "Save password" : invite ? "Send invitation" : "Email a reset link"}</button>
    </form>}
    <p role="status">{message}</p>
    {!invite && <a href={staff ? "/publisher" : "/login"}>Return to sign in</a>}
  </section>;
  return invite ? <details><summary>Publisher invitations</summary>{card}</details> : <main className="user-auth-page">{card}</main>;
}
