import type { CSSProperties, ReactNode } from 'react';
import { CopyEmail, EMAIL } from './CopyEmail';
import { NAV, goToTop, transitionTo } from './nav';

/** a line of footer type in its own mask, `i`th in line */
function FootLn({ i, children }: { i: number; children: ReactNode }) {
  return (
    <span className="ln">
      <span className="ln-in" style={{ '--i': i } as CSSProperties}>
        {children}
      </span>
    </span>
  );
}

/**
 * The footer's type, on the grid, in white over its picture: the wordmark, the nav, the contact and
 * the social links along the top; the copyright, sign-off and back to top along the foot. Every line
 * is masked, so whatever holds it can bring it in (Our Vision's close on the home page, the end of a
 * project page). From a page without the sections, the nav goes to the home page (see transitionTo).
 */
export function FooterType() {
  return (
    <div className="footer-type bleed-grid">
      <p className="footer-logo split">
        <FootLn i={0}>Fejér</FootLn>
        <FootLn i={1}>Atelier</FootLn>
      </p>
      <nav className="footer-nav split" aria-label="Footer">
        {NAV.map((item, k) => (
          <FootLn key={item.id} i={1 + k}>
            <a
              href={`/web-1#${item.id}`}
              onClick={(e) => {
                e.preventDefault();
                transitionTo(item.id);
              }}
            >
              {item.label}
            </a>
          </FootLn>
        ))}
      </nav>
      <address className="footer-contact split">
        <FootLn i={2}>
          <CopyEmail email={EMAIL} />
        </FootLn>
        <FootLn i={3}>2208 Dundas Street W.</FootLn>
        <FootLn i={4}>Toronto, ON / CAN</FootLn>
      </address>
      <div className="footer-social split">
        {/* placeholders until the studio's accounts are set */}
        <FootLn i={3}>
          <a href="#" onClick={(e) => e.preventDefault()}>
            Instagram
          </a>
        </FootLn>
        <FootLn i={4}>
          <a href="#" onClick={(e) => e.preventDefault()}>
            LinkedIn
          </a>
        </FootLn>
      </div>
      <p className="footer-copy split">
        <FootLn i={5}>© {new Date().getFullYear()} Fejér Atelier</FootLn>
      </p>
      <p className="footer-sign split">
        <FootLn i={6}>Forward / Arrival</FootLn>
      </p>
      <p className="footer-top split">
        <FootLn i={7}>
          <a
            href="#"
            onClick={(e) => {
              e.preventDefault();
              goToTop();
            }}
          >
            Back to top
          </a>
        </FootLn>
      </p>
    </div>
  );
}
