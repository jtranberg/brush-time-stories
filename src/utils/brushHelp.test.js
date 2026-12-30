import test from "node:test";
import assert from "node:assert/strict";
import { helpAnswer, helpTopics } from "./brushHelp.js";

test("built-in help answers all four topics and handles unknown questions", () => {
  for (const topic of helpTopics) assert.doesNotMatch(helpAnswer(topic), /^I can help/);
  assert.match(helpAnswer("How do I like an author?"), /heart/);
  assert.match(helpAnswer("How do I reset my password?"), /Forgot password/);
  assert.match(helpAnswer("privacy"), /does not send or save/);
  assert.match(helpAnswer("what is the population of France?"), /choose a topic/i);
  assert.doesNotMatch(helpAnswer("my very private details"), /my very private details/);
});
