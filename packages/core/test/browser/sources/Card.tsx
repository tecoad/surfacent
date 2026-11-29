// @ts-nocheck: packages/core's TypeScript doesn't compile JSX. This is JSX as an app writes it, a source the build scans: the card's prefixed token is written only here.
/** @jsxRuntime classic */
/** @jsx h */

/** Just enough of createElement to put JSX on the page: an element with its attributes, or a component given its props. */
export function h(type, props, ...children) {
  if (typeof type === "function") return type({ ...props, children });
  const element = document.createElement(type);
  for (const [name, value] of Object.entries(props ?? {})) element.setAttribute(name, value);
  element.append(...children.flat());
  return element;
}

/** A card that passes its surface through, as a component library does. */
const Card = ({ surface, children }) => (
  <article id="jsx" data-from="jsx" data-surface={surface}>
    {children}
  </article>
);

export const Page = () => <Card surface="flat data-[from=jsx]:raised">JSX</Card>;
