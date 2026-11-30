import { useEffect, useRef } from 'react';
import patrick700 from './images/patrick-700.webp';
import patrick1300 from './images/patrick-1300.webp';
import { SplitLines } from './reveal';
import { followTeam } from './teamScroll';

interface Member {
  name: string;
  role: string;
  bio: string;
  /** the photo, or none yet (a grey placeholder, as in Figma) */
  photo?: { src: string; srcSet: string; alt: string };
  /** the placeholder's grey, if not the usual one */
  placeholder?: string;
}

const LOREM =
  'Lorem ipsum dolor sit amet consectetur. Justo nisi vitae mattis consequat consectetur congue mi pharetra convallis. Condimentum pellentesque sed urna accumsan netus consectetur nulla lorem libero. Congue a sit vulputate egestas rhoncus arcu. Auctor donec pharetra est nec viverra neque.';

const MEMBERS: Member[] = [
  {
    name: 'Patrick Fejér',
    role: 'Founder',
    bio: LOREM,
    photo: {
      src: patrick1300,
      srcSet: `${patrick700} 700w, ${patrick1300} 1300w`,
      alt: 'Patrick Fejér, arms folded, smiling, in a bright room',
    },
  },
  { name: 'Name', role: 'Role', bio: LOREM },
  // a darker grey than the one before, so the two placeholders don't read as one box
  { name: 'Name', role: 'Role', bio: LOREM, placeholder: '#a9a9a9' },
];

/**
 * The team (Figma Web – Transition, frame app-2), on a stage pinned while it plays (see teamTimeline):
 * one member at a time in the big photo with their name and bio beside it, the next waiting small on
 * the right. Scrolling moves them along, and the line takes the small slot at the end.
 */
export function Team() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const photoRefs = useRef<HTMLDivElement[]>([]);
  const textRefs = useRef<HTMLDivElement[]>([]);
  const lineRef = useRef<SVGLineElement>(null);

  useEffect(
    () =>
      followTeam({
        section: sectionRef.current!,
        stage: stageRef.current!,
        area: areaRef.current!,
        photos: photoRefs.current,
        texts: textRefs.current,
        line: lineRef.current!,
      }),
    [],
  );

  return (
    <section ref={sectionRef} className="team" id="team" aria-label="Team">
      <div ref={stageRef} className="team-stage bleed-grid">
        <div className="team-text">
          {MEMBERS.map((m, k) => (
            <div
              key={k}
              ref={(el) => {
                if (el) textRefs.current[k] = el;
              }}
              className="team-member"
            >
              <SplitLines className="label team-name" lines={[m.name, m.role]} />
              <SplitLines className="body team-bio" text={m.bio} from={2} />
            </div>
          ))}
        </div>

        <div ref={areaRef} className="team-photos">
          {/* under the photos: the last one uncovers it as it grows on into the big slot */}
          <svg className="team-line" aria-hidden="true">
            <line ref={lineRef} pathLength={1} />
          </svg>
          {MEMBERS.map((m, k) => (
            <div
              key={k}
              ref={(el) => {
                if (el) photoRefs.current[k] = el;
              }}
              className="team-photo"
              aria-hidden={m.photo ? undefined : true}
            >
              <div className="team-photo-in" style={m.placeholder ? { background: m.placeholder } : undefined}>
                {m.photo && (
                  <img src={m.photo.src} srcSet={m.photo.srcSet} sizes="(max-width: 759px) 70vw, 40vw" alt={m.photo.alt} />
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
