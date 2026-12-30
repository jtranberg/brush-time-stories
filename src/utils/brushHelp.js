export const helpTopics = ["Play a story", "Favourite authors", "Sound or narration", "Account help"];

export function helpAnswer(question) {
  const text = String(question).toLowerCase();
  if (/\b(password|login|log in|sign in|account|register|forgot|email)\b/.test(text)) {
    return "A grown-up manages the reader account. For password help, open the login page and choose Forgot password. For other account questions, see Privacy and the contact details there.";
  }
  if (/\b(author|authors|like|likes|favourite|favorite|heart)\b/.test(text)) {
    return "Open the story library and press the heart beside an author's name to save them. Choose Favourite authors to see their published stories, or pick an author to see their collection. Press the heart again to remove them.";
  }
  if (/\b(sound|audio|voice|narration|volume|hear)\b/.test(text)) {
    return "Check your device volume and use Play to start narration. Voices depend on your browser and device. If sound is missing, try another available browser or device.";
  }
  if (/\b(play|story|stories|book|books|library|brush|timer|minutes)\b/.test(text)) {
    return "Go to the Story Library, choose a published book and press Play Story. A grown-up can help you start the narration. The stories are designed around a three-minute reading routine.";
  }
  if (/\b(privacy|data|private|safe)\b/.test(text)) {
    return "Author likes are private to your reader account. This helper uses built-in answers on your device and does not send or save your questions. See Privacy for more information.";
  }
  return "I can help with finding stories, favourite authors, playback and accounts. Choose a topic below. For anything else, ask a grown-up or contact the team using the Privacy page.";
}
