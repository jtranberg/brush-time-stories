import StoryImage from "./StoryImage";
import { authorization } from "./utils/storyAccess";
import { useEffect, useState } from "react";
import { getCurrentUser, userLogout } from "./utils/userAuth";
import "./Home.css";
import "./Network.css";

const API_URL =
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:5050";

function getAssetUrl(assetPath) {
  if (!assetPath) {
    return "";
  }

  if (assetPath.startsWith("http://") || assetPath.startsWith("https://")) {
    return assetPath;
  }

  return `${API_URL}${assetPath}`;
}

function Home() {
  const [stories, setStories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [authors, setAuthors] = useState([]);
  const [authorFilter, setAuthorFilter] = useState("all");
  const [networkError, setNetworkError] = useState("");
  const [networkLoading, setNetworkLoading] = useState(true);
  const [busyAuthor, setBusyAuthor] = useState(null);
  const authorById = new Map(authors.map(author => [author.id, author]));
  const visibleStories = stories.filter(story =>
    authorFilter === "all" ||
    (authorFilter === "liked" ? authorById.get(story.authorId)?.liked : story.authorId === authorFilter));

  useEffect(() => {
    const controller = new AbortController();
    fetch(API_URL + "/api/network/authors", { headers: authorization(), signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error("Unable to load the author network. Please refresh.");
        return response.json();
      })
      .then(data => { if (!controller.signal.aborted) setAuthors(data.authors || []); })
      .catch(error => { if (!controller.signal.aborted) setNetworkError(error.message); })
      .finally(() => { if (!controller.signal.aborted) setNetworkLoading(false); });
    return () => controller.abort();
  }, []);

  async function toggleAuthor(author) {
    if (busyAuthor) return;
    setBusyAuthor(author.id);
    setNetworkError("");
    try {
      const response = await fetch(API_URL + "/api/network/authors/" + encodeURIComponent(author.id) + "/like", {
        method: "PUT", headers: { ...authorization(), "Content-Type": "application/json" },
        body: JSON.stringify({ liked: !author.liked }),
      });
      if (!response.ok) throw new Error("Unable to update favourite. Please try again.");
      const { liked } = await response.json();
      setAuthors(rows => rows.map(row => row.id === author.id ? { ...row, liked } : row));
    } catch (error) { setNetworkError(error.message); }
    finally { setBusyAuthor(null); }
  }

  const [user, setUser] = useState(null);
  const [checkingUser, setCheckingUser] = useState(true);

  /* =========================================================
     LOAD USER SESSION
     ========================================================= */

  useEffect(() => {
    let cancelled = false;

    async function loadUser() {
      try {
        const currentUser = await getCurrentUser();

        if (!cancelled) {
          setUser(currentUser);
        }
      } catch (error) {
        if (!cancelled) {
          console.error("Unable to load user session:", error);
        }
      } finally {
        if (!cancelled) {
          setCheckingUser(false);
        }
      }
    }

    loadUser();

    return () => {
      cancelled = true;
    };
  }, []);

  /* =========================================================
     LOAD STORY LIBRARY
     ========================================================= */

  useEffect(() => {
    let cancelled = false;

    fetch(`${API_URL}/api/stories`, { headers: authorization() })
      .then((response) => {
        if (!response.ok) {
          throw new Error("Unable to load stories.");
        }

        return response.json();
      })
      .then((data) => {
        if (!cancelled) {
          setStories(data.stories || []);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          console.error("Unable to load BrushTime stories:", error);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  /* =========================================================
     USER CONTROLS
     ========================================================= */

  function handleLogout() {
    userLogout();
    window.location.replace("/login");
  }

  function openStory(story) {
    window.location.assign(`/story/${encodeURIComponent(story.id)}`);
  }

  /* =========================================================
     HOME
     ========================================================= */

  return (
    <main className="home-shell">
      {/* =====================================================
          NAVIGATION
          ===================================================== */}

      <header className="home-nav">
        <a className="home-brand" href="/">
          <span className="home-brand-icon">BT</span>

          <span>
            BrushTime
            <strong> Stories</strong>
          </span>
        </a>

        <div className="home-nav-actions">
          <a href="#stories">Story Library</a>

          {!checkingUser && !user && (
            <>
              <a href="/login">Login</a>

              <a className="home-nav-button" href="/register">
                Create Account
              </a>
            </>
          )}

          {!checkingUser && user && (
            <>
              <span className="home-user-email">{user.email}</span>

              {/* <a href="/account">Account</a> */}

              <button
                className="home-logout-button"
                type="button"
                onClick={handleLogout}
              >
                Logout
              </button>
            </>
          )}

          <a href="/publisher">Publisher login</a>
        </div>
      </header>

      {/* =====================================================
          HERO INTRODUCTION
          ===================================================== */}

      <section className="home-hero">
        <div className="home-hero-copy">
          <p className="home-eyebrow">Three-minute stories for brushing time</p>

          <h1>
            Make brushing teeth
            <span> story time.</span>
          </h1>

          <p className="home-hero-description">
            Short, narrated adventures that keep little imaginations busy while
            healthy smiles get brighter.
          </p>

          <div className="home-hero-actions">
            <span className="home-time-note">About 3 minutes per story</span>
          </div>
        </div>

        <div className="home-hero-art">
          <div className="hero-glow hero-glow-one" />
          <div className="hero-glow hero-glow-two" />

          <div className="hero-book">
            <div className="hero-book-page hero-book-left">&#10024;</div>

            <div className="hero-book-page hero-book-right">&#127769;</div>
          </div>

          <div className="hero-toothbrush">&#129701;</div>

          <div className="hero-bubble bubble-one">&#10022;</div>

          <div className="hero-bubble bubble-two">&#10023;</div>

          <div className="hero-bubble bubble-three">&#10022;</div>
        </div>
      </section>

      {/* =====================================================
          BRUSHTIME INSTRUCTIONS
          Explain the routine before presenting the stories.
          ===================================================== */}

      <section className="home-routine">
        <p className="home-eyebrow">One little routine</p>

        <h2>Three minutes. One healthy habit.</h2>

        <div className="home-routine-grid">
          <div>
            <span>&#129701;</span>

            <strong>Brush</strong>

            <p>Grab the toothbrush and get ready.</p>
          </div>

          <div>
            <span>&#128214;</span>

            <strong>Listen</strong>

            <p>Follow a short story from start to finish.</p>
          </div>

          <div>
            <span>&#10024;</span>

            <strong>Smile</strong>

            <p>Finish with a sparkling little victory.</p>
          </div>
        </div>
      </section>

      {/* =====================================================
          STORY LIBRARY
          Keep stories as the final main action on the page.
          ===================================================== */}

      <section className="home-stories" id="stories">
        <div className="home-section-heading">
          <div>
            <p className="home-eyebrow">Tonight&apos;s Stories</p>

            <h2>Pick an adventure.</h2>
          </div>

          <p>Choose a story, grab the toothbrush, and press play.</p>
        </div>

        <div className="author-network">
          <div className="author-network-heading">
            <h3>Find your favourite storytellers</h3>
            <p>Save the authors you love and explore their stories.</p>
          </div>
          <div className="author-filters" role="group" aria-label="Filter stories">
            <button type="button" aria-pressed={authorFilter === "all"} onClick={() => setAuthorFilter("all")}>All stories</button>
            <button type="button" aria-pressed={authorFilter === "liked"} onClick={() => setAuthorFilter("liked")} disabled={networkLoading}>♥ Favourite authors</button>
          </div>
          {authors.length > 0 && <div className="author-directory">
            {authors.map(author => <div className="author-chip" key={author.id}>
              <button type="button" className="author-name" aria-pressed={authorFilter === author.id} onClick={() => setAuthorFilter(authorFilter === author.id ? "all" : author.id)}>{author.name}</button>
              <button type="button" className="author-heart" aria-label={(author.liked ? "Unlike " : "Like ") + author.name} aria-pressed={author.liked} disabled={!!busyAuthor} onClick={() => toggleAuthor(author)}>{author.liked ? "♥" : "♡"}</button>
            </div>)}
          </div>}
          {networkLoading && <p role="status">Loading authors…</p>}
          {networkError && <p role="alert">{networkError}</p>}
        </div>
        {loading && (
          <div className="home-empty-state">Loading story time...</div>
        )}

        {!loading && stories.length === 0 && (
          <div className="home-empty-state">
            <span>BrushTime Stories</span>

            <h3>New stories are coming.</h3>

            <p>
              The BrushTime library is being prepared for tonight&apos;s
              adventure.
            </p>
          </div>
        )}

        {!loading && stories.length > 0 && visibleStories.length === 0 && (
          <div className="home-empty-state"><h3>No stories in this collection yet.</h3><p>Like a storyteller or return to all stories.</p></div>
        )}
        {!loading && visibleStories.length > 0 && (
          <div className="home-story-grid">
            {visibleStories.map((story) => {
              const coverImage = story.pages?.[0]?.image;

              return (
                <article className="home-story-card" key={story.id}>
                  <div className="home-story-cover">
                    {coverImage && (
                      <StoryImage src={getAssetUrl(coverImage)} alt={story.title} />
                    )}

                    <span className="home-story-time">3 min</span>
                  </div>

                  <div className="home-story-content">
                    <div>
                      <p className="home-story-meta">
                        {story.pageCount}{" "}
                        {story.pageCount === 1 ? "page" : "pages"}
                      </p>

                      <h3>{story.title}</h3>
                      {authorById.has(story.authorId) && <div className="story-author">
                        <button type="button" className="author-name" onClick={() => setAuthorFilter(story.authorId)}>By {authorById.get(story.authorId).name}</button>
                        <button type="button" className="author-heart" aria-label={(authorById.get(story.authorId).liked ? "Unlike " : "Like ") + authorById.get(story.authorId).name} aria-pressed={authorById.get(story.authorId).liked} disabled={!!busyAuthor} onClick={() => toggleAuthor(authorById.get(story.authorId))}>{authorById.get(story.authorId).liked ? "♥" : "♡"}</button>
                      </div>}

                      <p>A little adventure for a brighter smile.</p>
                    </div>

                    <button
                      className="home-story-play"
                      type="button"
                      onClick={() => openStory(story)}
                    >
                      &#9654; Play Story
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* =====================================================
          FOOTER
          ===================================================== */}

      {/* =====================================================
    FOOTER
    ===================================================== */}

      {/* =====================================================
    FOOTER
    ===================================================== */}

<footer className="home-footer">
  <div className="home-footer-brand">
    <strong>BrushTime Stories</strong>

    <span>Brush. Listen. Smile.</span>
  </div>

  <div className="home-footer-message">
    <p>
      Three-minute stories designed around one healthy little habit.
    </p>

    <span>
      &copy; {new Date().getFullYear()} BrushTime Stories
    </span>
  </div>

  <div className="home-footer-credit">
    <span>
      Stories by <strong>Robert Haugen and more authors coming soon</strong>
    </span>

    <span>Designed and developed by App Intelligence</span>

    <a
      href="https://appintelligence.ca"
      target="_blank"
      rel="noopener noreferrer"
    >
      appintelligence.ca
    </a>
  </div>
</footer>
    </main>
  );
}

export default Home;
