import { useEffect, useRef, useState } from 'react';

/** the studio's email */
export const EMAIL = 'pfejer@fejeratelier.com';

/** copies text the old way, for browsers that refuse the clipboard API (insecure origins, some
 * embedded views); true if it took */
function copyByHand(text: string): boolean {
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
  document.body.appendChild(area);
  area.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  area.remove();
  return ok;
}

/** the email, which copies itself when clicked (rather than opening a mail app), and says so for a
 * moment in its place */
export function CopyEmail({ email }: { email: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <button
      type="button"
      className="copy-email"
      aria-label={`Copy ${email}`}
      onClick={() => {
        const done = () => {
          setCopied(true);
          clearTimeout(timer.current);
          timer.current = window.setTimeout(() => setCopied(false), 1600);
        };
        const fallback = () => copyByHand(email) && done();
        if (navigator.clipboard) navigator.clipboard.writeText(email).then(done, fallback);
        else fallback();
      }}
    >
      {/* the address keeps its width, so nothing beside it moves while it says "Copied" */}
      <span className={copied ? 'copy-email-hidden' : undefined}>{email}</span>
      {copied && (
        <span className="copy-email-done" role="status">
          Copied
        </span>
      )}
    </button>
  );
}

