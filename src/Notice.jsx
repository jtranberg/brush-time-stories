const operator = import.meta.env.VITE_OPERATOR_NAME;
const contact = import.meta.env.VITE_PRIVACY_EMAIL;
const effective = import.meta.env.VITE_POLICY_DATE;

export default function Notice() {
  const terms = location.pathname === "/terms";
  return <main style={{maxWidth: 720, margin: "auto", padding: "2rem", font: "17px/1.65 system-ui", color: "#163349", background: "white"}}>
    <a href="/">BrushTime Stories</a>
    <h1>{terms ? "Reader and publisher terms" : "Privacy notice for families and publishers"}</h1>
    {operator && contact && effective ? <p>{operator} · Effective {effective}</p> :
      <strong>Draft for review. Operator, contact and effective date must be confirmed before launch.</strong>}
    {terms ? <>
      <h2>Reading with children</h2>
      <p>Accounts are for adults. Read with children under adult supervision. Keep your credentials private and sign out of shared devices. Story lengths depend on your browser and voice settings. The timer is a reading aid. Follow your dental professional’s advice.</p>
      <h2>Use of the library</h2>
      <p>You may read and listen to published stories for personal, non-commercial use. Respect the rights of authors, illustrators and publishers. Do not redistribute books, share private links, scrape the library or interfere with other accounts. These terms do not limit rights granted by law.</p>
      <h2>Publisher permissions</h2>
      <p>Only upload books you are authorized to provide, including illustrations and any personal information. Confirm permission to store, convert, display and narrate the work. Do not upload confidential records or identifying details about children without appropriate authorization.</p>
      <p>You retain your rights. You grant the operator a non-exclusive licence to store, process and preview your uploads, and to display and narrate approved titles for signed-in readers through the service. This includes necessary processing by hosting and speech providers. Agree separately in writing on territories, duration, payment, promotional use and withdrawal before publication.</p>
      <p>New books start as drafts. You can publish, unpublish or delete your own books. Publishing makes a book available to all signed-in readers. Deleting removes it from the library. Administrators can manage all titles and remove disputed or unsafe material. Suspension blocks publisher access. Revocation returns library management to administrators. Neither action automatically unpublishes books or transfers copyright. To request withdrawal or report infringement, contact us with the title, your relationship to the work and the action requested. We may restrict accounts for misuse. Contact us to request review or closure.</p>
    </> : <>
      <h2>For families</h2>
      <p>An adult creates and manages the account. Children can listen with that adult without providing a name, age, school, photo or voice recording. The reader does not need microphone access. If a child has entered personal details, contact us so we can investigate and arrange removal where appropriate.</p>
      <h2>Information and purposes</h2>
      <p>We use email addresses, password hashes, account roles, account dates and temporary link records for access, invitations, recovery and security. Account records may include subscription status, plan and a billing reference. Publishers provide book files, filenames and metadata. We create page images and narration text to run the library. Published stories are available to all registered readers. Staff can review drafts. Administrators can see each publisher’s book list and up to 15 recent events, including invitations, sign-ins, access decisions and book changes, to support accounts and manage access.</p>
      <p>The browser stores a reader sign-in token in local storage and a staff token in session storage. Sign out on shared devices. Hosting and security services may process IP addresses, browser information, request times and logs to deliver and protect the service.</p>
      <p>When you like an author, we store that preference with your reader account so you can find their stories. Likes are private, can be removed at any time, and disappear when your reader account is deleted. The built-in help chat processes questions on your device and does not send or save them.</p>
      <h2>Service providers</h2>
      <p>Netlify and Render host the application. MongoDB stores account and story records. Cloudflare R2 stores illustrations. Resend handles account email. Your device or browser may send story text to a speech provider depending on the chosen voice. Providers may process information outside Canada, subject to local laws.</p>
      <h2>Retention and controls</h2>
      <p>We keep account information while needed to provide access and resolve requests. Reset links expire after 20 minutes and invitations after 24 hours. Expiry disables a link but does not itself erase its record. Book files, extracted text and images can remain until removed separately. Logs and backups may persist under provider retention schedules. Some records may be required by law.</p>
      <p>To request access, correction, account closure, withdrawal of consent or a privacy review, contact the privacy officer below. We may verify your identity. Withdrawing information needed for sign-in may end access. Please do not email passwords or recovery links.</p>
    </>}
    <h2>Contact</h2>
    <p>Privacy officer and rights enquiries · {operator || "Operator pending confirmation"}<br/>
      {contact ? <a href={"mailto:" + contact}>{contact}</a> : "Contact pending confirmation"}</p>
  </main>;
}
