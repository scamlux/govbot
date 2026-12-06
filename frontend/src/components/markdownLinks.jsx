/**
 * QA-13 — links inside rendered Markdown (AI answers, topic bodies).
 *
 * External http(s) links open in a new tab with `noopener noreferrer`, so a citation never
 * replaces the chat (or, inside the `/embed` widget, the host site's iframe). In-app paths
 * such as `/scenarios/<slug>` stay in the same tab. react-markdown already drops unsafe
 * schemes like `javascript:` through its default URL transform.
 */
const EXTERNAL = /^https?:\/\//i;

// eslint-disable-next-line no-unused-vars -- `node` is react-markdown's AST, not a DOM prop
function MarkdownLink({ href = "", children, node, ...rest }) {
  if (!EXTERNAL.test(href)) {
    return (
      <a href={href} {...rest}>
        {children}
      </a>
    );
  }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" {...rest}>
      {children}
    </a>
  );
}

export const markdownComponents = { a: MarkdownLink };
