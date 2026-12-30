import { useEffect, useState } from "react";
import { api, authorization } from "./utils/storyAccess";
import "./Network.css";

async function request(path, method = "GET", data, signal) {
  const response = await fetch(api + "/api/network/admin/" + path, {
    method, headers: { ...authorization(true), "Content-Type": "application/json" },
    body: data === undefined ? undefined : JSON.stringify(data), signal,
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message || "Unable to complete author request.");
  return result;
}

export default function AuthorAdmin({ stories, onChange }) {
  const [authors, setAuthors] = useState(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    request("authors", "GET", undefined, controller.signal)
      .then(data => setAuthors(data.authors))
      .catch(error => { if (!controller.signal.aborted) setNotice(error.message); });
    return () => controller.abort();
  }, []);

  async function create(event) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    try {
      const { author } = await request("authors", "POST", { name });
      setAuthors(rows => [...rows, author].sort((a, b) => a.name.localeCompare(b.name)));
      setName("");
      setNotice("Author added. Assign their books below.");
    } catch (error) { setNotice(error.message); }
    finally { setBusy(false); }
  }

  async function assign(story, authorId) {
    setBusy(true);
    setNotice("");
    try {
      await request("stories/" + encodeURIComponent(story.id) + "/author", "PUT", { authorId: authorId || null });
      await onChange(false);
      setNotice("Author attribution updated.");
    } catch (error) { setNotice(error.message); }
    finally { setBusy(false); }
  }

  return <section className="network-admin" aria-label="Author network management">
    <h2>Author network</h2>
    <p>Create authors and connect their books. Publisher access and publication stay unchanged.</p>
    <form className="network-form" onSubmit={create}>
      <label>Author name <input value={name} onChange={event => setName(event.target.value)} required maxLength={120} placeholder="e.g. Robert Haugen" /></label>
      <button type="submit" className="primary-button" disabled={busy || !authors || !name.trim()}>Add author</button>
    </form>
    <p role="status">{notice || (!authors ? "Loading authors…" : "")}</p>
    {authors && stories.map(story => <label className="network-assignment" key={story.id}>
      <span>{story.title}</span>
      <select aria-label={"Author of " + story.title} value={story.authorId || ""} disabled={busy}
        onChange={event => assign(story, event.target.value)}>
        <option value="">Not attributed</option>
        {authors.map(author => <option key={author.id} value={author.id}>{author.name}</option>)}
      </select>
    </label>)}
  </section>;
}
