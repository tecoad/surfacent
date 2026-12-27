import { Radio, RadioGroup } from "@ui-sdk/react/radio";
import { ScrollArea, ScrollAreaContent, ScrollAreaScrollbar, ScrollAreaViewport } from "@ui-sdk/react/scroll-area";
import { useRef, useState, type ReactNode } from "react";
import { Segmented } from "../demo/cards/parts";
import { DemoToolbar } from "../toolbar";
import Backdrop from "./Backdrop";
import Cut, { heightOf, levelAt, type Levels } from "./Cut";
import { BACKDROPS, LEVELS, MATERIALS, type BackdropName, type MaterialName } from "./levels";
import { useSection, type Slab } from "./section";

// What a material is and what its level does to it, shown twice: from above,
// as the page paints it over something, and from the side, cut through, with
// the light that goes through it (section.ts reads the page, Cut draws it).
// One material is picked at the top, each of them a sheet with its own cut and
// numbers; then it takes the six positions side by side over one backdrop, on
// one line of ground; then come the surfaces that sit on it.
export default function Material() {
  const [material, setMaterial] = useState<MaterialName>("ice");
  const [backdrop, setBackdrop] = useState<BackdropName>("chart");
  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-16 px-6 py-14 sm:py-20">
      <header className="flex flex-col gap-3 lg:pl-20">
        <h1 data-text="display">Material</h1>
        <p data-text="prose-muted" className="max-w-xl text-pretty">
          A material says how much light goes through a surface, how soft it comes out and how far its edge bends it. The level says how far the surface is from what’s behind it, and the further, the more of both.
        </p>
      </header>

      <RadioGroup aria-label="Material" value={material} onValueChange={(value) => setMaterial(value as MaterialName)} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:pl-20">
        {MATERIALS.map((entry) => (
          <Profile key={entry.value} {...entry} />
        ))}
      </RadioGroup>

      <section className="flex flex-col gap-6">
        <div className="flex flex-wrap items-end justify-between gap-4 lg:pl-20">
          <Heading title="One material, six levels">Point at a surface to lift it, press to sink it. The cut below follows.</Heading>
          <Segmented items={BACKDROPS} label="Behind it" defaultValue={backdrop} onValueChange={(value) => setBackdrop(value as BackdropName)} />
        </div>
        <Ladder material={material} backdrop={backdrop} />
        <Key />
      </section>

      <section className="flex flex-col gap-6 lg:pl-20">
        <Heading title="What sits on it">A surface on a sheet is part of it until it rises or takes a material of its own.</Heading>
        <div className="grid gap-x-3 gap-y-10 md:grid-cols-3">
          <Example title="Flat and sunken are the sheet" text="Without a material of their own, they’re a line on it and a recess in it." backdrop={backdrop}>
            <div data-cut data-surface="raised" data-material={material} data-corner="1" className="flex w-[84%] gap-2 p-3">
              <div data-cut data-surface="flat" data-corner="concentric" className="flex h-(--density-control) flex-1 items-center px-(--density-inset)">
                Flat
              </div>
              <input data-cut aria-label="Amount" placeholder="Sunken" data-surface="sunken focus:up" data-corner="concentric" className="h-(--density-control) w-0 flex-1 px-(--density-inset)" />
            </div>
          </Example>
          <Example title="Raised is a piece of its own" text="What rises from a sheet is solid, so a button stays a button." backdrop={backdrop}>
            <div data-cut data-surface="raised" data-material={material} data-corner="1" className="flex w-[84%] gap-2 p-3">
              <button type="button" data-cut data-surface="raised hover:up active:down" data-color="accent" data-corner="concentric" className="h-(--density-control) flex-1 font-medium">
                Buy
              </button>
              <button type="button" data-cut data-surface="raised hover:up active:down" data-corner="concentric" className="h-(--density-control) flex-1 font-medium">
                Cancel
              </button>
            </div>
          </Example>
          <Example title="A sheet on a sheet" text="Only when you ask for it. The light has all of them to go through, so each shows less of the page." backdrop={backdrop}>
            <div data-cut data-surface="raised" data-material={material} data-corner="1" className="w-[84%] p-3">
              <div data-cut data-surface="raised" data-material={material} data-corner="concentric" className="p-3">
                <div data-cut data-surface="raised" data-material={material} data-corner="concentric" className="flex h-(--density-control) items-center px-(--density-inset) font-medium">
                  Third
                </div>
              </div>
            </div>
          </Example>
        </div>
      </section>
      <DemoToolbar appName="Material" />
    </main>
  );
}

function Heading({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <h2 data-text="title">{title}</h2>
      <p data-text="body-muted" className="text-pretty">
        {children}
      </p>
    </div>
  );
}

/** Where surfaces sit over something: what a cut goes through. */
const STAGE = "relative isolate overflow-hidden";

const number = (value: number, digits = 1) => value.toLocaleString("en-US", { maximumFractionDigits: digits });
const pixels = (value: number) => (Math.abs(value) < 0.05 ? "0" : `${number(value, Math.abs(value) < 10 ? 1 : 0)} px`);

const ONE: Levels = [1, 0];

/** A material as a sheet of its own: a raised surface of it, the cut through that, and its numbers. */
function Profile({ value, label, does }: { value: MaterialName; label: string; does: string }) {
  const stage = useRef<HTMLDivElement>(null);
  const section = useSection(stage);
  const slab = section.slabs[0];
  return (
    <Radio value={value} aria-label={label} data-surface="flat hover:up active:down data-checked:raised" data-corner="1" className="flex flex-col p-2 text-left focus-visible:outline-2">
      {/* Its own ground, so the sheet on it is one level up whatever level this is on. */}
      <div ref={stage} data-surface="ground" data-corner="concentric" className={`${STAGE} grid h-28 place-items-center`}>
        <Backdrop name="chart" />
        <div data-cut data-surface="raised" data-material={value} data-corner="concentric" className="h-18 w-[62%]" />
      </div>
      <Cut section={section} levels={ONE} />
      <div className="flex flex-col gap-3 p-2">
        <div>
          <div className="font-medium">{label}</div>
          <div data-text="caption-muted">{does}</div>
        </div>
        <dl data-text="caption" className="grid grid-cols-3 tabular-nums">
          <Fact name="Light">{number((slab?.through ?? 0) * 100, 0)}%</Fact>
          <Fact name="Blur">{pixels(slab?.blur ?? 0)}</Fact>
          <Fact name="Bend">{pixels(slab?.bend ?? 0)}</Fact>
        </dl>
      </div>
    </Radio>
  );
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div>
      <dt data-text="muted">{name}</dt>
      <dd>{children}</dd>
    </div>
  );
}

const SIX: Levels = [3, -2];

/** What a cut says in numbers, a row each. */
const ROWS: readonly [name: string, say: (slab: Slab) => string][] = [
  ["Light", ({ through }) => `${number(through * 100, 0)}%`],
  ["Blur", ({ through, blur }) => (through ? pixels(blur) : "–")],
  ["Bend", ({ through, bend }) => (through ? pixels(Math.abs(bend)) : "–")],
  ["Shadow", ({ rise, shadow }) => (rise > 0.02 ? pixels(shadow) : rise < -0.02 ? "Inside" : "None")],
  ["Contrast", ({ contrast }) => `${number(contrast)}:1`],
];

/** The six positions of a material over one backdrop, cut on one line of ground, each over its numbers. */
function Ladder({ material, backdrop }: { material: MaterialName; backdrop: BackdropName }) {
  const stage = useRef<HTMLDivElement>(null);
  const section = useSection(stage);
  return (
    <div className="relative lg:pl-20">
      {/* The scale beside it, where there's room: each level's number at its line, and each row's name. */}
      <div aria-hidden="true" data-text="caption-faint" className="absolute inset-y-0 left-0 hidden w-20 lg:block">
        <div className="relative mt-60 tabular-nums" style={{ height: heightOf(SIX) }}>
          {[3, 2, 1, 0, -1, -2].map((level) => (
            <span key={level} className="absolute right-3 -translate-y-1/2" style={{ top: levelAt(SIX, level) }}>
              {level === 0 ? "Page" : level < 0 ? `−${-level}` : level}
            </span>
          ))}
        </div>
        {ROWS.map(([name]) => (
          <div key={name} data-text="caption-muted" className="flex h-8 items-center border-t">
            {name}
          </div>
        ))}
      </div>
      {/* Where it scrolls, it fades towards what's left of it. */}
      <ScrollArea className="max-lg:mask-l-from-[calc(100%-min(3rem,var(--scroll-area-overflow-x-start,0px)))] max-lg:mask-r-from-[calc(100%-min(3rem,var(--scroll-area-overflow-x-end,0px)))]">
        <ScrollAreaViewport className="[scrollbar-width:none]">
          <ScrollAreaContent className="min-w-240">
            <div ref={stage} data-corner="1" className={`${STAGE} h-60`}>
              <Backdrop name={backdrop} />
              <div className="grid h-full grid-cols-6 items-center justify-items-center px-6">
                {LEVELS.map(({ name, where, surface }) => (
                  <button key={name} type="button" data-cut data-surface={surface} data-material={material} data-corner="0.75" className="flex h-36 w-[72%] flex-col p-3 text-left focus-visible:outline-2">
                    <span className="font-medium">{name}</span>
                    <span data-text="caption-muted">{where}</span>
                    <span data-text="caption" className="mt-auto tabular-nums">
                      +12.4%
                    </span>
                  </button>
                ))}
              </div>
            </div>
            <Cut section={section} levels={SIX} />
            <div className="grid grid-cols-6 px-6">
              {LEVELS.map(({ name }, index) => (
                <dl key={name} aria-label={name} data-text="caption" className="tabular-nums first:-ml-6 first:*:pl-6 last:-mr-6 last:*:pr-6">
                  {ROWS.map(([row, say]) => (
                    <div key={row} className="flex h-8 items-center justify-center gap-2 border-t">
                      <dt data-text="muted" className="lg:sr-only">
                        {row}
                      </dt>
                      <dd>{section.slabs[index] && say(section.slabs[index])}</dd>
                    </div>
                  ))}
                </dl>
              ))}
            </div>
          </ScrollAreaContent>
        </ScrollAreaViewport>
        <ScrollAreaScrollbar orientation="horizontal" className="hidden" />
      </ScrollArea>
    </div>
  );
}

/** How to read a cut, each mark as it's drawn there: a surface and what's under it. */
const KEY = [
  {
    mark: <path data-color="accent" d="M5 4 14 19M9 4 12 19M16 4V19M23 4 20 19M27 4 18 19" stroke="currentColor" strokeWidth="0.9" />,
    text: "Each line is what you see at one point of the surface. Where it lands is what shows there.",
  },
  {
    mark: <path data-color="accent" d="M10 4 15 19H5ZM22 4 27 19H17Z" fill="currentColor" fillOpacity="0.35" />,
    text: "The haze around a line is its blur, as wide where it lands as the page paints it.",
  },
  {
    mark: <path d="M2 11.5H30M6 19 13 12M11 19 18 12M16 19 23 12M21 19 28 12" stroke="currentColor" strokeOpacity="0.6" />,
    text: "Denser hatching is the shadow. The clearer the surface, the lighter it falls.",
  },
];

function Key() {
  return (
    <ul data-text="caption-muted" className="grid gap-x-8 gap-y-3 sm:grid-cols-3 lg:pl-20">
      {KEY.map(({ mark, text }) => (
        <li key={text} className="flex gap-3">
          <svg aria-hidden="true" width="32" height="20" fill="none" className="shrink-0">
            {mark}
            <path d="M4 3.5H28" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeOpacity="0.7" />
          </svg>
          <span className="text-pretty">{text}</span>
        </li>
      ))}
    </ul>
  );
}

const THREE: Levels = [3, 0];

/** Surfaces on a sheet, over what's behind it, and the cut through them. */
function Example({ title, text, backdrop, children }: { title: string; text: string; backdrop: BackdropName; children: ReactNode }) {
  const stage = useRef<HTMLDivElement>(null);
  const section = useSection(stage);
  return (
    <figure className="flex min-w-0 flex-col">
      <div ref={stage} data-corner="1" className={`${STAGE} grid h-54 place-items-center`}>
        <Backdrop name={backdrop} />
        {children}
      </div>
      <Cut section={section} levels={THREE} />
      <figcaption>
        <div className="font-medium">{title}</div>
        <p data-text="caption-muted" className="text-pretty">
          {text}
        </p>
      </figcaption>
    </figure>
  );
}
