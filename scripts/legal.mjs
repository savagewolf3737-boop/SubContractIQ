// Draft Terms of Service and Privacy Policy for SubContractIQ.
//
// IMPORTANT: these are DRAFTS written by an AI assistant. They are not legal advice and have not been
// reviewed by a solicitor. The business owner must read them, correct anything that is wrong for the
// business, and ideally have them checked before relying on them. See docs/LEGAL-DRAFTS.md.
//
// The pages only go live when the legal owner's details are filled in (OPERATOR in generate-site.mjs).
// Nothing here invents a company name, address or registration number.

export const LEGAL_UPDATED = "19 December 2026";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const section = (heading, ...blocks) => `<h2>${heading}</h2>\n${blocks.join("\n")}`;
const p = (text) => `<p>${text}</p>`;
const ul = (...items) => `<ul>${items.map((i) => `<li>${i}</li>`).join("")}</ul>`;

/** op = { name, address, email } : all three must be real, non-empty strings. */
export function termsHtml(op) {
  const who = `${esc(op.name)}, of ${esc(op.address)}`;
  return [
    p(`<em>Last updated ${LEGAL_UPDATED}.</em>`),
    section("1. Who we are",
      p(`SubContractIQ is a web application operated by ${who} (&ldquo;we&rdquo;, &ldquo;us&rdquo;). You can contact us at ${esc(op.email)}.`),
      p("These terms are an agreement between us and the business that uses SubContractIQ (&ldquo;you&rdquo;). SubContractIQ is designed for businesses, not for consumers.")),
    section("2. What SubContractIQ does, and what it does not do",
      p("SubContractIQ lets you record your subcontractors, record their documents (for example insurance, CIS records and certifications) with issue and expiry dates, and see which records are valid, expiring soon or expired."),
      p("<strong>SubContractIQ records the information you enter. It does not check, verify or validate any document, and it does not certify or guarantee that you or your subcontractors comply with any law, regulation, contract or standard.</strong> The status shown for a record is calculated only from the dates you entered. You remain responsible for checking your subcontractors&rsquo; documents and for your own legal and contractual obligations."),
      p("SubContractIQ is not legal, tax or insurance advice.")),
    section("3. Early access and your account",
      p("SubContractIQ is at an early stage and is offered to invited customers. We create or invite accounts ourselves. You must give us accurate information, keep your password private, and tell us promptly if you think your account has been accessed by someone else. You are responsible for what is done with your account."),
      p("Only the person who owns the company account may manage the subscription. You must have the right to enter any personal information you record about your subcontractors and their staff.")),
    section("4. Price and payment",
      p("The price is &pound;29 per month for one company account. If VAT applies we will tell you before you subscribe. New companies get a 7-day free trial. Card details are required to start it and nothing is charged until it ends; the first payment is then taken automatically. Payment is taken monthly in advance by card through Stripe. We do not see or store your card details."),
      p("If a payment fails, Stripe may try the card again. If payment is not received we may suspend access to your account until it is, and we may end the subscription."),
      p("We may change the price or the features. We will give you at least 30 days&rsquo; notice by email of a price increase, and you may cancel before it takes effect.")),
    section("5. Cancelling and refunds",
      p("You can cancel at any time from the Account page (&ldquo;Manage or cancel subscription&rdquo;), or by emailing us. If you cancel during the free trial you are not charged. After that, cancellation takes effect at the end of the billing period you have already paid for. You can keep using SubContractIQ until then."),
      p("We do not give part-refunds for unused time in a billing period. If you are not happy with SubContractIQ, tell us within 14 days of your first payment and we will refund that first payment."),
      p("After your subscription ends we keep your records for 30 days so you can ask us for a copy, and we then delete them within a further 60 days (90 days in total after the end), except where we are required by law to keep something. Deleted data may remain in our service providers&rsquo; backups until they expire.")),
    section("6. Acceptable use",
      p("You must not misuse SubContractIQ. In particular, you must not:"),
      ul("try to access another company&rsquo;s records or any part of the service you are not authorised to use;",
         "attempt to disrupt, scan, probe or overload the service;",
         "enter unlawful content, or personal information you have no right to enter;",
         "resell or share your account with another business."),
      p("We may suspend or close an account that breaches these terms or puts the service or other customers at risk.")),
    section("7. Availability and your records",
      p("We aim to keep SubContractIQ available but we do not promise that it will be uninterrupted or error-free, and during early access it may change, pause or contain mistakes. We do not currently promise any particular backup or recovery arrangement. Keep your own copy of the original documents, and of any record that is important to you."),
      p("File uploads are not currently available. SubContractIQ stores document records and dates only.")),
    section("8. Our responsibility to you",
      p("Nothing in these terms limits or excludes liability that cannot lawfully be limited or excluded, including liability for death or personal injury caused by negligence, or for fraud."),
      p("Subject to that, we are not responsible for loss that results from you relying on the status or dates shown in SubContractIQ (for example a fine, a lost contract, a project delay or a claim that follows from a document that was out of date, wrongly entered or not checked), for loss of profit, business or goodwill, or for indirect or consequential loss."),
      p("Subject to the first paragraph of this section, our total liability to you for everything connected with SubContractIQ in any 12-month period is limited to the amount you paid us in that period.")),
    section("9. Your information",
      p(`How we handle personal information is explained in our <a class="link" href="/privacy/">Privacy Policy</a>. For the personal information about your subcontractors that you enter, you decide why and how it is used and we process it on your behalf, only to provide SubContractIQ to you.`)),
    section("10. Changes to these terms, and ending the agreement",
      p("We may update these terms. If a change is significant we will tell you by email before it applies. If you keep using SubContractIQ after the change takes effect you accept it; if you do not, you can cancel."),
      p("Either of us may end the agreement by cancelling the subscription. We may end it immediately if you seriously breach these terms.")),
    section("11. Law",
      p("These terms are governed by the law of England and Wales, and the courts of England and Wales will have jurisdiction, unless the law of another part of the United Kingdom gives you the right to use its courts.")),
    section("12. Contact",
      p(`Questions about these terms: ${esc(op.email)}.`)),
  ].join("\n");
}

export function privacyHtml(op) {
  const who = `${esc(op.name)}, of ${esc(op.address)}`;
  return [
    p(`<em>Last updated ${LEGAL_UPDATED}.</em>`),
    section("1. Who we are",
      p(`SubContractIQ is operated by ${who}. For information we collect about the people who use SubContractIQ (account details, billing and contact messages) we are the &ldquo;controller&rdquo;. For the information you enter about your own subcontractors, you are the controller and we are your &ldquo;processor&rdquo;: we handle it only to provide SubContractIQ to you and on your instructions.`),
      p(`Contact: ${esc(op.email)}.`)),
    section("2. What we collect",
      ul("<strong>Account information:</strong> your name or company name, email address and password (stored only in scrambled form; we cannot read it).",
         "<strong>Records you enter:</strong> subcontractor names, trades and contact details, and document records (category, title, reference, issue and expiry dates, notes). Please do not enter more personal information than you need.",
         "<strong>Billing information:</strong> handled by Stripe. We receive your subscription status and period, and a Stripe customer reference. We do not see or store your card number.",
         "<strong>Messages:</strong> anything you send us by email.",
         "<strong>Technical information:</strong> your IP address and request details, which our hosting and security providers process to deliver and protect the site, and records of significant actions on accounts (for example sign-ins and changes), which we keep for security.")),
    section("3. Why we use it, and our legal basis",
      ul("To provide SubContractIQ and manage your account and subscription: it is necessary to perform our contract with you.",
         "To keep the service secure, investigate problems and prevent misuse: our legitimate interests.",
         "To answer your messages and run the business, including keeping accounting records: our legitimate interests, and our legal obligations.",
         "We do not sell your information, and we do not use it for advertising.")),
    section("4. Who else handles it",
      p("We use these providers to run SubContractIQ. They process information on our behalf:"),
      ul("Supabase: database, sign-in and secure storage.",
         "Cloudflare: delivers the website and application.",
         "Stripe: card payments and subscriptions.",
         "Google (Gmail): email we send and receive at our contact address."),
      p("Some providers may process information outside the UK. Where they do, we rely on the safeguards they offer, such as approved contract terms. We may also disclose information when the law requires it."),
      p("Staff do not routinely look at customer records. We may look at a company&rsquo;s records only where needed to fix a problem you have asked us to look at, or to investigate misuse or a security issue.")),
    section("5. How long we keep it",
      p("We keep your account and records while your subscription is active. After it ends we keep them for 30 days so you can ask for a copy, then delete them within a further 60 days (90 days in total), unless the law requires us to keep something. Deleted information may remain in provider backups until they expire. Billing records are kept for as long as accounting and tax rules require.")),
    section("6. Security",
      p("Each company&rsquo;s records are separated from other companies&rsquo; at the database level, connections are encrypted, and administrator access requires a second sign-in step. No system is perfectly secure and we have not yet had an independent security review, so please tell us straight away if you suspect a problem.")),
    section("7. Cookies and similar technologies",
      p("We use only what is needed to keep you signed in (browser storage that holds your sign-in session). We do not use advertising or analytics cookies.")),
    section("8. Your rights",
      p("You can ask us for a copy of your information, to correct it, to delete it, or to restrict or object to how we use it, and you can ask for it in a portable format. If you are one of your own customer&rsquo;s subcontractors and want to exercise rights over records they entered, please contact the company that entered them; we will help them respond."),
      p(`To exercise a right, email ${esc(op.email)}. If you are unhappy with how we handle your information you can complain to the Information Commissioner&rsquo;s Office (ico.org.uk). We would appreciate the chance to put it right first.`)),
    section("9. Changes",
      p("We will post any change to this policy here and update the date above.")),
  ].join("\n");
}
