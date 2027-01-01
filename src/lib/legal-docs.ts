import { LEGAL_ADDRESS, LEGAL_CONTACT_EMAIL, LEGAL_EFFECTIVE_DATE, LEGAL_ENTITY_NAME, LEGAL_VERSIONS } from "@/lib/legal";

export type LegalDoc = {
  slug: "terms" | "privacy" | "data-processing";
  title: string;
  version: string;
  sections: { heading: string; body: string[] }[];
};

const who = `${LEGAL_ENTITY_NAME} ("Worqtra," "we," "us")`;

export const TERMS_DOC: LegalDoc = {
  slug: "terms",
  title: "Terms of Service",
  version: LEGAL_VERSIONS.terms,
  sections: [
    {
      heading: "1. Agreement",
      body: [
        `These Terms of Service are a contract between ${who} and the company that creates a Worqtra workspace ("Customer," "you"). The person who signs up confirms they can bind that company. The Data Processing Agreement is part of these Terms.`,
        `Effective ${LEGAL_EFFECTIVE_DATE}. Version ${LEGAL_VERSIONS.terms}.`,
      ],
    },
    {
      heading: "2. The service",
      body: [
        "Worqtra is multi-tenant business software for home repair and remodeling companies. Each Customer gets a separate workspace for requests, quotes, jobs, scheduling, invoices, time, expenses, and books. Clients of a Customer are not Worqtra users and do not count toward the user limit.",
        "Customer-facing quotes, invoices, emails, and the client portal are white-labeled. They show the Customer's name and logo. Worqtra does not put its name on those member-facing documents.",
      ],
    },
    {
      heading: "3. Plans, billing, and renewal",
      body: [
        "Current plans are Starter at $49.99 per month for up to 5 staff users, Growth at $89.99 per month for 6 to 10 staff users, and Business at $124.99 per month for 11 to 20 staff users. Clients never count as users.",
        "Paid subscriptions renew automatically each month until cancelled. Promo codes can reduce the price for a first month, a set number of months, or for as long as the code remains in effect. A comped workspace is provided at $0 and is not a paid subscription.",
        "Fees are charged in advance for the coming month. You authorize Worqtra and its payment processor to charge the payment method on file when card billing is enabled. Until card billing is enabled for a workspace, Worqtra may keep the workspace in a stub or trial state without charging a card.",
        "You may cancel before the next renewal. Cancellation stops future renewals. Except where law requires otherwise, Worqtra does not refund a partial month.",
      ],
    },
    {
      heading: "4. Customer responsibilities",
      body: [
        "You are responsible for your workspace, your staff, and the messages you send to your clients. You must have the rights and notices required to collect and use client, employee, and vendor information, including any consent required to capture a technician's location at clock-in, clock-out, or job check-in.",
        "Location capture is required by default. A company admin can turn it off. Worqtra does not send SMS or text messages. Notices go by email and, if enabled, web push.",
        "You are responsible for your own tax, employment, licensing, consumer, and privacy compliance.",
      ],
    },
    {
      heading: "5. Acceptable use",
      body: [
        "Do not misuse the service, attempt to access another company's workspace, upload malware, scrape the service, or use Worqtra to send unlawful or deceptive messages. We may suspend a workspace that creates a security, legal, or billing risk. A suspended workspace is read-only: users can sign in and view records, and they cannot create new work.",
      ],
    },
    {
      heading: "6. Vendor network",
      body: [
        "If a company joins the Worqtra vendor network, Worqtra may share work orders with approved vendors. A vendor can see the contract price for that work order. Weekly vendor payouts may be sent through the payout provider when that feature is enabled, and Worqtra may keep a platform fee. Vendors and Customers remain responsible for the work they accept.",
      ],
    },
    {
      heading: "7. Data, export, and deletion",
      body: [
        "You own the business data you put in your workspace. Worqtra owns the software, branding of the Worqtra platform, and the service itself.",
        "You can export workspace records while the account is open. After cancellation, you have 30 days to export your data. After that, Worqtra may delete the workspace data, except records we must keep for law, security, or backup rotation.",
        "Deleting a client from a workspace is permanent. That delete removes the client's records from the workspace and cannot be undone from the app.",
      ],
    },
    {
      heading: "8. Availability",
      body: [
        "Worqtra provides the service on a best-effort basis. There is no uptime SLA. Maintenance, hosting faults, and third-party outages can interrupt the service.",
      ],
    },
    {
      heading: "9. Disclaimers and liability",
      body: [
        "The service is provided as is. To the extent the law allows, Worqtra disclaims implied warranties of merchantability, fitness for a particular purpose, and non-infringement.",
        "To the extent the law allows, Worqtra's total liability arising out of the service is limited to the fees you paid Worqtra for the service in the 12 months before the claim. Worqtra is not liable for lost profits, lost data, or indirect damages.",
      ],
    },
    {
      heading: "10. Indemnity",
      body: [
        "You will defend and indemnify Worqtra against claims arising from your workspace data, your client communications, your employment practices including location tracking, or your violation of these Terms or the law.",
      ],
    },
    {
      heading: "11. Suspension and termination",
      body: [
        "You may stop using Worqtra and cancel the subscription. We may suspend or end a workspace for nonpayment, abuse, or legal risk. After termination, the export and deletion terms above apply.",
      ],
    },
    {
      heading: "12. Changes",
      body: [
        "We may update these Terms. If a change is material, we will give notice in the app or by email. Continued use after the effective date means you accept the updated Terms. Company owners may be asked to accept a new version at the next login.",
      ],
    },
    {
      heading: "13. Governing law",
      body: [
        "Colorado law governs these Terms, without regard to conflict-of-law rules. The state and federal courts located in Colorado have exclusive venue, except that either party may seek injunctive relief where needed to protect confidential information or intellectual property.",
      ],
    },
    {
      heading: "14. Contact",
      body: [`${LEGAL_ENTITY_NAME}`, LEGAL_ADDRESS, LEGAL_CONTACT_EMAIL],
    },
  ],
};

export const PRIVACY_DOC: LegalDoc = {
  slug: "privacy",
  title: "Privacy Policy",
  version: LEGAL_VERSIONS.privacy,
  sections: [
    {
      heading: "1. Who we are",
      body: [
        `${LEGAL_ENTITY_NAME} operates Worqtra. This policy explains what we collect and how we use it. Effective ${LEGAL_EFFECTIVE_DATE}. Version ${LEGAL_VERSIONS.privacy}.`,
        `Mailing address: ${LEGAL_ADDRESS}. Contact: ${LEGAL_CONTACT_EMAIL}.`,
      ],
    },
    {
      heading: "2. Who this covers",
      body: [
        "We collect information from account holders and company staff, including technicians; from a Customer's clients when they use a white-labeled portal, form, quote, or invoice; from vendors in the work-order network; and from visitors to worqtra.com and app.worqtra.com.",
        "For a Customer's client and employee data, the Customer decides why the data is collected. Worqtra processes that data to provide the service, as described in the Data Processing Agreement.",
      ],
    },
    {
      heading: "3. What we collect",
      body: [
        "Account data: name, email, phone, password hash, role, company profile, plan, promo, and billing status.",
        "Workspace data: clients, properties, requests, quotes, jobs, invoices, payments recorded by the company, notes, photos, files, and messages.",
        "Technician location: when location is required, Worqtra stores GPS coordinates at clock-in, clock-out, and job check-in. An admin can turn location requirement off.",
        "Vendor data: company profile, trade and service area, W-9 and insurance documents, work-order messages, contract price, and payout account details. Full bank numbers are encrypted; the app shows only the last four digits.",
        "Technical data: session cookies needed to sign in, IP address, browser type, and error logs. We do not use advertising cookies. We do not send SMS.",
        "Maps: service addresses may be sent to OpenStreetMap Nominatim so the schedule map can place a pin. Map tiles load from OpenStreetMap.",
      ],
    },
    {
      heading: "4. How we use information",
      body: [
        "We use information to run the workspace, send email and web-push notices, calculate subscription charges, operate the vendor network, keep backups, investigate errors and abuse, and meet legal duties.",
        "We do not sell personal data.",
      ],
    },
    {
      heading: "5. Sub-processors",
      body: [
        "Render hosts the application and Postgres database in the United States.",
        "Resend or the configured SMTP provider delivers email.",
        "Stripe processes subscription and card payments when those features are enabled.",
        "Mercury sends vendor payouts when that feature is enabled.",
        "OpenStreetMap and Nominatim provide map tiles and address geocoding.",
        "Wix provides the public website and DNS.",
      ],
    },
    {
      heading: "6. Retention and security",
      body: [
        "We keep workspace data while the account is open. After cancellation, the Customer has 30 days to export, then we may delete the data. Nightly logical backups are kept for 7 daily copies and 4 weekly copies. Render's own database recovery is separate and described in our operations notes.",
        "We use encrypted transport, hashed passwords, tenant isolation, access checks on uploaded files, and optional authenticator-app two-factor login. No method is perfect.",
      ],
    },
    {
      heading: "7. Your rights",
      body: [
        "Depending on where you live, including under the Colorado Privacy Act and the California CCPA/CPRA, you may ask to access, correct, delete, or export personal data, or to opt out of sale or sharing. Worqtra does not sell personal data. A Customer's client should usually send the request to that Customer. We will help the Customer respond. You may also contact us at the address below.",
        "Worqtra is not directed to children. We do not knowingly collect personal data from children under 13.",
      ],
    },
    {
      heading: "8. Contact",
      body: [`${LEGAL_ENTITY_NAME}`, LEGAL_ADDRESS, LEGAL_CONTACT_EMAIL],
    },
  ],
};

export const DPA_DOC: LegalDoc = {
  slug: "data-processing",
  title: "Data Processing Agreement",
  version: LEGAL_VERSIONS.dpa,
  sections: [
    {
      heading: "1. Roles",
      body: [
        `This Data Processing Agreement is between the Customer and ${LEGAL_ENTITY_NAME}. Effective ${LEGAL_EFFECTIVE_DATE}. Version ${LEGAL_VERSIONS.dpa}. It is part of the Terms of Service.`,
        "For client, employee, and other workspace personal data, the Customer is the controller or business, and Worqtra is the processor or service provider. Worqtra processes that data only to provide the service and on the Customer's instructions, including the settings the Customer chooses in the app.",
      ],
    },
    {
      heading: "2. Instructions and confidentiality",
      body: [
        "Worqtra will process Customer personal data only to host the workspace, send the notices the Customer enables, provide support the Customer requests, keep the service secure, and comply with law.",
        "People who can access Customer personal data are bound to confidentiality.",
      ],
    },
    {
      heading: "3. Security",
      body: [
        "Worqtra uses tenant isolation, hashed passwords, encrypted transport, access-controlled file serving, rate limits on sign-in and password reset, security headers, backups, and error monitoring. Customer data is stored in the United States on Render.",
      ],
    },
    {
      heading: "4. Sub-processors",
      body: [
        "The Customer authorizes these sub-processors: Render (hosting and database, United States), Resend or the configured SMTP provider (email), Stripe (payments, when enabled), Mercury (vendor payouts, when enabled), OpenStreetMap/Nominatim (geocoding), and Wix (website and DNS).",
        "Worqtra will give notice of a new sub-processor by updating this page or by email. The Customer may object on reasonable data-protection grounds.",
      ],
    },
    {
      heading: "5. Breach notice and assistance",
      body: [
        "Worqtra will notify the Customer without undue delay, and within 72 hours after confirming a personal-data breach affecting that Customer's workspace data.",
        "Worqtra will reasonably assist the Customer with data-subject requests, security questions, and legally required assessments, taking into account the nature of the service.",
      ],
    },
    {
      heading: "6. Deletion, return, and audits",
      body: [
        "On termination, the Customer may export workspace data for 30 days. After that, Worqtra will delete or return Customer personal data, except backup copies that expire on the backup schedule and records the law requires us to keep.",
        "Worqtra will answer reasonable written requests for information about these measures. An on-site audit is available only if a written request shows that information alone is not enough, during business hours, and without exposing another customer's data.",
      ],
    },
    {
      heading: "7. Contact",
      body: [`${LEGAL_ENTITY_NAME}`, LEGAL_ADDRESS, LEGAL_CONTACT_EMAIL],
    },
  ],
};

export const LEGAL_DOCS = [TERMS_DOC, PRIVACY_DOC, DPA_DOC];
