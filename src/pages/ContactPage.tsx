import { Mail, Send } from "lucide-react";
import React, { useState } from "react";
import SeoHead from "../components/SeoHead";
import { Banner, Button, Card, Field, PageTitle, type BannerTone } from "../components/ui";

const SUPPORT_EMAIL = "nikhilkumarkaringu959@gmail.com";

export default function ContactPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [feedback, setFeedback] = useState<{ message: string; tone: BannerTone } | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) {
      setFeedback({
        message: "Please fill in your name, email address, and message before sending.",
        tone: "error",
      });
      return;
    }

    const finalSubject = subject.trim() || `ProVault Inquiry from ${name.trim()}`;
    const bodyLines = [
      `Name: ${name.trim()}`,
      `Email: ${email.trim()}`,
      "",
      message.trim(),
    ].join("\n");

    const mailtoHref = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
      finalSubject,
    )}&body=${encodeURIComponent(bodyLines)}`;

    const anchor = document.createElement("a");
    anchor.href = mailtoHref;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();

    setFeedback({
      message: `Your email client has been opened to send your message to ${SUPPORT_EMAIL}. If your browser did not launch a mail app, you can email ${SUPPORT_EMAIL} directly.`,
      tone: "success",
    });
  };

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <SeoHead
        title="Contact ProVault – Support & Feedback"
        description="Contact ProVault support for help with Monaco Code Lab, 15 GB cloud storage accounts, bug reports, feedback, or privacy inquiries."
        keywords="Contact ProVault, ProVault support email, student coding platform support"
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "ContactPage",
          name: "Contact ProVault",
          description:
            "Contact ProVault support for help with Monaco Code Lab, 15 GB cloud storage accounts, bug reports, feedback, or privacy inquiries.",
        }}
      />

      <PageTitle
        title="Contact Us"
        subtitle="Have a question, feature suggestion, or need help with Code Lab? Send a message directly."
      />

      <div className="grid gap-6 md:grid-cols-12">
        <Card className="flex flex-col gap-4 md:col-span-8">
          <h2 className="text-base font-bold text-slate-900">Send a Message</h2>

          {feedback ? (
            <Banner
              message={feedback.message}
              tone={feedback.tone}
              onDismiss={() => setFeedback(null)}
            />
          ) : null}

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <Field
              label="Your Name"
              value={name}
              onChange={setName}
              placeholder="e.g. Nikhil Kumar"
              autoComplete="name"
            />
            <Field
              label="Email Address"
              value={email}
              onChange={setEmail}
              placeholder="you@college.edu"
              type="email"
              autoComplete="email"
              inputMode="email"
            />
            <Field
              label="Subject (optional)"
              value={subject}
              onChange={setSubject}
              placeholder="e.g. Code Lab Runner Question"
            />
            <Field
              label="Message"
              value={message}
              onChange={setMessage}
              placeholder="Describe how we can help..."
              multiline
              rows={5}
            />
            <Button type="submit" icon={<Send className="h-4 w-4" />}>
              Open Email to Send
            </Button>
          </form>
        </Card>

        <Card className="flex flex-col gap-4 md:col-span-4 h-fit">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
            <Mail className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-bold text-slate-900">Direct Email</h2>
            <p className="mt-1 text-xs leading-5 text-slate-600">
              For account support, bug reports, GDPR / IT Act privacy requests, or feedback:
            </p>
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="mt-2 inline-block break-all text-xs font-semibold text-[#2563EB] hover:underline"
            >
              {SUPPORT_EMAIL}
            </a>
          </div>
          <div className="border-t border-slate-100 pt-3 text-xs leading-5 text-slate-500">
            Maintained by <strong>Nikhil Kumar Karingu</strong>. Typical response time: 24–48 hours.
          </div>
        </Card>
      </div>
    </div>
  );
}
