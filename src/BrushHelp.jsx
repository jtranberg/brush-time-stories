import { useState } from "react";
import { helpAnswer, helpTopics } from "./utils/brushHelp.js";
import "./Network.css";

export default function BrushHelp() {
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("Hi! I can help with stories, favourite authors, playback and your account.");
  function ask(text) {
    setAnswer(helpAnswer(text));
    setQuestion("");
  }
  return <aside className="brush-help" aria-label="BrushTime help">
    {open && <section className="brush-help-panel" id="brush-help-panel">
      <div className="brush-help-heading"><strong>BrushTime helper</strong><button type="button" aria-label="Close help" onClick={() => setOpen(false)}>×</button></div>
      <p className="brush-help-note">An automated guide for grown-ups. Please don't enter personal information.</p>
      <p role="status" className="brush-help-answer">{answer}</p>
      <div className="brush-help-topics">{helpTopics.map(topic => <button key={topic} type="button" onClick={() => ask(topic)}>{topic}</button>)}</div>
      <form onSubmit={event => { event.preventDefault(); if (question.trim()) ask(question); }}>
        <label htmlFor="brush-help-question">Ask a question</label>
        <div className="brush-help-input"><input id="brush-help-question" value={question} onChange={event => setQuestion(event.target.value)} maxLength={180} autoComplete="off" placeholder="How do I like an author?" /><button type="submit" disabled={!question.trim()}>Send</button></div>
      </form>
    </section>}
    <button className="brush-help-launch" type="button" aria-expanded={open} aria-controls={open ? "brush-help-panel" : undefined} onClick={() => setOpen(value => !value)}> {open ? "Close help" : "💬 Need help?"}</button>
  </aside>;
}
