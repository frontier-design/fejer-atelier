import type { RefObject } from 'react';
import arches834 from './images/arches-834.webp';
import arches1251 from './images/arches-1251.webp';
import diver1270 from './images/diver-1270.webp';
import diver1905 from './images/diver-1905.webp';
import path664 from './images/path-664.webp';
import path996 from './images/path-996.webp';
import pool1270 from './images/pool-1270.webp';
import pool1905 from './images/pool-1905.webp';
import sea814 from './images/sea-814.webp';
import sea1221 from './images/sea-1221.webp';
import stairs854 from './images/stairs-854.webp';
import stairs1281 from './images/stairs-1281.webp';
import { DrawLine, Haze, Picture, SplitLines } from './reveal';
import { Team } from './Team';
import { Vision } from './Vision';

// The pictures are Figma's own renders at 2× and 3× (its crops baked in), so each fits its box exactly.
const set = (small: string, smallW: number, big: string, bigW: number) => ({
  src: big,
  srcSet: `${small} ${smallW}w, ${big} ${bigW}w`,
});

/** a numbered label, "02" over "Approach", coming in line by line */
function Label({ n, children, className, reveal = true }: { n: string; children: string; className: string; reveal?: boolean }) {
  return <SplitLines className={`label ${className}`} lines={[n, children]} reveal={reveal} />;
}

/** a paragraph of body copy, coming in line by line as it comes into view */
function Body({ className, children }: { className: string; children: string }) {
  return <SplitLines className={`body ${className}`} text={children} reveal />;
}

/**
 * 02 Approach (Figma Web-02, frame 59). It sits on the hero's pinned stage and animates in there,
 * driven by the hero timeline: the diver grows out of the screen's bottom-left corner, then the label
 * and copy fade in. The arches, below the screen, reveal like everything after.
 */
export function Approach({ approachRef }: { approachRef: RefObject<HTMLElement | null> }) {
  return (
    <section ref={approachRef} className="approach bleed-grid" id="approach" aria-label="Approach">
      <figure className="picture approach-diver">
        <div className="approach-diver-grow">
          <img
            {...set(diver1270, 1270, diver1905, 1905)}
            sizes="(max-width: 759px) 100vw, 50vw"
            alt="A swimmer diving from a wooden jetty into the sea"
            data-parallax=""
          />
          <Haze />
        </div>
      </figure>
      <Label n="02" className="approach-label approach-fade" reveal={false}>
        Approach
      </Label>
      <div className="approach-text body approach-fade">
        <SplitLines
          className="approach-para"
          text="Starting with the experience means vision but it also means understanding. When conceiving something new, you must know what can be done. An elegant guest experience must be balanced with an obsessive understanding of what it will take to achieve it."
        />
        <SplitLines
          className="approach-para"
          from={5}
          text="Fejér / Atelier is an advocate, an advisor, and an accelerator. When faced with particular, pragmatic, and potent design challenges, we lead the flow that starts with vision through to the people and processes required to create the exceptional."
        />
      </div>
      <Picture
        className="approach-arches"
        {...set(arches834, 834, arches1251, 1251)}
        sizes="(max-width: 759px) 60vw, 33vw"
        alt="Concrete arches in black and white, trees behind"
      />
    </section>
  );
}

/**
 * Everything after the hero: 03 Services and Delivery & Partnership (Figma Web-02, frame 59). It
 * scrolls as a page, each picture growing out of its bottom-left corner as it comes into view.
 */
export function Sections({ rootRef }: { rootRef: RefObject<HTMLDivElement | null> }) {
  return (
    <div ref={rootRef} className="sections">
      <section className="services bleed-grid" id="services" aria-label="Services">
        <div className="services-main">
          <Label n="03" className="services-label">
            Services
          </Label>
          <DrawLine className="services-line" />
          <SplitLines
            className="services-statement"
            lines={['Leading with the guest experience &', 'Moving the business forward.']}
            reveal
          />
          <Picture
            className="services-sea"
            {...set(sea814, 814, sea1221, 1221)}
            sizes="(max-width: 759px) 66vw, 32vw"
            alt="Waves breaking on a sandy shore"
          />
          <Picture
            className="services-path"
            {...set(path664, 664, path996, 996)}
            sizes="(max-width: 759px) 34vw, 26vw"
            alt="A sandy path between trees"
          />
          <Label n="02" className="services-hospitality-label">
            Hospitality Design
          </Label>
          <Body className="services-hospitality">
            Hotels & resorts: guest experience and operational efficiency designed together. Hospitality-led spaces: branded residences, amenities, wellness and mixed-use. Approvals & alignment: persuasive presentations that bring councils and stakeholders along.
          </Body>
        </div>

        <div className="services-side">
          <Picture
            className="services-stairs"
            {...set(stairs854, 854, stairs1281, 1281)}
            sizes="(max-width: 759px) 75vw, 34vw"
            alt="Sunlit terrazzo stairs"
          />
          <Label n="01" className="services-insight-label">
            Insight &amp; Concept
          </Label>
          <Body className="services-insight">
            Rapid concept studies: quick, visual studies that show what a site can become. Guest arrival & planning: plans for arrival and flow, even on a tight or historic site. Feasibility: zoning, program and pro forma worked out alongside the design.
          </Body>
        </div>
      </section>

      <section className="delivery bleed-grid" aria-label="Delivery and partnership">
        <Picture
          className="delivery-pool"
          {...set(pool1270, 1270, pool1905, 1905)}
          sizes="(max-width: 759px) 100vw, 50vw"
          alt="A pool and the sea beyond, seen between dark doors"
        />
        <Label n="03" className="delivery-label">
          Delivery &amp; Partnership
        </Label>
        <Body className="delivery-text">
            Design coordination: bringing consultants, operators and brands together. Partnering with local architects: registered local or design architects in any jurisdiction. Responsive communication: disciplined systems that keep clients informed.
          </Body>
      </section>

      {/* 04: a full-grid moment, no pictures: the label top right, one line across the whole grid
          drawing up to it, the statement at its foot */}
      <section className="record bleed-grid" id="record" aria-label="A new atelier, a long record">
        <SplitLines className="label record-label" lines={['04', 'A New Atelier.', 'A Long Record.']} reveal />
        <DrawLine className="record-line" />
        <SplitLines
          className="record-statement"
          text="Our team has led award-winning luxury hospitality work around the world, including the Four Seasons Gresham Palace, Budapest, and projects in Madrid, Napa Valley and São Paulo."
          reveal
        />
      </section>

      <Team />

      <Vision />
    </div>
  );
}
